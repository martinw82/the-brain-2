# Phase 4: DAG Execution Engine - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-07
**Phase:** 4-DAG Execution Engine
**Areas discussed:** Condition expression language, Parallel branch merging, Graph storage format, Cycle detection timing, Execution visibility

---

## Condition Expression Language

| Option                 | Description                                                                                                | Selected |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- | -------- |
| JSON path expressions  | Simple JSON paths like '$.step1.output.status == success' — less powerful but easier to validate and debug | ✓        |
| JavaScript expressions | Full JavaScript eval — powerful but security and debugging concerns                                        |          |
| Custom DSL             | Mini-DSL like 'output.status === success' — balance of power and safety                                    |          |

**User's choice:** JSON path expressions (recommended)
**Notes:** User selected recommended option

---

## Parallel Branch Merging

| Option             | Description                                                                               | Selected |
| ------------------ | ----------------------------------------------------------------------------------------- | -------- |
| Wait for all (AND) | All branches must complete before continuing — good for parallel data gathering           | ✓        |
| Race (OR)          | First branch to complete wins — good for fast-response scenarios                          |          |
| First success      | First branch that succeeds continues, others cancelled — good for multi-provider fallback |          |
| All must succeed   | All must succeed, but fail fast if any fails — good for critical path validation          |          |

**User's choice:** Wait for all
**Notes:** User initially asked for clarification — explained as "fetching multiple data sources at once and only proceeding once all return" — user confirmed "Wait for all"

---

## Graph Storage Format

| Option              | Description                                                                       | Selected |
| ------------------- | --------------------------------------------------------------------------------- | -------- |
| JSON column         | Graph structure in JSON column — simple, fast reads, no migrations needed         |          |
| Separate edge table | Separate tables for nodes and edges — better for complex queries, more migrations | ✓        |
| Hybrid approach     | Metadata in JSON, execution history in separate table                             |          |

**User's choice:** Separate edge table
**Notes:** User selected separate edge table approach

---

## Cycle Detection Timing

| Option                      | Description                                                             | Selected |
| --------------------------- | ----------------------------------------------------------------------- | -------- |
| Validate at save time       | Validate DAG when saved — reject invalid graphs early, simpler runtime  |          |
| Detect at runtime           | Detect at runtime — graceful handling, can show user which cycle exists |          |
| Both validation and runtime | Both — validate early, also detect at runtime as safety net             | ✓        |

**User's choice:** Both validation and runtime
**Notes:** User selected both approaches for comprehensive cycle prevention

---

## Execution Visibility

| Option              | Description                                                                        | Selected |
| ------------------- | ---------------------------------------------------------------------------------- | -------- |
| Text execution log  | Step-by-step log showing each step's input/output/timing — good for debugging      |          |
| Visual flow diagram | Visual representation of graph with path highlighted — good for understanding flow |          |
| Timeline view       | Timeline showing when each step started/ended — good for performance analysis      |          |
| Both visual + log   | Show both visual flow and detailed step log — most complete but more complex       | ✓        |

**User's choice:** Both visual + log (recommended)
**Notes:** User selected recommended option

---

## the agent's Discretion

- Edge weight/scheduling hints for parallel execution optimization
- Default timeout values for parallel branches
- Error handling strategy per merge type
