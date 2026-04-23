---
last_updated: 2026-04-24T01:40:00+08:00
---

## Session: 2026-04-24 — Staging Actions Fix & Continued Debugging

**What:** Fixed missing `updateStagingStatus` prop causing Staging tab buttons (Approve/Reject/Defer) to throw `ReferenceError` and do nothing. Continued systematic debugging of remaining tabs.

**Bugs fixed:**

13. **Staging actions broken** — approve/reject/defer buttons did nothing due to missing function in context (commit `ba0fb4f`)

**Root cause:**

- `BrainTabsPanel.jsx` called `updateStagingStatus(item.id, s)` for staging item actions.
- `TheBrain.jsx` did not include `updateStagingStatus` in the `ctx` object passed to `BrainTabsPanel`.
- Function was in `useStagingOps` and passed to `HubEditorPanel`, but not to `BrainTabsPanel`.

**Fix:**

- Added `updateStagingStatus` to both:
  - `BrainTabsPanel.jsx` destructured `ctx` props
  - `TheBrain.jsx` spread when rendering `BrainTabsPanel`

**Files changed:**

- `src/TheBrain.jsx`
- `src/components/panels/BrainTabsPanel.jsx`

**Commits:** `ba0fb4f`

**Next:** Continue tab-by-tab UI audit (Projects, Tasks, etc.) to catch any remaining missing props or bugs.

---

## Session: 2026-04-23 — Orphaned waiting_for_worker & Ghost Pending Jobs Fix

**What:** Fixed Provider Test UI, orphan cleanup, aborted status, rate limits, Weekly Review aggregation, REL Entries display, then consolidated documentation. Finally, addressed Ideas tab: added project linking on creation and "Promote to Staging" button for enrichment.

**Bugs fixed:**

1. **Provider Test UI completely broken** — endpoint mismatch, corrupted backend, no timeout, CORS, missing response mapping (commit `f3995c4`)
2. **My Tasks Show All missing** — REL tasks not merged (commit `f3995c4`)
3. **Orphan cleanup reports 0** — stale running instances not removed (commit `f3995c4`)
4. **Aborted workflows show "Running"** — missing status badge (commit `f3995c4`)
5. **Page load rate limit 429** — raised to 100 (commit `f3995c4`)
6. **Template duplicates** — data cleanup verified (commit `f3995c4`)
7. **REL Entries tab blank** — missing handler (commit `593f069`)
8. **Weekly Review blank stats** — aggregation + hotfix (commits `9993f19` → `21ff4e3`)

**Idea banking improvements:**

- Added `project_id` column to `ideas` table (migration v41)
- Ideas now auto-link to current focus project on creation (REL `part_of` link)
- Added "Promote to Staging" button on idea cards → creates staging item linking to same project
- Updated `useSessionOps.addIdea` to pass `project_id`
- Enhanced `staging.js` handler to accept `project_id` and create REL project link

**Files changed:**

- `api/_lib/handlers/staging.js`
- `src/hooks/useSessionOps.js`
- `src/components/panels/BrainTabsPanel.jsx`
- `scripts/migrate.js`, `scripts/get-test-token.js`
- Plus earlier bug fixes: `api/data.js`, `api/_lib/handlers/workflows.js`, `api/_lib/cors.js`, `src/components/ProviderDiagnostics.jsx`, `src/components/ProviderTest.jsx`, `src/components/WorkflowStatusBadge.jsx`, `src/hooks/useTaskOps.js`
- Documentation: `.planning/CHRONOLOGICAL.md`, `.planning/SESSION.md`, `.planning/STATE.md`, `.planning/COMMIT_HISTORY.md`

**Commits (reverse chronological):** `1ac8d11` → `21ff4e3` → `65a1525` → `9993f19` → `593f069` → `f3995c4` (major provider fix), plus uncommitted work (Idea Banking)

**What:** Fixed Provider Test UI, orphan cleanup, aborted status, rate limits, Weekly Review aggregation, REL Entries display, then consolidated documentation. Finally, addressed Ideas tab: added project linking on creation and "Promote to Staging" button for enrichment.

**Bugs fixed:**

1. **Provider Test UI completely broken** — endpoint mismatch, corrupted backend, no timeout, CORS, missing response mapping (commit `f3995c4`)
2. **My Tasks Show All missing** — REL tasks not merged (commit `f3995c4`)
3. **Orphan cleanup reports 0** — stale running instances not removed (commit `f3995c4`)
4. **Aborted workflows show "Running"** — missing status badge (commit `f3995c4`)
5. **Page load rate limit 429** — raised to 100 (commit `f3995c4`)
6. **Template duplicates** — data cleanup verified (commit `f3995c4`)
7. **REL Entries tab blank** — missing handler (commit `593f069`)
8. **Weekly Review blank stats** — aggregation + hotfix (commits `9993f19` → `21ff4e3`)

**Idea banking improvements:**

- Added `project_id` column to `ideas` table (migration v41)
- Ideas now auto-link to current focus project on creation (REL `part_of` link)
- Added "Promote to Staging" button on idea cards → creates staging item linking to same project
- Updated `useSessionOps.addIdea` to pass `project_id`
- Enhanced `staging.js` handler to accept `project_id` and create REL project link

**Files changed:**

- `api/_lib/handlers/staging.js`
- `src/hooks/useSessionOps.js`
- `src/components/panels/BrainTabsPanel.jsx`
- `scripts/migrate.js`, `scripts/get-test-token.js`
- Plus earlier bug fixes: `api/data.js`, `api/_lib/handlers/workflows.js`, `api/_lib/cors.js`, `src/components/ProviderDiagnostics.jsx`, `src/components/ProviderTest.jsx`, `src/components/WorkflowStatusBadge.jsx`, `src/hooks/useTaskOps.js`
- Documentation: `.planning/CHRONOLOGICAL.md`, `.planning/SESSION.md`, `.planning/STATE.md`, `.planning/COMMIT_HISTORY.md`

**Commits (reverse chronological):** `1ac8d11` → `21ff4e3` → `65a1525` → `9993f19` → `593f069` → `f3995c4` (major provider fix), plus uncommitted work (Idea Banking)

**Next:** Continue tab-by-tab audit; check for any remaining UI bugs in other tabs (Staging, Tasks, Projects, etc.).

---

## Session: 2026-04-23 — Orphaned waiting_for_worker & Ghost Pending Jobs Fix

**What:** Resolved phantom "pending jobs" count in Worker Status caused by orphaned `job_queue` entries. Also fixed missing UI actions and added comprehensive workflow/job cleanup.

**Bugs fixed:**

9. **Ghost pending jobs count** — Worker Status showed non-existent pending jobs (commit `1259055`)
10. **Missing instance delete** — no manual removal option in Instances tab (commit `0adcdd5`)
11. **Missing setShowIdeaModal** — Idea edit modal crash (commit `171b13c`)
12. **Missing handleDeleteIdea** — Delete button in modal undefined (commit `1225391`)

**Key fixes:**

- Workflow DELETE cascades to `job_queue` (prevents future orphans)
- `cleanup-stale` now purges `job_queue` orphans via `workflow_id NOT IN` sweep
- Added `waiting_for_worker` badge + stale cleanup
- Manual delete button added to `WorkflowList`

**Files changed:**

- `api/_lib/handlers/workflows.js` (cascades + orphan sweep)
- `src/components/WorkflowList.jsx` (delete button)
- `src/components/WorkflowRunner.jsx` (status colors + controls)
- `src/components/WorkflowStatusBadge.jsx` (status config)
- `src/TheBrain.jsx` (state)
- `src/components/panels/BrainTabsPanel.jsx` (handler)

**Commits:** `1259055` → `0adcdd5` → `171b13c` → `1225391`

**Next:** Refresh browser; verify Worker Status "pending jobs" now accurate.

---

## Session: 2026-04-23 — Orphaned waiting_for_worker Fixes

**What:** Fixed orphaned `waiting_for_worker` workflows (stuck in queue), added manual delete action to Instances tab, and resolved missing modal state/handler bugs from earlier commit.

**Bugs fixed:**

9. **Ghost waiting_for_worker workflows** — displayed as "Running", not cleaned by orphan cleanup (commit `0adcdd5`)
10. **Missing delete in Instances tab** — no way to remove stuck workflows manually (commit `0adcdd5`)
11. **Missing setShowIdeaModal** — Idea edit modal could not open (commit `171b13c`)
12. **Missing handleDeleteIdea** — Delete button in modal threw error (commit `1225391`)

**Files changed:**

- `src/TheBrain.jsx`
- `src/components/panels/BrainTabsPanel.jsx`
- `src/components/WorkflowStatusBadge.jsx`
- `src/components/WorkflowRunner.jsx`
- `src/components/WorkflowList.jsx`
- `api/_lib/handlers/workflows.js`

**Commits (reverse chronological):** `0adcdd5` → `171b13c` → `1225391`

---
