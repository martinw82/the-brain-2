# Phase 2: Workflow State Persistence - Context

**Gathered:** 2026-04-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Workflow instances survive cold starts and Worker restarts. Every workflow step output is persisted immediately. Users can query workflow state through UI and API.

**Goal from ROADMAP.md:**

- Running workflow resumes from exact step on cold start
- Step outputs persist to database after each completion
- Workflow metadata (name, status, created_at, updated_at) stored in DB
- Can query all workflow instances and their current state

**Dependency:** Phase 1 (REL System Unification) — complete

</domain>

<decisions>
## Implementation Decisions

### D-01: Cold Start Resumption Strategy

- **Decision:** Implement full resumption system:
  - Orphan detection: On startup, find workflows stuck in "running" with no recent activity
  - Auto-resume: System automatically resumes orphaned workflows
  - Manual pause: User can manually pause a running workflow
  - Manual resume: User can manually resume (fix broken function)
  - Partial step output: If step fails, save what was produced before failure
- **Current state:** Resume function exists but not fully functional
- **Reference:** UniversalAgentBridge.js has resume_token logic

### D-02: Step Output Persistence Timing

- **Decision:** Immediate persistence after every step completion or failure
- **Rationale:** Maximum durability — no matter when cold-start happens, latest state is saved
- **Implementation:** Update step_results JSON after each step, not in batches

### D-03: Workflow State Query Interface

- **Decision:** Add query capabilities to existing workflows API:
  - `?action=list&status=running` — filter by status
  - `?action=get&id={instanceId}` — get single instance detail
  - `?action=list&project_id={projectId}` — filter by project
  - `?action=list&stale=true` — find orphaned workflows
- **UI:** Add workflow list view with status indicators

### D-04: Workflow Metadata Completeness

- **Decision:** Add `last_activity_at` timestamp field
- **Purpose:** Updated after every step completes, enables orphan detection
- **Table:** ALTER TABLE workflow_instances ADD COLUMN last_activity_at DATETIME

### D-05: Manual Pause/Resume with State Preservation (Plan 02-03)

- **Decision:** Implement manual pause/resume with full execution state preservation
- Manual pause: Saves current step_index, step_results, and execution context
- Manual resume: Restarts from persisted current_step_index via trust.js resumeWorkflow
- Extend resumeWorkflow to handle paused AND running status (not only awaiting_approval)
- Partial step output saved on failure — workflow can resume from last successful step

### D-06: Orphan Detection and Auto-Resume (Plan 02-03)

- **Decision:** On startup, detect and auto-resume orphaned workflows
- On-startup hook in `api/_lib/startup.js` runs orphan scan
- Query: status='running' AND last_activity_at < NOW() - 5 minutes
- For each orphan: call resumeWorkflow to recover and continue
- Visual indicator in UI for orphaned workflows (Plan 02-04)

### D-07: Workflow List UI (Plan 02-04)

- **Decision:** Add workflow instance list page with status and actions
- Components: WorkflowList.jsx, WorkflowStatusBadge.jsx, WorkflowsPage.jsx
- Features:
  - Show all workflow instances with current status
  - Filter by status (running, paused, completed, failed)
  - Filter by project
  - Visual indicator for stale/orphaned workflows
  - Manual pause/resume buttons inline
- API: GET /api/data?resource=workflow-instances with filters
- Action: PUT /api/data?resource=workflow-instances&id=xxx&action=pause|resume

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Core Design Docs

- `.planning/REQUIREMENTS.md` — WF-01 requirement
- `.planning/ROADMAP.md` — Phase 2 success criteria
- `.planning/phases/01-rel-system-unification/01-CONTEXT.md` — Prior phase decisions

### Codebase References

- `api/_lib/handlers/workflows.js` — Existing workflow instance CRUD
- `api/_lib/handlers/admin.js` — workflow_instances table schema (lines 170-188)
- `api/_lib/handlers/trust.js` — resumeWorkflow() function (lines 13-47)
- `api/_lib/executors/UniversalAgentBridge.js` — resume_token logic

### Existing Schema

```sql
workflow_instances (
  id, workflow_template_id, project_id, user_id,
  status, current_step_index, step_results JSON,
  execution_log, started_by, started_at, completed_at,
  estimated_completion, trust_tier, pending_gate, resume_token, updated_at
)
```

</canonical_refs>

\n

## Existing Code Insights

### What's Already There

- `workflow_instances` table with current_step_index and step_results JSON
- Resume function in trust.js (resumeWorkflow)
- Resume token system in UniversalAgentBridge.js
- Workflow API in workflows.js with list/get/update actions

### What's Missing or Broken

- Orphan detection — no way to find stale workflows
- Auto-resume — not implemented
- Manual pause — not fully implemented
- Partial step output on failure — not saved
- last_activity_at field — doesn't exist
- Stale query endpoint — doesn't exist
- UI for workflow state — minimal

### Integration Points

- workflows.js — add new query actions here
- admin.js — add migration for last_activity_at
- trust.js — enhance resumeWorkflow for cold-start
- UniversalAgentBridge.js — ensure state saves on failure

</code_context>

<specifics>
## Specific Ideas

- Orphan detection: SELECT WHERE status='running' AND last_activity_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE)
- Auto-resume: On detection, set status='paused' then call resumeWorkflow
- Partial output: Store step_results even on failure, mark step as 'failed_with_output'
- Query interface returns: id, template_id, project_id, status, current_step_index, step_results summary, last_activity_at

</specifics>

<rel_integration>

## REL System Integration (Future - Phase 7)

**User's vision:** Workflows and their outputs should be queryable via REL graph. Ideas raised:

- Workflow instances as REL entities (`workflow_instance` type)
- Link types: `uses_asset`, `uses_guideline`, `uses_template`
- Query: "what assets did this workflow use?" "which workflows used this guideline?"
- This is Phase 7 territory — note here for planning reference

**For Phase 2:** Focus on state persistence only. REL integration will be addressed later.

</rel_integration>

<deferred>
## Deferred Ideas

- Step duration tracking (step_duration_ms) — Phase 3+
- Retry count per instance — Phase 3
- Error message field — Phase 3
- Full REL integration — Phase 7

</deferred>

---

_Phase: 02-workflow-state-persistence_
_Context gathered: 2026-04-06_
