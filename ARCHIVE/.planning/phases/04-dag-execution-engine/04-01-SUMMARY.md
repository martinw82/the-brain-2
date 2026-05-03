---
phase: 04-dag-execution-engine
plan: '01'
subsystem: workflow-engine
tags: [dag, schema, cycle-detection, conditional-branching]
dependency_graph:
  requires: []
  provides: [workflow_edges table, detectCycle, validateDAG]
  affects:
    [api/_lib/handlers/workflows.js, src/migrations/0016_add_dag_schema.sql]
tech_stack:
  added: [workflow_edges table, execution_path column, parallel_context column]
  patterns: [DFS cycle detection, adjacency list graph]
key_files:
  created:
    - src/migrations/0016_add_dag_schema.sql
  modified:
    - api/_lib/handlers/workflows.js
decisions:
  - D-03: Separate edge table — nodes in workflow_steps table, edges in dedicated workflow_edges table
  - D-04: Validate at save time — detectCycle() uses DFS with recursion stack
---

# Phase 4 Plan 1: DAG Schema and API Handlers Summary

## One-Liner

DAG schema with workflow_edges table, cycle validation at save time, and workflow handler updates

## Context

**Objective:** Implement DAG execution engine infrastructure: schema and API handlers for conditional branching and parallel execution in workflow engine.

**Wave:** 1 (depends_on: none)

## Implementation

### Task 1: Create DAG Schema Migration

Created `src/migrations/0016_add_dag_schema.sql`:

- **`workflow_edges`** table with columns:
  - `id` (INT, PK)
  - `workflow_template_id` (VARCHAR)
  - `from_step_index` (INT)
  - `to_step_index` (INT)
  - `condition` (JSON) — for conditional edges
  - `edge_type` (ENUM: sequential, conditional, parallel_branch, parallel_merge)
  - Index: `idx_workflow_edges_template` on workflow_template_id

- Added to **`workflow_instances`**:
  - `execution_path` (JSON) — stores path taken for debugging
  - `parallel_context` (JSON) — for parallel branch coordination

- Index: `idx_workflow_instances_status` on status

### Task 2: Update Workflow Handler for DAG Support

Modified `api/_lib/handlers/workflows.js`:

1. **Added `detectCycle(nodes, edges)` function:**
   - Builds adjacency list from edges
   - Uses DFS with visited set and recursion stack
   - Returns true if cycle detected

2. **Added `validateDAG(workflowDefinition)` function:**
   - Parses steps as nodes (0 to steps.length-1)
   - Validates edge references are valid step indices
   - Validates edge_type values are valid ENUM
   - Calls detectCycle to validate no cycles

3. **Updated POST handler for `resource=workflows`:**
   - Accepts `edges` array in workflow definition
   - Calls validateDAG before saving
   - Returns 400 with clear error if validation fails

4. **Added SQL to INSERT edges:**
   - After inserting workflow_templates, loops through edges
   - Inserts each edge to workflow_edges table

5. **Updated GET handler:**
   - Loads edges with workflow definition
   - Includes edges in response

## Threat Surface

| Flag                          | File                            | Description                                   |
| ----------------------------- | ------------------------------- | --------------------------------------------- |
| threat_flag: sql_injection    | api/\_lib/handlers/workflows.js | Parameterized queries used for edge insertion |
| threat_flag: input_validation | api/\_lib/handlers/workflows.js | validateDAG checks edge references            |

## Verification

- [x] Migration 0016_add_dag_schema.sql creates workflow_edges table
- [x] workflow_instances gets execution_path column
- [x] Workflow handler has detectCycle function
- [x] Workflow handler has validateDAG function
- [x] POST /workflows accepts edges and validates before save
- [x] GET /workflows returns edges with definition
- [x] 400 returned if cycle detected in edges

## Success Criteria

DAG schema exists (workflow_edges table with edges, execution_path column). Workflow handler can save/load workflows with edges. Cycle detection prevents invalid DAGs at save time.

## Commits

- `67623fd` feat(04-01): add DAG schema and workflow handler updates
