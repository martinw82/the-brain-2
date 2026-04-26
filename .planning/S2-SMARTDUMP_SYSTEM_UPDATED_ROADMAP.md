# 🧠 Smart Dump System — SUPER MERGED SPECIFICATION v1.1
## Definitive Implementation Reference | REL v2 Aligned | Multi-Project | Deduplication | Contradiction Aware

**Date:** 2026-04-26  
**Status:** Implementation Ready  
**Sources:** 10 Planning Documents + S2 Design Doc + REL Dictionary v2 + REL Index v2.1 + Merged Spec v1.0  

---

## EXECUTIVE SUMMARY

This specification merges all planning documents into a single authoritative reference. It fixes critical field-name bugs, unifies intake on `brain-capture`, adds full observability, deterministic relationship extraction, and handles edge cases including "no project" entities and TASKS.md autosave decoupling.

### Critical Fixes from Previous Plans
| Issue | Old State | Fixed State |
|-------|-----------|-------------|
| Field names | `l0_summary`, `l2_full` referenced | `l0_raw`, `l1_summary`, `l2_insight` |
| Status mismatch | `notes-extract` used `status='pending'` | All intake uses `status='pending_synthesis'` |
| Task dual-write | Only in `rel_entities` | Both `tasks` table + `rel_entities` |
| User ID | Not propagated | Stored in metadata, used for task assignment |
| No-project entities | Not addressed | `domain='general'`, orphan pool, fallback routing |
| TASKS.md sync | Hooked to autosave (buggy) | Decoupled: periodic diff + manual trigger |
| Observability | Missing | `synthesis_audit`, `synthesis_chunks`, `deduplication_log` |
| Confidence | Single opaque score | Factor-level breakdown with transparency |

---

## PHASE 0: PRE-SPRINT TIDY UP — SCHEMA LOCK & INTAKE UNIFICATION
**Duration:** 1 day | **Priority:** BLOCKER

> **Rule:** Nothing in Phases 1–3 works if Phase 0 is skipped.

### P0-1: Schema Lock
```sql
-- Add confidence and user_id to rel_entities
ALTER TABLE rel_entities 
ADD COLUMN IF NOT EXISTS confidence DECIMAL(3,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) DEFAULT NULL;

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_rel_entities_status_created 
ON rel_entities(status, created_at);

CREATE INDEX IF NOT EXISTS idx_rel_entities_confidence 
ON rel_entities(confidence, status);

CREATE INDEX IF NOT EXISTS idx_rel_entities_user_status 
ON rel_entities(user_id, status, created_at);

CREATE INDEX IF NOT EXISTS idx_rel_entities_status_detail 
ON rel_entities(status_detail);

CREATE INDEX IF NOT EXISTS idx_rel_entities_l0_digest 
ON rel_entities((metadata->>'$.digest'));

CREATE INDEX IF NOT EXISTS idx_rel_entities_source_uri 
ON rel_entities((metadata->>'$.source_uri'));
```

### P0-2: Fix brain-capture Endpoint
**File:** `api/data.js`

Changes:
- Inject `user_id: ctx.userId` into metadata
- Store full raw text in `l0_raw` (not `l1_summary` or `metadata.raw_content`)
- Set `status='pending_synthesis'`, `status_detail='captured'`
- Set `l1_summary='pending'` as placeholder until worker runs

```javascript
// brain-capture handler (corrected)
await db.execute(`
  INSERT INTO rel_entities
    (uri, name, type, status, status_detail, l0_raw, l1_summary, user_id, metadata)
  VALUES (?, ?, 'Chat', 'pending_synthesis', 'captured', ?, 'pending', ?, ?)
`, [
  uri,
  `Session Capture ${new Date().toISOString()}`,
  content,                          // l0_raw = FULL RAW TEXT
  ctx.userId,                       // user_id column
  JSON.stringify({
    raw_content: content,
    source: source || 'manual',
    tags: tags || [],
    project_uri: project_uri || null,  // NULL = no project (orphan pool)
    user_id: ctx.userId
  })
]);
```

### P0-3: Deprecate notes-extract
**File:** `api/_lib/handlers/notes.js`

```javascript
if (resource === 'notes-extract') {
  console.warn('[DEPRECATED] notes-extract is deprecated. Use brain-capture.');
  return res.status(410).json({
    error: 'notes-extract is deprecated',
    redirect_to: '/api/data?resource=brain-capture',
    message: 'Use brain-capture for all smart dump ingestion'
  });
}
```

**File:** `src/components/TheBrain.jsx`
- Remove `BrainDumpPanel` import and usage
- Delete or archive `src/components/BrainDumpPanel.jsx`

### P0-4: Migration Script
**File:** `scripts/migrate-s2-phase0.js`

```javascript
async function migrate() {
  const db = await getDb();

  // 1. Schema changes
  await db.execute(`ALTER TABLE rel_entities ADD COLUMN IF NOT EXISTS user_id VARCHAR(36)`);
  await db.execute(`ALTER TABLE rel_entities ADD COLUMN IF NOT EXISTS confidence DECIMAL(3,2) DEFAULT 0.00`);

  // 2. Fix old notes-extract data
  await db.execute(`
    UPDATE rel_entities 
    SET status = 'pending_synthesis', 
        status_detail = 'captured',
        type = 'Chat'
    WHERE status = 'pending' 
      AND status_detail = 'chat_dump_extracted'
  `);

  // 3. Fix any Chat entities with missing status_detail
  await db.execute(`
    UPDATE rel_entities 
    SET status_detail = 'captured'
    WHERE type = 'Chat' 
      AND status = 'pending_synthesis' 
      AND (status_detail IS NULL OR status_detail = '')
  `);

  // 4. Add user_id fallback for existing Chats
  await db.execute(`
    UPDATE rel_entities 
    SET user_id = COALESCE(
      JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.user_id')),
      'system'
    )
    WHERE type = 'Chat' AND user_id IS NULL
  `);

  // 5. Create new observability tables
  await db.execute(`
    CREATE TABLE IF NOT EXISTS synthesis_chunks (
      id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
      chat_uri VARCHAR(255) NOT NULL,
      chunk_index INT NOT NULL,
      content TEXT NOT NULL,
      char_start INT NOT NULL,
      char_end INT NOT NULL,
      line_start INT NOT NULL,
      line_end INT NOT NULL,
      digest VARCHAR(64) NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (chat_uri) REFERENCES rel_entities(uri),
      UNIQUE KEY unique_chat_index (chat_uri, chunk_index)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS entity_contradictions (
      id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
      entity_a_uri VARCHAR(255) NOT NULL,
      entity_b_uri VARCHAR(255) NOT NULL,
      contradiction_type ENUM('direct', 'partial', 'assumption', 'temporal', 'perspective'),
      severity ENUM('high', 'medium', 'low') DEFAULT 'medium',
      description TEXT,
      resolution_status ENUM('pending', 'resolved', 'dismissed') DEFAULT 'pending',
      resolution_strategy VARCHAR(50),
      resolution_notes TEXT,
      resolved_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS deduplication_log (
      id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
      original_entity_uri VARCHAR(255) NOT NULL,
      merged_into_uri VARCHAR(255),
      merge_level ENUM('exact', 'semantic', 'fuzzy', 'cross_document') NOT NULL,
      similarity_score DECIMAL(3,2),
      action ENUM('merged', 'kept_both', 'replaced', 'dismissed') NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS synthesis_audit (
      id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
      chat_uri VARCHAR(255) NOT NULL,
      run_id VARCHAR(36) NOT NULL,
      chunks_processed INT DEFAULT 0,
      entities_extracted INT DEFAULT 0,
      entities_merged INT DEFAULT 0,
      contradictions_detected INT DEFAULT 0,
      auto_approved INT DEFAULT 0,
      review_required INT DEFAULT 0,
      run_duration_ms INT,
      llm_provider VARCHAR(50),
      llm_model VARCHAR(100),
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log('Phase 0 migration complete');
}
```

### P0-5: Add API Wrapper
**File:** `src/api.js`

```javascript
export const smartDump = {
  capture: (body) => req('POST', '/api/data?resource=brain-capture', body),
  getPending: () => req('GET', '/api/data?resource=rel&status=pending_synthesis&type=Chat'),
  runSynthesis: (uri) => req('GET', `/api/data?resource=synthesis&run=true${uri ? '&uri=' + uri : ''}`),
  getReviewQueue: (filters) => req('GET', `/api/data?resource=rel-review-queue?${new URLSearchParams(filters)}`),
  approveEntity: (uri, edits) => req('POST', '/api/data?resource=rel-approve', { action: 'approve', uri, ...edits }),
  dismissEntity: (uri) => req('POST', '/api/data?resource=rel-approve', { action: 'dismiss', uri }),
  preview: (content, projectUri) => req('POST', '/api/data?resource=smart-dump-preview', { content, project_uri: projectUri }),
  runDedupCheck: (entity) => req('POST', '/api/data?resource=dedup-check', { entity })
};
```

### P0-6: TASKS.md Autosave Decoupling
**Problem:** The file editor autosaves so aggressively that hooking TASKS.md sync to the save event creates partial tasks mid-typing.

**Solution:** Decouple entirely from autosave.

```javascript
// src/utils/tasksMdSync.js

// Direction 1: DB → TASKS.md (triggered by approval, NOT by file save)
export async function syncTasksToMd(db, projectId) {
  const [tasks] = await db.execute(`
    SELECT t.*, re.uri as rel_uri, re.metadata as rel_metadata
    FROM tasks t
    LEFT JOIN rel_entities re ON re.metadata->>'$.source_id' = t.id
    WHERE t.project_id = ? AND t.status IN ('pending', 'active')
    ORDER BY FIELD(t.priority, 'high', 'medium', 'low'), t.created_at DESC
  `, [projectId]);

  const md = generateTasksMarkdown(tasks);

  await db.execute(`
    INSERT INTO project_files (project_id, path, content, updated_at)
    VALUES (?, 'TASKS.md', ?, NOW())
    ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()
  `, [projectId, md]);
}

// Direction 2: TASKS.md → DB (periodic diff, NOT save event)
export async function syncMdToTasks(db, projectId, userId) {
  const [fileRow] = await db.execute(`
    SELECT content FROM project_files 
    WHERE project_id = ? AND path = 'TASKS.md'
  `, [projectId]);

  if (!fileRow) return;

  const parsed = parseTasksMarkdown(fileRow.content);
  const [existingTasks] = await db.execute(`
    SELECT id, title, status FROM tasks WHERE project_id = ?
  `, [projectId]);

  // Diff: find new lines without UUID
  for (const line of parsed.newLines) {
    const exists = existingTasks.some(t => t.title === line.title);
    if (!exists) {
      // Create new task + rel_entity
      await createTaskFromMdLine(db, projectId, userId, line);
    }
  }

  // Diff: find status changes (checked boxes)
  for (const line of parsed.checkedLines) {
    if (line.taskId) {
      await db.execute(`UPDATE tasks SET status = 'complete' WHERE id = ?`, [line.taskId]);
    }
  }
}

// Called by a 5-minute background interval OR manual "Sync Now" button
// NEVER called by file save event
```

**In the UI:**
- Add "Sync Now" button in Synthesis panel
- Background diff runs every 5 minutes via `setInterval`
- The autosave bug becomes irrelevant because we don't listen to save events

---

## PHASE 1: SYNTHESIS WORKER v3 — THE ENGINE
**Duration:** 2–3 days | **Priority:** P0

### 1.1 Chunking with Line Tracking

```javascript
// src/lib/chunking.js
const CHUNK_CONFIG = {
  text: {
    max_chunk_size: 2000,
    overlap: 300,
    preserve_lines: true,
    min_chunk_size: 100,
    priority: "semantic"  // prefer paragraph/header boundaries
  },
  chat: {
    max_chunk_size: 3000,
    overlap: 200,
    group_by_message: true,
    speaker_aware: true
  },
  json: {
    max_chunk_size: 5000,
    overlap: 0,
    preserve_structure: true
  }
};

export function chunkText(content, config = CHUNK_CONFIG.text) {
  const lines = content.split('\n');
  const chunks = [];
  let current = '';
  let lineStart = 0;
  let charStart = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Semantic boundary detection
    const isBoundary = /^#{1,6}\s/.test(line) ||  // Header
                       /^\s*$/.test(line) ||         // Empty line
                       /^\[.*\]:/.test(line);        // Reference

    if (current.length + line.length > config.max_chunk_size && current.length > config.min_chunk_size) {
      chunks.push({
        text: current.trim(),
        line_start: lineStart,
        line_end: i - 1,
        char_start: charStart,
        char_end: charStart + current.length,
        digest: sha256(current.trim())
      });

      // Overlap: rewind for context
      const overlapLines = Math.floor(config.overlap / 80);  // ~80 chars/line
      current = lines.slice(Math.max(0, i - overlapLines), i).join('\n') + '\n';
      lineStart = Math.max(0, i - overlapLines);
      charStart = lines.slice(0, lineStart).join('\n').length;
    }

    current += line + '\n';
  }

  if (current.trim().length > config.min_chunk_size) {
    chunks.push({
      text: current.trim(),
      line_start: lineStart,
      line_end: lines.length - 1,
      char_start: charStart,
      char_end: charStart + current.length,
      digest: sha256(current.trim())
    });
  }

  return chunks;
}
```

### 1.2 Synthesis Prompt v4 (Factor-Level Confidence)

**File:** `prompts/synthesis_v4.md`

```markdown
# Smart Dump Synthesis Worker v4

You are The Brain's memory organizer. Extract structured entities from raw text.

## Input
{synthesisText}

## Context
chunk_index: {chunkIndex}
total_chunks: {totalChunks}
line_range: {lineStart}-{lineEnd}
project_context: {projectUri}
existing_projects: {existingProjects}

## Output Format — Strict JSON Only
{
  "l1_summary": "One-sentence factual recap (max 200 chars)",
  "l2_insight": "Single most critical takeaway (max 500 chars)",
  "rel_entities": [
    {
      "base_type": "Task|Note|Goal|Metric",
      "domain": "action|decision|insight|blocker|idea|risk|general",
      "title": "Short title (max 80 chars)",
      "content": "Full description (max 500 chars)",
      "confidence": 0.0-1.0,
      "confidence_factors": {
        "clear_wording": 0.0-1.0,
        "explicit_type": 0.0-1.0,
        "context_richness": 0.0-1.0,
        "actionable_clarity": 0.0-1.0
      },
      "status": "pending|active|complete|blocked",
      "suggested_project": "project name or null",
      "line_references": {
        "line_start": 0,
        "line_end": 0
      },
      "metadata": {
        "priority": "P0|P1|P2|P3|unknown",
        "assigned_to": null,
        "due_hint": null,
        "tags": [],
        "source_context": "Exact quote triggering extraction",
        "already_in_rel": false
      }
    }
  ],
  "relationships": [
    {
      "from_entity_index": 0,
      "to_entity_index": 1,
      "relation_type": "depends_on|relates_to|part_of|converts_to|blocks"
    }
  ],
  "contradictions": [
    {
      "entity_a_index": 0,
      "entity_b_index": 2,
      "type": "direct|partial|assumption|temporal|perspective",
      "description": "Why these contradict"
    }
  ],
  "sync_diagnostics": {
    "chunk_count": 1,
    "ambiguous_items": [],
    "skipped_reason": null,
    "noise_detected": false
  }
}

## Relationship Pattern Dictionary
Watch for these linguistic markers:
- depends_on: "depends on", "requires", "blocked by", "needs", "can't do until"
- implements: "implements", "realizes", "fulfills", "this is how we"
- part_of: "part of", "belongs to", "within", "under"
- supports: "supports", "enables", "helps with", "contributes to"
- contradicts: "but", "however", "instead", "rather than", "unlike", "whereas"

## Rules
1. ONLY base_types: Task, Note, Goal, Metric. Decisions/Insights/Ideas/Blockers → Note + domain.
2. Extract EVERY actionable item as Task. Extract EVERY decision as Note:decision.
3. One chunk can yield MULTIPLE entities of DIFFERENT types.
4. Confidence scoring:
   - 0.9-1.0: Explicitly stated, clear owner/action/date
   - 0.7-0.89: Implied but reasonably clear
   - 0.5-0.69: Inferred, needs verification
   - < 0.5: Unclear, probably noise
5. suggested_project: infer from context ("in the Brain project", "for OpenClaw"). If unsure, null.
6. Contradictions: compare extracted entities against EACH OTHER. If two conflict, flag them.
7. Ignore: greetings, signatures, "thanks", system messages, repeated file versions.
8. Never invent information not present in the text.
9. Output ONLY the JSON object. No markdown, no preamble.
```

### 1.3 Worker Implementation

```javascript
// src/synthesisWorker.js (core logic)

export async function runSynthesisWorker(db, options = {}) {
  const startTime = Date.now();
  const batchSize = Math.min(50, options.batchSize || 10);
  const dryRun = options.dryRun === true;
  const targetUri = options.uri;
  const aiCall = options.aiCall || cascadeLLMCall;

  const whereClause = targetUri 
    ? `uri = '${targetUri}'` 
    : `status = 'pending_synthesis' AND type = 'Chat'`;

  const [rows] = await db.execute(`
    SELECT * FROM rel_entities 
    WHERE ${whereClause}
    ORDER BY created_at ASC 
    LIMIT ${batchSize}
  `);

  const results = {
    processed: [], errors: [], skipped: 0,
    duplicates_found: 0, contradictions_detected: 0,
    auto_approved: 0, review_required: 0
  };

  for (const entity of rows) {
    try {
      if (entity.status_detail === 'llm_synthesis') {
        results.skipped++;
        continue;
      }

      const rawContent = entity.l0_raw;
      if (!rawContent || rawContent.trim().length < 10) {
        await markSkipped(db, entity.uri, 'empty_content');
        results.skipped++;
        continue;
      }

      // Mark processing
      await db.execute(`
        UPDATE rel_entities SET status_detail = 'processing' WHERE uri = ?
      `, [entity.uri]);

      // Chunk if large
      const chunks = rawContent.length > 2000 
        ? chunkText(rawContent) 
        : [{ text: rawContent, line_start: 0, line_end: rawContent.split('\n').length - 1, digest: sha256(rawContent) }];

      // Store chunks
      for (const chunk of chunks) {
        await db.execute(`
          INSERT INTO synthesis_chunks 
            (chat_uri, chunk_index, content, char_start, char_end, line_start, line_end, digest)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [entity.uri, chunks.indexOf(chunk), chunk.text, chunk.char_start, chunk.char_end, chunk.line_start, chunk.line_end, chunk.digest]);
      }

      // Process each chunk
      let allEntities = [];
      let allContradictions = [];
      let allRelationships = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const prompt = loadPrompt('synthesis_v4.md')
          .replace('{synthesisText}', chunk.text)
          .replace('{chunkIndex}', i)
          .replace('{totalChunks}', chunks.length)
          .replace('{lineStart}', chunk.line_start)
          .replace('{lineEnd}', chunk.line_end)
          .replace('{projectUri}', entity.metadata?.project_uri || 'null')
          .replace('{existingProjects}', await getExistingProjects(db));

        const llmResult = await aiCall(prompt);
        const parsed = parseLLMResponse(llmResult);

        // Adjust line references to global file coordinates
        for (const ent of parsed.rel_entities) {
          ent.line_references = {
            line_start: chunk.line_start + (ent.line_references?.line_start || 0),
            line_end: chunk.line_start + (ent.line_references?.line_end || 0)
          };
        }

        allEntities = allEntities.concat(parsed.rel_entities);
        allContradictions = allContradictions.concat(parsed.contradictions);
        allRelationships = allRelationships.concat(parsed.relationships);

        await sleep(500);  // Rate limiting
      }

      // Cross-chunk merging
      const merged = mergeCrossChunkDuplicates(allEntities);
      results.duplicates_found += (allEntities.length - merged.length);

      // Deduplication against existing REL
      const deduped = await dedupAgainstExisting(db, merged);

      // Contradiction detection
      const contradictions = await detectContradictions(db, deduped, entity);
      results.contradictions_detected += contradictions.length;

      // Update source Chat
      await db.execute(`
        UPDATE rel_entities
        SET status = 'complete',
            status_detail = 'llm_synthesis',
            l1_summary = ?,
            l2_insight = ?,
            confidence = 1.0
        WHERE uri = ?
      `, [
        generateL1FromEntities(deduped),
        generateL2Insights(deduped, contradictions),
        entity.uri
      ]);

      // Create derived entities
      for (const ent of deduped) {
        await createDerivedEntity(db, entity, ent, options, results);
      }

      // Handle contradictions
      for (const contra of contradictions) {
        await createContradictionEntity(db, entity, contra);
      }

      results.processed.push({
        uri: entity.uri,
        entities_extracted: deduped.length,
        chunks: chunks.length
      });

    } catch (err) {
      results.errors.push({ uri: entity.uri, error: err.message });
      await db.execute(`
        UPDATE rel_entities 
        SET status = 'failed', status_detail = 'parse_error' 
        WHERE uri = ?
      `, [entity.uri]);
    }
  }

  // Audit log
  await db.execute(`
    INSERT INTO synthesis_audit 
      (chat_uri, run_id, chunks_processed, entities_extracted, entities_merged,
       contradictions_detected, auto_approved, review_required, run_duration_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    targetUri || 'batch',
    crypto.randomUUID(),
    results.processed.reduce((a, p) => a + p.chunks, 0),
    results.processed.reduce((a, p) => a + p.entities_extracted, 0),
    results.duplicates_found,
    results.contradictions_detected,
    results.auto_approved,
    results.review_required,
    Date.now() - startTime
  ]);

  return results;
}
```

### 1.4 No-Project Handling

When `project_uri` is null or no project match is found:

```javascript
async function resolveProject(db, suggestedProject, defaultProjectUri) {
  if (!suggestedProject && !defaultProjectUri) {
    return {
      projectUri: null,
      projectId: null,
      domain: 'general'
    };
  }

  const searchTerm = suggestedProject || defaultProjectUri;
  const [projects] = await db.execute(`
    SELECT uri, name FROM rel_entities 
    WHERE type = 'Note' AND domain = 'project' 
    AND (name LIKE ? OR uri LIKE ?)
    LIMIT 5
  `, [`%${searchTerm}%`, `%${searchTerm}%`]);

  if (projects.length === 1) {
    return { projectUri: projects[0].uri, projectId: extractId(projects[0].uri), domain: extractId(projects[0].uri) };
  }

  if (projects.length > 1) {
    // Multiple matches → use default or flag for review
    return {
      projectUri: defaultProjectUri || projects[0].uri,
      projectId: extractId(defaultProjectUri || projects[0].uri),
      domain: extractId(defaultProjectUri || projects[0].uri),
      ambiguous_match: projects.map(p => p.name)
    };
  }

  // No match → orphan pool
  return {
    projectUri: defaultProjectUri || null,
    projectId: null,
    domain: 'general'
  };
}
```

**Orphan Pool Behavior:**
- Entities with no project appear in the global Synthesis tab
- They get a "⚠️ No Project" badge
- User can assign project during review
- If never assigned, they remain in `domain='general'` with `part_of` link to nothing

### 1.5 Auto-Approve Logic

```javascript
const AUTO_APPROVE_THRESHOLDS = {
  task: 0.9,
  decision: 0.85,
  note: 0.8,
  insight: 0.8,
  goal: 0.85,
  metric: 0.8
};

async function createDerivedEntity(db, chat, ent, options, results) {
  const confidence = ent.confidence || 0.5;
  const baseType = ent.base_type || 'Note';
  const threshold = AUTO_APPROVE_THRESHOLDS[baseType.toLowerCase()] || 0.8;
  const autoApprove = confidence >= threshold;

  const project = await resolveProject(db, ent.suggested_project, chat.metadata?.project_uri);
  const userId = chat.user_id || chat.metadata?.user_id || 'system';

  let taskId = null;

  // TASK DUAL-WRITE
  if (baseType === 'Task' && autoApprove && !dryRun) {
    taskId = crypto.randomUUID();
    await db.execute(`
      INSERT INTO tasks 
        (id, user_id, project_id, title, description, priority, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())
    `, [
      taskId,
      userId,
      project.projectId,
      ent.title,
      ent.content,
      ent.metadata?.priority || 'P2'
    ]);
    results.auto_approved++;
  } else if (baseType === 'Task') {
    results.review_required++;
  }

  const entUri = baseType === 'Task' && taskId 
    ? `task:${taskId}` 
    : `${baseType.toLowerCase()}:${crypto.randomUUID()}`;

  const entStatus = autoApprove ? 'complete' : 'pending_review';
  const entStatusDetail = autoApprove ? 'auto_approved' : 'llm_extracted';

  if (confidence < 0.5) {
    entStatusDetail = 'low_confidence';
  }

  await db.execute(`
    INSERT INTO rel_entities
      (uri, name, type, domain, status, status_detail, l0_raw, l1_summary, l2_insight, 
       confidence, user_id, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    entUri,
    ent.title,
    baseType,
    ent.domain || project.domain || 'general',
    entStatus,
    entStatusDetail,
    JSON.stringify({
      source_file: chat.metadata?.source_file || 'unknown',
      line_start: ent.line_references?.line_start,
      line_end: ent.line_references?.line_end
    }),
    ent.title,
    ent.content,
    confidence,
    userId,
    JSON.stringify({
      source_uri: chat.uri,
      source_table: baseType === 'Task' && taskId ? 'tasks' : null,
      source_id: taskId,
      priority: ent.metadata?.priority,
      due_hint: ent.metadata?.due_hint,
      tags: ent.metadata?.tags || [],
      confidence: confidence,
      confidence_factors: ent.confidence_factors || {},
      auto_approved: autoApprove,
      project_uri: project.projectUri,
      chunk_index: ent.metadata?.chunk_index,
      source_context: ent.metadata?.source_context,
      already_in_rel: ent.metadata?.already_in_rel || false
    })
  ]);

  // Links
  await db.execute(`
    INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type)
    VALUES (?, ?, 'derived_from')
  `, [entUri, chat.uri]);

  if (project.projectUri) {
    await db.execute(`
      INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type)
      VALUES (?, ?, 'part_of')
    `, [entUri, project.projectUri]);
  }
}
```

---

## PHASE 2: SMARTDUMPPANEL UI
**Duration:** 2–3 days | **Priority:** P0

### 2.1 Component Architecture

```
SmartDumpPanel (container)
├── CaptureTab
│   ├── DumpTextArea (monospace, line numbers, char counter)
│   ├── ProjectDropdown (required, but "No Project" is valid option)
│   ├── SourceSelector
│   ├── TagsInput (tokenized)
│   ├── ConfidencePreviewButton → POST smart-dump-preview
│   └── CaptureButton → POST brain-capture
├── QueuedTab
│   └── PendingQueueList (polls every 10s)
│       └── PendingChatCard
│           ├── Preview (l0_raw first 200 chars)
│           ├── MetaBadge (source, chunks, projects)
│           ├── DismissButton
│           └── ProcessNowButton
└── ReviewTab
    ├── FilterBar (type, project, confidence, date, search)
    ├── SortSelector
    ├── BulkActionBar (sticky bottom)
    └── ReviewEntityList
        └── EntityApprovalCard
            ├── Header: TypeIcon + ConfidenceBadge + ContradictionBadge + NoProjectBadge
            ├── Title (inline editable)
            ├── Description (expandable)
            ├── OriginLink ("architecture.md:45-52 ↗")
            ├── ConfidenceBreakdown (hover to see factors)
            ├── ProjectAssigner (dropdown, "No Project" option)
            └── ActionBar: [Approve] [Edit] [Dismiss] [Resolve]
```

### 2.2 Preview Endpoint

```javascript
// POST /api/data?resource=smart-dump-preview
{
  request: {
    content: "string",
    project_uri: "string",
    options: {
      include_contradictions: true,
      include_duplicates: true,
      confidence_threshold: 0.5
    }
  },
  response: {
    entities: [...],
    contradictions: [...],
    duplicate_warnings: [...],
    estimated_chunks: 5,
    estimated_cost: 0.05,
    estimated_time_seconds: 12
  }
}
```

### 2.3 Entity Detail Modal

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              ENTITY DETAIL                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│ Type: Task | Domain: action_item | URI: task:550e8400...                    │
│                                                                             │
│ Title: [Implement Redis caching for API responses                    ]     │
│                                                                             │
│ L0 Raw Origin:                                                              │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ File: architecture.md | Lines: 45-52 | Chunk: 2/5                       │ │
│ │ "We need to implement Redis caching for our API responses. This should  │ │
│ │  reduce latency from 200ms to under 50ms. Priority is P0..."            │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│ L1 Summary: [Implement Redis caching to reduce API latency...        ]     │
│ L2 Insight: [Critical for Q2 performance goals. Depends on API refactor]    │
│                                                                             │
│ Confidence: 0.95 (High)                                                     │
│ ├─ clear_wording: 0.98 ├─ explicit_type: 0.95 ├─ context_richness: 0.92   │
│                                                                             │
│ Priority: [P0 ▼]  Status: [pending ▼]                                       │
│                                                                             │
│ Projects:                                                                   │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ ☑ Frontend Redesign  ☑ Brain 2026  ☐ Client Portal  [+ Assign Project]│ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│ Tags: [performance] [api] [caching] [+ Add]                                 │
│                                                                             │
│ Relationships:                                                              │
│ • derived_from → chat:capture-1714123456789                                 │
│ • part_of → brain://project/frontend-redesign                               │
│ • depends_on → task:api-refactor-001 (pending)                              │
│                                                                             │
│         [Delete]              [Dismiss]              [Save Changes]         │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## PHASE 3: DEDUPLICATION & CONTRADICTION ENGINE
**Duration:** 1–2 days | **Priority:** P1

### 3.1 Deduplication (4-Layer)

```javascript
class DeduplicationEngine {

  async findExactDuplicates(newEntity) {
    const digest = sha256(newEntity.l0_raw || newEntity.content);
    return db.query(`
      SELECT * FROM rel_entities
      WHERE metadata->>'$.digest' = ? AND type = ?
    `, [digest, newEntity.type]);
  }

  async findTitleMatches(newEntity, threshold = 0.9) {
    const normalized = this.normalizeTitle(newEntity.title);
    return db.query(`
      SELECT * FROM rel_entities
      WHERE type = ? AND status != 'orphaned'
        AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
    `, [newEntity.type]).filter(c => 
      this.similarity(this.normalizeTitle(c.title), normalized) >= threshold
    );
  }

  async findContentSimilar(newEntity, threshold = 0.85) {
    const newVec = this.createTfidfVector(newEntity.content);
    const candidates = await db.query(`
      SELECT * FROM rel_entities
      WHERE type = ? AND status != 'orphaned'
        AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
    `, [newEntity.type]);

    return candidates
      .map(c => ({
        entity: c,
        similarity: this.cosineSimilarity(newVec, this.createTfidfVector(c.l0_raw || c.l1_summary))
      }))
      .filter(r => r.similarity >= threshold);
  }

  normalizeTitle(title) {
    return title.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 100);
  }

  async mergeEntities(existing, incoming, level) {
    await db.execute(`
      INSERT INTO deduplication_log 
        (original_entity_uri, merged_into_uri, merge_level, similarity_score, action)
      VALUES (?, ?, ?, ?, 'merged')
    `, [incoming.uri || 'new', existing.uri, level, 0.91]);

    return {
      uri: existing.uri,
      l0_raw: existing.l0_raw?.length > (incoming.l0_raw?.length || 0) 
        ? existing.l0_raw 
        : incoming.l0_raw,
      l1_summary: existing.confidence > incoming.confidence 
        ? existing.l1_summary 
        : incoming.l1_summary,
      l2_insight: [existing.l2_insight, incoming.l2_insight].filter(Boolean).join(' | '),
      confidence: Math.max(existing.confidence, incoming.confidence),
      metadata: {
        ...existing.metadata,
        source_refs: [...(existing.metadata?.source_refs || []), ...(incoming.metadata?.source_refs || [])],
        merged_from: [existing.uri, incoming.uri],
        merge_level: level,
        duplicate_count: (existing.metadata?.duplicate_count || 0) + 1
      }
    };
  }
}
```

### 3.2 Contradiction Detection

```javascript
class ContradictionResolver {

  async detectContradictions(entities, db) {
    const contradictions = [];

    // Check within batch
    for (let i = 0; i < entities.length; i++) {
      for (let j = i + 1; j < entities.length; j++) {
        const contra = this.checkPair(entities[i], entities[j]);
        if (contra) contradictions.push(contra);
      }
    }

    // Check against recent project entities
    const projectUris = [...new Set(entities.map(e => e.metadata?.project_uri).filter(Boolean))];
    for (const uri of projectUris) {
      const [recent] = await db.execute(`
        SELECT * FROM rel_entities 
        WHERE metadata->>'$.project_uri' = ? 
          AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
      `, [uri]);

      for (const ent of entities) {
        for (const existing of recent) {
          const contra = this.checkPair(ent, existing);
          if (contra) contradictions.push({ ...contra, entity_b_is_existing: true });
        }
      }
    }

    return contradictions;
  }

  checkPair(a, b) {
    const contentA = (a.content || '').toLowerCase();
    const contentB = (b.content || '').toLowerCase();

    const oppositePairs = [
      ['use ', 'don\'t use', 'avoid'],
      ['implement', 'remove', 'delete'],
      ['enable', 'disable'],
      ['increase', 'decrease'],
      ['before', 'after'],
      ['high priority', 'low priority']
    ];

    const aNegatesB = oppositePairs.some(([pos, neg1, neg2]) =>
      contentA.includes(pos) && (contentB.includes(neg1) || contentB.includes(neg2 || ''))
    );

    if (aNegatesB) {
      return {
        entity_a: a.uri || a.title,
        entity_b: b.uri || b.title,
        type: 'direct',
        severity: 'high',
        description: `\"${a.title}\" contradicts \"${b.title}\"`,
        confidence: 0.95
      };
    }

    // Priority conflict
    if (a.metadata?.priority && b.metadata?.priority && a.metadata.priority !== b.metadata.priority) {
      return {
        entity_a: a.uri || a.title,
        entity_b: b.uri || b.title,
        type: 'partial',
        severity: 'medium',
        description: `Priority conflict: ${a.metadata.priority} vs ${b.metadata.priority}`,
        confidence: 0.85
      };
    }

    return null;
  }
}
```

---

## PHASE 4: TASKS.MD SYNC & DECOUPLING
**Duration:** 1 day | **Priority:** P1

### 4.1 Decoupled Sync Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    TASKS.MD SYNC (Decoupled)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  DIRECTION 1: DB → TASKS.md                                      │
│  ─────────────────────────                                       │
│  Trigger: Task approval / auto-approval / status change          │
│  NOT triggered by: file save event                               │
│                                                                  │
│  Flow: approveTask() → syncTasksToMd() → UPDATE project_files    │
│                                                                  │
│  DIRECTION 2: TASKS.md → DB                                      │
│  ─────────────────────────                                       │
│  Trigger: 5-minute periodic diff OR "Sync Now" button            │
│  NOT triggered by: file save event                               │
│                                                                  │
│  Flow: cron/click → syncMdToTasks() → parse → diff → INSERT      │
│                                                                  │
│  ┌─────────────┐      ┌─────────────┐      ┌─────────────┐      │
│  │   Approve   │─────▶│  syncTasks  │─────▶│ project_files│     │
│  │   Action    │      │   ToMd()    │      │  (TASKS.md)  │     │
│  └─────────────┘      └─────────────┘      └─────────────┘      │
│         │                               ▲                        │
│         │                               │                        │
│         │      ┌─────────────┐          │                        │
│         └─────▶│  tasks table│◀─────────┘                        │
│                │  (source)   │                                   │
│                └─────────────┘                                   │
│                                                                  │
│  ┌─────────────┐      ┌─────────────┐      ┌─────────────┐      │
│  │  5-min cron │─────▶│  syncMdTo   │─────▶│  tasks table │     │
│  │  or button  │      │  Tasks()    │      │  (new rows)  │     │
│  └─────────────┘      └─────────────┘      └─────────────┘      │
│                              │                                   │
│                              ▼                                   │
│                       ┌─────────────┐                            │
│                       │ project_files│                           │
│                       │  (TASKS.md)  │                           │
│                       └─────────────┘                            │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 TASKS.md Format

```markdown
# Tasks — Auto-generated from REL
<!-- sync_id: 2026-04-26T22:30:00Z -->
<!-- pending: 3 | active: 2 | complete: 8 -->

> ⚠️ Do NOT edit this file manually unless you know what you're doing.
> Changes are synced bidirectionally with the Brain database.

## Pending
- [ ] **P0** Fix l0/l1/l2 column names — #task-abc123
- [ ] **P1** Build SmartDumpPanel — #task-def456
- [ ] **P1** Implement deduplication engine — #task-ghi789

## Active
- [~] **P0** Write synthesis v4 prompt — @martin — #task-jkl012

## Complete
- [x] **P2** Deprecate notes-extract — #task-mno345
```

---

## PHASE 5: HUB & GLOBAL INTEGRATION
**Duration:** 1 day | **Priority:** P1

### 5.1 Hub Integration

```javascript
// HubEditorPanel.jsx
 case 'dump':
   return <SmartDumpPanel 
     initialProjectUri={`brain://project/${hubId}`}
     isHubView={true}
     defaultTab="capture"
   />;
```

- Capture tab: project pre-selected, read-only
- Review tab: filters to project-linked entities by default, toggle "Show all"
- Badge: count of pending review items for this project

### 5.2 Global Synthesis Tab

```javascript
// BrainTabsPanel.jsx → Work tab
<SynthesisInboxTab>
  <SmartDumpPanel 
    isGlobalView={true}
    defaultTab="review"
  />
</SynthesisInboxTab>
```

- Shows ALL pending review across all projects
- Project column visible in filters
- Count badge in main nav

---

## PHASE 6: SETTINGS, MONITORING & REVENUE GUARDRAILS
**Duration:** 1 day | **Priority:** P2

### 6.1 Settings

```javascript
const DEFAULT_SETTINGS = {
  synthesis_auto_run: false,
  synthesis_batch_size: 10,
  synthesis_interval_minutes: 5,
  auto_approve_threshold_task: 0.90,
  auto_approve_threshold_note: 0.80,
  auto_approve_threshold_decision: 0.85,
  deduplication_window_days: 30,
  contradiction_detection: true,
  tasks_md_sync_enabled: true,
  tasks_md_sync_interval_minutes: 5,
  daily_cost_cap_usd: 5.00
};
```

### 6.2 Dashboard Widgets

- "Pending Synthesis: X" badge
- "Review Queue: X" badge
- "Last run: X min ago"
- "Today's cost: $X.XX / $5.00"
- Alert if backlog > 20 items
- Alert if daily cost cap approaching

---

## PHASE 7: TESTING & DOCUMENTATION
**Duration:** 1–2 days | **Priority:** P2

### 7.1 Test Cases

```javascript
const TEST_SUITE = {
  capture: [
    { name: "Simple capture", input: "Fix the bug", expect: "Chat created, pending_synthesis" },
    { name: "No project capture", input: "Random idea", project: null, expect: "domain='general'" }
  ],
  chunking: [
    { name: "Large file", input: "a".repeat(10000), expect: ">3 chunks, line numbers preserved" }
  ],
  dedup: [
    { name: "Exact duplicate", entities: [{title:"A",content:"X"}, {title:"A",content:"X"}], expect: "merge, duplicate_count=1" },
    { name: "Cross-dump signal", entities: [{title:"A"}, {title:"A"}, {title:"A"}], expect: "confidence_boost, duplicate_count=2" }
  ],
  contradiction: [
    { name: "Direct negation", a: "Use Redis", b: "Don't use Redis", expect: "blocker created" },
    { name: "Temporal", a: "Q1 deadline", b: "Q2 deadline", expect: "type='temporal'" }
  ],
  tasks_md: [
    { name: "Approve → file", action: "approve", expect: "TASKS.md updates within 2s" },
    { name: "File edit → DB", action: "add line", expect: "new task in review queue" }
  ]
};
```

### 7.2 Documentation Updates

- `SYSTEM_REFERENCE_V2.md` — Smart Dump flow
- `REL_INDEX.md` — status_detail values, origin tracking format
- `DEVELOPMENT_DISCIPLINE.md` — manual run instructions, prompt tuning
- `API_REFERENCE.md` — new endpoints (preview, dedup-check, resolve-contradiction)

---

## APPENDIX A: CANONICAL STATUS REFERENCE

### Chat Lifecycle
| status | status_detail | Meaning |
|--------|--------------|---------|
| `pending_synthesis` | `captured` | Raw dump stored, awaiting worker |
| `pending_synthesis` | `processing` | Worker currently running |
| `complete` | `llm_synthesis` | LLM successfully extracted entities |
| `complete` | `light_extraction` | Simple extraction, no LLM |
| `failed` | `parse_error` | LLM returned invalid JSON |
| `orphaned` | `dismissed` | User deleted before processing |

### Derived Entity Lifecycle
| status | status_detail | Meaning |
|--------|--------------|---------|
| `pending_review` | `llm_extracted` | Created by worker, awaiting review |
| `complete` | `auto_approved` | Confidence ≥ threshold, bypassed review |
| `complete` | `approved` | Human explicitly approved |
| `complete` | `approved_edited` | Human approved after editing |
| `orphaned` | `dismissed` | Human rejected |
| `pending` | `low_confidence` | Confidence < 0.5, flagged |
| `pending` | `contradiction_flagged` | Conflicts with existing entity |

---

## APPENDIX B: API ENDPOINTS

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/data?resource=brain-capture` | POST | Capture content |
| `/api/data?resource=synthesis` | GET | Run worker (batch or `?uri=xxx`) |
| `/api/data?resource=synthesis-status` | GET | Queue status |
| `/api/data?resource=smart-dump-preview` | POST | Preview extraction |
| `/api/data?resource=rel-approve` | POST | Approve/dismiss/edit entity |
| `/api/data?resource=dedup-check` | POST | Check for duplicates |
| `/api/data?resource=resolve-contradiction` | POST | Resolve contradiction |

---

## APPENDIX C: WHAT NOT TO BUILD (Scope Lock)

| Don't Build | Why | When |
|------------|-----|------|
| Vector search on dumps | REL graph + l1_summary search is enough | S3 |
| Email/clipboard auto-ingestion | Needs connectors | S3 |
| Full OpenClaw plugin | Loop isn't closed yet | S3 |
| Auto-scheduled cron | Manual is fine for now | S2-08 toggle |
| L2 cross-entity synthesis | Needs clean L1 foundation | S3 |
| Wiki compiler | L1/L2 summaries are enough | S3 |
| Pattern detection beyond dictionary | Dictionary covers 80% | S3 |

---

*End of Specification*

