---
phase: 04-dag-execution-engine
plan: '02'
subsystem: workflow-engine
tags:
  [dag, execution-engine, parallel-execution, jsonpath, runtime-cycle-detection]
dependency_graph:
  requires: [04-01]
  provides:
    [
      DAG execution,
      JSONPath conditions,
      parallel branches,
      runtime cycle detection,
    ]
  affects: [src/genericWorkflowRunner.js]
tech_stack:
  added:
    [
      loadWorkflowEdges,
      evaluateCondition,
      executeParallelBranch,
      CycleDetectedError,
    ]
  patterns:
    [JSONPath evaluation, Promise.all parallel execution, executingSteps Set]
key_files:
  modified:
    - src/genericWorkflowRunner.js
decisions:
  - D-01: JSONPath expressions for condition evaluation
  - D-02: Wait-for-all (AND) merge for parallel branches
  - D-04: Runtime cycle detection with executingSteps Set
  - D-05: Execution path logging for debugging
---

# Phase 4 Plan 2: DAG Execution Engine Summary

## One-Liner

DAG execution engine in workflow runner with JSONPath conditions and parallel execution

## Context

**Objective:** Extend genericWorkflowRunner.js to execute DAG workflows with conditional branching and parallel execution.

**Wave:** 2 (depends_on: 04-01)

## Implementation

### Task 1: Add DAG Execution Infrastructure

Modified `src/genericWorkflowRunner.js`:

1. **Added `loadWorkflowEdges(db, workflowTemplateId)`:**
   - Queries workflow_edges table
   - Returns edges array with condition parsed from JSON

2. **Added `evaluateCondition(stepOutputs, condition)`:**
   - Per D-01: parses condition JSON: `{ path, operator, value }`
   - Uses JSONPath to extract value from step outputs
   - Supports operators: ==, !=, >, <, contains, exists

3. **Added `buildExecutionGraph(steps, edges)`:**
   - Builds adjacency list for graph traversal

4. **Added `getNextSteps(currentStepIndex, edges, stepOutputs)`:**
   - Gets outgoing edges from current step
   - For conditional edges, evaluates condition against stepOutputs

5. **Added `executeParallelBranch(workflow, stepIndices, options)`:**
   - Per D-02: maps steps to executeStep promises
   - Uses Promise.all to run concurrently
   - Wait for all - fails if any branch fails
   - Returns array of results

6. **Modified `executeWorkflow()`:**
   - Loads edges from database at start
   - Replaces sequential loop with graph traversal
   - Tracks execution path in execution_path JSON
   - Handles parallel_branch edges by calling executeParallelBranch
   - Falls back to sequential execution if no edges present

### Task 2: Add Runtime Cycle Detection Safety Net

Added to `executeWorkflow()`:

1. **Added `executingSteps` Set** to executionState
2. **Before executing each step:**
   - Checks if step_index already in executingSteps
   - If yes: throws CycleDetectedError
   - If no: adds to executingSteps
3. **After step completes:**
   - Removes from executingSteps (in finally block)
4. **Added `CycleDetectedError` class:**
   - Extends Error with code 'CYCLE_DETECTED'
5. **Error handling:**
   - Logs error with execution context
   - Workflow marked as failed in return

6. **Execution path logging:**
   - After each step: records { step_index, step_id, timestamp, status }
   - For parallel branches: records { branch_id, steps, started_at, completed_at }
   - Updates workflow_instances.execution_path in DB

## Threat Surface

| Flag                        | File                         | Description                          |
| --------------------------- | ---------------------------- | ------------------------------------ |
| threat_flag: safe_eval      | src/genericWorkflowRunner.js | JSONPath library used, not eval()    |
| threat_flag: dos_prevention | src/genericWorkflowRunner.js | executingSteps Set prevents re-entry |

## Verification

- [x] loadWorkflowEdges queries workflow_edges table
- [x] evaluateCondition uses JSONPath for safe condition evaluation
- [x] executeParallelBranch runs steps concurrently with Promise.all
- [x] Runtime cycle detection with executingSteps Set
- [x] execution_path updated after each step
- [x] CycleDetectedError thrown and handled

## Success Criteria

Workflow runner executes DAG with conditional edges (evaluates conditions via JSONPath), parallel branches run concurrently, runtime cycle detection prevents infinite loops, execution path logged for debugging.

## Requirements Addressed

- WF-05: DAG execution with conditional branching and parallel execution

## Commits

- `181efd5` feat(04-02): add DAG execution engine to workflow runner

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None - all functionality implemented with data sources wired.
