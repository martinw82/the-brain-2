/**
 * Synthesis Worker v3 — Core Engine for Smart Dump
 *
 * Processes Chat entities (status='pending_synthesis') through:
 *  - Chunking with line tracking
 *  - LLM extraction via synthesis_v4 prompt
 *  - Cross-chunk duplicate merging
 *  - Deduplication against existing REL
 *  - Contradiction detection
 *  - Derived entity creation (with Task dual-write)
 *  - Observability logging
 *
 * Invocation: await runSynthesisWorker(db, { batchSize, dryRun, aiCall })
 */

import { chunkText } from './lib/chunking.js';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import DeduplicationEngine from './deduplicationEngine.js';
import ContradictionResolver from './contradictionResolver.js';
import { queueSync } from './utils/tasksMdSync.js';
import { getSettings } from './lib/settings.js';
import { callLLM } from './lib/llmCaller.js';
import { logStep } from './utils/stepLogger.js';
import {
  parseEntityMetadata,
  updateAgentSessionSynthesis,
  checkpointFailureStatus,
} from './lib/agentSessionSynthesis.js';

const DEFAULT_BATCH_SIZE = parseInt(process.env.SYNTHESIS_BATCH_SIZE) || 10;

/**
 * Normalize title for relationship matching (same as deduplicationEngine)
 */
function normalizeTitle(title) {
  if (!title) return '';
  return title
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 100);
}

// Helper to write synthesis log entries to DB
async function logPhase(
  db,
  chatUri,
  phase,
  message,
  durationMs = null,
  metadata = {}
) {
  try {
    await db.execute(
      `INSERT INTO synthesis_logs (chat_uri, phase, message, duration_ms, metadata) VALUES (?, ?, ?, ?, ?)`,
      [chatUri, phase, message, durationMs, JSON.stringify(metadata)]
    );
    if (
      [
        'start',
        'complete',
        'failed',
        'chunking',
        'llm',
        'dedup',
        'contradiction',
      ].includes(phase)
    ) {
      console.log(`[SynthesisLog] ✓ ${chatUri} | ${phase} | ${message}`);
    }
  } catch (e) {
    console.error(
      `[SynthesisLog] FAILED for ${chatUri} phase=${phase}:`,
      e.message
    );
    console.error(
      `[SynthesisLog] DB error details:`,
      e.code,
      e.sqlMessage || e.stack
    );
  }
}

// Auto-approve thresholds per entity type (confidence 0-1)
// These are defaults; will be overridden by user settings in createDerivedEntity
const DEFAULT_AUTO_APPROVE_THRESHOLDS = {
  task: 0.9,
  decision: 0.85,
  note: 0.8,
  insight: 0.8,
  goal: 0.85,
  metric: 0.8,
};

// ── LLM CALLER ──────────────────────────────────────────────────────────────
// Dedicated module in src/lib/llmCaller.js handles:
//   1. User-configured AI gateway (base_url + api_key from settings)
//   2. Fallback FREE_CASCADE (50+ free models across 6 providers)

// ── HELPERS ────────────────────────────────────────────────────────────────

export function generateL1FromChunkSummaries(summaries) {
  return summaries.slice(0, 3).join(' | ');
}

export function generateL2Insights(insights, contradictions) {
  let base = insights.slice(0, 3).join(' | ');
  if (contradictions && contradictions.length > 0) {
    base += ` (${contradictions.length} contradictions flagged)`;
  }
  return base.substring(0, 500);
}

export function mergeCrossChunkDuplicates(entities) {
  const map = new Map();
  for (const ent of entities) {
    const key = (ent.title || '').toLowerCase().trim();
    if (!key) {
      // No title? keep as-is
      map.set(crypto.randomUUID(), ent);
      continue;
    }
    if (map.has(key)) {
      const existing = map.get(key);
      // Determine winner by confidence
      const keep = ent.confidence > existing.confidence ? ent : existing;
      const discard = ent.confidence > existing.confidence ? existing : ent;
      // Merge: keep longer content
      keep.content =
        (keep.content || '').length >= (discard.content || '').length
          ? keep.content
          : discard.content;
      // Merge metadata: increment duplicate_count
      keep.metadata = keep.metadata || {};
      keep.metadata.duplicate_count = (keep.metadata.duplicate_count || 0) + 1;
      // Preserve other fields from winner
      map.set(key, keep);
    } else {
      ent.metadata = ent.metadata || {};
      ent.metadata.duplicate_count = ent.metadata.duplicate_count || 0;
      map.set(key, ent);
    }
  }
  return Array.from(map.values());
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveProject(db, suggestedProject, defaultProjectUri) {
  if (!suggestedProject && !defaultProjectUri) {
    return { projectUri: null, projectId: null, domain: 'general' };
  }
  const searchTerm = suggestedProject || defaultProjectUri;
  const [projects] = await db.execute(
    `SELECT uri, name FROM rel_entities WHERE type = 'Note' AND domain = 'project' AND (name LIKE ? OR uri LIKE ?) LIMIT 5`,
    [`%${searchTerm}%`, `%${searchTerm}%`]
  );
  if (projects.length === 1) {
    return {
      projectUri: projects[0].uri,
      projectId: projects[0].uri.split('/').pop(),
      domain: (projects[0].name || '').toLowerCase() || 'project',
    };
  }
  if (projects.length > 1) {
    return {
      projectUri: defaultProjectUri || projects[0].uri,
      projectId: (defaultProjectUri || projects[0].uri).split('/').pop(),
      domain: (defaultProjectUri || projects[0].uri).split('/').pop(),
      ambiguous_match: projects.map((p) => p.name),
    };
  }
  return {
    projectUri: defaultProjectUri || null,
    projectId: null,
    domain: 'general',
  };
}

async function createDerivedEntity(db, chat, ent, options, results) {
  // Normalize: accept title, name, or id as the entity's display name
  ent.title = ent.title || ent.name || ent.id || '';
  if (ent.title.trim().length === 0) {
    console.warn(`[Synthesis] Entity missing title, skipping:`, ent);
    return null;
  }
  const confidence = ent.confidence || 0.5;
  const baseType = ent.base_type || 'Note';

  // Get user identifier (used for settings and task assignment)
  const userId = chat.user_id || chat.metadata?.user_id || 'system';

  // Get user settings for dynamic thresholds
  const settings = await getSettings(db, userId);

  // Use settings thresholds with fallback to defaults
  const thresholdMap = {
    task:
      settings.auto_approve_threshold_task ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.task,
    decision:
      settings.auto_approve_threshold_decision ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.decision,
    note:
      settings.auto_approve_threshold_note ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.note,
    insight:
      settings.auto_approve_threshold_decision ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.decision, // insight uses decision threshold
    goal:
      settings.auto_approve_threshold_task ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.task, // goal uses task threshold
    metric:
      settings.auto_approve_threshold_note ??
      DEFAULT_AUTO_APPROVE_THRESHOLDS.note, // metric uses note threshold
  };

  const threshold = thresholdMap[baseType.toLowerCase()] || 0.8;
  const autoApprove = confidence >= threshold;

  const project = await resolveProject(
    db,
    ent.suggested_project,
    chat.metadata?.project_uri
  );

  let taskId = null;

  if (baseType === 'Task' && autoApprove && !options.dryRun) {
    taskId = crypto.randomUUID();
    const priorityMap = { P0: 'high', P1: 'medium', P2: 'low', P3: 'lowest' };
    const dbPriority = priorityMap[ent.metadata?.priority] || 'medium';
    await db.execute(
      `INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', 'human', 'user', NOW())`,
      [taskId, userId, project.projectId, ent.title, ent.content, dbPriority]
    );
    results.auto_approved++;
  } else if (baseType === 'Task') {
    results.review_required++;
  }

  const entUri =
    baseType === 'Task' && taskId
      ? `task:${taskId}`
      : `${baseType.toLowerCase()}:${crypto.randomUUID()}`;
  let entStatus = autoApprove ? 'complete' : 'pending_review';
  let entStatusDetail = autoApprove ? 'auto_approved' : 'llm_extracted';
  if (confidence < 0.5) entStatusDetail = 'low_confidence';

  const contentDigest = crypto
    .createHash('sha256')
    .update(ent.content || '')
    .digest('hex');

  await db.execute(
    `INSERT INTO rel_entities 
      (uri, name, type, domain, status, status_detail, l0_raw, l1_summary, l2_insight, confidence, user_id, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entUri,
      ent.title,
      baseType,
      ent.domain || project.domain || 'general',
      entStatus,
      entStatusDetail,
      null,
      ent.title,
      ent.content?.substring(0, 500) || '',
      confidence,
      userId,
      JSON.stringify({
        source_uri: chat.uri,
        source_table: baseType === 'Task' && taskId ? 'tasks' : null,
        source_id: taskId,
        priority: ent.metadata?.priority,
        due_hint: ent.metadata?.due_hint,
        tags: ent.metadata?.tags || [],
        confidence,
        confidence_factors: ent.confidence_factors || {},
        auto_approved: autoApprove,
        project_uri: project.projectUri,
        digest: contentDigest, // ← store for exact deduplication
      }),
    ]
  );

  await db.execute(
    `INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'derived_from')`,
    [entUri, chat.uri]
  );
  if (project.projectUri) {
    await db.execute(
      `INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'part_of')`,
      [entUri, project.projectUri]
    );
  }

  // Return info for contradiction handling
  return {
    uri: entUri,
    title: ent.title,
    content: ent.content,
    base_type: baseType,
    domain: ent.domain || project.domain || 'general',
    confidence,
    metadata: {
      project_uri: project.projectUri,
      priority: ent.metadata?.priority,
    },
    _autoApproved: autoApprove,
  };
}

async function createContradictionEntity(db, chat, contra) {
  const { entity_a_uri, entity_b_uri, type, severity, description } = contra;
  await db.execute(
    `INSERT INTO entity_contradictions (entity_a_uri, entity_b_uri, contradiction_type, severity, description) VALUES (?, ?, ?, ?, ?)`,
    [entity_a_uri, entity_b_uri, type, severity, description]
  );
}

async function getExistingProjects(db) {
  const [rows] = await db.execute(
    `SELECT name FROM rel_entities WHERE type='Note' AND domain='project' LIMIT 10`
  );
  return rows.map((r) => r.name).join(', ') || 'None';
}

// ── MAIN WORKER ─────────────────────────────────────────────────────────────

/**
 * Run synthesis worker on pending Chat entities.
 */
export async function runSynthesisWorker(db, options = {}) {
  const batchSize = Math.max(
    1,
    Math.min(
      50,
      parseInt(options.batchSize || DEFAULT_BATCH_SIZE, 10) ||
        DEFAULT_BATCH_SIZE
    )
  );
  const targetUri = options.uri;
  const staleSec = Math.max(
    30,
    parseInt(process.env.SYNTHESIS_LOCK_STALE_SECONDS || '600', 10) || 600
  );
  const lockAvailable = `(status_detail IS NULL OR status_detail <> 'processing' OR updated_at < DATE_SUB(NOW(), INTERVAL ${staleSec} SECOND))`;

  const where = targetUri
    ? 'uri = ?'
    : `status = 'pending_synthesis' AND type = 'Chat' AND ${lockAvailable}`;
  const selectParams = targetUri ? [targetUri] : [];
  const [rows] = await db.execute(
    `SELECT * FROM rel_entities WHERE ${where} ORDER BY created_at ASC LIMIT ${batchSize}`,
    selectParams
  );

  // Get user settings for cost cap and thresholds (use first chat's user_id or system)
  const userId = rows[0]?.user_id || rows[0]?.metadata?.user_id || 'system';
  let observedProvider = null;
  let observedModel = null;
  const aiCall =
    options.aiCall ||
    ((prompt, chatUri, chunkIndex, meta) =>
      callLLM(db, userId, prompt, chatUri, chunkIndex, meta));
  const settings = await getSettings(db, userId);

  const results = {
    processed: [],
    errors: [],
    skipped: 0,
    duplicates_found: 0,
    contradictions_detected: 0,
    auto_approved: 0,
    review_required: 0,
  };
  const dedupEngine = new DeduplicationEngine();
  const contradictionResolver = new ContradictionResolver();

  const startTime = Date.now();

  // Check daily cost cap at start of batch
  const todayCostResult = await db.execute(
    `SELECT COALESCE(SUM(estimated_cost_usd), 0) as today_cost FROM synthesis_audit WHERE DATE(created_at) = CURDATE()`
  );
  const todayCost = parseFloat(todayCostResult[0]?.today_cost || 0);
  const dailyCap = settings.daily_cost_cap_usd || 5.0;
  const remaining = dailyCap - todayCost;

  // If no remaining budget, skip batch
  if (remaining <= 0) {
    console.warn(
      `[Synthesis] Daily cost cap reached ($${dailyCap}). Skipping batch.`
    );
    return { skipped: rows.length, reason: 'cost_cap_reached' };
  }

  // Estimate cost: $0.002 per chunk (hardcoded for now; Phase 7 adds real token counting)
  const estimatedChunks = rows.reduce((sum, row) => {
    const rawContent = row.l0_raw || '';
    return sum + Math.ceil(rawContent.length / 2000);
  }, 0);
  const estimatedBatchCost = estimatedChunks * 0.002;

  // If estimated batch cost exceeds remaining cap, skip batch
  if (estimatedBatchCost > remaining) {
    console.warn(
      `[Synthesis] Batch cost $${estimatedBatchCost} exceeds remaining $${remaining}. Skipping batch.`
    );
    return { skipped: rows.length, reason: 'cost_cap_exceeded' };
  }

  for (const entity of rows) {
    const entityStart = Date.now();
    try {
      const [claim] = await db.execute(
        `UPDATE rel_entities SET status_detail = 'processing', updated_at = NOW() WHERE uri = ? AND status = 'pending_synthesis' AND ${lockAvailable}`,
        [entity.uri]
      );
      if (
        claim &&
        typeof claim.affectedRows === 'number' &&
        claim.affectedRows === 0
      ) {
        results.skipped++;
        continue;
      }
      if (entity.status_detail === 'llm_synthesis') {
        results.skipped++;
        continue;
      }

      logStep({
        uri: entity.uri,
        phase: 'start',
        message: `Entity: ${entity.name || entity.uri}`,
        detail: {
          contentLength: (entity.l0_raw || '').length,
          statusBefore: entity.status_detail,
        },
      });

      const rawContent = entity.l0_raw;
      if (!rawContent || rawContent.trim().length < 80) {
        await db.execute(
          `UPDATE rel_entities SET status_detail = 'skipped_empty' WHERE uri = ?`,
          [entity.uri]
        );
        results.skipped++;
        await logPhase(
          db,
          entity.uri,
          'skipped',
          'Empty content',
          Date.now() - entityStart
        );
        continue;
      }

      await updateAgentSessionSynthesis(db, entity, 'processing');

      // Chunk the content
      const chunks =
        rawContent.length > 2000
          ? chunkText(rawContent)
          : [
              {
                text: rawContent,
                line_start: 0,
                line_end: rawContent.split('\n').length - 1,
                char_start: 0,
                char_end: rawContent.length,
                digest: crypto
                  .createHash('sha256')
                  .update(rawContent)
                  .digest('hex'),
              },
            ];

      await logPhase(
        db,
        entity.uri,
        'chunking',
        `Created ${chunks.length} chunks`,
        Date.now() - entityStart,
        { chunkCount: chunks.length }
      );

      logStep({
        uri: entity.uri,
        phase: 'chunking',
        message: `Content split into ${chunks.length} chunks`,
        detail: {
          totalChars: rawContent.length,
          chunkSizes: chunks.map((c) => c.text.length),
        },
      });

      // Clear any existing chunks for this chat (allow re-synthesis after reset)
      await db.execute(`DELETE FROM synthesis_chunks WHERE chat_uri = ?`, [
        entity.uri,
      ]);

      // Store chunks
      for (const [idx, chunk] of chunks.entries()) {
        await db.execute(
          `INSERT INTO synthesis_chunks (chat_uri, chunk_index, content, char_start, char_end, line_start, line_end, digest) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entity.uri,
            idx,
            chunk.text,
            chunk.char_start,
            chunk.char_end,
            chunk.line_start,
            chunk.line_end,
            chunk.digest,
          ]
        );
      }

      // Process each chunk
      let allEntities = [];
      let allContradictions = [];
      let allRelationships = [];
      const chunkSummaries = [];
      const chunkInsights = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkStart = Date.now();

        let prompt;
        const entityMeta = parseEntityMetadata(entity);
        const isAgentCheckpoint = entityMeta.source === 'agent-session';
        const promptFile = isAgentCheckpoint
          ? 'synthesis_v5.md'
          : 'synthesis_v4.md';
        try {
          prompt = await fs.readFile(
            path.join(process.cwd(), 'prompts', promptFile),
            'utf8'
          );
        } catch (e) {
          console.error('Failed to load synthesis prompt:', e.message);
          prompt = 'Extract entities from: {synthesisText}';
        }
        prompt = prompt
          .replace('{synthesisText}', chunk.text)
          .replace('{chunkIndex}', String(i))
          .replace('{totalChunks}', String(chunks.length))
          .replace('{lineStart}', String(chunk.line_start))
          .replace('{lineEnd}', String(chunk.line_end))
          .replace('{projectUri}', entityMeta.project_uri || 'null')
          .replace('{existingProjects}', await getExistingProjects(db))
          .replace('{agentId}', entityMeta.agent_id || 'unknown')
          .replace('{sessionId}', entityMeta.session_id || 'unknown')
          .replace('{parentSessionId}', entityMeta.parent_session_id || 'null')
          .replace('{seqRange}', String(entityMeta.message_seq_end ?? ''))
          .replace('{objective}', entityMeta.objective || 'none');

        logStep({
          uri: entity.uri,
          phase: 'llm_call',
          message: `Calling LLM for chunk ${i}/${chunks.length}`,
          detail: { chunkSize: chunk.text.length, promptSize: prompt.length },
        });
        let llmResult;
        try {
          const chunkMeta = {};
          llmResult = await aiCall(prompt, entity.uri, i, chunkMeta);
          if (chunkMeta.provider) observedProvider = chunkMeta.provider;
          if (chunkMeta.model) observedModel = chunkMeta.model;
          const llmDuration = Date.now() - chunkStart;
          logStep({
            uri: entity.uri,
            phase: 'llm_response',
            message: `LLM responded for chunk ${i}`,
            detail: {
              responseLength: llmResult.length,
              durationMs: llmDuration,
            },
          });
        } catch (err) {
          logStep({
            uri: entity.uri,
            phase: 'llm_error',
            message: `LLM call failed for chunk ${i}: ${err.message}`,
          });
          throw err;
        }

        // Hard per-chunk timeout: if chunk took >120s, skip remaining chunks
        if (Date.now() - chunkStart > 120000) {
          console.warn(
            `[Synthesis] Chunk ${i} exceeded 120s timeout, skipping remaining chunks`
          );
          break;
        }

        let parsed;
        try {
          parsed = JSON.parse(llmResult);
        } catch (err) {
          console.error(
            '[Synthesis] LLM returned invalid JSON, attempting recovery...',
            llmResult.substring(0, 200)
          );
          // Strip markdown code fences if present
          let cleaned = llmResult
            .replace(/^```json\n?/, '')
            .replace(/\n?```$/, '');
          // Extract first JSON object
          const jsonMatch = cleaned.match(/{[\s\S]*}/);
          if (jsonMatch) {
            let candidate = jsonMatch[0];
            // Repair: strip trailing commas before } or ]
            candidate = candidate.replace(/,(\s*[}\]])/g, '$1');
            try {
              parsed = JSON.parse(candidate);
              console.log('[Synthesis] JSON recovery succeeded (after repair)');
            } catch (e2) {
              console.error('[Synthesis] JSON recovery failed:', e2.message);
              try {
                await db.execute(
                  `UPDATE rel_entities SET metadata = JSON_SET(COALESCE(metadata, '{}'), '$.llm_raw', ?, '$.parse_error', ?) WHERE uri = ?`,
                  [
                    llmResult,
                    `Initial parse failed; recovery also failed: ${e2.message}`,
                    entity.uri,
                  ]
                );
              } catch (dbErr) {
                console.error('Failed to store LLM raw output:', dbErr);
              }
              throw new Error('Invalid JSON from LLM', { cause: err });
            }
          } else {
            try {
              await db.execute(
                `UPDATE rel_entities SET metadata = JSON_SET(COALESCE(metadata, '{}'), '$.llm_raw', ?, '$.parse_error', ?) WHERE uri = ?`,
                [llmResult, err.message, entity.uri]
              );
            } catch (dbErr) {
              console.error('Failed to store LLM raw output:', dbErr);
            }
            throw new Error('Invalid JSON from LLM', { cause: err });
          }
        }

        logStep({
          uri: entity.uri,
          phase: 'llm_parsed',
          message: `Chunk ${i} parsed successfully`,
          detail: {
            entities: (parsed.rel_entities || []).length,
            relationships: (parsed.relationships || []).length,
            contradictions: (parsed.contradictions || []).length,
          },
        });

        // Adjust line references
        if (parsed.rel_entities) {
          for (const ent of parsed.rel_entities) {
            if (ent.line_references) {
              ent.line_references = {
                line_start:
                  chunk.line_start + (ent.line_references.line_start || 0),
                line_end:
                  chunk.line_start + (ent.line_references.line_end || 0),
              };
            }
            ent.metadata = ent.metadata || {};
            ent.metadata.chunk_index = i;
          }
        }

        allEntities = allEntities.concat(parsed.rel_entities || []);
        allContradictions = allContradictions.concat(
          parsed.contradictions || []
        );
        allRelationships = allRelationships.concat(parsed.relationships || []);
        chunkSummaries.push(parsed.l1_summary || '');
        chunkInsights.push(parsed.l2_insight || '');

        await sleep(100);
      }

      await logPhase(
        db,
        entity.uri,
        'llm',
        `Processed ${chunks.length} chunks, extracted ${allEntities.length} raw entities`,
        Date.now() - entityStart,
        {
          chunkCount: chunks.length,
          rawEntityCount: allEntities.length,
        }
      );

      // Merge duplicates across chunks
      const merged = mergeCrossChunkDuplicates(allEntities);
      results.duplicates_found += allEntities.length - merged.length;
      logStep({
        uri: entity.uri,
        phase: 'merge',
        message: `Cross-chunk merge`,
        detail: {
          before: allEntities.length,
          after: merged.length,
          duplicates: allEntities.length - merged.length,
        },
      });

      // Dedup against existing REL (with user isolation)
      const dedupedStart = Date.now();
      const deduped = await dedupEngine.dedupAgainstExisting(
        db,
        merged,
        entity.user_id || entity.metadata?.user_id || 'system'
      );
      logStep({
        uri: entity.uri,
        phase: 'dedup',
        message: `Dedup against existing REL`,
        detail: {
          before: merged.length,
          after: deduped.length,
          durationMs: Date.now() - dedupedStart,
        },
      });

      await logPhase(
        db,
        entity.uri,
        'dedup',
        `Deduplicated to ${deduped.length} entities`,
        Date.now() - entityStart,
        {
          afterMerge: merged.length,
          afterDedup: deduped.length,
        }
      );

      logStep({
        uri: entity.uri,
        phase: 'entities_creating',
        message: `Creating ${deduped.length} derived entities`,
      });

      // --- Create derived entities first (so they have URIs) ---
      const createdEntityInfos = [];
      for (const ent of deduped) {
        const info = await createDerivedEntity(
          db,
          entity,
          ent,
          options,
          results
        );
        if (info) {
          createdEntityInfos.push(info);
          // If this is an auto-approved Task, trigger a debounced sync to TASKS.md
          if (info._autoApproved && info.base_type === 'Task') {
            const syncUserId =
              entity.user_id || entity.metadata?.user_id || 'system';
            // Fire-and-forget; errors logged in queueSync
            queueSync(db, syncUserId).catch((err) => {
              console.error('Auto-sync after task auto-approve failed:', err);
            });
          }
        }
      }

      // --- Persist LLM-extracted relationships (new feature) ---
      if (allRelationships.length > 0 && createdEntityInfos.length > 0) {
        console.log(
          `[Synthesis] Persisting ${allRelationships.length} relationships`
        );
        // Build map: normalized title -> uri for newly created entities
        const titleMap = new Map();
        for (const info of createdEntityInfos) {
          if (info.title) {
            titleMap.set(normalizeTitle(info.title), info.uri);
          }
        }

        // Insert each relationship if both ends resolve
        let resolvedCount = 0;
        for (const rel of allRelationships) {
          const sourceTitle = normalizeTitle(
            rel.source || rel.source_uri || ''
          );
          const targetTitle = normalizeTitle(
            rel.target || rel.target_uri || ''
          );
          const relationType = rel.relation_type || rel.type || 'related_to';
          const confidence = rel.confidence ?? 1.0;

          if (!sourceTitle || !targetTitle) {
            console.log(
              '[Synthesis] Skipping relationship with missing source/target:',
              rel
            );
            continue;
          }

          const sourceUri = titleMap.get(sourceTitle);
          const targetUri = titleMap.get(targetTitle);

          if (sourceUri && targetUri) {
            try {
              await db.execute(
                `INSERT IGNORE INTO rel_entity_links 
                  (source_uri, target_uri, relation_type, confidence) 
                  VALUES (?, ?, ?, ?)`,
                [sourceUri, targetUri, relationType, confidence]
              );
              resolvedCount++;
            } catch (linkErr) {
              console.error(
                `[Synthesis] Failed to create relationship ${sourceTitle} -> ${targetTitle}:`,
                linkErr.message
              );
            }
          } else {
            console.log(
              `[Synthesis] Could not resolve relationship: "${sourceTitle}" -> "${targetTitle}"`
            );
          }
        }
        console.log(
          `[Synthesis] ✅ Persisted ${resolvedCount}/${allRelationships.length} relationships`
        );
      }

      logStep({
        uri: entity.uri,
        phase: 'entities_created',
        message: `Created ${createdEntityInfos.length} entities`,
        detail: {
          types: createdEntityInfos.map((e) => e.base_type),
          autoApproved: results.auto_approved,
          reviewRequired: results.review_required,
        },
      });

      // --- Contradiction detection (now that entities have URIs) ---
      logStep({
        uri: entity.uri,
        phase: 'contradiction_check',
        message: 'Running contradiction detection',
        detail: { entityCount: createdEntityInfos.length },
      });
      const contradictions = await contradictionResolver.detectContradictions(
        db,
        createdEntityInfos,
        entity
      );
      results.contradictions_detected += contradictions.length;

      await logPhase(
        db,
        entity.uri,
        'contradiction',
        `Detected ${contradictions.length} contradictions`,
        Date.now() - entityStart,
        { contradictionCount: contradictions.length }
      );

      // --- Create contradiction records and flag affected new entities ---
      const newEntityUris = new Set(createdEntityInfos.map((e) => e.uri));
      const affectedNewUris = new Set();

      for (const contra of contradictions) {
        await createContradictionEntity(db, entity, contra);
        const { entity_a_uri: aUri, entity_b_uri: bUri } = contra;
        if (newEntityUris.has(aUri)) affectedNewUris.add(aUri);
        if (newEntityUris.has(bUri)) affectedNewUris.add(bUri);
      }

      // Flag affected new entities: set status='pending_review', status_detail='contradiction_flagged'
      // Adjust auto_approved count if a task was auto-approved but now contradicted
      for (const uri of affectedNewUris) {
        const entInfo = createdEntityInfos.find((e) => e.uri === uri);
        if (!entInfo) continue;
        if (entInfo._autoApproved) {
          results.auto_approved--;
          results.review_required++;
        }
        await db.execute(
          `UPDATE rel_entities SET status = 'pending_review', status_detail = 'contradiction_flagged' WHERE uri = ?`,
          [uri]
        );
      }

      // --- Finalize Chat status and summaries (include contradiction insights) ---
      const finalL1 = generateL1FromChunkSummaries(chunkSummaries);
      const finalL2 = generateL2Insights(chunkInsights, contradictions);
      const totalDuration = Date.now() - entityStart;

      logStep({
        uri: entity.uri,
        phase: 'finalize',
        message: `Finalizing synthesis`,
        detail: {
          l1Summary: finalL1.substring(0, 80),
          l2Insight: finalL2.substring(0, 80),
          contradictions: contradictions.length,
          totalDurationMs: totalDuration,
        },
      });

      await db.execute(
        `UPDATE rel_entities SET status = 'complete', status_detail = 'llm_synthesis', l1_summary = ?, l2_insight = ?, confidence = 1.0 WHERE uri = ?`,
        [finalL1, finalL2, entity.uri]
      );
      await updateAgentSessionSynthesis(db, entity, 'complete');

      await logPhase(
        db,
        entity.uri,
        'complete',
        `Created ${deduped.length} entities, ${contradictions.length} contradictions`,
        totalDuration,
        {
          entitiesCreated: deduped.length,
          contradictionsCreated: contradictions.length,
        }
      );

      logStep({
        uri: entity.uri,
        phase: 'complete',
        message: `Synthesis complete in ${totalDuration}ms`,
        detail: {
          entitiesCreated: deduped.length,
          contradictions: contradictions.length,
          chunks: chunks.length,
        },
      });

      results.processed.push({
        uri: entity.uri,
        entities_extracted: deduped.length,
        chunks: chunks.length,
      });
    } catch (err) {
      console.error(`[Synthesis] Error processing ${entity.uri}:`, err.message);
      console.error(
        `[Synthesis] Stack for ${entity.uri}:`,
        err.stack?.split('\n').slice(0, 5).join('\n')
      );
      logStep({
        uri: entity.uri,
        phase: 'error',
        message: `Synthesis failed: ${err.message}`,
        detail: { stack: (err.stack || '').substring(0, 300) },
      });
      results.errors.push({ uri: entity.uri, error: err.message });
      const failureState = checkpointFailureStatus(entity);
      await db.execute(
        `UPDATE rel_entities SET status = ?, status_detail = ? WHERE uri = ?`,
        [failureState.status, failureState.statusDetail, entity.uri]
      );
      await updateAgentSessionSynthesis(db, entity, 'failed');
      await logPhase(
        db,
        entity.uri,
        'failed',
        err.message,
        Date.now() - entityStart,
        {
          error: err.message,
          stack: err.stack,
        }
      );
    }
  }

  const runDuration = Date.now() - startTime;

  // Calculate estimated cost for this batch: $0.002 per chunk
  const totalChunks = results.processed.reduce((a, p) => a + p.chunks, 0);
  const estimatedCost = totalChunks * 0.002;

  // Audit log with cost tracking
  await db.execute(
    `INSERT INTO synthesis_audit (chat_uri, run_id, chunks_processed, entities_extracted, entities_merged, contradictions_detected, auto_approved, review_required, run_duration_ms, error_message, estimated_cost_usd, llm_provider, llm_model) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      targetUri || 'batch',
      crypto.randomUUID(),
      totalChunks,
      results.processed.reduce((a, p) => a + p.entities_extracted, 0),
      results.duplicates_found,
      results.contradictions_detected,
      results.auto_approved,
      results.review_required,
      runDuration,
      results.errors.length ? results.errors[0].error : null,
      estimatedCost,
      observedProvider || (options.aiCall ? 'mock' : null),
      observedModel || (options.aiCall ? 'mock' : null),
    ]
  );

  return results;
}
