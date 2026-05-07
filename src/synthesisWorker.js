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
import { logSynthesisAttempt } from './utils/synthesisLogger.js';
import ContradictionResolver from './contradictionResolver.js';
import { queueSync } from './utils/tasksMdSync.js';
// Use the central provider registry to ensure cascade consistency with agent-execute
import { AI_PROVIDERS } from '../api/_lib/providers.js';
import { getSettings } from './lib/settings.js';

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

// ── LLM CASCADE ─────────────────────────────────────────────────────────────
// Comprehensive free provider cascade per free-cascade-update.md (2026-04-28)
// Order: Kilo → Mistral → NVIDIA → Google → Groq → OpenRouter
// max_tokens: 10000 (safe for most providers; adjust if needed)
const FREE_CASCADE = [
  // Kilo tier — KILO API KEY required
  { provider: 'kilocode', model: 'stepfun/step-3-5-flash:free' },
  { provider: 'kilocode', model: 'nvidia/nemotron-3-super-120b-a12b:free' },
  { provider: 'kilocode', model: 'minimax/minimax-m2-5:free' },
  { provider: 'kilocode', model: 'tencent/hy3-preview:free' },
  { provider: 'kilocode', model: 'inclusionai/ling-2-6-1t:free' },
  { provider: 'kilocode', model: 'inclusionai/ling-2-6-flash:free' },
  { provider: 'kilocode', model: 'google/gemma-4-26b-a4b-it:free' },
  { provider: 'kilocode', model: 'kilo-auto/free' },

  // Mistral tier — MISTRAL_API_KEY required
  { provider: 'mistral', model: 'mistral-tiny' },
  { provider: 'mistral', model: 'mistral-small-latest' },
  { provider: 'mistral', model: 'open-mixtral-8x7b' },
  { provider: 'mistral', model: 'codestral-latest' },
  { provider: 'mistral', model: 'devstral-2512' },
  { provider: 'mistral', model: 'devstral-medium-latest' },

  // NVIDIA tier — NVIDIA_API_KEY required
  { provider: 'nvidia', model: 'deepseek-ai/deepseek-v4-flash' },
  { provider: 'nvidia', model: 'deepseek-ai/deepseek-v4-pro' },
  { provider: 'nvidia', model: 'z-ai/glm-4.7' },
  { provider: 'nvidia', model: 'minimaxai/minimax-m2.5' },
  { provider: 'nvidia', model: 'google/gemma-4-31b-it' },
  { provider: 'nvidia', model: 'mistralai/mistral-small-4-119b-2603' },
  { provider: 'nvidia', model: 'stepfun-ai/step-3.5-flash' },
  { provider: 'nvidia', model: 'deepseek-ai/deepseek-v3_2' },
  { provider: 'nvidia', model: 'moonshotai/kimi-k2-thinking' },
  { provider: 'nvidia', model: 'mistral-large-3-675b-instruct-2512' },
  { provider: 'nvidia', model: 'deepseek-ai/deepseek-v3_1-terminus' },
  { provider: 'nvidia', model: 'bytedance/seed-oss-36b-instruct' },
  { provider: 'nvidia', model: 'qwen/qwen3-coder-480b-a35b-instruct' },
  { provider: 'nvidia', model: 'moonshotai/kimi-k2-instruct' },
  { provider: 'nvidia', model: 'mistralai/mistral-medium-3-instruct' },
  { provider: 'nvidia', model: 'meta/llama-4-maverick-17b-128e-instruct' },

  // Google tier — GOOGLE_API_KEY required
  { provider: 'google', model: 'gemini-2.5-flash-lite' },
  { provider: 'google', model: 'gemini-2.5-flash' },

  // Groq tier — GROQ_API_KEY required
  { provider: 'groq', model: 'qwen/qwen3-32b' },
  { provider: 'groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
  { provider: 'groq', model: 'openai/gpt-oss-20b' },
  { provider: 'groq', model: 'openai/gpt-oss-120b' },

  // OpenRouter tier — OPENROUTER_API_KEY required
  { provider: 'openrouter', model: 'liquid/lfm-2.5-1.2b-thinking:free' },
  { provider: 'openrouter', model: 'liquid/lfm-2.5-1.2b-instruct:free' },
  { provider: 'openrouter', model: 'nvidia/nemotron-3-nano-30b-a3b:free' },
  { provider: 'openrouter', model: 'qwen/qwen3-next-80b-a3b-instruct:free' },
  { provider: 'openrouter', model: 'openai/gpt-oss-120b:free' },
  { provider: 'openrouter', model: 'z-ai/glm-4.5-air:free' },
  { provider: 'openrouter', model: 'qwen/qwen3-coder:free' },
  {
    provider: 'openrouter',
    model: 'cognitivecomputations/dolphin-mistral-24b-venice-edition:free',
  },
  {
    provider: 'openrouter',
    model: 'nousresearch/hermes-3-llama-3.1-405b:free',
  },
  { provider: 'openrouter', model: 'nvidia/nemotron-3-super-120b-a12b:free' },
  { provider: 'openrouter', model: 'minimax/minimax-m2.5:free' },
  { provider: 'openrouter', model: 'tencent/hy3-preview:free' },
  { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },
  { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
];

async function cascadeLLMCall(prompt, chatUri, chunkIndex) {
  const messages = [{ role: 'user', content: prompt }];
  // Request 10k tokens output; most free providers support this or higher.
  // If a provider rejects due to lower limit, it will error and cascade continues.
  const settings = { model: null, max_tokens: 10000, temperature: 0.1 };

  for (const entry of FREE_CASCADE) {
    const config = AI_PROVIDERS[entry.provider];
    if (!config) {
      console.log(`[Synthesis] Unknown provider: ${entry.provider}, skipping`);
      continue;
    }

    // API key from environment (no user settings in synthesis context)
    const envKey = `${config.key.toUpperCase()}_API_KEY`;
    const apiKey = process.env[envKey];
    if (!apiKey) {
      console.log(
        `[Synthesis] No API key for ${entry.provider} (${envKey}), skipping`
      );
      continue;
    }

    try {
      // Build request using provider's formatRequest for correct shape
      const requestBody = config.formatRequest(
        null,
        messages,
        { ...settings, model: entry.model },
        null
      );

      // Build URL if provider needs special path construction (e.g., google)
      const requestUrl = config.buildUrl
        ? config.buildUrl(config.baseUrl, entry.model, apiKey)
        : config.baseUrl;

      let res;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

        res = await fetch(requestUrl, {
          method: 'POST',
          headers: config.headers(apiKey),
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
        clearTimeout(timeout);
      } catch (err) {
        if (err.name === 'AbortError') {
          logSynthesisAttempt({
            phase: 'attempt',
            chatUri:
              typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
            chunkIndex,
            provider: entry.provider,
            model: entry.model,
            error: 'Timeout (30s)',
            isValid: false,
          });
          throw new Error(`${entry.provider} timeout`);
        }
        throw err; // re-raise other errors
      }

      // Retry once on 429 (rate limit) after brief delay
      if (res.status === 429) {
        const retryAfter =
          parseInt(res.headers.get('Retry-After') || '2', 10) * 1000;
        console.log(
          `[Synthesis] rate limited (429) by ${entry.provider}, retrying after ${retryAfter}ms...`
        );
        await new Promise((r) => setTimeout(r, retryAfter));
        res = await fetch(requestUrl, {
          method: 'POST',
          headers: config.headers(apiKey),
          body: JSON.stringify(requestBody),
        });
      }

      if (!res.ok) {
        logSynthesisAttempt({
          phase: 'attempt',
          chatUri:
            typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
          chunkIndex,
          provider: entry.provider,
          model: entry.model,
          error: `HTTP ${res.status}`,
          isValid: false,
        });
        throw new Error(`${entry.provider} ${res.status}`);
      }

      const data = await res.json();
      const parsed = config.parseResponse(data);

      if (!parsed.content || parsed.content.trim().length === 0) {
        logSynthesisAttempt({
          phase: 'attempt',
          chatUri:
            typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
          chunkIndex,
          provider: entry.provider,
          model: entry.model,
          error: 'Empty content',
          isValid: false,
        });
        throw new Error('Empty content in response');
      }

      // Attempt JSON validation before accepting
      let jsonObj;
      try {
        jsonObj = JSON.parse(parsed.content);
      } catch (e) {
        const snippet = parsed.content.slice(0, 100);
        logSynthesisAttempt({
          phase: 'invalid_json',
          chatUri:
            typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
          chunkIndex,
          provider: entry.provider,
          model: entry.model,
          responseLength: parsed.content.length,
          inputTokens: parsed.usage?.input_tokens,
          outputTokens: parsed.usage?.output_tokens,
          stopReason: parsed.stopReason,
          snippet,
          error: 'JSON parse failed',
          isValid: false,
        });
        console.log(
          `[Synthesis] ⚠️ ${entry.provider}/${entry.model} returned invalid JSON — trying next provider.`
        );
        console.log(`[Synthesis]   snippet: ${snippet}...`);
        throw new Error('Invalid JSON from provider');
      }

      // Sanity-check required fields
      if (
        !jsonObj.l1_summary ||
        !jsonObj.rel_entities ||
        !jsonObj.relationships
      ) {
        logSynthesisAttempt({
          phase: 'invalid_json',
          chatUri:
            typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
          chunkIndex,
          provider: entry.provider,
          model: entry.model,
          responseLength: parsed.content.length,
          inputTokens: parsed.usage?.input_tokens,
          outputTokens: parsed.usage?.output_tokens,
          stopReason: parsed.stopReason,
          error: 'Missing required fields',
          isValid: false,
        });
        console.log(
          `[Synthesis] ⚠️ ${entry.provider}/${entry.model} JSON missing required fields — trying next provider.`
        );
        throw new Error('JSON missing required fields');
      }

      // Success — valid JSON
      const usageInfo = parsed.usage
        ? `input=${parsed.usage.input_tokens}, output=${parsed.usage.output_tokens}`
        : 'no-usage';
      const stopReason = parsed.stopReason || 'unknown';
      const responseLen = parsed.content.length;
      console.log(
        `[Synthesis] ✅ ${entry.provider}/${entry.model} ` +
          `→ ${responseLen} chars, ${usageInfo}, stop=${stopReason}` +
          (chatUri !== undefined
            ? ` | chat=${chatUri.substr(0, 12)} chunk=${chunkIndex}`
            : '')
      );

      logSynthesisAttempt({
        phase: 'success',
        chatUri:
          typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
        chunkIndex,
        provider: entry.provider,
        model: entry.model,
        responseLength: responseLen,
        inputTokens: parsed.usage?.input_tokens,
        outputTokens: parsed.usage?.output_tokens,
        stopReason,
        isValid: true,
      });

      return parsed.content;
    } catch (e) {
      // Log attempt failure (already logged above per failure type; avoid double-piling for HTTP/empty/invalid)
      // Just log to console for provider errors not already logged
      const errorMsg = e.message;
      // Only console-log here; file logging already done at point of failure above
      console.log(
        `[Synthesis] ${entry.provider} (${entry.model}) error: ${errorMsg}`
      );
    }
  }

  // All providers failed — log final failure
  logSynthesisAttempt({
    phase: 'all_failed',
    chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
    chunkIndex,
    provider: 'cascade',
    model: 'all',
    error: 'All LLM providers failed for this chunk',
    isValid: false,
  });

  throw new Error('All LLM providers failed');
}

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
  // Ensure required fields exist; skip entity if title missing
  if (!ent.title || ent.title.trim().length === 0) {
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
  const batchSize = Math.min(50, options.batchSize || DEFAULT_BATCH_SIZE);
  const targetUri = options.uri;
  const aiCall = options.aiCall || cascadeLLMCall;

  const where = targetUri
    ? `uri = '${targetUri}'`
    : `status = 'pending_synthesis' AND type = 'Chat'`;
  const [rows] = await db.execute(
    `SELECT * FROM rel_entities WHERE ${where} ORDER BY created_at ASC LIMIT ${batchSize}`
  );

  // Get user settings for cost cap and thresholds (use first chat's user_id or system)
  const userId = rows[0]?.user_id || rows[0]?.metadata?.user_id || 'system';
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
      if (entity.status_detail === 'llm_synthesis') {
        results.skipped++;
        continue;
      }

      await logPhase(db, entity.uri, 'start', 'Beginning synthesis', 0);

      const rawContent = entity.l0_raw;
      if (!rawContent || rawContent.trim().length < 10) {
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

      await db.execute(
        `UPDATE rel_entities SET status_detail = 'processing' WHERE uri = ?`,
        [entity.uri]
      );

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
        let prompt;
        try {
          prompt = await fs.readFile(
            path.join(process.cwd(), 'prompts', 'synthesis_v4.md'),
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
          .replace('{projectUri}', entity.metadata?.project_uri || 'null')
          .replace('{existingProjects}', await getExistingProjects(db));

        let llmResult;
        try {
          llmResult = await aiCall(prompt, entity.uri, i);
          console.log(
            `[Synthesis] LLM response received for chunk ${i}, length: ${llmResult.length} chars`
          );
        } catch (err) {
          console.error(
            `[Synthesis] LLM call failed for chunk ${i}:`,
            err.message
          );
          throw err;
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

        await sleep(500);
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

      // Dedup against existing REL (with user isolation)
      const deduped = await dedupEngine.dedupAgainstExisting(
        db,
        merged,
        entity.user_id || entity.metadata?.user_id || 'system'
      );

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

      // --- Contradiction detection (now that entities have URIs) ---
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

      await db.execute(
        `UPDATE rel_entities SET status = 'complete', status_detail = 'llm_synthesis', l1_summary = ?, l2_insight = ?, confidence = 1.0 WHERE uri = ?`,
        [finalL1, finalL2, entity.uri]
      );

      await logPhase(
        db,
        entity.uri,
        'complete',
        `Created ${deduped.length} entities, ${contradictions.length} contradictions`,
        Date.now() - entityStart,
        {
          entitiesCreated: deduped.length,
          contradictionsCreated: contradictions.length,
        }
      );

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
      results.errors.push({ uri: entity.uri, error: err.message });
      await db.execute(
        `UPDATE rel_entities SET status = 'failed', status_detail = 'parse_error' WHERE uri = ?`,
        [entity.uri]
      );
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
    `INSERT INTO synthesis_audit (chat_uri, run_id, chunks_processed, entities_extracted, entities_merged, contradictions_detected, auto_approved, review_required, run_duration_ms, error_message, estimated_cost_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    ]
  );

  return results;
}
