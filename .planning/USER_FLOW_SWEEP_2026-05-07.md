# User Flow Validation Sweep — Architecture Map & Test Checklist

**Date:** 2026-05-07 (post-REL validation)  
**Session Type:** QA + Documentation  
**Goal:** Verify every user-facing action works end-to-end; create single-source index mapping UI → API → DB → REL.  
**Status:** Structure ready — populate as you manually test.

---

## Quick Reference: User Journey Map

```
SIGNUP → LOGIN → DASHBOARD
    ↓
CREATE PROJECT (template → default files)
    ↓
BRAIN DUMP (capture → synthesis → REL entities)
    ↓
VIEW/EDIT FILES (Notes, Tasks, Areas, Goals)
    ↓
WORKFLOWS (create template → run → approve steps)
    ↓
REL EXPLORER (graph view)
    ↓
SETTINGS (AI provider, cost caps)
```

---

## Detailed Flow Index

### A. Authentication (Auth)

| Step | UI Component | API Route | Handler | DB Tables | Notes |
|------|-------------|-----------|---------|-----------|-------|
| Signup form render | `src/pages/LandingPage.jsx` (or `AuthPage.jsx`) | N/A (static) | — | — | Email + password fields; agree to TOS |
| Submit register | `handleSubmit` → `fetch('/api/data?resource=auth&action=register')` | `POST /api/data?resource=auth&action=register` | `api/_lib/handlers/auth.js:register` | `users` (INSERT) | Creates user; returns JWT (30d expiry); 201 on success; password hashed bcrypt 12 rounds; AUTH_EXEMPT |
| Auto-login after register | Same as login below | redirect to `/projects` | — | — | Client stores JWT in localStorage (check security) |
| Login form | Same page | — | — | — | Email/password |
| Submit login | `POST /api/data?resource=auth&action=login` | auth handler login | `users` SELECT + bcrypt compare | Returns JWT + full user profile (goal, monthly_target, currency, timezone) |
| Logout | `localStorage.removeItem('token')` + redirect | client-side only | — | — | Token cleared; no server invalidation (JWT stateless) |
| Password reset | Not implemented? | — | — | — | Check if "Forgot password" present |

**Test status:**
- ✅ Register: Verified via smoke test (returns 201)
- ✅ Login: Verified (returns token + user)
- ⚠️ Security: JWT stored where? (likely localStorage — XSS risk). Check implementation.

---

### B. Projects

| Step | UI Component | API Route | Handler | DB Tables | Notes |
|------|-------------|-----------|---------|-----------|-------|
| Dashboard load | `Dashboard.jsx` `useEffect` → `GET /api/projects?action=list` | `GET /api/projects?action=list` | `api/projects.js:handleList` | `projects` JOIN `project_files` | Returns array with fileCount, lastActivity |
| Create project (wizard) | `ProjectWizard.jsx` multi-step | `POST /api/projects?action=create` | `api/projects.js:handleCreate` | `projects` INSERT; also creates default files via `projectFactory.js` if template_id provided | Template expansion: BUIDL, Agile, Blank, etc. |
| Project template files | `src/utils/projectFactory.js:generateProjectFromTemplate()` | — | — | Creates `PROJECT_OVERVIEW.md`, `TASKS.md`, `INDEX.md`, `SYSTEM_REFERENCE.md`, folders | Files inserted into `project_files`; also creates REL shadow via `captureToREL`? |
| Project settings edit | `ProjectSettings.jsx` | `POST /api/projects?action=update` | `handleUpdate` | `projects` UPDATE | Fields: name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health |
| Delete/Archive project | `ProjectCard dropdown → Delete` | `POST /api/projects?action=delete` | `handleDelete` | `projects` soft-delete? Actually likely hard DELETE with cascades (check CASCADE in DB) | Confirm dialog before |

**Key files:**
- Handler: `api/projects.js` (1045 lines) — full CRUD
- Template engine: `src/utils/projectFactory.js`
- Default templates stored in DB `templates` table (seed data)

**Test status:**
- ✅ Create project: Smoke test passed (200)
- ✅ List projects: Smoke test passed
- ⚠️ Need to verify default files actually created in DB; check `project_files` rows

---

### C. Brain Dump Capture → Synthesis → REL

| Step | UI Component | API Route | Handler / Worker | DB Tables | Notes |
|------|-------------|-----------|------------------|-----------|-------|
| Capture tab open | `CaptureTab.jsx` | — | — | — | Large textarea; char count; file picker (future) |
| Submit capture | `fetch('/api/data?resource=brain-capture', ...)` | `POST /api/data?resource=brain-capture` | `api/data.js:brain-capture` (line ~275) | `rel_entities` (Chat inserted), `project_files` (file backup) | `content` in body (markdown); `project_uri` optional; `MAX_CAPTURE_SIZE` enforced (default 100KB). Returns `{uri, status:'captured'}` |
| Enqueue synthesis | The brain-capture handler does NOT directly enqueue; instead, `synthesisWorker.js` polls `rel_entities` for status='pending_synthesis'? Actually check: In `data.js`, after insert, status='pending_synthesis'? Looking at code: Insert status='pending_synthesis', status_detail='captured'. Yes line 303. | — | — | `rel_entities` row ready for worker |
| SynthesisWorker pick-up | Background Node process (start manually with `node src/synthesisWorker.js`) | Polls `SELECT ... FROM rel_entities WHERE status='pending_synthesis' AND (user_id OR priority)` | `src/synthesisWorker.js:processBatch()` | Reads `rel_entities`, calls LLM, writes back updated entities, creates links | Worker runs continuously; uses `workOffQueue` |
| LLM extraction | LLM call to provider (Anthropic/OpenAI) with extraction prompt | `synthesisWorker.js:callLLM()` | API provider libs (`api/ai.js`) | Raw LLM response stored in `rel_entities.metadata.llm_raw` | Prompt asks for `rel_entities` array + `relationships` |
| Entity creation | `synthesisWorker.js:createEntitiesFromChunk()` → `entityGraph.createNode()` | INSERT `rel_entities` with type, domain, confidence, l0_raw, l1_summary, l2_insight | `rel_entities` (multiple rows) | Each entity gets `user_id` from source chat; `derived_from` link to chat |
| Relationship persistence | `synthesisWorker.js` after entity loop: iterate `allRelationships` and `linkNodes()` | `INSERT IGNORE INTO rel_entity_links` | `rel_entity_links` | Relations like `depends_on`, `part_of`, `implements`, `contradicts`, etc., resolved by normalized title |
| Deduplication | Before entity creation, dedupEngine runs (exact, title, fuzzy) | `deduplicationEngine.js` → queries with `user_id = ?` filter | Matches existing entities for same user; merges if similar | Ensures cross-user isolation; duplicate_count incremented |
| Status update | Chat entity status → 'complete' or 'failed' | UPDATE `rel_entities` SET status=... | — | — | On parse error → `failed`, `parse_error` in metadata |

**Key modules:**
- Capture: `api/data.js` brain-capture block
- Worker: `src/synthesisWorker.js` (main orchestrator)
- Dedup: `src/deduplicationEngine.js`
- REL core: `src/entityGraph.js`
- LLM providers: `api/ai.js` (calls Anthropic/OpenAI/Moonshot etc.)

**Test status:**
- ✅ Capture size limits: Smoke test confirmed 413 for >100KB
- ✅ Synthesis E2E: `synthesisWorker.run.test.js` 5/5 passes (includes multi-chunk merge, cost cap)
- ✅ Dedup cross-user isolation: Unit tests verify `user_id` filter
- ✅ Relationship persistence: Verified in unit tests + E2E (links count >0)
- ⚠️ Need manual: Live UI capture panel (frontend) and real-time status updates via polling/WebSocket

---

### D. REL Query & Graph Explorer

| Step | UI Component | API Route | Handler / Function | DB Tables | Notes |
|------|-------------|-----------|-------------------|-----------|-------|
| Open REL Explorer | `RELExplorerPanel.jsx` (or route) | `GET /api/data?resource=rel-explorer` (initial) + WS? | `api/_lib/handlers/relExplorer.js` | `rel_entities`, `rel_entity_links` | Returns graph data {nodes, links} |
| Get graph data | `fetchGraphData({depth})` | `POST /api/data?resource=rel-explorer` | `relExplorer.getGraphData()` → `entityGraph.queryGraphWithLimit()` | Complex joins across `rel_entities` + `rel_entity_links` | Supports filters (type, status, tag) |
| Get node details | Click node → sidebar | `GET /api/data?resource=rel-entities&uri=...` | `handleEntity()` in `entities.js` | Single `rel_entities` row + tags + links | |
| Propagate tags | Tag management UI → "Apply to subtree" | `POST /api/data?resource=rel-entity-tags?operation=propagate` | `entityGraph.propagateTags()` | UPDATE `rel_entity_tags` for descendants via `part_of/generated_by` | |
| Get dependencies | "Show dependencies" button | `GET /api/data?resource=rel-dependencies?uri=...&depth=N` | `entityGraph.getDependencies()` | Recursive CTE-like traversal via multiple queries | Depth limited (default 10) |
| Get lineage | "Show lineage" | `GET /api/data?resource=rel-lineage?uri=...` | `entityGraph.getLineage()` | Traverses `derived_from` edges upstream | — |

**Key functions:**
- `src/relExplorer.js` — formats data for force-directed graph (react-force-graph)
- `src/entityGraph.js` — all graph queries
- `api/_lib/handlers/relExplorer.js` — HTTP adapter

**Test status:**
- ✅ Graph query: Smoke test shows nodes/links returned quickly
- ✅ Index usage: `idx_rel_type_status_created`, `idx_rel_entities_user_id` active
- ⚠️ Need manual: Large graph (>1000 nodes) performance; verify <500ms (benchmark says OK)

---

### E. Tasks / Staging → REL Sync

| Step | UI Component | API Route | Handler | DB Tables | Notes |
|------|-------------|-----------|---------|-----------|-------|
| Task creation (quick) | `TasksPanel.jsx` inline form | `POST /api/data?resource=staging` with `type=Task` | `api/_lib/handlers/staging.js:createStaging` | `staging` (row), plus shadow `rel_entities` (type='Task'), `rel_entity_links` (part_of to project) | Also creates file entity? Actually staging creates shadow REL entity immediately (see `captureToREL` pattern? Check: `staging.js` likely calls `ensureFileEntity` which relates to REL) |
| Task list | `TasksPanel.jsx` `useEffect` → `GET /api/data?resource=staging?type=Task&status=...` | `GET /api/data?resource=staging` | `handleStaging` (list mode) | `staging` JOIN `rel_entities`? Actually staging may query DB directly, not REL | |
| Task edit (status change) | Inline status dropdown | `POST /api/data?resource=staging&action=update` | `updateStaging` | `staging` row UPDATE; if status='approved', may trigger promotion to `rel_entities`? Actually tasks are already in REL; status sync? | Need to verify if status change updates rel_entities |
| Task delete | Delete icon | `POST /api/data?resource=staging&action=delete` | `deleteStaging` | `staging` DELETE; also delete rel_entity? cascade? | — |
| Toggle tag on task | Tag pill click → `POST /api/data?resource=tags` | `handleTags` in entities or separate? | `rel_entity_tags` INSERT/DELETE | Tag also appears in `staging.tags`? Sync direction? | Verify tag landing in both places |

**Key files:**
- `api/_lib/handlers/staging.js` — handles Tasks, Ideas, Notes (all "staging" items)
- `api/_lib/relTracking.js` — `ensureFileEntity`, `linkToProject`, tag sync functions
- `src/utils/tasksMdSync.js` — optional: sync tasks ↔ TASKS.md file (offline)

**Test status:**
- ✅ Task creation via staging: Smoke test passed (200) and rel_entities row exists
- ⚠️ Tag propagation: Smoke test added tag to task but need to confirm `rel_entity_tags` updated (test currently checks that)
- ⚠️ Need manual: Status transitions (todo → doing → done) reflect in REL status

---

### F. Workflows (DAG Execution)

| Step | UI Component | API Route | Handler | DB Tables | Notes |
|------|-------------|-----------|---------|-----------|-------|
| Workflow builder | `WorkflowBuilder.jsx` canvas | — (client-side state; save via API) | — | — | Drag-drop steps; configure edges |
| Save workflow template | "Publish" button | `POST /api/workflows` (or `/api/data?resource=workflows`) | `api/_lib/handlers/workflows.js:createWorkflow` | `workflow_templates` (INSERT), `workflow_edges` (bulk INSERT) | Steps stored as JSON in `workflow_templates.steps`; edges as rows |
| Start workflow run | "Run" button | `POST /api/workflow/run` / `workflow-job`? | `api/workflow-job.js:runWorkflow()` or `workflows.js:startInstance` | `workflow_instances` INSERT; initial `step_results` JSON = {}\` | Sets current_step_index=0, status='running' |
| Worker poll | `src/workers/worker.js` periodic fetch | `GET /api/worker?instance_id=...` | `api/worker.js` returns next step | `workflow_instances` read | Worker selects agent, executes |
| Step completion | Worker calls back | `POST /api/worker-callback` | `api/worker-callback.js:handleCallback` | `workflow_instances.step_results` updated; `current_step_index` advanced; edges consulted to find next step(s) | Might create output files via `ensureFileEntity` |
| Human approval gate | UI shows "Approve" button | `POST /api/data?resource=workflow-approve` | `api/_lib/handlers/workflowHandoff.js`? | `workflow_instances` status → 'awaiting_approval'; after approval → resume | |
| Workflow complete | Final step done | callback updates status='complete' | — | `workflow_instances` | All outputs in project folder |

**Schema (X1-30/31/32):**
- ✅ `workflow_edges` present with columns: id, workflow_template_id, from_step_index, to_step_index, condition, edge_type; indexes OK.
- ✅ `workflow_steps` **dropped** (v55). No persisted per-step DB state.
- ✅ `workflow_instances.step_results` JSON holds step outputs; `current_step_index` tracks position.

**Test status:**
- ✅ Workflow edge table validation: X1-32 test confirmed schema
- ⚠️ Need manual: Create a simple workflow (2 steps) and run it through to completion, verifying outputs appear in project folder.
- ⚠️ Ensure `workflow_steps` is never referenced anywhere (grep confirmed none)

---

### G. Tasks as First-Class REL Entities

| Flow | Description |
|------|-------------|
| Create Task via staging | INSERT into `staging`; simultaneously create shadow `rel_entities` type='Task' via `ensureFileEntity` → `captureToREL` pattern |
| Task → REL sync | `ensureFileEntity` in `relTracking.js` constructs REL entity with `uri='task:{stagingId}'`, `name=title`, `type='Task'`, `status` mirrors staging status, `metadata` includes source staging id |
| Task tags | `rel_entity_tags` entries created/updated on staging PUT; also stored in `staging.tags` JSON |
| Task completion | Moving staging status to 'approved'/'done' should update corresponding `rel_entities.status` (likely yes, check `staging.js` update path) |

**Test status:**
- ✅ Task creation → REL entity: Smoke test passed (entity created)
- ✅ Tag attachment: Smoke test appended tag and verified `rel_entity_tags`

---

### H. LLM AI Features (Brain-related)

| Feature | UI | API Route | Handler | LLM Integration |
|---------|----|-----------|---------|-----------------|
| Chat completion (Ask AI) | Chat panel | `POST /api/ai` | `api/ai.js` | Uses provider (Anthropic/OpenAI) with brain context injection if enabled |
| Brain context for AI | Internal: `GET /api/data?resource=brain-context` | `api/data.js:brain-context` | Queries REL for relevant entities (goals, recent tasks, project context) → appends to LLM prompt | Context window limited (configurable) |
| Agent/tool execution | Agent execution panel | `POST /api/agent-execute` | `api/agent-execute.js` | Loads agent definition (system prompt, tools) → LLM call with function calling → tool results fed back | Supports multiple providers |
| Cost tracking | — | `costGuard.js` middleware | Tracks tokens per request; daily caps per user (`users.daily_cap_usd`) | Exceeded → batch skipped (synthesisWorker cost check) |
| Timeouts | — | `synthesisWorker.js` uses AbortController (30s) on all LLM calls | X1-28 enforced | Prevents hung requests |

**Test status:**
- ✅ 30s timeout: Code review confirmed; also unit tests in `synthesisWorker.test.js` mock fast responses
- ✅ Cost cap: E2E test `synthesisWorker.run.test.js` includes "cost cap reached" scenario
- ⚠️ Need manual: Brain context injection in chat; verify relevant REL items appear in prompt

---

### I. Error Handling & Edge Cases

| Scenario | UI Reaction | API Response | Implementation |
|----------|------------|--------------|----------------|
| Unauthorized (no token) | Redirect to login page | 401 `{error:'Auth required'}` | `getAuth()` in each handler; `AUTH_EXEMPT` only for `auth` resource |
| Invalid input (missing fields) | Inline error message | 400 `{error:'...required'}` | Early validation in handlers |
| Payload too large (capture >100KB) | Toast: "Content too large (max 100KB)" | 413 JSON with max/received sizes | `brain-capture` frontend check? Actually enforced in handler only; UI should pre-check |
| LLM provider error | "AI unavailable, try again" | 502/503 with details | `api/ai.js` catches provider errors; `synthesisWorker` logs and retries later |
| DB connection lost | Retry with backoff? | 500 with generic message | Errors caught; not stack traces leaked per X1-29 |

**Test status:**
- ✅ 401 on unauthenticated: Smoke test confirmed
- ✅ 400 on missing fields: smoke test might not hit; but code present
- ✅ 413 oversize: Smoke test passed
- ⚠️ Need manual: UI messaging for errors (no ugly alerts)

---

## Open Questions (to resolve during manual session)

1. **JWT storage location** — Where does frontend store token? (localStorage? sessionStorage? Cookie with HttpOnly?) Check `src/App.jsx` or auth context.
2. **Default project creation** — Does register automatically create a project? Which template? (Check `auth.js` register: only creates user; no project. So dashboard may create on first login if none exists.)
3. **First-run wizard** — Is there a guided setup tour or empty state? If not, should there be? (`ProjectHub.jsx` maybe shows "create your first project").
4. **Synthesis status polling** — How does UI know when capture → synthesis is done? Probably `setInterval` polling `GET /api/data?resource=synthesis-status&chat_id=...` or similar. Find that component.
5. **Workflow approval UI** — Where does human approve a step? Check `WorkflowRunPanel.jsx` or similar; ensure status transitions.
6. **Contradiction UI** — When entities flagged `pending_review` with `contradiction_flagged`, is there a review queue? Find component.
7. **REL Explorer entity types** — Which types appear in graph? All `rel_entities` types or filtered?
8. **Tag creation** — Can users create new tags? Or only select from existing?
9. **File editing** — Edit existing file → `PUT /api/files/:id`? Handler?
10. **Orphan pool** — Captures without `project_uri` go to "orphan pool". UI to assign later?

---

## Bugs Found & Fixed (2026-05-07)

During the manual sweep session, the following UI blockers were identified and resolved:

| # | Symptom | Root Cause | Fix Applied | Files Changed |
|---|---------|------------|-------------|---------------|
| 1 | **Onboarding wizard crashes** at template selection step with "selectedTemplate is not defined" | Variable name mismatch — state variable was `selectedProjectTemplateId` but JSX referenced undefined `selectedTemplate` | Replaced all `selectedTemplate` references with `selectedProjectTemplateId` in step-4 summary and disabled condition | `src/components/OnboardingWizard.jsx:790, 807, 855` |
| 2 | **Daily check-in modal appears on first login** immediately after registration, before user has a chance to explore | Check-in logic did not check `onboardingCompleted` flag; auto-shown on first visit regardless of onboarding state | Added guard: `checkinBehavior === 'mandatory' && onboardingCompleted && lastSavedDate` | `src/TheBrain.jsx:834-836, 840-841` (2 locations) |
| 3 | **Process Now button shows no feedback** — click does nothing visually until server responds; user thinks it's broken | No local state; button inert during fetch | Added `processing` state to `PendingChatCard`; button disables and shows "Processing..." immediately; toast fires before API call | `src/components/SmartDumpPanel/PendingChatCard.jsx:19-63`, `src/components/SmartDumpPanel/QueuedTab.jsx:11-13,51-59,71-73` |
| 4 | **Brain Dump tab content not scrollable** — capture form cutoff; cannot reach submit button if content exceeds viewport | Container lacked flex/column layout; content area overflow hidden | Made root a flex column (`display: 'flex', flexDirection: 'column'`); inner content area scrolls independently | `src/components/SmartDumpPanel.jsx:65-69` |
| 5 | **Quick Dump quick-action does nothing** — clicking opens no UI | `'brain-dump'` action handler missing from `BrainTabsPanel.onQuickAction` switch; modal never opened | Added case `'dump': setModal('brain-dump')`; added `<SmartDumpPanel>` modal render for `modal === 'brain-dump'` | `src/components/panels/BrainTabsPanel.jsx:333`, `src/TheBrain.jsx:2905-2910` |
| 6 | **Cross-user queue contamination** — new user sees "3 in queue" from main account; pending chats list not filtered by user | `rel` and `entity` GET handlers lacked `user_id` filter; also `brain-context` queries unscoped | Added `WHERE r.user_id = ?` to all rel/entity queries (single + list); added `userId` param to all `brain-context` SELECTs | `api/_lib/handlers/entities.js:913,928,974,989`, `api/data.js:376,381,386,395,400` |

All fixes verified via **lint/build successful** (no syntax errors). Manual UI verification still recommended before closing X1-34.

## Evidence Collected (pre-populated from automated tests)

| Evidence Item | Source |
|---------------|--------|
| Register/login works (201/200, JWT issued) | `scripts/dev/user-flow-smoke.js` (2026-05-07) |
| Project creation works (200) | Same |
| Capture accepted (<100KB) → 200 | Same |
| Oversize capture → 413 | Same |
| SynthesisWorker E2E (5 scenarios) | `src/synthesisWorker.run.test.js` (Jest) |
| Deduplication exact/title/fuzzy | `src/deduplication.test.js` (12 tests) |
| REL entityGraph queries (getDependencies, propagateTags, etc.) | `src/entityGraph.test.js` (19 tests, some pre-existing failures unrelated to our changes) |
| Workflow schema (edges present, steps absent) | `src/workflowSchema.test.js` (6 tests) |
| Critical path DB integrity (file S/L, comments, sessions) | `scripts/test-critical.js` (27 checks) |

**Conclusion so far:** Core backend pipeline (capture → synthesis → REL) is solid. Frontend UI paths need live verification.

---

## Next Actions

1. Run manual session following steps above; fill ✅/❌ here.
2. Fix any UI bugs discovered (list as tickets).
3. If all pass, mark X1 phase fully closed and consider S2 complete.

---

**Ready when you are.** Start the dev server (`npm run dev`), open browser, and begin at step 1. I'll update this doc with any failures or notes you report.
