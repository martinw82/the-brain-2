# Phase 7: Entity Context Injection - Context

**Gathered:** 2026-04-08
**Status:** Ready for planning

<domain>
## Phase Boundary

AI steps receive relevant context from REL graph for smarter decisions — enabling informed recommendations with full provenance trail.

</domain>

<decisions>
## Implementation Decisions

### Query Strategy

- **D-01:** Hybrid templates approach — user defines query templates with placeholders, system fills parameters at runtime
- **D-02:** Default JSON template provided in workflow editor with standard REL entries (tables, tags, entities)
- **D-03:** User can add custom "free-form" REL tags with user-generated options
- **D-04:** Tooltip/guidance in UI to help user understand template structure

### Context Format

- **D-05:** Both JSON + natural language summary format — structured JSON for flexibility + NL summary for readability
- **D-06:** JSON includes entity type, metadata, relationships
- **D-07:** NL summary provides quick overview for AI context window optimization

### Provenance Tracking

- **D-08:** Full trail approach — store full entity data + complete query path taken
- **D-09:** Every AI step records which entities influenced its decision
- **D-10:** Provenance query paths exposed for "why this recommendation" (ECI-04)

### "What Worked Before"

- **D-11:** Query past workflows by capability match
- **D-12:** Check workflow success status and extract patterns from successful executions
- **D-13:** Surface successful patterns to AI for informed recommendations (ECI-02)

### Integration Points

- **D-14:** Extends Phase 6 AI step execution in genericWorkflowRunner.js
- **D-15:** Uses existing REL queries from entityGraph.js (getLineage, queryGraph, getDependencies)
- **D-16:** Context injected into AI prompt via buildAgentPrompt or similar

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture

- `BRAIN_ARCHITECTURE_ANCHOR.md` — Core architecture principles
- `BRAIN_WORKER_CONTRACT.md` — Brain-Worker handshake contract

### Existing Code

- `src/entityGraph.js` — REL entity graph functions (createNode, queryGraph, getLineage, getDependencies)
- `src/genericWorkflowRunner.js` — Workflow execution engine (executeStep, executeStepWithRetry)
- `src/workflows.js` — Legacy workflow engine (executeStep, selectAgent, buildAgentPrompt)
- `src/agents.js` — Agent selection and prompt building

### Phase Dependencies

- `.planning/ROADMAP.md` — Phase 7 goals and success criteria
- `.planning/REQUIREMENTS.md` — ECI-01, ECI-02, ECI-03, ECI-04 requirements
- `.planning/phases/06-ai-provider-stability/` — Context from dependent phase

</canonical_refs>

\code_context

## Existing Code Insights

### Reusable Assets

- `entityGraph.js` query functions: `queryGraph()`, `getLineage()`, `getDependencies()`, `getEntitiesByTag()` — already implemented
- `genericWorkflowRunner.js` step execution: `executeStep()`, `executeStepWithRetry()` — extends for context injection
- Provider cascade system from Phase 6

### Established Patterns

- JSONPath condition evaluation for DAG (Phase 4)
- Retry with exponential backoff (Phase 3)
- Workflow state persistence (Phase 2)

### Integration Points

- AI step execution in `genericWorkflowRunner.js` or `workflows.js` — where prompt is built
- REL queries triggered at step execution time before agent is invoked
- Provenance stored alongside step output in workflow_instances table

</code_context>

<specifics>
## Specific Ideas

- Default JSON template for REL queries should include: tags, related entities, file metadata, lineage
- UI tooltip: "Use {tag_name} to query entities with this tag. Use {entity_type} to filter by type."
- "What worked before" queries past workflow instances where capability matches, status was complete, extract successful output patterns
- Provenance UI: show query path + entities that contributed to AI decision

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

_Phase: 07-entity-context-injection_
_Context gathered: 2026-04-08_
