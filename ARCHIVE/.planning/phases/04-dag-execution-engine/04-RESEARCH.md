# Phase 4: DAG Execution Engine - Research

**Researched:** 2026-04-07  
**Goal:** Implement conditional branching and parallel execution in workflow engine

---

## Domain Understanding

This phase extends the existing sequential workflow engine (from Phase 2-3) to support DAG (Directed Acyclic Graph) execution with:

1. **Conditional edges** — Workflows can branch based on step outputs
2. **Parallel branches** — Multiple branches execute concurrently
3. **Synchronized merging** — Parallel branches wait for completion before continuing

### Key Technical Decisions (from CONTEXT.md)

| Decision | Value                                     | Rationale                                    |
| -------- | ----------------------------------------- | -------------------------------------------- |
| D-01     | JSONPath expressions                      | Easier to validate/debug, safer than JS eval |
| D-02     | Wait-for-all (AND) merge                  | Good for data gathering scenarios            |
| D-03     | Separate edge table                       | Better for complex queries and traversal     |
| D-04     | Both validation + runtime cycle detection | Safety net at both layers                    |
| D-05     | Visual + log execution visibility         | Most complete debugging view                 |

---

## Codebase Analysis

### Existing Schema

**workflow_templates** — stores workflow definitions

```sql
CREATE TABLE IF NOT EXISTS workflow_templates (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255),
  definition JSON,  -- Current: linear steps array
  created_at DATETIME,
  updated_at DATETIME
);
```

**workflow_instances** — tracks running workflows

```sql
CREATE TABLE IF NOT EXISTS workflow_instances (
  id VARCHAR(255) PRIMARY KEY,
  workflow_template_id VARCHAR(255),
  status VARCHAR(50),  -- pending, running, completed, failed, paused
  current_step_index INT,
  created_at DATETIME,
  updated_at DATETIME
);
```

**workflow_steps** — per-step execution state

```sql
CREATE TABLE workflow_steps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_instance_id VARCHAR(255),
  step_index INT,
  step_id VARCHAR(255),
  status VARCHAR(50),  -- pending, running, completed, failed
  output JSON,
  error TEXT,
  started_at DATETIME,
  completed_at DATETIME,
  retry_count INT DEFAULT 0,
  last_error TEXT,
  retry_status VARCHAR(50)
);
```

### Execution Flow (existing)

`src/genericWorkflowRunner.js`:

1. `loadWorkflowTemplate()` — loads JSON from workflows directory
2. `executeWorkflow()` — iterates through `workflowData.steps` sequentially
3. `executeStep()` — runs individual step, updates `workflow_steps` table
4. Retry logic already implemented (Phase 3)

---

## Implementation Requirements

### 1. Schema Changes

**New: workflow_edges table** (per D-03)

```sql
CREATE TABLE workflow_edges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_template_id VARCHAR(255),
  from_step_index INT,
  to_step_index INT,
  condition JSON,  -- JSONPath expression for conditional edges
  edge_type VARCHAR(50),  -- 'conditional' | 'parallel' | 'sequential'
  created_at DATETIME
);

-- Index for efficient traversal
CREATE INDEX idx_workflow_edges_template ON workflow_edges (workflow_template_id);
```

**Update: workflow_templates.definition**

- Current: `{ "steps": [...] }`
- New: `{ "steps": [...], "edges": [...] }` or keep steps as DAG structure

**Update: workflow_instances**

- Add: `execution_path` JSON column to track which branches were taken
- Add: `parallel_context` JSON for parallel branch coordination

### 2. Core Algorithms

#### Cycle Detection (D-04)

**Validation (save time):**

```javascript
function detectCycle(nodes, edges) {
  const graph = buildAdjacencyList(edges);
  const visited = new Set();
  const recursionStack = new Set();

  for (const node of nodes) {
    if (hasCycle(node, graph, visited, recursionStack)) {
      return true; // Cycle detected
    }
  }
  return false;
}
```

**Runtime (execution time):**

- Track visited edges per workflow instance
- If edge leads to already-executing step → cycle error

#### Conditional Edge Evaluation (D-01)

```javascript
function evaluateCondition(stepOutput, condition) {
  // condition format: "$.step1.output.status == 'success'"
  // Use JSONPath library to evaluate
  const jsonpath = require('jsonpath');
  const result = jsonpath.query(stepOutput, condition.path);
  return compare(result, condition.operator, condition.value);
}
```

#### Parallel Execution + Wait-for-All (D-02)

```javascript
async function executeParallelBranch(workflow, branchSteps, instanceId) {
  const promises = branchSteps.map((step) => executeStep(step, instanceId));
  const results = await Promise.all(promises);
  return results; // All must succeed or branch fails
}
```

### 3. Key Implementation Points

| Component  | File                             | Changes                   |
| ---------- | -------------------------------- | ------------------------- |
| Schema     | `src/migrations/`                | Add workflow_edges table  |
| Runner     | `src/genericWorkflowRunner.js`   | Extend for DAG execution  |
| API        | `api/_lib/handlers/workflows.js` | Update to save/load edges |
| Validation | In workflow handler              | Add cycle detection       |

---

## Validation Architecture

For each artifact created:

1. **Schema migration** — Verify `workflow_edges` table exists with correct columns
2. **Cycle detection** — Unit test with known cyclic graphs
3. **Conditional execution** — Test with various step outputs
4. **Parallel execution** — Test with mock async steps
5. **Execution logging** — Verify path is recorded in `execution_path`

---

## Common Pitfalls

1. **JSONPath vs JSONPointer** — JSONPath uses `$`, JSONPointer uses `/`. Ensure consistent usage.
2. **Parallel race conditions** — Use database-level locking for parallel branch coordination
3. **Merge failure handling** — What happens when one parallel branch fails? (per D-02: wait for all, so fail entire branch)
4. **Deep parallel nesting** — Limit parallel depth to prevent resource exhaustion

---

## Dependencies

- **Phase 3** (completed): Workflow retry/timeout provides step execution infrastructure
- **Phase 2** (completed): Database-backed state persistence for workflow instances
- **JSONPath library**: Need to add `jsonpath` package

---

_Research complete: 2026-04-07_
