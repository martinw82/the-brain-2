# Phase 4: DAG Execution Engine - Context

**Gathered:** 2026-04-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Workflows support conditional branching and parallel execution via DAG (Directed Acyclic Graph) execution engine. Enables workflows to branch based on step outputs and run multiple branches in parallel with synchronized merging.

</domain>

<decisions>
## Implementation Decisions

### Condition Expression Language

- **D-01:** JSON path expressions — conditions use JSONPath syntax like `$.step1.output.status == success`. Less powerful than JavaScript but easier to validate, debug, and safer (no code execution).

### Parallel Branch Merging

- **D-02:** Wait for all (AND) — all parallel branches must complete before continuing. Good for parallel data gathering scenarios where all results are needed.

### Graph Storage Format

- **D-03:** Separate edge table — nodes in workflow_steps table, edges in dedicated workflow_edges table with from_step, to_step, condition columns. Better for complex queries and traversal.

### Cycle Detection

- **D-04:** Both validation and runtime — validate DAG structure at save time to reject cycles early, also detect at runtime as safety net with graceful error handling.

### Execution Visibility

- **D-05:** Both visual + log — show visual flow diagram with executed path highlighted, plus detailed step-by-step execution log. Most complete view for debugging and understanding.

### the agent's Discretion

- Edge weight/scheduling hints for parallel execution optimization
- Default timeout values for parallel branches
- Error handling strategy per merge type (what happens if one branch fails in "wait for all")

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

No external specs — requirements fully captured in decisions above.

</canonical_refs>

<codebase_context>

## Existing Code Insights

### Reusable Assets

- Workflow state management from Phase 2 — can extend with edge state tracking
- Database schema patterns from existing migrations (src/migrations/)
- API handler patterns in api/\_lib/handlers/workflows.js

### Established Patterns

- JSON-based workflow definition stored in workflow_templates
- Step-by-step sequential execution currently in place
- MySQL with mysql2/promise for database operations

### Integration Points

- Extend workflow_templates table with DAG structure
- Extend workflow_instances with execution path tracking
- New workflow_edges table for edge storage
- Update WorkflowRunner component for branching logic

</codebase_context>

<specifics>
## Specific Ideas

No specific references or examples provided.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

_Phase: 04-dag-execution-engine_
_Context gathered: 2026-04-07_
