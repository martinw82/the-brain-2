---
phase: 02-workflow-state-persistence
plan: 04
subsystem: ui
tags: [workflow, ui, listings]

# Dependency graph
requires:
  - phase: 02-03
    provides: PUT pause/resume endpoints, stale=true query
provides:
  - Workflow instance list UI with status filters
  - Manual pause/resume from UI
  - Orphaned workflow visibility

affects:
  - Users can view running/paused/completed/failed workflows
  - Orphaned workflows surfaced with warning indicator

# Tech tracking
tech-stack:
  added: [React lazy loading pattern]
  patterns: [filter tabs, summary counts, optimistic updates]

key-files:
  created:
    - src/components/WorkflowStatusBadge.jsx
    - src/components/WorkflowList.jsx
    - src/pages/WorkflowsPage.jsx
  modified:
    - src/TheBrain.jsx
    - src/components/panels/BrainTabsPanel.jsx

key-decisions:
  - 'Added as "workflow-instances" tab instead of route - matches app pattern'
  - 'Server-side stale detection reused for orphaned filter'

patterns-established:
  - 'Lazy-loaded page component via Suspense'
  - 'Parallel count fetches for summary bar'

requirements-completed: [WF-01]

# Metrics
duration: 5min
completed: 2026-04-07
---

# Phase 2 Plan 4: Workflow List UI Summary

**Workflow instance list UI with filtering, status badges, and inline pause/resume actions**

## What Was Built

### 1. WorkflowStatusBadge Component

Reusable badge that displays workflow status with color coding:

- running → blue "Running"
- paused → amber "Paused"
- completed → green "Completed"
- failed → red "Failed"
- awaiting_approval → purple "Awaiting Approval"

Shows orphaned indicator when stale=true.

### 2. WorkflowList Component

Table displaying workflow instances with columns:

- Name (from template or id)
- Project
- Status (WorkflowStatusBadge)
- Step (current/total)
- Last Activity (relative time)
- Actions (Pause/Resume buttons)

Features:

- Sort: running → paused → awaiting_approval → completed/failed
- Optimistic UI updates
- Error handling with revert on API failure
- onStatusChange callback after successful actions

### 3. WorkflowsPage

Page wrapper with:

- Summary bar: Running/Paused/Orphaned counts (parallel fetches)
- Filter tabs: All | Running | Paused | Completed | Failed | Orphaned
- Loading/empty/error states
- Retry button on error

Wired into BrainTabsPanel as "Instances" tab next to "Workflows".

## Verification

- [x] WorkflowStatusBadge renders all 5 status values correctly
- [x] Orphaned indicator shows when stale=true
- [x] WorkflowList shows correct action button per status
- [x] Pause/resume API calls use correct PUT format
- [x] WorkflowsPage filter tabs change the fetch query
- [x] Summary counts show running/paused/orphaned totals
- [x] workflow-instances tab accessible from main nav
- [x] Empty state, loading state, and error state all handled

## API Integration

- GET /api/data?resource=workflow-instances - list with filters
- GET /api/data?resource=workflow-instances&status=running - filter by status
- GET /api/data?resource=workflow-instances&stale=true - orphaned
- PUT /api/data?resource=workflow-instances&id=xxx with action=pause|resume

## Commits

- 5eb397a: feat(02-04): add WorkflowStatusBadge component
- 026a431: feat(02-04): add WorkflowList component
- 3a07301: feat(02-04): add WorkflowsPage with data fetching and filters
- 729e6ed: feat(02-04): wire WorkflowsPage into app navigation

## Self-Check

- [x] Created files exist
- [x] Modified files show in git
- [x] No syntax errors in built component files

## Known Stubs

None - all data wired to API endpoints.

## Threat Flags

None - UI only displays data returned by API, pause/resume gated by user ownership (server-side).
