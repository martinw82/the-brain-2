# Phase 3: Workflow Retry & Timeout - Research

**Phase:** 3
**Goal:** Failed workflow steps are handled gracefully with configurable retry and timeout

**Requirements:** WF-02 (Retry logic with exponential backoff), WF-03 (Dead letter queue), WF-04 (Timeout handling)

**Research completed:** 2026-04-07

---

## Technical Approach

### Retry Logic Implementation (WF-02)

**Where to implement:** In `src/genericWorkflowRunner.js`, modify the `executeStep()` function (lines 380-473) to wrap step execution in retry logic, and the error handling in `executeWorkflow()` (lines 292-313).

**Pattern to follow:** Use the existing exponential backoff pattern from `src/sync.js:11`:

```javascript
const RETRY_DELAYS = [1000, 2000, 4000, 8000, 16000]; // exponential backoff
```

**Key decisions from CONTEXT.md:**

- Default: 3 attempts (D-01)
- Backoff: Exponential (1s, 2s, 4s) per D-02
- Per-step override allowed: Yes (D-03)

**Implementation approach:**

1. Add retry configuration to workflow instance (default or per-step override)
2. Wrap step execution in retry loop
3. Track retry count and last error in execution state
4. On final failure, trigger dead letter flow

**Database schema needs:**

- `retry_count` column in `workflow_steps` table (or new table)
- `last_error` column to store last failure message
- `status` enum includes: `pending`, `running`, `retrying`, `failed`, `dead_letter`, `completed`

---

### Dead Letter Queue (WF-03)

**Schema design (per D-04, D-06, D-07):**

```sql
CREATE TABLE workflow_dead_letter (
  id INT PRIMARY KEY AUTO_INCREMENT,
  workflow_instance_id VARCHAR(255) NOT NULL,
  step_index INT NOT NULL,
  step_id VARCHAR(255) NOT NULL,
  step_data JSON, -- original step input
  error_details TEXT, -- last error message
  failure_timestamp DATETIME NOT NULL,
  attempt_count INT NOT NULL,
  status ENUM('awaiting_action', 'requeued', 'resolved') DEFAULT 'awaiting_action',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_workflow_instance (workflow_instance_id),
  INDEX idx_status (status)
);
```

**API endpoints needed:**

- `GET /api/workflows/:id/dead-letter` — list dead letter items
- `GET /api/workflows/dead-letter/:itemId` — get details
- `POST /api/workflows/dead-letter/:itemId/retry` — re-queue for retry
- `POST /api/workflows/dead-letter/:itemId/resubmit` — modify and resubmit (D-07)

**UI visibility (D-05):** Full UI with view, retry, and modify+resubmit (D-07)

**Trigger condition:** After `retry_count >= max_retries` (default 3 per D-01)

---

### Timeout Handling (WF-04)

**Two-tier approach per D-08, D-09:**

1. **Normal tasks:** 90 second default timeout
   - Implement in `executeStep()` using Promise.race with timeout
   - On timeout: mark step as failed, trigger retry logic
   - Per-step override allowed

2. **Long-running tasks:** Use pause/resume system (from Phase 2)
   - NOT timeout - these can take minutes to hours
   - Examples: video rendering, data processing
   - Worker can signal "paused" status, Brain manages resumption

**Implementation approach:**

```javascript
// In executeStep(), wrap execution in timeout:
const stepPromise = executeStepViaUAB(executionPackage, options);
const timeoutPromise = new Promise((_, reject) =>
  setTimeout(() => reject(new StepTimeoutError('Step timed out')), stepTimeout)
);

const result = await Promise.race([stepPromise, timeoutPromise]);
```

**Database tracking:**

- Add `timeout_seconds` column to workflow_steps (nullable, default 90)
- Add `timeout_at` timestamp to track when step started (for orphan detection)

---

### Two-Tier Pause System (D-10, D-11)

**Extension from Phase 2:**

1. **User-initiated pause:** Existing from Phase 2 - user pauses in UI, can resume
2. **Worker-initiated pause:** Worker signals "paused" status, should auto-resume when conditions are met
3. **Manual override:** If worker stuck, user can:
   - Reset single step to retry
   - Reset entire workflow

**Database schema extension:**

```sql
ALTER TABLE workflow_instances ADD COLUMN pause_type ENUM('user', 'worker') NULL;
ALTER TABLE workflow_instances ADD COLUMN pause_reason TEXT NULL;
```

---

### Integration with Phase 2

**Phase 2 implementations to build on:**

- `02-01-PLAN.md`: last_activity_at tracking → use for timeout detection
- `02-03-PLAN.md`: Manual pause/resume → extend with worker-initiated pause
- `02-04-PLAN.md`: Orphan detection → integrate with timeout handling

**Key files to modify:**

- `src/genericWorkflowRunner.js` — add retry and timeout logic
- `api/_lib/handlers/workflows.js` — add dead letter endpoints
- Database: add new columns and `workflow_dead_letter` table

---

## Potential Pitfalls to Avoid

1. **Don't timeout long-running tasks** — use pause/resume instead per D-08
2. **Track retry count in database** — don't just keep in memory, survives cold starts
3. **Save partial outputs on failure** — per Phase 2, failed steps still save output
4. **Two-tier pause needs clear distinction** — user vs worker pause requires different handling

---

## Validation Architecture

This phase requires validation strategy for:

- Retry logic correctly attempts N times with exponential backoff
- Dead letter records created after max retries
- Timeout triggers correctly for normal tasks
- Long-running tasks use pause/resume not timeout
- Retry count and last error visible in API/UI

---

## Research Complete

**Next:** Proceed to planning with this research context.
