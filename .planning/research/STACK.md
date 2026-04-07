# Stack Research: Integration-Focused

**Domain:** Extending existing Brain-Worker architecture with new capabilities  
**Researched:** 2026-04-06  
**Confidence:** HIGH

## Executive Summary

**Approach:** Extend existing architecture, do not replace it. The Brain 2.0 already has working components that need enhancement, not wholesale replacement.

This research focuses on **integration patterns** — how to add checkpointing, DAG execution, entity context, and improved Worker reliability to the existing codebase without adding external npm dependencies.

---

## Recommended Stack: Extend, Don't Replace

### Core Technologies (Existing, Preserved)

| Technology | Version          | Purpose         | Status  |
| ---------- | ---------------- | --------------- | ------- |
| React      | 18+              | Frontend UI     | Working |
| Vercel     | Serverless       | Backend hosting | Working |
| TiDB       | MySQL compatible | Database        | Working |

### New Components (Custom Code, No New Packages Required)

| Component                | Implementation Location                 | Purpose                                  |
| ------------------------ | --------------------------------------- | ---------------------------------------- |
| **Checkpoint Manager**   | `api/_lib/checkpoint.js` (new)          | Persist workflow state after each step   |
| **DAG Executor**         | Extend `api/_lib/handlers/workflows.js` | Conditional edges + parallel branches    |
| **Entity Context**       | `api/_lib/relContext.js` (new)          | Inject REL graph queries into step input |
| **Gate Node Handler**    | Extend workflow template schema         | First-class approval nodes               |
| **Worker State Tracker** | Extend `api/workflow-job.js`            | Track dispatch status, retries, timeouts |

### Supporting Libraries (Already in Use)

| Library | Version | Purpose           | When to Use                |
| ------- | ------- | ----------------- | -------------------------- |
| zod     | ^3.x    | Schema validation | Validate step input/output |

---

## Installation

No new npm packages required. All additions are custom code:

```bash
# No new packages needed
# Existing stack is adequate
# Focus is on software layer additions
```

---

## Alternatives Considered

| Category            | Recommended                 | Alternative      | Why Not                                                 |
| ------------------- | --------------------------- | ---------------- | ------------------------------------------------------- |
| Workflow framework  | Extend existing JSON engine | Add OpenWorkflow | Adds deployment complexity; current JSON templates work |
| State storage       | MySQL checkpoints           | Redis            | Adds infrastructure; TiDB already available             |
| Entity storage      | Extend REL (existing)       | Add Neo4j        | Current TiDB sufficient for entity graph                |
| Graph visualization | Future phase                | d3.js / graphviz | Not needed until architecture stabilizes                |

---

## Implementation Locations

### Phase W1: Checkpointing

**Files to create/modify:**

- `api/_lib/checkpoint.js` (new) — Checkpoint manager module
- `migration/w001_workflow_state.sql` (new) — Add workflow_instances table
- `api/_lib/handlers/workflows.js` (modify) — Add checkpoint calls

**Schema addition:**

```sql
CREATE TABLE workflow_instances (
  id VARCHAR(36) PRIMARY KEY,
  template_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  current_step INT DEFAULT 0,
  state_json JSON,
  status ENUM('pending','running','waiting','complete','failed') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  INDEX idx_status (status)
);
```

### Phase W2: DAG Execution

**Files to modify:**

- `api/_lib/handlers/workflows.js` (modify) — Add edge evaluation
- Workflow template schema — Add conditional edge support

**Template extension:**

```json
{
  "steps": [
    { "id": "step1", "type": "worker", "next": "step2" },
    {
      "id": "step2",
      "type": "worker",
      "next": "gate",
      "condition": "output.confidence > 0.8"
    }
  ]
}
```

### Phase W3: Entity Context

**Files to create/modify:**

- `api/_lib/relContext.js` (new) — Context injection helper
- `api/_lib/handlers/workflows.js` (modify) — Inject context into step

### Phase W4: Gate Nodes

**Files to modify:**

- `api/_lib/handlers/workflows.js` — Gate node type
- `api/_lib/trustLadder.js` (existing) — Integration

### Phase W5: Worker Stability

**Files to modify:**

- `api/workflow-job.js` — Add state tracking
- Add status updates: pending → running → complete/failed

---

## Sources

- **Existing architecture:** `api/_lib/handlers/workflows.js` (current implementation)
- **LangGraph patterns** — checkpoint and state management (reference)
- **AgentPatterns.ai** — human-in-the-loop frameworks
- **Temporal.io** — durable execution patterns (reference)

---

_Stack research for: AI Orchestration Platform - Integration Focus_  
_Researched: 2026-04-06_
