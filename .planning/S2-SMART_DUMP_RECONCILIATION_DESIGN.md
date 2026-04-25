# Smart Dump (S2) — Design Notes & Architecture

**Date:** 2026-04-26 (pre-design)  
**Phase:** S2 — Smart Dump Reconciliation & UI Polish  
**Goal:** Expose and complete the "paste raw dump → extract → synthesize → file" pipeline as a first-class UI feature.

---

## Executive Summary

Smart Dump is the core ingestion engine that turns unstructured text (chat logs, meeting notes, email threads, brain dumps) into structured REL entities (Tasks, Notes, Decisions, Insights) with proper project linking and synthesis. It has three layers:

1. **Extraction** — parse raw text, identify candidate entities
2. **Synthesis** — LLM enriches candidates into full REL entities with L0/L1 summaries, domain, confidence, metadata
3. **Reconciliation** — user reviews, approves, edits, or dismisses synthesized items; they are filed into projects

Currently these pieces exist but are disconnected and incomplete. S2 will wire them together and expose a polished UI.

---

## Current State (As-Is)

### Existing Components

| Component | File | Status | Notes |
|-----------|------|--------|-------|
| BrainDumpPanel UI | `src/components/BrainDumpPanel.jsx` | ✅ Exists, basic | Textarea → Extract → shows EntityPreview cards with project suggestions |
| Extraction API | `api/_lib/handlers/notes.js` (`notes-extract`) | ✅ Exists | Chunks text, light pattern extraction, creates Note entities with `status='pending'`, `status_detail='chat_dump_extracted'` |
| Synthesis Worker | `src/synthesisWorker.js` | ✅ Exists, mature | Batch processor for `status='pending_synthesis'` items; uses LLM cascade; creates extracted entities; bulk approve/dismiss |
| Synthesis Endpoint | `api/data.js` (`synthesis` resource) | ✅ Exists | GET `?run=true` triggers worker; POST `?action=bulk_approve|dismiss_low` |
| brain-capture endpoint | `api/data.js` (`brain-capture`) | ✅ Exists | Creates Chat entity with `status='pending_synthesis'` (this pathway works) |
| Staging → REL link | `api/_lib/handlers/staging.js` | ✅ Exists | Creates Staging REL entity with `status='complete'`, `status_detail='pending_synthesis'` (inconsistent) |

### Data Model

```sql
rel_entities columns relevant:
- status           ENUM('pending','complete','pending_synthesis','orphaned',...)
- status_detail    VARCHAR(50)  -- 'chat_dump_extracted', 'llm_synthesis', 'auto_captured', 'pending_synthesis'
- l0_raw           TEXT         -- original raw content
- l1_summary       TEXT         -- 1-2 sentence summary
- l2_insight       TEXT         -- deeper insight
- type             ENUM('Note','Task','Decision','Chat','Staging',...)
- domain           VARCHAR(64)  -- 'chat_dump', 'intake', 'general'
- metadata         JSON         -- priority, confidence, source_context, etc.
```

---

## Critical Gaps Identified

### 1. **Status Inconsistency** — Synthesis never runs for extracted notes

- `notes-extract` creates Notes with `status='pending'` (not `'pending_synthesis'`)
- `synthesisWorker` queries `WHERE status = 'pending_synthesis'`
- **Result:** Extracted notes sit in DB forever, never synthesized

### 2. **Staging status mismatch**

- Staging creates `status='complete'`, `status_detail='pending_synthesis'`
- Worker filters on `status`, not `status_detail`
- **Result:** Staging items also never synthesized

### 3. **BrainDumpPanel Confirm is no-op**

- "Confirm & Create" button only clears UI; it does not:
  - Promote extracted notes to synthesis queue
  - Link them to projects (user manually links via "Suggest Projects")
  - Trigger synthesis worker

### 4. **No Synthesis Review UI**

- Users cannot browse, approve, edit, or dismiss synthesized content
- No visibility into what the worker produced
- Bulk actions exist in API but no frontend

### 5. **Missing Wire from Extraction → Synthesis**

- Extraction creates notes; synthesis processes a different status
- No transition hook or scheduled worker trigger
- No UI to manually trigger synthesis or see pending count

---

## Target Architecture (To-Be)

### Simplified Flow

```
Raw Dump (user paste)
    ↓
[1] EXTRACT (light + LLM fallback for complex)
    ↓
Candidate Entities (status='pending_synthesis')
    ↓
[2] SYNTHESIS WORKER (background or manual trigger)
    ↓
Enriched Entities (status='complete', l0/l1/l2, domain, confidence)
    ↓
[3] RECONCILIATION UI (review, edit, bulk approve/dismiss)
    ↓
Linked to Projects → Staging/Review → Done
```

### Revised Status Model

| status            | status_detail (optional) | Meaning                                          |
|-------------------|--------------------------|--------------------------------------------------|
| `pending`         | `chat_dump_extracted`    | Raw extraction done, awaiting synthesis          |
| `pending_synthesis` | (none)                   | In synthesis worker queue / being processed      |
| `complete`        | `auto_captured`          | Synthesized and auto-approved (high confidence) |
| `complete`        | `llm_synthesis`          | Synthesized via LLM                              |
| `complete`        | `manual_approve`         | User approved                                    |
| `orphaned`        | `dismissed`              | Dismissed by user/worker                         |

**Key change:** Extraction will create with `status='pending_synthesis'` directly (no intermediate 'pending'). Staging also uses `status='pending_synthesis'`. Worker processes these and moves to `complete` with appropriate `status_detail`.

---

## Proposed Implementation Plan (S2 Breakdown)

### S2-01: Fix Extraction Pipeline Status

**Goal:** Make extracted entities enter synthesis queue immediately

**Changes:**
- `api/_lib/handlers/notes.js` — `notes-extract`:
  - Change INSERT to use `status='pending_synthesis'` instead of `'pending'`
  - `status_detail='extracted'` (or `'light_extraction'` if LLM not used)
  - Keep confidence score in metadata
- Also ensure chunk-based extraction properly aggregates and creates one entity per meaningful unit (not per line)

**Acceptance:**
- POST `/api/data?resource=notes-extract` returns entities with `status='pending_synthesis'`
- DB: `SELECT * FROM rel_entities WHERE status='pending_synthesis'` includes these

---

### S2-02: Fix Staging Pipeline Status

**Goal:** Staging items enter synthesis queue with correct status

**Changes:**
- `api/_lib/handlers/staging.js`:
  - Change INSERT to `status='pending_synthesis'`, `status_detail='staging_created'`
  - Keep domain='intake', type='Staging'

**Acceptance:**
- New staging item appears in `pending_synthesis` list
- Synthesis worker picks it up

---

### S2-03: Synthesis Worker — Distinguish Entity Types

**Goal:** Worker must correctly classify and create proper REL entities based on content

**Current:** Worker creates `rel_entities` with `base_type` from parsed.rel_entities array, but doesn't update the original source entity status.

**Enhancement:**
- After successful synthesis:
  - Mark source entity (the Chat/Note awaiting synthesis) as `status='complete'`, `status_detail='llm_synthesis'` (or 'synthesized')
  - Insert derived entities (Tasks, Decisions, etc) with `status='complete'` (auto-approved if confidence > threshold)
  - Link derived entities to source via `rel_entity_links` (`derived_from` relation)
- Confidence-based routing:
  - High confidence (≥0.8): auto-approve, status_detail='auto_approved'
  - Medium (0.5-0.8): status='pending_synthesis' for secondary review? Or just complete but flag? (Keep simple: all complete, metadata.trust='medium')
  - Low (<0.5): set status='pending_synthesis', status_detail='low_confidence' for human review

**Acceptance:**
- Worker updates source entity status
- Derived entities created with proper types and links
- Confidence reflected in metadata

---

### S2-04: Smart Dump UI — Full Review Panel

**Goal:** Replace BrainDumpPanel with a complete, multi-tab interface

**New Component:** `SynthesisReviewPanel.jsx` (or enhance BrainDumpPanel)

**Tabs:**
1. **Dump** — paste raw text, extract (same as before)
2. **Pending Synthesis** — list of entities with `status='pending_synthesis'` (both from extraction and staging)
   - Each item shows: preview (l0_raw), type suggestion, confidence, suggested project matches
   - Actions: Approve, Edit, Dismiss, Reject
   - Bulk: Approve all trusted, dismiss low-confidence
3. **History** — recently synthesized items (status='complete') with filter by type/date

**Features:**
- Real-time pending count badge
- Inline editing of L0/L1/L2 before approval
- Project linking auto-suggestion (uses existing `/notes-suggest` or new relevance engine)
- Tagging during review
- "Run Synthesis Now" button (manual trigger)
- Progress bar during synthesis run

**Acceptance:**
- All three tabs functional
- Approve moves item to complete and creates derived entities links
- Dismiss sets status='orphaned'
- Edit updates l0_raw/l1_summary before approval

---

### S2-05: Hub Integration — "Dump" Tab

**Goal:** Access Smart Dump from within a project context

**Changes:**
- In `HubEditorPanel.jsx`, add new inner tab: `hubTab === 'dump'`
- Shows `SynthesisReviewPanel` scoped to project (if hubId set)
- Pre-fills project_uri on new dumps to auto-link
- Shows only items relevant to this project (or all if none)

**Acceptance:**
- Hub → Dump tab available
- New dumps from Hub auto-tagged with project_id
- Pending list filters by project context when inside Hub

---

### S2-06: Background Worker Trigger & Monitoring

**Goal:** Automatic synthesis runs and health dashboard

**Changes:**
- Server-side: cron or on-demand trigger
  - Option A: `setInterval` in server (if long-running process)
  - Option B: External cron hitting `/api/data?resource=synthesis&run=true`
- Add endpoint `GET /api/data?resource=synthesis&status=pending` to return count (exists)
- BrainContext (AI coach) should include pending count in steering (already does at line 341-343)
- Show warning in UI if pending > threshold (e.g., 20 items)

**Acceptance:**
- Worker runs automatically every N minutes (configurable)
- Pending count visible in BrainContext
- UI warns when backlog large

---

### S2-07: Multi-Source Sorting & Prioritization

**Goal:** Rank dumps by priority for review queue

**Factors:**
1. Source priority (manual > email > chat > log)
2. Confidence score (higher first)
3. Recency (newer first)
4. Project criticality (P0 projects first)
5. User tags (if dump contains known keywords)

**Implementation:**
- Add `score` column or compute on query: `ORDER BY confidence DESC, created_at DESC`
- UI: sortable columns (confidence, date, type, project suggestion)
- Filter by source type, domain, project

**Acceptance:**
- Pending list can be sorted by confidence, date
- Filter by project, domain
- High-confidence auto-approved by worker; manual review focuses on medium/low

---

### S2-08: Reconciliation Workflow — Bulk Actions

**Goal:** Efficient processing of many items

**UI Features:**
- Checkbox selection per item
- Bulk toolbar: Approve Selected, Dismiss Selected, Tag Selected
- "Approve All High Confidence" (trusted source)
- Keyboard shortcuts (j/k to navigate, a to approve, d to dismiss)

**Acceptance:**
- All bulk actions functional
- Keyboard nav works
- Undo/Toast feedback

---

### S2-09: Entity Linking During Review

**Goal:** Attach items to projects/tasks/areas during approval

**Capabilities:**
- When approving a Task, suggest project based on content similarity (existing `notes-suggest` endpoint)
- Allow manual project selection dropdown
- Allow adding tag(s) at approval time
- Option: create new Task directly (not via staging)

**Acceptance:**
- Project suggestion dropdown appears on approve
- Selected project linked via `rel_entity_links` with `part_of` relation
- Tags attached

---

### S2-10: Post-Synthesis File Generation

**Goal:** Optionally create actual files from synthesized content

**Behavior:**
- When approving a Task with substantial content, offer to create file: `tasks/{id}.md` with frontmatter
- Alternatively, "promote to staging" first, then file after review (existing flow)
- Keep lightweight: synthesized entities live in REL only unless explicitly filed

**Acceptance:**
- "Create file" checkbox on approve (optional)
- If checked, creates project file and links entity to file

---

## Open Questions

1. **Should BrainDumpPanel be retired?**  
   → Yes, replace with `SynthesisReviewPanel` that includes Dump tab + Pending + History.

2. **What about the existing `notes-link` endpoint?**  
   → Keep for manual linking after approval; auto-suggestion uses same.

3. **Should extraction create one entity per chunk or merge?**  
   → Smart merge: deduplicate by similarity, but also detect multi-message threads; output 1-3 entities per chunk depending on content density.

4. **LLM cost control:**  
   - Current cost limit is $0.50 per dump. That's fine for manual.
   - Worker batch size default 10; adjust based on pending count.

5. **Status_detail values needed?**
   Proposed:
   - `extracted` (light pattern)
   - `llm_synthesis` (LLM processed)
   - `manual_approve` (user approved)
   - `dismissed` (user rejected)
   - `auto_approved` (high-confidence auto)

6. **Should synthesis worker also process `status='pending'` old notes?**  
   Yes, migration: one-time script to upgrade old `pending` + `chat_dump_extracted` to `pending_synthesis`.

---

## Migration & Backcompat

1. **Data Migration** — one-time script:
   ```sql
   UPDATE rel_entities 
   SET status='pending_synthesis', status_detail='legacy_extracted'
   WHERE status='pending' AND status_detail='chat_dump_extracted';
   ```

2. **API Changes:**
   - `notes-extract` returns new status
   - No breaking changes to existing GET/POST (backwards compatible)

3. **UI Changes:**
   - BrainDumpPanel replaced (or extensively refactored)
   - New panel added to Work tab OR Hub tab
   - Settings: toggle "Auto-run synthesis worker" (default on)

---

## Files to Create/Modify (High-Level)

### New
- `src/components/SynthesisReviewPanel.jsx` (main UI)
- `src/components/PendingSynthesisList.jsx` (sub-component)
- `src/components/SynthesisHistory.jsx` (sub-component)
- `src/components/EntityApprovalCard.jsx` (single item with edit)
- `.planning/phases/S2-smart-dump-reconciliation/S2-01-PLAN.md` ... through S2-10

### Modified
- `api/_lib/handlers/notes.js` — fix status on insert
- `api/_lib/handlers/staging.js` — fix status on insert
- `src/components/panels/HubEditorPanel.jsx` — add 'dump' inner tab
- `src/components/panels/BrainTabsPanel.jsx` — maybe add "Synthesis" tab in Work? (or keep in Hub)
- `src/TheBrain.jsx` — route to new panel
- `src/synthesisWorker.js` — update to mark source entity complete; maybe handle multiple entity types better
- `api/data.js` — add route to promote note→synthesis if needed

### Tests
- Integration test: dump → extract → status=pending_synthesis → worker runs → entities created → status complete
- UI test: review flow, approve, edit, dismiss

---

## Success Metrics

- ✅ Extraction creates synthesis-ready entities (status='pending_synthesis')
- ✅ Worker processes batch and marks source complete + creates children
- ✅ User can review pending items, edit, approve, dismiss
- ✅ Bulk approve/dismiss works
- ✅ Project linking suggestions appear
- ✅ Hub → Dump tab integrated
- ✅ Pending count visible; worker auto-runs configurable interval
- ✅ Confidence-based auto-approval for high-confidence items
- ✅ Multi-source sort/filter works

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| LLM cost explosion on large dumps | Keep chunk size small (1000 chars with 200 overlap), batch limit (10), dry-run mode, manual trigger option |
| Synthesis corrupts data (bad JSON) | Strict parser with fallback to raw summary; don't fail whole batch on one item |
| Duplicate entities after re-synthesis | Idempotent: use source_uri link to check existing before insert |
| User overwhelmed by review queue | Bulk approve high-confidence; filter by project; sort by confidence |
| Notes vs Chat vs Staging inconsistencies | Unified model: all intake → `pending_synthesis` → worker → `complete` |

---

## Next Steps

1. Design review — confirm status model and flow
2. Write S2-01 through S2-10 plan files
3. Start with S2-01: fix notes-extract status
4. Verify worker picks them up
5. Build SynthesisReviewPanel UI incrementally

**Estimated complexity:** High — multiple moving parts, status model change requires migration, synthesis output format must be robust.
