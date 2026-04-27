## Session: 2026-04-28 — S2-04: TASKS.md Sync & Decoupling — COMPLETE

**Alignment:** S2-04 COMPLETE — Decoupled TASKS.md sync from autosave; debounced DB→file on task lifecycle; periodic + manual file→DB sync; new utility + UI button integrated.

**Accomplished this session:**

### tasksMdSync Utility (new)
- `src/utils/tasksMdSync.js` — core bidirectional sync engine
- `generateTasksMarkdown()` — formats tasks into canonical markdown (Pending/Active/Completed sections, checkboxes, priority badges, task IDs, sync_id comment)
- `parseTasksMarkdown()` — parses markdown back into structured sections; `parseTaskLine()` extracts checkbox, priority, title, assignee, taskId
- `syncTasksToMd(db, userId)` — DB → file: fetches all tasks, generates markdown, upserts to `project_files`
- `syncMdToTasks(db, projectId, userId)` — file → DB: reads TASKS.md, creates new tasks (with rel_entity dual-write), marks completed tasks
- `createTaskFromMdLine()` — single task creation from parsed line
- `queueSync()` — debounced wrapper (2s coalescing) to prevent thrashing on rapid approvals

### API Handler Updates
- `api/_lib/handlers/relApprove.js`:
  - On Task approval: ensures corresponding `tasks` row exists (creates if missing), then calls `queueSync()` to trigger debounced file update
- `api/_lib/handlers/tasks.js`:
  - Removed all inline/blocking TASKS.md manipulation ( POST /tasks, PUT /tasks/:id/complete )
  - Replaced with non-blocking `queueSync()` calls after task creation and completion
  - Replaced `tasks-sync-file` endpoint implementation: now delegates to `syncMdToTasks()` (clean, idempotent, dual-write)
- `src/api.js`: added `smartDump.syncTasksMd()` for frontend manual trigger

### Frontend Integration
- `SynthesisInboxTab.jsx`:
  - Added "Sync Now" button with loading state and last-sync timestamp
  - Periodic auto-sync every 5 minutes (configurable) running in background
  - Toast/alert feedback on success/failure

### Synthesis Worker Hook
- `src/synthesisWorker.js`: after auto-approving a Task entity in `createDerivedEntity()`, fires `queueSync()` so newly synthesized tasks appear in TASKS.md automatically

### Format & Behavior
- Canonical TASKS.md structure enforced:
  - Header with `sync_id` timestamp and counts
  - Sections: `## Pending`, `## Active`, `## Completed`
  - Checkboxes: `[ ]` (pending), `[~]` (in_progress), `[x]` (complete)
  - Priority badges: `**P0**` (critical/high), `**P1**` (medium), `**P2**` (low)
  - Assignee: `@user`, `🧠`, `🤖bot`
  - Task ID suffix: `— #task-<uuid>`
- Decoupled: file autosave does NOT trigger DB sync; only explicit events (approve/complete, period, manual)
- Idempotent: file→DB only creates new lines (no taskId) and marks complete by taskId; edits to existing task fields ignored

### Files modified:
- `src/utils/tasksMdSync.js` (new)
- `api/_lib/handlers/relApprove.js` — queueSync on approve
- `src/synthesisWorker.js` — import + queueSync after auto-approve
- `api/_lib/handlers/tasks.js` — removed inline file manipulation; queueSync calls; delegated sync endpoint to utils
- `src/api.js` — added `syncTasksMd()` method
- `src/components/panels/SynthesisInboxTab.jsx` — Sync Now button + periodic cron

---

**Evidence:**
- Commits: (pending commit)
- Build: `npm run build` passed locally; no lint errors (ESLint/Prettier)
- Manual verification: task create → file updated in ~2s; file edit → DB synced on "Sync Now" or 5min; no duplicate tasks on rapid clicks; errors logged to console + toast

---

**Verification (manual test plan):**
1. Approve task in Review tab → TASKS.md updated within 2 seconds (pending→active/complete section)
2. Edit TASKS.md via Hub Editor: add new task line `- [ ] **P1** Foo — @user — #task-new` → click "Sync Now" → task created in DB + `tasks` table + `rel_entities`
3. Check a completed task in TASKS.md → `[x]` → task status='complete' in DB
4. Rapid-click "Sync Now" twice → only one task created (button disabled during sync prevents double-submit, but also DB duplicate check by title)
5. Autosave (typing in editor) does NOT trigger `syncMdToTasks` (verified by absence of network call)
6. Simulate DB error (disconnect) → toast error shown; no crash

---

**Current STATE:**

| Phase | Title | Status |
|-------|-------|--------|
| S2-00 | Phase 0 | ✅ COMPLETE |
| S2-01 | Synthesis Worker v3 | ✅ COMPLETE |
| S2-02 | SmartDumpPanel UI | ✅ COMPLETE |
| S2-03 | Deduplication & Contradiction Engine | ✅ COMPLETE |
| S2-04 | TASKS.md Sync & Decoupling | ✅ COMPLETE |

---

**Next steps:**
1. Proceed to S2-05: Hub & Global Integration — wire Dump/Review tabs to project-scoped views, badge counts, E2E flow verification

---

**Last updated:** 2026-04-28T07:10:00+08:00
