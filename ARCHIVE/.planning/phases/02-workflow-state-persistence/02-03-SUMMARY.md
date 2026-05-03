---
phase: 02-workflow-state-persistence
plan: 03
subsystem: api
tags: [workflow, mysql, cold-start]

# Dependency graph
requires:
  - phase: 02-02
    provides: last_activity_at field on workflow_instances, stale query endpoint
provides:
  - Manual pause/resume with full state preservation
  - Orphan detection on startup with auto-resume
  - Extended resumeWorkflow handling paused + running statuses

affects:
  - Phase 2 plans
  - Frontend workflow UI (Plan 02-04)

# Tech tracking
tech-stack:
  added: []
  patterns: [lazy initialization for serverless orphan recovery]

key-files:
  created:
    - api/_lib/startup.js
  modified:
    - api/_lib/handlers/workflows.js
    - api/_lib/handlers/trust.js
    - api/data.js

key-decisions:
  - 'Using lazy init pattern for orphan recovery: runs on first API call after cold start, not blocking server startup'
  - 'resumed_via field tracks which path triggered resumption: trust_approval, manual_resume, or orphan_recovery'

patterns-established:
  - 'Lazy startup: Single-flag pattern to run one-time initialization on serverless cold start'
  - "Per-orphan try/catch: One failure doesn't block recovery of other orphans"

requirements-completed: [WF-01]

# Metrics
duration: 15min
completed: 2026-04-07
---

# Phase 2 Plan 3: Manual Pause/Resume with Orphan Detection Summary

**Cold-start resumption system with manual pause/resume and on-startup orphan auto-recovery**

## What Was Built

### 1. Enhanced Manual Pause (workflows.js)

The pause action now:

- Verifies user ownership before allowing pause
- Only allows pause if current workflow status is 'running' (400 error for other statuses)
- Sets status='paused' and updates last_activity_at and updated_at timestamps
- Does NOT clear step_results or current_step_index — these are the resumption anchors
- Returns the updated instance in the response body with current state

### 2. Enhanced Manual Resume (workflows.js)

The resume action now:

- Verifies user ownership before allowing resume
- Only allows resume if current workflow status is 'paused' (400 error for other statuses)
- Sets status='running' and updates last_activity_at and updated_at
- Does NOT reset current_step_index — executor reads it from DB to resume from correct step
- Returns the updated instance in the response body showing which step it will resume from

### 3. Extended resumeWorkflow (trust.js)

The resumeWorkflow function now handles three resume paths:

- **awaiting_approval**: Trust gate approval path (existing logic, clears pending_gate)
- **paused**: Manual resume path (new, just flips status to running)
- **running**: Orphan/cold-start recovery path (new, updates last_activity_at)

All paths:

- Update last_activity_at on transition to running
- Record to execution_log with resumed_via field
- Return { success, resumed_from_step, resumed_via }

### 4. On-Startup Orphan Detection (startup.js)

Created api/\_lib/startup.js with:

- `runOrphanRecovery(db)` function that queries stale workflows using configurable threshold (env var STALE_WORKFLOW_THRESHOLD_MINUTES, default 30 minutes)
- For each stale workflow (status='running' with no recent activity), calls resumeWorkflow with resumeType='orphan_recovery'
- Per-orphan try/catch prevents one failure from blocking others
- Logs summary: `[startup] orphan recovery: X resumed, Y failed`
- `initStartup(db)` that calls runOrphanRecovery non-blocking (.catch() handler)

Wired into data.js via lazy initialization:

- Flag `startupRan = false` at module level
- On first request after cold start, runs initStartup(db) but doesn't await it (non-blocking)
- Subsequent requests skip startup init

## Threat Mitigations

| Flag     | Component                | Mitigation                                                   |
| -------- | ------------------------ | ------------------------------------------------------------ |
| T-02-03a | status change to running | User ownership verified before pause/resume                  |
| T-02-03b | orphan auto-resume       | resumeWorkflow called in try/catch per-orphan                |
| T-02-03c | startup orphan loop      | Per-resume try/catch prevents one bad workflow from aborting |
| T-02-03d | resumed_via in exec log  | Field set server-side only, never accepted from client input |

## Key Implementation Details

- **STALE_WORKFLOW_THRESHOLD_MINUTES**: Default 30 minutes (env var). 5 min is too short for heavy AI steps that might timeout mid-execution.
- **Execution log format**: `Resumed via: {resumed_via} at step {current_step_index}`
- **Vercel serverless pattern**: Lazy init runs on first API call after cold start, doesn't block response

## Verification Checklist

- [x] Manual pause sets status='paused', preserves step_results and current_step_index
- [x] Manual resume sets status='running', preserves current_step_index
- [x] resumeWorkflow handles 'paused' and 'running' statuses without erroring
- [x] execution_log records correct resumed_via value for each path
- [x] Startup orphan recovery runs non-blocking after DB ready
- [x] STALE_WORKFLOW_THRESHOLD_MINUTES env var controls threshold (default 30)
- [x] Failed resume in startup loop does not abort recovery of other workflows

---

## Commits

- **8dd0644**: feat(02-03): add manual pause/resume with state preservation and orphan detection

**Duration**: ~15 minutes

**Self-Check**: PASSED - All modified files pass syntax check, commits created correctly
