# Phase 3: Workflow Retry & Timeout - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-07
**Phase:** 3-workflow-retry-timeout
**Areas discussed:** Retry configuration, Dead letter handling, Timeout behavior, Retry state visibility

---

## Retry Configuration

| Option      | Description                                                  | Selected |
| ----------- | ------------------------------------------------------------ | -------- |
| 3 attempts  | Simple, works for most cases, standard pattern               | ✓        |
| 5 attempts  | More resilient but slower, good for critical workflows       |          |
| 10 attempts | Maximum resilience, slower, for critical automated pipelines |          |
| You decide  | Agent decides based on codebase                              |          |

**User's choice:** 3 attempts (Recommended)

---

| Option      | Description                                                                     | Selected |
| ----------- | ------------------------------------------------------------------------------- | -------- |
| Exponential | Delay increases: 1s, 2s, 4s, 8s. Standard pattern, balances speed with recovery | ✓        |
| Linear      | Delay increases: 1s, 3s, 5s, 7s. Simpler to understand, slower recovery         |          |
| Fixed       | Same delay each attempt. Fast but aggressive, may hit rate limits               |          |

**User's choice:** Exponential (Recommended)

---

| Option                  | Description                                                                   | Selected |
| ----------------------- | ----------------------------------------------------------------------------- | -------- |
| Yes, allow override     | Step definitions can specify retry_count and retry_delay to override defaults | ✓        |
| No, workflow-level only | All steps use workflow defaults, simpler to maintain                          |          |

**User's choice:** Yes, allow override (Recommended)

---

## Dead Letter Handling

| Option           | Description                                                                     | Selected |
| ---------------- | ------------------------------------------------------------------------------- | -------- |
| Separate table   | New table for permanent failures. Clear separation, easier querying and cleanup | ✓        |
| Status flag only | Status flag on workflow_steps. Simpler schema, but less visibility              |          |

**User's choice:** Separate table (Recommended)

---

| Option             | Description                                                           | Selected |
| ------------------ | --------------------------------------------------------------------- | -------- |
| Full UI visibility | Dead letter queue is visible in UI, users can view and manually retry | ✓        |
| Read-only          | Visible in UI but read-only - admin can only investigate, not retry   |          |
| API only           | Dead letter visible in API only, not in UI                            |          |

**User's choice:** Full UI visibility (Recommended)

---

| Option     | Description                                                               | Selected |
| ---------- | ------------------------------------------------------------------------- | -------- |
| All three  | User can retry from dead letter, inspect error, modify step, and resubmit | ✓        |
| Retry only | User can retry but cannot inspect details                                 |          |
| View only  | User can view error details but not retry                                 |          |
| Admin only | Users cannot interact with dead letters                                   |          |

**User's choice:** All three (Recommended)

---

## Timeout Behavior

| Option          | Description                                                                         | Selected |
| --------------- | ----------------------------------------------------------------------------------- | -------- |
| Tiered approach | Normal: 90s default with override. Long-running tasks use pause/resume, not timeout | ✓        |
| Single timeout  | Single timeout for all steps, user must override per step                           |          |
| Long default    | Very long default to cover all cases, less responsive failure detection             |          |

**User's choice:** Tiered approach (Recommended)

**Notes:** User noted that video rendering tasks can take 60 minutes - these should use pause/resume system, not timeout. Also raised point about two-tier pause system (user vs worker initiated).

---

| Option                | Description                                                                                                 | Selected |
| --------------------- | ----------------------------------------------------------------------------------------------------------- | -------- |
| Use pause/resume      | Long-running tasks use existing pause/resume (Phase 2), not timeout. Good for video render, data processing | ✓        |
| Long timeout          | Long tasks still use timeout but with much longer duration (e.g., 30 min)                                   |          |
| Separate notification | Long tasks have a separate notification system                                                              |          |

**User's choice:** Use pause/resume (Recommended)

---

| Option      | Description                                                        | Selected |
| ----------- | ------------------------------------------------------------------ | -------- |
| 60 seconds  | Most short tasks complete quickly, responsive failure detection    | ✓        |
| 30 seconds  | Quick to fail, may timeout before some legitimate 45s tasks finish |          |
| 120 seconds | Slower failure detection, may wait too long for failed tasks       |          |

**User's choice:** 90 seconds default with manual override per step

**Notes:** User also clarified two-tier pause system: "paused by User in UI" vs "paused by worker", and when worker gets stuck user should be able to manual override/reset step/workflow.

---

## Retry State Visibility

| Option           | Description                                                         | Selected |
| ---------------- | ------------------------------------------------------------------- | -------- |
| Full visibility  | Retry count and last error visible in workflow state queries and UI | ✓        |
| Retry count only | Retry count only visible, not error details                         |          |
| API only         | Errors logged but not exposed in API or UI                          |          |

**User's choice:** Full visibility (Recommended)

---

## Agent Discretion

- Specific SQL schema design for dead letter table
- API endpoint implementation details for dead letter CRUD
- UI component implementation for dead letter queue display
- Implementation of two-tier pause system (user vs worker initiated)
- Manual override/reset functionality when worker gets stuck

## Deferred Ideas

None — discussion stayed within phase scope
