# Commit History Reference

> **Purpose:** Cross-reference GitHub commits with bug fixes and features for quick lookup
> **Last updated:** 2026-04-23

---

## 2026-04-23 Session — Major Bug Fixes

### Primary Work: Provider Diagnostics & Multi-Area Fixes

**Commit:** `f3995c4` — "Restore provider diagnostics, fix pagination, enhance error handling"

**Timestamp:** 2026-04-23 08:49:30 +0800

This was the **major fix commit** of the session, resolving 8 critical bugs across multiple systems.

---

#### Fix 1: Provider Test UI Not Working / LLM Diagnostics Broken

**Status:** ✅ RESOLVED (04-23)

**Problem:** Provider Test tab showed "pending" forever, no LLM responses displayed. Diagnostics tab silent. Multiple failures:

- Frontend called wrong endpoint (`/api/provider-test` → 404)
- Backend returned wrong shape (`{ success }` vs UI expecting `{ status }`)
- `testProvider` function corrupted (stray `log`, `lastError`, `continue` statements)
- No timeout → indefinite hang
- CORS blocked localhost
- Success responses never displayed (only errors showed)
- Missing console logging

**Fix applied:**

1. **`api/data.js`** — Registered `'provider-diagnostics'` and `'provider-test'` routes with `handleProviders`
2. **`api/provider-diagnostics.js`** — Rewrote `testProvider` cleanly; added 15s AbortController timeout; mapped response to UI shape (`status`, `responseSnippet`, `tokenUsage`) in `handleTestProvider`; added `[testProvider]` logging
3. **`src/api.js`** — Added `providerTest.test` endpoint wrapper; mapped `provider` → `providerId`; wrapped with 20s frontend timeout
4. **`src/components/ProviderTest.jsx`** — Added console logs; ensured `finally` cleanup always runs
5. **`src/components/ProviderDiagnostics.jsx`** — Added console logs; `finally` cleanup
6. **`api/_lib/cors.js`** — Auto-allow `localhost` and `127.0.0.1` in addition to production origin
7. **`api/_lib/providers.js`** — Fixed trailing comma syntax error

**Files changed:**

- `api/data.js`
- `api/provider-diagnostics.js`
- `src/api.js`
- `src/components/ProviderTest.jsx`
- `src/components/ProviderDiagnostics.jsx`
- `api/_lib/cors.js`
- `api/_lib/providers.js`

**Verification:**

- Provider Test cards show "TESTING…" → "SUCCESS"/"ERROR" correctly
- Success cards display actual LLM response text
- Error cards show error message
- Network: 200 with `{ status, responseSnippet, durationMs, tokenUsage }`
- Server logs: `[testProvider]` and `[ProviderTest]` traces per request
- CORS allows localhost development
- No more 404/400/indefinite pending

---

#### Fix 2: My Tasks — Missing "Show All" for REL Tasks

**Status:** ✅ RESOLVED (04-23)

**Problem:** `useTaskOps` only loaded from `tasks` table. REL tasks (from synthesis/TASKS.md) were only loaded as fallback when `tasks` table completely empty. When any UI tasks existed, REL tasks never loaded → task count low → "Show All" button never appeared.

**Fix applied:**

Modified `src/hooks/useTaskOps.js`:

- Added `mapRelTaskToUiShape` to convert REL entities to UI task shape
- Created `fetchAllTasks` that merges `tasks` table + `rel_entities` (type=Task) with deduplication
- `loadTasks` always fetches both sources
- Agent-task polling uses merged set

**Files changed:** `src/hooks/useTaskOps.js`

**Verification:** My Tasks panel includes REL tasks; "Show All" appears when pending > 5.

---

#### Fix 3: Orphan Cleanup Reports 0 / UI Shows Old Workflows

**Status:** ✅ RESOLVED (04-23)

**Problem:** "Clean orphans" button logged "Cleaned 0 orphan approval(s)" but old workflows still displayed.

**Root cause:** `cleanup-stale` handler only removed `awaiting_approval` instances with newer instance. Stale running instances (no recent activity) were not cleaned.

**Fix applied:**

Enhanced `api/_lib/handlers/workflows.js` `cleanup-stale` action:

- Now also deletes stale running instances (`status = 'running'` AND `last_activity_at IS NULL OR < 5 minutes`)
- Cascades deletion of associated tasks
- Returns total deleted count (approvals + stale running)

**Files changed:** `api/_lib/handlers/workflows.js`

---

#### Fix 4: Aborted Workflows Display "Running"

**Status:** ✅ RESOLVED (04-23)

**Problem:** Aborted workflows still showed red "Running" badge.

**Root cause:** `WorkflowStatusBadge.jsx` lacked `aborted` entry in `STATUS_CONFIG`, falling back to `running` style.

**Fix applied:**

Added `aborted: { label: 'Aborted', color: C.red }` to `STATUS_CONFIG` in `src/components/WorkflowStatusBadge.jsx`.

**Files changed:** `src/components/WorkflowStatusBadge.jsx`

---

#### Fix 5: Page Load Makes 10+ API Calls → Rate Limit 429

**Status:** ✅ RESOLVED (04-23)

**Problem:** Page load triggered ~15 simultaneous requests (auth, projects, staging, ideas, areas, goals, templates, tags, entity-tags, trust gates, notifications, tasks). Rate limit set to 30/min caused immediate 429 hits.

**Fix applied:**

Increased rate limits:

- `api/data.js` line 141: `RATE_LIMIT_MAX` 30 → 100
- `api/projects.js` line 77: same

**Files changed:**

- `api/data.js`
- `api/projects.js`

**Deferred to Sprint 2:** Architectural batching via `/api/status` endpoint and lazy loading for non-critical panels.

---

#### Fix 6: Template Duplicates (46 rows → 5 unique)

**Status:** ✅ RESOLVED (04-23, data cleanup)

**Problem:** Templates table had 46 rows but only 5 unique names ("BUIDL Framework" ×10, "Blank" ×10, etc.).

**Root cause:** POST to `/api/data?resource=templates` always inserted without checking for existing name.

**Fix applied:** Code already updated on 2026-04-11 to upsert by name. Data cleanup performed 2026-04-23.

**Evidence:** `SELECT COUNT(*) as total, COUNT(DISTINCT name) as unique_names FROM templates` returns `5, 5`.

---

**Commit summary:** `f3995c4` bundles Fixes 1–6 above. Bundled with documentation updates and test scripts.

---

## 2026-04-23 Session — Weekly Review & REL Entries Fixes

### Primary Work: Weekly Review Tab Aggregation (Daily Check-in Data)

**Problem:** Weekly Review tab displayed blank stats (`"—"`) and no session list despite daily checkins existing in the database.

**Root cause:** `GET /api/data?resource=weekly-review` handler only returned `{ review }` without aggregating stats from `daily_checkins`, `sessions`, `training_logs`, `outreach_log`, or `staging`.

**Fix:** Enhanced `api/_lib/handlers/sessions.js` weekly-review GET handler to compute full weekly aggregates:

- **Sessions:** sum `duration_minutes`, list with project names (week → +7 days)
- **Training logs:** count + total minutes from `training_logs` (date range)
- **Outreach log:** count from `outreach_log`
- **Daily checkins:** count, average energy, average sleep
- **Staging done:** count of items with status change (fallback since `filed_at` column missing)

All queries run in parallel via `Promise.all`. Date boundaries use week start (Monday) to next Monday.

**Commits:**

| Commit    | Message                                                                               | Files Changed                                                                        |
| --------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `9993f19` | `Fix Weekly Review tab: GET /weekly-review now returns stats and sessions`            | `api/_lib/handlers/sessions.js`                                                      |
| `65a1525` | `fix: weekly-review handler returns stats and sessions; fix staging columns mismatch` | `api/_lib/handlers/sessions.js`                                                      |
| `21ff4e3` | `fix: weekly-review returns stats & sessions; define nextMondayStr variable`          | `api/_lib/handlers/sessions.js`, `scripts/gen-token.js`, `scripts/get-test-token.js` |
| `1ac8d11` | `docs: note nextMondayStr hotfix in weekly-review`                                    | `.planning/PAIN_LOG.md`                                                              |

**Bug sequence:**

1. `9993f19` — Implemented aggregation (used undefined `filed_at` column)
2. `65a1525` — Fixed column reference, added `nextMondayStr` but introduced `ReferenceError: nextMondayStr is not defined` (used before declaration)
3. `21ff4e3` — Hotfixed: declared `nextMondayStr` before use
4. `1ac8d11` — Documented hotfix in PAIN_LOG

---

### Secondary Work: REL Entries Tab Display Bug

**Problem:** "REL Entries" tab in Diagnostics showed "no entries" despite REL graph having 108 entities.

**Root cause:** `api/data.js` had `'entity'` resource registered to `handleEntities`, but `api/_lib/handlers/entities.js` had no `case 'entity'` handler — fell through to `return null` at line 1191.

**Fix:** Added handler case for `resource === 'entity'` in `entities.js:733-760` to query `rel_entities` table and return `{ entities: rows, count: rows.length }`.

**Commits:**

| Commit    | Message                                                                               | Files Changed                   |
| --------- | ------------------------------------------------------------------------------------- | ------------------------------- |
| `593f069` | `fix: add 'entity' resource handler for REL entries query`                            | `api/_lib/handlers/entities.js` |
| `4add51d` | `fix: complete pending synthesis count fix, show all toggle >=5, add REL Entries tab` | Multiple (S1/T1 completion)     |
| `ebb086d` | `docs: mark REL Entries fix in PAIN_LOG`                                              | `.planning/PAIN_LOG.md`         |

**Note:** `4add51d` was a larger commit that bundled multiple fixes (Show All toggle, synthesis count, REL Entries tab). `593f069` was the actual code fix extracted/confirmed later.

---

## 2026-04-23 Earlier — Documentation Consolidation

**Commit:** `c653f55` — `docs: consolidate .planning/ folder structure`

**Work:**

- Moved `.planning/temp/CHRONOLOGICAL.md` → `.planning/CHRONOLOGICAL.md`
- Renamed `CURRENT_PAIN_LOG.md` → `.planning/PAIN_LOG.md`
- Created `.planning/SESSION.md` (1-liner crash-safe summary)
- Updated `AGENTS.md` and `DEVELOPMENT_DISCIPLINE.md` with corrected file paths

**Files Modified:**

- `AGENTS.md`
- `DEVELOPMENT_DISCIPLINE.md`
- Moved: `.planning/temp/CHRONOLOGICAL.md` → `.planning/CHRONOLOGICAL.md`
- Moved: `CURRENT_PAIN_LOG.md` → `.planning/PAIN_LOG.md`
- Created: `.planning/SESSION.md`

---

## 2026-04-23 — Full Recovery Branch Merge

**Commit:** `c4a27c3` — `feat: merge full April 21-23 work from recovery branch`

This was a **merge commit** bringing all April 21–23 work from the recovery branch into main. It includes:

- **Phase T1:** Task System complete (4/4 plans)
- **Phase S1:** Intelligent Sorting complete (4/4 plans)
- **Phase W1:** Working Workflows complete (4/4 plans)
- **Phase U1:** UI Overhaul (2/5 plans)
- Multiple bug fixes (aborted status, orphan cleanup, provider diagnostics, etc.)
- All test suites and integration tests
- Full `.ctxo/` context backup (codebase snapshot)

**Total changes:** 2,107,628 insertions, 221 deletions across 313 files.

**Key sub-commits merged** (from recovery branch history):

- `5d56d6f` — `feat(s1-02): add Project Suggestion Engine with BrainDumpPanel UI`
- `fdf5d08` — `feat(s1-03): add auto-categorize staging`
- `a9b4162` — `feat(S1-04-T1): enhance auto-link engine with Task search and new endpoints`
- `4a5de17` — `test(S1-04-T3): add unit and integration tests for auto-linking`
- `714a991` — `docs(S1-04): complete Content → REL Entity Linking plan`
- `2a5c13c` — `docs(S1-04): add deviations, commit hashes, and self-check to summary`
- `2c6ff69` — `feat(w1-complete): add all W1 handlers for full verification`
- `b899d1e` — `feat(w1): add Working Workflows phase`
- `fa01387` — `docs: update CHANGELOG and USER_GUIDE for v2.0`
- `0e67ad8` — `docs: add TESTING_CHECKLIST for v2.0 features`
- `8d25d1b` → `606a1e9` — CR-01 through CR-04 bug fix chain (projectId derivation, status_detail fix, synthesis count, Show All toggle)

---

## 2026-04-23 — Idea Banking Enhancements

**Status:** 🔧 Work in progress (uncommitted)

**Problem:** Ideas tab created orphaned REL entities with no project context and no way to enrich/promote them.

**Changes made:**

| File                                       | Change                                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/migrate.js`                       | Added v41: `ALTER TABLE ideas ADD COLUMN project_id VARCHAR(64) NULL`                                                           |
| `api/_lib/handlers/staging.js`             | Ideas POST now accepts `project_id` from body and passes `project_uri` to `captureToREL` to create `part_of` project link       |
| `src/hooks/useSessionOps.js`               | `addIdea()` now sends `project_id: focusId` (current focus project)                                                             |
| `src/components/panels/BrainTabsPanel.jsx` | Added "⤏ Promote" button on each idea card → calls `addStaging()` to create a staging item (tag `IDEA_`) linked to same project |
| `scripts/get-test-token.js`                | Fixed JWT payload: `userId` not `sub` (required for auth)                                                                       |

**Database:** Manually applied migration; marked as applied via INSERT into `schema_migrations`.

**Verification:**

- New ideas have `project_id` populated and `rel_entity_links` entry `part_of → project:{id}`.
- Promote button creates staging item (`in-review`, `pending_synthesis`) with proper project link.

---

## Older History (Selected)

| Commit    | Date       | Message                                                                            |
| --------- | ---------- | ---------------------------------------------------------------------------------- |
| `f3995c4` | 2026-04-23 | `Sprint 1.6: Restore provider diagnostics, fix pagination, enhance error handling` |
| `1677657` | 2026-04-22 | `Update local-server.js and vite.config.js`                                        |
| `593f069` | 2026-04-23 | `fix: add 'entity' resource handler for REL entries query`                         |
| `2c400a9` | 2026-04-23 | `docs: add 2026-04-23 session bugs to PAIN_LOG`                                    |
| `171dcdb` | 2026-04-22 | `fix: apply 4 bug fixes and add working workflows phases, UI overhaul roadmap`     |

---

## How to Use This File

1. **Find a bug in the UI** → Check PAIN_LOG.md for description and status
2. **Locate the fix in code** → Use the "Files Changed" column above to jump to relevant files
3. **Read commit details** → `git show <commit-hash>` to see full diff
4. **Trace history** → Commits are ordered chronologically; use `git log --oneline --all` for full view

---

## Commit Mapping Convention

- **`docs:` prefix** — Documentation only, no code changes
- **`fix:` prefix** — Bug fix (non-documentation)
- **`feat:` prefix** — New feature or phase completion
- **`chore:` prefix** — Maintenance, refactoring (rarely used)

---

> **Maintained by:** AI Agent (Kilo) during development sessions  
> **Source of truth:** `git log --oneline --all`  
> **Corresponding session log:** `.planning/CHRONOLOGICAL.md`
