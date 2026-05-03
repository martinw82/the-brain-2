# Phase 3: Workflow Retry & Timeout - Context

**Gathered:** 2026-04-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Adding retry logic with exponential backoff, dead letter queue for permanently failed steps, and timeout handling for long-running workflow steps.

**Depends on:** Phase 2 (Workflow State Persistence)
**Requirements:** WF-02, WF-03, WF-04

</domain>

<decisions>
## Implementation Decisions

### Retry Configuration

- **D-01:** Default retry attempts: **3 attempts** per step
- **D-02:** Backoff strategy: **Exponential** (1s, 2s, 4s)
- **D-03:** Per-step override allowed: **Yes** - workflow steps can specify `retry_count` and `retry_delay_ms` to override defaults

### Dead Letter Handling

- **D-04:** Storage: **Separate table** (workflow_dead_letter or similar)
- **D-05:** Visibility: **Full UI visibility** - users can see and interact with dead letter queue
- **D-06:** Recovery options: **All three** - retry from dead letter, inspect error details, modify step and resubmit
- **D-07:** Dead letter schema includes: original step data, error details, failure timestamp, attempt count, retry action

### Timeout Behavior (Tiered Approach)

- **D-08:** Timeout strategy: **Two-tier system**
  - Normal/short tasks: 90 second default timeout with manual override per step
  - Long-running tasks (video render, data processing, etc): Use pause/resume system (from Phase 2), NOT timeout
- **D-09:** Timeout action: Mark step as failed, trigger retry logic, update status with timeout error

### Pause/Resume Enhancements (from discussion)

- **D-10:** Two-tier pause system:
  - Paused by User in UI: User-initiated pause, user can resume
  - Paused by Worker: Worker-initiated pause, worker should auto-resume
- **D-11:** Manual override: If worker gets stuck, user can manually override/reset step or reset entire workflow

### Retry State Visibility

- **D-12:** Full visibility - retry count and last error visible in:
  - Workflow state API endpoints
  - UI workflow status display

### Agent Discretion

- Specific SQL schema design for dead letter table
- API endpoint implementation details for dead letter CRUD
- UI component implementation for dead letter queue display

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture & Contracts

- `BRAIN_ARCHITECTURE_ANCHOR.md` — Core architecture decisions
- `BRAIN_WORKER_CONTRACT.md` — Brain-Worker handshake contract
- `src/genericWorkflowRunner.js` — Existing workflow runner implementation

### Phase 2 (Dependency)

- `.planning/phases/02-workflow-state-persistence/02-CONTEXT.md` — Prior decisions on workflow state
- `.planning/phases/02-workflow-state-persistence/02-01-PLAN.md` — Step output persistence
- `.planning/phases/02-workflow-state-persistence/02-03-PLAN.md` — Manual pause/resume

### Requirements

- `.planning/REQUIREMENTS.md` — WF-02, WF-03, WF-04 requirements
- `.planning/ROADMAP.md` — Phase 3 description and success criteria

### Existing Patterns

- `src/sync.js` — Exponential backoff pattern (RETRY_DELAYS array)
- `src/cache.js` — Retry count tracking

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `src/genericWorkflowRunner.js` — Main execution engine; retry/timeout will integrate here
- `src/sync.js:183` — Exponential backoff pattern: `RETRY_DELAYS = [1000, 2000, 4000, 8000, 16000]`
- `src/cache.js:299` — Retry count increment logic

### Established Patterns

- Sequential step execution in genericWorkflowRunner.js (lines 198-314)
- Error handling with executionState.errors array
- Step result processing via processResultPackage()
- Pause/resume already exists from Phase 2 (will extend)

### Integration Points

- Hook into executeWorkflow() error handling (line 292-313)
- Add retry logic before returning failed status
- New timeout handling between step execution and result processing
- Extend pause/resume with worker-initiated pause type

</code_context>

<specifics>
## Specific Ideas

- **Two-tier timeout system**: Normal tasks (90s timeout with override) + Long-running tasks (use pause/resume, not timeout)
- **Two-tier pause system**: User-initiated pause vs Worker-initiated pause + manual override when worker stuck
- **Dead letter full interactivity**: View, retry, and modify+resubmit all available to users

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

_Phase: 03-workflow-retry-timeout_
_Context gathered: 2026-04-07_
