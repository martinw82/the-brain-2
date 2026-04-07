---
phase: 03-workflow-retry-timeout
plan: 03
subsystem: workflow-engine
tags: [workflow, timeout, pause-resume, manual-override]
dependency_graph:
  requires:
    - WF-04: Long-running step timeout
  provides:
    - Timeout handling for normal tasks
    - Two-tier pause system
    - Manual override endpoints
  affects:
    - src/genericWorkflowRunner.js
    - api/_lib/handlers/workflows.js
    - workflow_instances table
    - workflow_steps table
tech_stack:
  added:
    - Promise.race timeout wrapper
    - StepTimeoutError class
    - pause_type ENUM column
    - timeout_seconds INT column
  patterns:
    - Two-tier timeout: normal (90s) vs long-running (pause/resume)
    - Two-tier pause: user-initiated vs worker-initiated
    - Manual override: reset-step and reset-workflow endpoints
key_files:
  created:
    - src/migrations/0015_add_timeout_pause_columns.sql
  modified:
    - src/genericWorkflowRunner.js
    - api/_lib/handlers/workflows.js
decisions:
  - D-08: Two-tier timeout - Normal tasks 90s default with override, long-running use pause/resume
  - D-09: Timeout action - mark failed, trigger retry, update status with timeout error
  - D-10: Two-tier pause - User-initiated (can resume) + Worker-initiated (auto-resume)
  - D-11: Manual override - reset step or reset entire workflow when worker stuck
metrics:
  duration: ~2 min
  completed: 2026-04-07
  tasks: 4/4
---

# Phase 3 Plan 3: Timeout Handling & Two-Tier Pause Summary

## One-Liner

Implemented timeout handling with 90s default (configurable per step) and two-tier pause system with manual override endpoints for stuck workflows.

## Completed Tasks

| Task                                                  | Commit  | Files                                             |
| ----------------------------------------------------- | ------- | ------------------------------------------------- |
| Task 1: Add timeout and pause columns migration       | 647300f | src/migrations/0015_add_timeout_pause_columns.sql |
| Task 2: Implement timeout handling in workflow runner | 3a180db | src/genericWorkflowRunner.js                      |
| Task 3: Implement two-tier pause system               | e94fc6e | src/genericWorkflowRunner.js                      |
| Task 4: Add manual override API endpoints             | e94fc6e | api/\_lib/handlers/workflows.js                   |

## Implementation Details

### 1. Migration: Timeout and Pause Columns

Created `src/migrations/0015_add_timeout_pause_columns.sql` adding:

**workflow_steps table:**

- `timeout_seconds INT DEFAULT 90` - per-step timeout (D-08)
- `is_long_running BOOLEAN DEFAULT FALSE` - flag for pause/resume tasks

**workflow_instances table:**

- `pause_type ENUM('user', 'worker')` - two-tier pause (D-10)
- `pause_reason TEXT` - reason for worker-initiated pause
- `timeout_at DATETIME` - for tracking timeout trigger

Plus indexes on `pause_type` and `timeout_at`.

### 2. Timeout Handling

Added to `src/genericWorkflowRunner.js`:

- `withTimeout()` - Promise.race wrapper that rejects after timeout
- `DEFAULT_TIMEOUT_SECONDS = 90` - D-08 default
- `StepTimeoutError` class with code `STEP_TIMEOUT`
- Modified `executeStepWithRetry()` to wrap execution in timeout for normal tasks
- Skip timeout for `is_long_running` steps - those use pause/resume
- Timeout errors trigger retry logic (goes through Plan 01 flow)

### 3. Two-Tier Pause System

Extended `processResultPackage()` in workflow runner:

- Detects `status: 'paused'` from worker
- Sets `pause_type = 'worker'` for worker-initiated pauses
- Stores `pause_reason` from worker response
- Updates `workflow_instances` table with pause_type in executeWorkflow
- User-initiated pause already exists from Phase 2

### 4. Manual Override Endpoints

Added to `api/_lib/handlers/workflows.js`:

**POST /api/data?resource=workflow-instances&id=xxx&action=reset-step&step_index=xxx**

- Clears `pause_type` (set to NULL)
- Resets `retry_count` to 0
- Clears `last_error`
- Validates user ownership before reset

**POST /api/data?resource=workflow-instances&id=xxx&action=reset**

- Clears all `pause_type` values
- Resets all step retry counts
- Sets workflow status to `ready` for re-execution
- Validates user ownership before reset

## Threat Model Compliance

| Threat ID | Component                  | Mitigation                                        | Status         |
| --------- | -------------------------- | ------------------------------------------------- | -------------- |
| T-03-04   | reset-step, reset-workflow | Validate user owns workflow before allowing reset | ✅ Implemented |

The implementation validates ownership by querying `workflow_instances` with `id = ? AND user_id = ?` before performing any reset operation.

## Verification

- [x] Migration adds timeout_seconds, is_long_running, pause_type, pause_reason columns
- [x] Normal tasks timeout after 90s (configurable), trigger retry
- [x] Long-running tasks use pause/resume, not timeout
- [x] Two-tier pause system (user vs worker)
- [x] Manual override endpoints for reset step and reset workflow

## Deviations from Plan

**None** - Plan executed exactly as written.

## Known Stubs

None - all functionality fully implemented.

## Threat Flags

| Flag | File | Description                                                                |
| ---- | ---- | -------------------------------------------------------------------------- |
| None | —    | No new security surface introduced beyond what was modeled in threat_model |

---

## Self-Check: PASSED

- [x] Migration file exists: src/migrations/0015_add_timeout_pause_columns.sql
- [x] Commits exist: 647300f, 3a180db, e94fc6e
- [x] All tasks completed: 4/4
- [x] SUMMARY.md created in plan directory
