# Phase 2: Workflow State Persistence - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-06
**Phase:** 2-workflow-state-persistence
**Areas discussed:** Cold start resumption, step output persistence, query interface, metadata completeness, REL integration notes

---

## Area 1: Cold Start Resumption Strategy

| Option             | Description                                               | Selected |
| ------------------ | --------------------------------------------------------- | -------- |
| Detect orphans     | Find workflows stuck in "running" with no recent activity | ✓        |
| Auto-resume        | System automatically resumes orphaned workflows           | ✓        |
| Manual pause       | User can manually pause a running workflow                | ✓        |
| Manual resume      | User can manually resume (fix broken function)            | ✓        |
| Partial output     | If step fails, save what was produced before failure      | ✓        |
| Multi-type support | Handle various workflow types robustly                    | ✓        |

**User's choice:** All of the above — need robust cold-start handling

**Notes:** Current resume function exists but not fully working. User confirmed:

- Orphan detection needed
- Auto-resume needed (not just manual)
- Current resume function broken
- Save partial output on failure
- Must handle multiple workflow types

---

## Area 2: Step Output Persistence Timing

| Option | Description                                  | Selected |
| ------ | -------------------------------------------- | -------- |
| A      | Immediate — persist after every step         | ✓        |
| B      | Batch — persist every N steps                |          |
| C      | Checkpoint — persist at explicit checkpoints |          |

**User's choice:** A — immediate persistence for maximum durability
**Rationale:** No matter when cold-start happens, latest state is saved

---

## Area 3: Workflow State Query Interface

| Option              | Description                    | Selected |
| ------------------- | ------------------------------ | -------- |
| Add query endpoints | status, project, stale filters | ✓        |
| Add UI element      | Workflow list view with status | ✓        |
| REL integration     | Remember to query via REL too  | ✓        |

**User's choice:** Confirm query interface + UI + note REL integration for future

**Notes:** User emphasized: "make sure we still have everything tight to the overall goal of all things can be queried and related and our brain knows all things"

---

## Area 4: Workflow Metadata Completeness

| Field            | Purpose                                              | Selected         |
| ---------------- | ---------------------------------------------------- | ---------------- |
| last_activity_at | Track last step completion time for orphan detection | ✓                |
| step_duration_ms | Track step duration                                  | Later (Phase 3+) |
| retry_count      | Track retries                                        | Later (Phase 3+) |
| error_message    | Last error                                           | Later (Phase 3+) |

**User's choice:** Add last_activity_at now

**Additional note:** User raised idea of extra REL tags for workflow knowledge:

- `uses_asset` — what assets workflow used
- `uses_guideline` — what guidelines referenced
- Similar relation types for provenance

This is noted for Phase 7 (Entity Context Injection) — not in Phase 2 scope.

---

## Area 5: Manual Pause/Resume (from updated Plan 02-03)

| Decision              | Description                                                   |
| --------------------- | ------------------------------------------------------------- |
| Manual pause          | User can pause running workflow, state fully preserved        |
| Manual resume         | User can resume from persisted current_step_index             |
| Extend resumeWorkflow | Handle paused AND running status (not only awaiting_approval) |
| Partial output        | Save step output even on failure                              |

**Confirmed in updated plan:** 02-03 adds full pause/resume with state preservation

---

## Area 6: Orphan Detection and Auto-Resume (from updated Plan 02-03)

| Decision            | Description                                   |
| ------------------- | --------------------------------------------- |
| Startup orphan scan | On startup, scan for stale workflows          |
| Auto-resume         | Automatically call resumeWorkflow for orphans |
| startup.js hook     | New file to run detection on API startup      |
| Stale threshold     | 5 minutes of no activity                      |

**Confirmed in updated plan:** 02-03 adds startup.js with orphan detection

---

## Area 7: Workflow List UI (from updated Plan 02-04)

| Feature                 | Description                       |
| ----------------------- | --------------------------------- |
| WorkflowList.jsx        | Filterable list component         |
| WorkflowStatusBadge.jsx | Status badge with stale indicator |
| WorkflowsPage.jsx       | Page wrapper with data fetching   |
| Filters                 | By status, by project             |
| Actions                 | Pause/resume buttons inline       |

**Confirmed in updated plan:** 02-04 adds full workflow management UI

---

## User Requests

1. Robust system — must handle multiple workflow types
2. REL integration — workflows should be queryable via REL (future phase)
3. All things related — maintain overall goal of brain knowing all things

---

_End of discussion log_
