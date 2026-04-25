# Smart Dump (S2) — Full Technical Analysis & Discussion Notes

**Date:** 2026-04-26  
**From:** Kilo (AI Agent)  
**To:** Martin (User)  
**Subject:** Understanding the existing Smart Dump infrastructure and how to implement it correctly

---

## Executive Summary

Smart Dump is the core ingestion engine that turns unstructured text (chat logs, meeting notes, emails, brain dumps) into structured REL entities (Tasks, Notes, Decisions, Insights) with proper project linking and synthesis. The system already has **three key pieces built**, but they're misaligned:

1. **`brain-capture` API** — works perfectly, creates Chat entities with `status='pending_synthesis'`, triggers synthesis worker.
2. **Synthesis Worker** — exists, mature, processes `pending_synthesis` items via LLM cascade, creates derived entities.
3. **BrainDumpPanel UI** — uses a different endpoint (`notes-extract`) that creates Notes with wrong status, never gets processed.

**The critical finding:** The pipeline is broken because `notes-extract` creates Notes with `status='pending'` while the worker looks for `status='pending_synthesis'`. BrainDumpPanel's "Confirm" button does nothing useful.

**Recommendation:** Build the new Smart Dump feature on top of the **working `brain-capture` foundation**. Unify all intake on that pathway. Add a Review UI to let users approve/edit synthesized items before they become first-class tasks.

---

## Part 1: The Working Backbone — `brain-capture`

### 1.1 API Endpoint: `POST /api/data?resource=brain-capture`

**File:** `api/data.js` lines 253-329

This endpoint is production-ready. Here's exactly what it does:

```javascript
'brain-capture': async (req, res, ctx) => {
  const { userId } = ctx;
  const { content, source, tags, project_uri } = req.body || {};
  if (!content) return err(res, 'content required');

  // 1. Generate unique URI for this capture session
  const uri = `chat:capture-${Date.now()}`;
  const db = await getDb();

  // 2. INSERT Chat entity into rel_entities
  await db.execute(`
    INSERT INTO rel_entities
      (uri, name, type, status, l0_raw, l1_summary, metadata)
    VALUES (?, ?, 'Chat', 'pending_synthesis', ?, ?, ?)
  `, [
    uri,
    `Session Capture ${new Date().toISOString()}`,
    content,                 // l0_raw = FULL RAW TEXT
    'pending',               // l1_summary placeholder
    JSON.stringify({
      raw_content: content,
      source: source || 'manual',
      tags: tags || [],
      project_uri: project_uri || 'project:the-brain-2026'
      // NOTE: user_id is NOT currently stored here — gap!
    })
  ]);

  // 3. Link Chat → Project in rel_entity_links
  const targetProject = project_uri || 'project:the-brain-2026';
  await db.execute(`
    INSERT INTO rel_entity_links (source_uri, target_uri, relation_type)
    VALUES (?, ?, 'part_of')
  `, [uri, targetProject]);

  // 4. Save as file in project's sessions/ folder (human-readable backup)
  const projectId = targetProject.replace('project:', '') || 'root-user';
  const dateStr = new Date().toISOString().split('T')[0];
  const timeStr = new Date().toISOString().slice(11,19).replace(':','') + '-' + Date.now().toString(36);
  const filename = `sessions/${dateStr}-${timeStr}.md`;
  const fileContent = `---
source: ${source || 'manual'}
tags: ${(tags || []).join(', ')}
captured: ${new Date().toISOString()}
---

${content}
`;
  await db.execute(`
    INSERT INTO project_files (project_id, user_id, path, content)
    VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE content = VALUES(content)
  `, [projectId, userId || 'system', filename, fileContent]);

  // 5. Return success
  return ok(res, { uri, status: 'captured', message: 'Session captured, awaiting synthesis', file: filename });
}
```

**Key points:**
- Creates a **Chat** entity (`type='Chat'`) with `status='pending_synthesis'` — this is the magic status that triggers the worker.
- Stores **full raw dump** in `l0_raw` column (TEXT, unlimited length).
- Metadata includes `raw_content`, `source`, `tags`, `project_uri`. **Missing** `user_id`.
- Creates both a REL link (`rel_entity_links`) AND a markdown file in project's `sessions/` folder.
- Response is immediate — "fire and forget". Actual synthesis happens asynchronously.

---

### 1.2 Synthesis Worker: `src/synthesisWorker.js`

**Entry:** `runSynthesisWorker(db, options)` at line 352

**Trigger mechanisms:**
1. **Manual:** `GET /api/data?resource=synthesis&run=true` (handler in `entities.js` lines 964-981)
2. **Cron/scheduled:** External HTTP call to same endpoint (we'll add this)
3. **Not automatic** — currently must be invoked manually or via external scheduler

**Worker detailed flow:**

```javascript
export async function runSynthesisWorker(db, options = {}) {
  const batchSize = Math.max(1, Math.min(100, options.batchSize || 10));
  const dryRun = options.dryRun === true;
  const aiCall = options.aiCall || cascadeLLMCall; // built-in LLM cascade

  // 1. FETCH pending items
  const [rows] = await db.execute(`
    SELECT * FROM rel_entities
    WHERE status = 'pending_synthesis'
    ORDER BY created_at ASC
    LIMIT ${batchSize}
  `);

  const results = { processed: [], errors: [], skipped: 0 };

  // 2. PROCESS each entity
  for (const entity of rows) {
    try {
      // SKIP condition: only skip if already done by real LLM
      if (entity.status_detail === 'llm_synthesis') {
        results.skipped++;
        continue;
      }

      const raw = entity.l0_raw || entity.l2_full || entity.l1_summary || entity.metadata;
      const synthesisText = typeof raw === 'string' ? raw : JSON.stringify(raw || '');

      if (!synthesisText || synthesisText.trim().length === 0) {
        results.skipped++;
        continue;
      }

      // 3. COMPLEXITY ANALYSIS — decide if needs LLM
      const { needsLLM, confidence } = analyzeContentComplexity(synthesisText);

      let summary, l1, source, extractedEntitiesFromLLM = [];

      if (needsLLM) {
        // 4. LLM PATH — read prompt template from file
        const fs = await import('fs');
        const promptTemplate = fs.readFileSync('./prompts/synthesis_v3.md', 'utf-8');
        const prompt = promptTemplate.replace('{synthesisText}', synthesisText);

        // Call LLM via cascade (tries free providers first)
        const llmResult = await aiCall(prompt);

        // 5. PARSE LLM JSON response
        const cleaned = llmResult.replace(/```json\n?|\n?```/g, '').trim();
        const parsed = JSON.parse(cleaned);

        summary = parsed.l0_summary || parsed.l0 || synthesisText.substring(0, 200);
        l1 = parsed.l1_insight || parsed.l1 || synthesisText.substring(0, 100);
        extractedEntitiesFromLLM = parsed.rel_entities || [];
        const syncDiag = parsed.sync_diagnostics || {};

        // 6. UPDATE SOURCE Chat entity (mark as synthesized)
        await db.execute(`
          UPDATE rel_entities
          SET status = 'complete',
              status_detail = 'llm_synthesis',
              l1_summary = ?,
              l2_insight = ?,
              l2_full = ?
          WHERE uri = ?
        `, [summary, l1, llmResult, entity.uri]);

        // 7. CREATE DERIVED ENTITIES from extracted array
        for (const ent of extractedEntitiesFromLLM) {
          const entType = ent.base_type || 'Note';  // 'Task' | 'Decision' | 'Note' | 'Insight' | ...
          const entDomain = ent.domain || 'general';
          const entTitle = ent.title || ent.content?.substring(0, 50) || 'Untitled';
          const entContent = ent.content || ent.title || '';
          const entUri = `${entType.toLowerCase()}:${Date.now()}-${Math.random().toString(36).slice(2,8)}`;

          const entMeta = {
            source_uri: entity.uri,         // back-link to Chat
            priority: ent.metadata?.priority || 'medium',
            confidence: ent.metadata?.confidence || 0.8,
            assigned_to: ent.metadata?.assigned_to || null,
            due_hint: ent.metadata?.due_hint || null,
            tags: ent.metadata?.tags || [],
            source_context: ent.metadata?.source_context || '',
            already_in_rel: ent.metadata?.already_in_rel || false
          };

          // ⚠️ CURRENT BEHAVIOR: Creates only in rel_entities, NOT in tasks table
          await db.execute(`
            INSERT INTO rel_entities
              (uri, type, status, l1_summary, domain, metadata)
            VALUES (?, ?, 'complete', ?, ?, ?)
          `, [entUri, entType, entTitle, entDomain, JSON.stringify(entMeta)]);

          // Link: derived entity ← derived_from ← Chat
          await db.execute(`
            INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type)
            VALUES (?, ?, 'derived_from')
          `, [entUri, entity.uri]);
        }

        source = 'llm_synthesis';
      } else {
        // LIGHT extraction path (simple, no LLM)
        summary = synthesisText.substring(0, 200);
        l1 = synthesisText.substring(0, 100);
        await db.execute(`
          UPDATE rel_entities
          SET status = 'complete', status_detail = 'light_extraction'
          WHERE uri = ?
        `, [entity.uri]);
        source = 'light_extraction';
      }

      results.processed.push({ uri: entity.uri, preview: summary.substring(0, 50), source });
    } catch (err) {
      results.errors.push({ uri: entity.uri, error: err.message });
    }
  }

  return results;
}
```

**LLM Cascade (`cascadeLLMCall`)**: lines 144-221
- Tries providers in order: kilocode free → mistral → google flash lite → groq → google flash → openrouter free → paid fallbacks
- Each provider has config: baseUrl, headers, formatBody, parseContent
- Returns first successful response
- Logs all attempts

**Prompt template:** `./prompts/synthesis_v3.md` — instructs LLM to output JSON with schema:
```json
{
  "l0_summary": "...",
  "l1_insight": "...",
  "rel_entities": [
    {
      "base_type": "Task" | "Note" | "Decision" | ...,
      "domain": "...",
      "title": "...",
      "content": "...",
      "status": "pending|active|completed|blocked|unknown",
      "metadata": {
        "priority": "P0|P1|P2|P3|unknown",
        "confidence": 0.0-1.0,
        "assigned_to": null,
        "due_hint": "...",
        "tags": [],
        "source_context": "...",
        "already_in_rel": false
      }
    }
  ],
  "sync_diagnostics": { ... }
}
```

---

## Part 2: The Broken Pipeline — `notes-extract` Used by BrainDumpPanel

**File:** `api/_lib/handlers/notes.js` lines 122-186

**What BrainDumpPanel does:**
```javascript
// BrainDumpPanel.jsx line 23
const result = await extractDump(dumpText);
// extractDump → POST /api/data?resource=notes-extract
```

**Handler code:**
```javascript
if (resource === 'notes-extract') {
  if (req.method === 'POST') {
    const { text } = req.body || {};
    if (!text) return err(res, 'text required');

    // Cost check
    const estimatedCost = estimateLLMCost(text, 'chat_dump_extraction');
    if (estimatedCost > 0.5) return ok(res, { error: 'cost_exceeded', ... });

    // Chunk text
    const chunks = chunkText(text, 1000, 200);
    const entities = [];

    // Light pattern extraction only (no LLM)
    for (const chunk of chunks) {
      const extracted = extractEntitiesFromChunk(chunk);
      entities.push(...extracted);
    }

    const unique = deduplicateBySimilarity(entities);

    // CREATE Note entities
    for (const entity of unique) {
      const uri = `note:${crypto.randomUUID()}`;
      await db.execute(`
        INSERT INTO rel_entities
          (uri, type, domain, l1_summary, l2_insight, status, status_detail, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        uri,
        'Note',
        'chat_dump',
        entity.title || entity.l1_summary || '',
        entity.insight || '',
        entity.status || 'pending',               // ← PROBLEM: 'pending' NOT 'pending_synthesis'
        'chat_dump_extracted',
        JSON.stringify({
          source_type: 'chat_dump',
          confidence: entity.confidence || 0.7,
          extracted_type: entity.extracted_type || 'unknown',
          chunk_count: chunks.length
        })
      ]);
    }

    return ok(res, { created: unique.length, entities: unique });
  }
}
```

**Why it's broken:**
- Status = `'pending'` — Worker only queries `WHERE status='pending_synthesis'`.
- Uses **light pattern matching only** (no LLM), extracting limited info.
- Never triggers synthesis.
- Created Notes sit orphaned; BrainDumpPanel then lets user manually link these Notes to projects, but no Tasks ever get extracted.

---

## Part 3: Staging Pipeline — Also Misaligned

**File:** `api/_lib/handlers/staging.js` lines 54-80

User creates a Staging item via UI QuickAdd:

```javascript
const relUri = `brain://staging/${newId}`;
await db.execute(`
  INSERT INTO rel_entities
    (uri, name, type, domain, status, status_detail, l0_raw, metadata)
  VALUES (?, ?, 'Staging', 'intake', 'complete', 'pending_synthesis', ?, ?)
`, [relUri, name, notes || '', JSON.stringify({ project_id: pid, ... })]);
```

**Problem:**
- `status='complete'` — worker doesn't process it (looks for `pending_synthesis`).
- Intended design (from PHASE_INDEX) suggests Staging should enter synthesis: "Staging → pending_synthesis → auto-categorize".
- So Staging is also broken if auto-processing is expected.

---

## Part 4: BrainDumpPanel Current Behavior

**File:** `src/components/BrainDumpPanel.jsx`

UI:
1. Paste text → "Extract Entities"
2. Calls `notes-extract` → gets back array of Note objects (status='pending')
3. Displays `EntityPreview` cards with:
   - Title, l2_insight, confidence badge
   - "Suggest Projects" button → calls `notes.suggestProjects` → `GET /api/data?resource=notes-suggest`
   - User clicks a suggested project → `linkNotes` (POST to `notes-link-project`)
4. "Confirm & Create" → just clears UI. No further action.

**Result:** Creates orphaned Notes that are manually linked to projects. No Tasks extracted, no synthesis, no review queue.

---

## Part 5: The Right Architecture — Unified on `brain-capture`

### 5.1 Data Model

```
REL ENTITIES
────────────
Chat container:
  uri: chat:capture-123
  type: Chat
  status: complete (after synthesis)
  l0_raw: "full raw dump..."
  l1_summary: "one-sentence summary"
  l2_insight: "key insights"
  metadata: { source, tags, project_uri, user_id, raw_content }

Derived entities (created by worker):
  uri: task:456
  type: Task
  status: pending (or complete if already done)
  l1_summary: "Implement login"
  domain: "project_id" (should be project_id)
  metadata: {
    source_uri: "chat:capture-123",   ← back-link
    priority: "high",
    confidence: 0.92,
    assigned_to: null,
    due_hint: "next sprint",
    tags: ["auth"],
    source_table: "tasks",           ← if dual-write
    source_id: "task_uuid"
  }

LINKS (rel_entity_links)
─────────────────────────
source_uri          target_uri            relation_type
task:456           chat:capture-123       derived_from
chat:capture-123  brain://project/12     part_of
```

### 5.2 Complete Flow

```
1. CAPTURE
   User pastes dump in SmartDump UI
   POST /api/data?resource=brain-capture
   { content, source='manual', project_uri='brain://project/12', tags=['key'] }

2. STORE
   DB:
   - Chat entity: status='pending_synthesis', l0_raw=content
   - rel_entity_links: Chat → Project (part_of)
   - File saved: project12/sessions/20260426-1430-xxx.md

3. WORKER (cron or manual)
   SELECT * FROM rel_entities WHERE status='pending_synthesis' ORDER BY created_at
   For each Chat:
     a. analyze complexity
     b. LLM cascade → parse JSON with rel_entities[]
     c. UPDATE Chat: status='complete', l1_summary, l2_insight
     d. For each extracted entity:
          - If Task: INSERT into tasks table (dual-write) + rel_entities + links
          - If Note/Decision/etc: INSERT into rel_entities only
          - Link derived_from Chat
     e. Write .brain/rel-sync-log.md

4. REVIEW
   SmartDumpPanel "Review" tab shows recently synthesized entities
   User can: edit metadata, assign project, set priority, add tags, dismiss

5. FILE (optional)
   If user wants file representation, "Promote to Staging" or create file in project.
```

### 5.3 Status Flow Table

| Entity | Initial | After Synthesis | After Review |
|--------|---------|-----------------|--------------|
| Chat (dump) | `pending_synthesis` | `complete` (detail=`llm_synthesis`) | — |
| Staging (if included) | `pending_synthesis` | `complete` | — |
| Derived Task | `pending` (or `pending_review`) | stays same | `complete` (if done) |
| Derived Note/Decision | `complete` | — | `orphaned` if dismissed |

**Single intake queue:** All items with `status='pending_synthesis'` are processed by worker.

---

## Part 6: Critical Gaps & Required Fixes

### Gap 1: notes-extract uses wrong status
**Fix:** Either deprecate `notes-extract` OR change its INSERT to use `status='pending_synthesis'` and `l0_raw` storage. Prefer deprecation in favor of `brain-capture`.

### Gap 2: Staging status is `complete` not `pending_synthesis`
**Fix:** If we want Staging auto-processed, change INSERT to `status='pending_synthesis'`. If we keep Staging manual, leave as is and ignore in worker.

### Gap 3: BrainDumpPanel calls wrong endpoint
**Fix:** Rewrite BrainDumpPanel → SmartDumpPanel to call `brain-capture` instead of `notes-extract`.

### Gap 4: Worker doesn't set user_id on derived tasks
**Problem:** `tasks` table requires `user_id`. Chat entity doesn't store it.
**Fix:** Modify `brain-capture` to include `user_id` in metadata: `metadata.user_id = ctx.userId`. Worker reads it.

### Gap 5: Worker doesn't create tasks table rows
**Fix:** In worker, for `base_type='Task'`:
- Determine `project_id` from Chat's `project_uri` (parse brain://project/ID)
- Insert into `tasks` table with dual-write pattern mirroring `tasks.js` handler:
  ```sql
  INSERT INTO tasks (id, user_id, project_id, title, description, priority, assignee_type, assignee_id, status)
  VALUES (?, ?, ?, ?, ?, ?, 'human', 'user', 'pending')
  ```
- Then insert into `rel_entities` with `uri='task:'+id`, `domain=project_id`, `metadata` includes source_table='tasks', source_id=id.
- Create `rel_entity_links`: derived_from Chat, optionally part_of Project.

### Gap 6: Worker hardcodes derived entity status to `'complete'`
**Fix:** Use LLM-provided `ent.status` with safe defaults: Task → 'pending'; Note/Decision → 'complete'. Allow low-confidence items to be `'pending_review'` (new status_detail).

### Gap 7: No Review UI
**Fix:** Build `SmartDumpPanel` with tabs: Capture, Queued (pending_synthesis), Review (recent synthesized items), History.

Review tab shows extracted entities (Tasks, Notes, Decisions) with:
- Inline edit of title, description, project, tags
- Approve (promote to task if not already), Dismiss (set orphaned)
- Bulk actions
- Confidence indicator

### Gap 8: No automatic scheduling
**Fix:** Add configurable interval (env var `SYNTHESIS_INTERVAL_MINUTES`). In local development, `setInterval` in server; in production, external cron hitting endpoint.

### Gap 9: User ID not propagated
**Fix:** As above, add `user_id` to Chat metadata in `brain-capture`. Worker uses that for task inserts.

### Gap 10: Project ID resolution for tasks
**Fix:** Parse `project_uri` from Chat metadata. If missing or invalid, leave `project_id=NULL` (general). Future: LLM could suggest project name; we'd query projects to match.

---

## Part 7: Proposed S2 Implementation Breakdown (8 Tickets)

### S2-01: Unify Intake on brain-capture
- Deprecate `notes-extract` endpoint (return warning, but keep for backward compat)
- Add `user_id` to `brain-capture` metadata
- Add SQL migration to upgrade old notes (`status='pending'` + `status_detail='chat_dump_extracted'` → `pending_synthesis`)
- Add `captureDump` API wrapper in `src/api.js`
- Update BrainDumpPanel to use `captureDump` (temporary bridge) OR replace with SmartDumpPanel immediately

### S2-02: Synthesis Worker — Task Dual-Write & Status Fixes
- Modify `src/synthesisWorker.js`:
  - Accept userId from Chat metadata
  - For each extracted entity:
    - If `base_type='Task'`:
      - Generate task UUID
      - Determine project_id from Chat's project_uri (parse brain://project/ID)
      - INSERT INTO `tasks` with fields: id, user_id, project_id, title, description, priority, assignee_type='human', assignee_id='user', status=ent.status||'pending'
      - Build `rel_uri = 'task:'+taskId`
    - Else:
      - Generate URI as before (type based)
    - INSERT INTO `rel_entities` with appropriate type, status, l1_summary, domain, metadata (include source_uri, source_table if task)
    - INSERT INTO `rel_entity_links` (derived_from Chat)
    - If Task and project_id known, also link part_of Project URI
  - Set source Chat `status='complete'` as before
  - Use LLM-provided status instead of hardcoded 'complete'
  - Optional: if `confidence < 0.5`, set `status='pending_review'` and `status_detail='low_confidence'`

### S2-03: SmartDumpPanel — Capture Tab & Pending Queue
- Create `src/components/SmartDumpPanel.jsx`
- Tab 1 "Capture":
  - Textarea (multiline, height 200px)
  - Project dropdown (list projects from ctx)
  - Tags input (tokenized)
  - Source selector (manual/email/chat/meeting)
  - "Capture & Enqueue" button → calls `captureDump`
  - Success toast: "✓ Captured — queued for synthesis"
- Tab 2 "Queued":
  - Shows all `rel_entities` with `status='pending_synthesis'` and `type='Chat'`
  - Card: preview (l0_raw first 200 chars), source badge, created date
  - Actions: "Dismiss" (DELETE or set status='orphaned'), "View" (read-only modal), optional "Process Now" (requires new endpoint for per-uri trigger)
  - Bulk dismiss
  - Badge showing count
- Polling: every 10s refresh pending count

### S2-04: SmartDumpPanel — Review Tab (Post-Synthesis)
- Tab 3 "Review":
  - Query: `rel_entities` where `status IN ('pending','pending_review')` AND `metadata.source_uri` points to a Chat that is `complete` and created within last 7 days, OR `status='complete' AND status_detail='llm_synthesis' AND created_at > NOW()-INTERVAL 1 DAY`
  - Card per entity:
    - Type icon (Task, Note, Decision, etc.)
    - Title (editable inline)
    - Description preview (editable in modal)
    - Confidence bar (color)
    - Project suggestion (from domain or linked project)
    - Tags (editable)
  - Action buttons:
    - "Approve" → if Task and not yet in tasks table, create task row; mark entity `status='complete'` (or `status='pending'` if we want it to enter task flow). For Notes, just mark complete.
    - "Edit" → modal with full fields
    - "Dismiss" → set status='orphaned'
    - "Create File" → optionally write markdown file in project
  - Bulk: Approve selected, Dismiss selected, Tag selected
  - "Approve All High Confidence" (threshold configurable)
- Auto-refresh after worker run

### S2-05: Hub Integration
- Modify `src/components/panels/HubEditorPanel.jsx`:
  - Add case `hubTab === 'dump'` to render `<SmartDumpPanel />`
  - Pass `initialProjectUri = brain://project/{hubId}` and `isHubView=true`
- In SmartDumpPanel, when inside Hub:
  - Capture tab pre-selects current project (read-only or default)
  - Review tab filters to items linked to this project (by default, with toggle "Show all")
- Add "Dump" button to Hub top navigation (besides Editor, Overview, etc.)

### S2-06: Worker Scheduling & Monitoring
- Add environment variables: `SYNTHESIS_INTERVAL_MINUTES` (default 5, 0 = manual only), `SYNTHESIS_BATCH_SIZE` (default 10)
- In `scripts/local-server.js` (dev) or a dedicated worker process (`npm run worker`), set up `setInterval` to call `/api/data?resource=synthesis&run=true` every interval.
- For serverless/Vercel: recommend external cron (cron-job.org) hitting that endpoint.
- UI: In Settings panel (BrainTabsPanel → Settings), add section:
  - Toggle "Auto-run synthesis every N minutes"
  - Slider for batch size (5-50)
  - Display "Last run: X minutes ago" (store last_run timestamp in DB or in-memory)
  - Button "Run synthesis now" → calls endpoint
- Dashboard widget: "Synthesis: X pending" (optional)

### S2-07: Multi-Source Sorting & Filtering (Review Queue)
- In Review tab: sortable columns (click headers): Confidence, Date, Type, Project
- Filter bar: dropdowns for Type (Task/Note/Decision...), Project (list), Confidence range (slider or min/max inputs), Date range picker
- Search: full-text in l1_summary or content (could use SQL LIKE or later full-text)
- Save preferences to `localStorage` under key `smartDumpFilters`
- "Reset" button

### S2-08: Migrations & Testing
- SQL migration script `scripts/migrate-s2.js`:
  1. Fix old notes: UPDATE `rel_entities` SET status='pending_synthesis', status_detail='extracted' WHERE status='pending' AND status_detail='chat_dump_extracted';
  2. (Optional) Add `user_id` to Chat metadata for existing rows? Can't easily; skip.
  3. Add index on `rel_entities(status, created_at)` if missing.
- Data migration script to parse `project_uri` from Chat metadata and store in separate column? Not needed; keep in metadata.
- Integration test `src/integration/smart-dump.test.js`:
  - Simulate capture → worker → review → approve task → verify task in `tasks` table
- Update `SYSTEM_REFERENCE_V2.md` and `REL_INDEX.md` to document new flows
- Update `DEVELOPMENT_DISCIPLINE.md` with run-synthesis instructions

---

## Part 8: Detailed Answers to Your Questions

### Q: Is brain-capture still wired up?

**Yes.** The endpoint exists and works. However, it's not currently connected to any UI button. It's used nowhere in the frontend except possibly hidden. The only UI path is BrainDumpPanel which uses `notes-extract` (broken). So `brain-capture` is a fully functional backend waiting for a frontend.

### Q: Can we use it as foundation?

**Absolutely.** That's the recommendation. It already:
- Stores full raw text (`l0_raw`)
- Sets `status='pending_synthesis'` to trigger worker
- Creates file backup
- Links to project
- Returns the Chat URI

We just need to:
1. Expose it via API wrapper in `src/api.js` (add `captureDump` function)
2. Build UI that calls it (SmartDumpPanel)
3. Fix worker to produce proper tasks
4. Add Review UI

### Q: What about notes-extract?

Deprecate it. Keep endpoint for backward compatibility but remove from UI. Or fix its status to match and let it be alternative path. But it does light extraction only, no LLM, so less powerful. I'd say remove BrainDumpPanel entirely and replace with SmartDumpPanel using `brain-capture`.

### Q: Should synthesis create derived entities automatically or wait for approval?

**Two-phase approach:**
- Phase 1 (S2): Worker creates derived entities automatically with `status='complete'` (or `pending` for tasks). They appear in Review UI as "synthesized" but user still needs to **approve** them to promote to first-class actions (e.g., mark task as active, add to TASKS.md). This gives human oversight.
- Phase 3 (future): For high-confidence items, auto-approve and directly create tasks without manual step.

### Q: Multi-source sorting — what does that mean?

When you have many dumps from different sources (email, chat, meeting notes, handwritten notes), you want to prioritize review. Sorting factors:
- Source priority (manual input > email > chat > log)
- Confidence score (LLM's self-assessed certainty)
- Recency (newer first)
- Associated project criticality (P0 projects first)
- User tags (if dump contains known keywords)

Implementation: assign a composite score and sort by it, or allow user to choose sort column.

### Q: What about the existing `notes-suggest` endpoint?

It suggests projects for a given note. With `brain-capture`, we already have a project_uri at capture time, so suggestion may not be needed. However, if user didn't select a project, we could use `notes-suggest` (or more generic `rel-suggest`) to recommend projects based on Chat content after synthesis. Keep the endpoint, adapt it to work with any entity type (Chat, Note).

---

## Part 9: Critical Design Decisions Needed

Before proceeding, need your input on:

1. **Review Model:** Do you want a manual approval step where you review each extracted item before it becomes a "real" task? Or should the worker create tasks directly and they just appear in your task list automatically? I recommend manual review for quality control, with bulk approve.

2. **Staging Inclusion:** Should Staging items (quick-captured via QuickAdd) also go through synthesis? Or remain purely manual? I suggest keep separate — Staging for quick one-off items you'll file manually; Smart Dump for bulk dumps you want auto-summarized.

3. **Task Dual-Write:** Must synthesized Tasks appear in `tasks` table immediately, or can they stay as `rel_entities` only and be viewed in a special "Extracted" panel? If you want them in the main Tasks panel, dual-write is required.

4. **User ID Propagation:** OK to add `user_id` to Chat metadata? This requires a one-time change to `brain-capture` and future captures will have it; old Chats won't. Worker can fallback to a system user or query project's user_id when needed.

5. **Deprecate notes-extract:** Should we remove BrainDumpPanel entirely, or keep it as legacy? I recommend removing from UI and redirecting to SmartDumpPanel.

6. **Confidence Thresholds:** What confidence score should trigger auto-approval (bypass review)? I suggest 0.9+ for tasks, 0.8+ for notes/decisions. Below that goes to review queue.

7. **Scheduling:** Auto-run worker every N minutes? Or manual only for now? I'd say manual-only initially, then add auto with 5-minute interval.

8. **Status Detail Values:** Need to define canonical values:
   - For Chat: `llm_synthesis`, `light_extraction`, `captured`?
   - For derived entities: `auto_approved`, `pending_review`, `dismissed`
   Keep simple: status_detail mostly for diagnostics, can be flexible.

---

## Part 10: What Needs to be Built — File List

### New Files
- `.planning/phases/S2-smart-dump-reconciliation/` directory with 8 plan files (S2-01.PLAN.md...S2-08.PLAN.md)
- `src/components/SmartDumpPanel.jsx` (main container)
- `src/components/PendingQueueTab.jsx` (list of pending Chats)
- `src/components/ReviewQueueTab.jsx` (list of extracted items awaiting approval)
- `src/components/EntityApprovalCard.jsx` (single entity with edit/approve/dismiss)
- `src/api.js` additions: `captureDump()`, possibly `synthesisStatus()`, `synthesisRun()`
- `scripts/migrate-s2-fix-status.js` (SQL migration)

### Modified Files
- `api/data.js` — maybe add new endpoint for per-Chat synthesis trigger? Or reuse existing with URI param
- `api/_lib/handlers/notes.js` — deprecate notes-extract (return warning) or fix status
- `src/synthesisWorker.js` — major enhancements: user_id propagation, task dual-write, project resolution, confidence handling
- `src/components/panels/HubEditorPanel.jsx` — add `hubTab='dump'` case
- `src/components/panels/BrainTabsPanel.jsx` — possibly add "Synthesis" inner tab in Work, or rely on Hub Dump. Could also add to Brain tab? Let's decide.
- `src/TheBrain.jsx` — route to new panel, maybe add button to open SmartDumpPanel in modal?
- `schema.sql` — possibly add `user_id` to `rel_entities`? Not required if we keep in metadata.
- Documentation: `SYSTEM_REFERENCE_V2.md`, `REL_INDEX.md`, `DEVELOPMENT_DISCIPLINE.md`

---

## Part 11: Success Metrics

- ✅ POST `/api/data?resource=brain-capture` works and creates Chat with `pending_synthesis`
- ✅ Worker (manual run) processes Chats, updates Chat to `complete`, creates derived Task/Note/Decision entities
- ✓ Tasks: dual-write creates rows in `tasks` table with proper `user_id`, `project_id`, `status='pending'`
- ✓ Review UI shows extracted items, allows edit/approve/dismiss
- ✓ Approving a Task creates tasks table row (if not already) and links to project
- ✓ Bulk approve/dismiss works
- ✓ Confidence-based filtering/auto-approve works
- ✓ Hub → Dump tab integrated, captures auto-linked to project
- ✓ Worker can be scheduled (auto-run) or manual
- ✓ Pending count visible; alerts if backlog > threshold
- ✓ Old `notes-extract` data migrated to `pending_synthesis` and processes correctly

---

## Part 12: Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| LLM cost explosion on huge dumps | $$$ | Chunk size 1000/overlap 200; batch limit 10; dry-run mode; cost limit check already present |
| LLM returns invalid JSON | Worker crashes | Wrap parse in try/catch; fallback to raw summary; mark entity status_detail='parse_error' |
| Duplicate tasks after re-synthesis | Data clutter | Use `already_in_rel` flag from LLM; dedup by title+project before insert |
| User overwhelmed by review queue | UX | Bulk approve high confidence; filter by project; sort by confidence; auto-approve threshold |
| Task dual-write failures (missing user_id/project) | Incomplete data | Validate inputs; if missing, skip tasks table insert, log warning, still create rel_entity |
| Migration breaks old data | Loss of captures | Run migration in transaction; backup first; test on copy |

---

## Part 13: Open Questions for Discussion

1. **Should we keep Staging auto-synthesis?** I recommend NO for now. Keep Staging as manual quick-capture. Smart Dump is for bulk dumps.
2. **Should notes-extract be removed?** Yes, replace with `brain-capture`. Keep backward-compat endpoint but BrainDumpPanel gone.
3. **Approval granularity:** Per-entity or per-Chat? I propose per-entity because one Chat may extract multiple tasks; you might want to keep some, dismiss others.
4. **Where does Review UI live?** Options:
   - Inside Hub → Dump tab (project-specific context)
   - Inside Work → Synthesis tab (global across all projects)
   - Both: Hub Dump shows project-filtered; Work tab shows all
   I'd say both: Hub has Dump tab for capturing/reviewing in context; Work has "Synthesis" tab for global inbox.
5. **Should extracted Tasks start as 'pending' or 'active'?** Pending, because they haven't been worked on.
6. **Should we create TASKS.md file entries automatically?** Probably not — that's for manual tracking. Let tasks live in DB and optionally sync later.
7. **What about file creation?** Option to create markdown file for each extracted item? Might be too heavy. Instead, rely on REL and tasks table. File generation can be separate "Export" action.

---

## Part 14: Immediate Next Steps (If Approved)

1. Create S2 plan files (8 tickets) under `.planning/phases/S2-smart-dump-reconciliation/`
2. Update `PHASE_INDEX.md` to add S2 phase entry
3. Begin implementation:
   - S2-01: Fix brain-capture metadata, deprecate notes-extract, write migration
   - S2-02: Enhance synthesisWorker (task dual-write)
   - S2-03: Build SmartDumpPanel Capture + Queued tabs
   - S2-04: Build Review tab + EntityApprovalCard
   - S2-05: Hub integration
   - S2-06: Scheduling + settings
   - S2-07: Sorting/filtering
   - S2-08: Migration script + tests

Each step should be committed separately to track progress.

---

## Part 15: Files Created in This Session

- `.planning/S2-SMART_DUMP_RECONCILIATION_DESIGN.md` — this analysis (the file you're reading)
- (Also U1-05 files already committed: ProjectCard.jsx, ProjectFilters.jsx, ProjectGrid.jsx, U1-05-SUMMARY.md)

---

**Action items for you:**
- Read this design doc thoroughly.
- Let me know your decisions on the open questions above.
- We'll then create a fresh session focused on implementing S2 step-by-step.

If you approve the overall direction, I can start by writing the individual S2-01 through S2-08 plan files and then proceed with S2-01 implementation.
