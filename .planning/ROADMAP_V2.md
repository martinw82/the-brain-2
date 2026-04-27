# Roadmap v2.0 — From PROJECT_INTERVIEW

**Created:** 2026-04-21
**Source:** PROJECT_INTERVIEW.md (answered 2026-04-21)
**Status:** In Progress

---

## Vision

**Core value:** REL entity graph as the backbone for contextual memory — the system always knows "all things" and their relationships, enabling intelligent recommendations with provenance

**v2.0 Focus:** Multi-source task input → intelligent sorting → 3 end-to-end workflows

---

## Priorities from Interview

### Priority 1: Task Creation & Scheduling

**Goal:** Unified task input from multiple sources

| Source             | Current       | Needed                |
| ------------------ | ------------- | --------------------- |
| My Tasks UI        | ⚠️ Partial    | Full CRUD, scheduling |
| TASKS.md file      | ❌ Not synced | Bidirectional sync    |
| Synthesized inputs | ⚠️ Partial    | From chat/dump        |

**Plans needed:** 3-4

---

### Priority 2: Intelligent Sorting

**Goal:** Dump analysis → project suggestions → smart routing

| Feature               | Current           | Needed                      |
| --------------------- | ----------------- | --------------------------- |
| Chat logs             | ✅ Sessions saved | Intelligent analysis        |
| Notes                 | ⚠️ Staging        | Auto-categorize             |
| Dump analysis         | ❌ Missing        | Parse → suggest → route     |
| Multi-project routing | ❌ Missing        | Detect project from content |

**Plans needed:** 3-4

---

### Priority 3: 3 End-to-End Workflows

**Goal:** Working workflow pipeline

| Workflow         | Current    | Target      |
| ---------------- | ---------- | ----------- |
| Generic skeleton | ✅ Exists  | Working E2E |
| YouTube pipeline | ⚠️ Tested  | Reliable    |
| New workflows    | ❌ Missing | 3 working   |

**Plans needed:** 3

---

## Phase Breakdown

### Phase T1: Task System Overhaul

**Goal:** Unified task input from all sources

**REL Types Used:** `Task` (domain: action_item, workflow_step)

**Plans:**

- [x] T1-01: TASKS.md ↔ REL sync (bidirectional via `Task` type)
- [x] T1-02: Task scheduler (due dates from metadata.due_date)
- [x] T1-03: Multi-source task aggregation (UI + file + synthesis)
- [x] T1-04: Task → workflow auto-link (domain matching)

**Success Criteria:**

1. Create task in UI → `rel_entities` with type=Task → appears in TASKS.md
2. Edit TASKS.md → syncs to REL Task entities
3. Tasks have due dates from metadata.due_date
4. Tasks auto-link to workflows via domain

---

### Phase S1: Intelligent Sorting

**Goal:** Dump → insight → action routing

**REL Types Used:** `Note` (domain: chat_dump, idea, insight), `Campaign`, `Task`

**Plans:**

- [x] S1-01: Hybrid dump parser (chunk → LLM extraction via Note type, domain: chat_dump)
- [x] S1-02: Project suggestion engine (query existing Projects → suggest)
- [x] S1-03: Auto-categorize (staging → Note with domain mapping)
- [x] S1-04: Content → REL entity linking (create links to suggested project)

**Success Criteria:**

1. Large dump → chunked → LLM extracts → Note entities created
2. Query rel_entities type=Project → suggest matches
3. Notes get domain tags automatically
4. Links created: Note → Project, Note → Note

---

### Phase W1: Working Workflows

**Goal:** 3 reliable end-to-end workflows

**REL Types Used:** `Campaign` (domain: content, competition), `Asset`, `Task`, `Metric`

**Existing Code:**

- `public/agents/youtube/` - YouTube workflow
- `public/agents/pipelines/competition-research.md` - Competition Hunter

**Plans:**

- [x] W1-01: Fix/solidify YouTube pipeline E2E (domain: content)
- [x] W1-02: Content Factory — wire existing agents to workflow
- [x] W1-03: Competition Hunter (prize giveaway) — wire existing agents
- [x] W1-04: Workflow → Task → Metric handoff (output → REL)

**Success Criteria:**

1. YouTube runs start→finish → creates Asset entities
2. Content Factory outputs → Asset + related Note
3. Competition outputs → Campaign + Task entities + Metric
4. All outputs + REL links created

---

### Phase S2: Smart Dump Reconciliation & UI Polish (v2.1 — Super Merged Spec)

**Goal:** Production-ready smart dump intake: unified `brain-capture`, synthesis v3 worker (chunking, v4 prompt, factor confidence), 4-layer deduplication, contradiction resolution, Hub + global UI, TASKS.md sync decoupling, settings + cost guardrails

**REL Types Used:** `Chat` (captured dumps), derived `Task`/`Note`/`Goal`/`Metric`

**Spec:** `.planning/S2-SMARTDUMP_SYSTEM_UPDATED_ROADMAP.md` (merged v1.1, 2026-04-26)

**Plans:** 8 (S2-00 through S2-07)

#### S2-00: Pre-Sprint Tidy Up — Schema Lock & Intake Unification

- Add `confidence` + `user_id` + 6 indexes to `rel_entities`
- Fix `brain-capture` endpoint (store `l0_raw`, inject `user_id`, `status='pending_synthesis'`)
- Deprecate `notes-extract` (410); remove `BrainDumpPanel.jsx`
- Migration: fix old Chat status + create `synthesis_chunks`, `entity_contradictions`, `deduplication_log`, `synthesis_audit`
- Add `smartDump` API wrapper to `src/api.js`
- Decouple TASKS.md sync: `tasksMdSync.js` with explicit triggers (no autosave)

#### S2-01: Synthesis Worker v3 — The Engine

- `src/lib/chunking.js` — line-numbered chunks with overlap
- `prompts/synthesis_v4.md` — factor-level confidence JSON output
- `runSynthesisWorker()` — chunk → LLM → parse → cross-chunk merge → dedup → contradiction → entity creation
- Task dual-write (`tasks` + `rel_entities`)
- No-project handling (`domain='general'`, orphan pool)
- Auto-approve thresholds: Task 0.90, Decision 0.85, Note/Insight 0.80, Goal 0.85, Metric 0.80
- Observability: `synthesis_audit`, `synthesis_chunks`

#### S2-02: SmartDumpPanel UI

- CaptureTab: monospace textarea (5000+ chars), project dropdown (required), source/tags, Preview modal (chunks/cost/time), Capture button
- QueuedTab: poll 10s, dismiss, process-now
- ReviewTab: filter/sort/bulk; EntityApprovalCard (editable title/desc, confidence breakdown tooltip, project assigner, tags, contradiction badge; actions Approve/Edit/Dismiss/Resolve)
- Hub → Dump tab: project-locked; Queued/Review filtered to project
- Work → Synthesis tab: global review (all projects); badge counts
- Bulk action bar; editable fields; preview duplicate warnings

#### S2-03: Deduplication & Contradiction Engine

- 4-layer dedup: exact (digest), title ≥0.9, content TF-IDF ≥0.85, cross-doc (defer)
- Merge logic: keep higher-confidence, merge `l0_raw`/`l2_insight`, log to `deduplication_log`
- Contradiction detection: direct negation (keyword pairs), priority conflict, temporal mismatch, assumption vs fact
- `entity_contradictions` table; `status_detail='contradiction_flagged'`
- Preview duplicate warnings (pre-capture); ContradictionResolutionModal (keep/dismiss/merge)
- Badge in Review tab

#### S2-04: TASKS.md Sync & Decoupling

- `src/utils/tasksMdSync.js`: `syncTasksToMd()` (trigger: task approval/status change), `syncMdToTasks()` (trigger: 5-min cron OR manual "Sync Now")
- TASKS.md format: sections (Pending/Active/Complete), checkboxes, priority badges, task ID suffix
- Hook `approveTask()` + synthesis auto-approve → `syncTasksToMd()`
- Background interval (configurable via settings); "Sync Now" button in Synthesis tab
- File lock + error handling + toast

#### S2-05: Hub & Global Integration

- Hub Editor → Dump tab wired; project pre-selected, read-only
- Queued filtered by project; Review default project-filtered + "Show all" toggle
- Work tab → SynthesisInboxTab (global view: all projects + orphans)
- Badge counts: per-project Dump tab, global Work tab
- E2E verified: capture (Hub) → review → approve → TASKS.md updated ≤2s

#### S2-06: Settings, Monitoring & Revenue Guardrails

- Settings schema + defaults (stored `rel_entities` domain=settings)
- Settings UI: synthesis batch/interval, auto-approve thresholds, dedup window, cost cap, TASKS.md sync interval
- Dashboard widget: Pending Synthesis, Review Queue, Last run age, Today's cost ($X/$cap)
- Alerts: backlog > 20, cost > 80% cap
- Worker cost gate: skip batch if projected cost exceeds remaining `daily_cost_cap_usd`
- Cost tracking: `$0.002/chunk` estimate → `synthesis_audit.estimated_cost_usd`

#### S2-07: Testing, Documentation & Acceptance

- Unit tests: chunking, dedup, contradiction, synthesisWorker (mocked LLM), tasksMdSync
- Integration (Cypress): Hub capture flow, orphan→project assign, duplicate preview, contradiction resolution, TASKS.md sync, cost cap, auto-approve thresholds
- E2E manual validation
- Documentation: `SYSTEM_REFERENCE_V2.md` (S2 flow + lifecycle diagram), `REL_INDEX.md` (new fields + tables), `DEVELOPMENT_DISCIPLINE.md` (run/migration/tuning), `API_REFERENCE.md` (new endpoints: `brain-capture`, `smart-dump-preview`, `synthesis`, `rel-approve`, `dedup-check`, `resolve-contradiction`)
- Acceptance checklist; user sign-off; S2-07-SUMMARY.md

---

## Progress

| Phase                 | Plans | Status      |
| --------------------- | ----- | ----------- |
| T1: Task System       | 4/4   | ✅ Complete |
| S1: Intelligent Sort  | 4/4   | ✅ Complete |
| W1: Working Workflows | 4/4   | ✅ Complete |
| U1: UI Overhaul       | 5/5   | ✅ Complete |
| S2: Smart Dump        | 5/8   | ⏳ In Progress (S2-00, S2-01, S2-02, S2-03, S2-04 complete) |

---

## Dependencies

- TASKS.md sync → ✅ Complete (T1-01, bidirectional)
- Dump analysis → needs Phase S1 complete
- Workflow → task → ✅ Complete (T1-04)

---

## REL Types Reference

Per REL_INDEX.md v2.1 and S2 spec:

| This Phase | Uses Type | Domain Values                      |
| ---------- | --------- | ---------------------------------- |
| T1         | Task      | action_item, workflow_step         |
| S1         | Note      | chat_dump, idea, insight, decision |
| W1         | Campaign  | content, competition               |
| W1         | Asset     | video, script, ad_creative         |
| W1         | Metric    | workflow, ad_performance           |
| S2         | Chat      | (captured dump)                    |
| S2         | Task      | action_item                        |
| S2         | Note      | decision, insight, idea, blocker, general |
| S2         | Goal      | (any)                              |
| S2         | Metric    | (any)                              |

**New `status_detail` values introduced in S2:**
- Chat: `captured`, `processing`, `llm_synthesis`
- Derived entities: `llm_extracted`, `auto_approved`, `approved`, `approved_edited`, `dismissed`, `low_confidence`, `contradiction_flagged`

**New tables introduced in S2:**
- `synthesis_chunks` — chunk text + line ranges + digest
- `entity_contradictions` — contradiction instances + resolution status
- `deduplication_log` — dedup decisions and merge levels
- `synthesis_audit` — worker run metrics (duration, counts, provider, errors)

**New columns introduced in S2-00:**
- `rel_entities.confidence` (DECIMAL 3,2)
- `rel_entities.user_id` (VARCHAR 36)

---

_Last updated: 2026-04-28T07:10:00+08:00_
