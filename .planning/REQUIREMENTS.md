# Requirements: The Brain 2.0

**Defined:** 2026-04-06
**Core Value:** REL entity graph as the backbone for contextual memory — the system always knows "all things" and their relationships, enabling intelligent recommendations with provenance

## v1 Requirements

### REL System Unification

- [x] **REL-01**: All project files registered as REL entities on creation (Bridge 1)
- [x] **REL-02**: User tags ↔ REL entity tags synchronized bidirectionally (Bridge 2)
- [x] **REL-03**: file_metadata updates propagate to rel_entities.metadata (Bridge 3)
- [x] **REL-04**: Entity graph queryable for context ("all entities tagged X")
- [x] **REL-05**: getLineage(), getDependencies(), queryGraph() work across ALL project assets (not just workflow outputs)

### Workflow Engine

- [x] **WF-01**: Workflow state persisted to database (survives cold starts)
- [x] **WF-02**: Retry logic with exponential backoff for failed steps
- [x] **WF-03**: Dead letter queue for permanently failed jobs
- [x] **WF-04**: Timeout handling for long-running steps
- [x] **WF-05**: DAG execution with conditional edges and parallel branches

### Workflow Builder UI

- [x] **WFU-01**: Visual drag-drop workflow builder interface
- [x] **WFU-02**: Add/remove/reorder workflow steps visually
- [x] **WFU-03**: Set step properties (name, description, worker_required, execution_location)
- [x] **WFU-04**: Save and load workflow templates from UI
- [x] **WFU-05**: Import/export workflow JSON

### AI Provider System

- [ ] **AI-01**: Retry logic for API failures (3 attempts with backoff)
- [ ] **AI-02**: Pre-flight health checks before workflow execution
- [ ] **AI-03**: Estimated cost calculation for workflow steps
- [ ] **AI-04**: Provider diagnostics UI (expanded from existing Provider Test page)
- [ ] **AI-05**: Cost guardrails visible before execution

### Entity Context Injection

- [ ] **ECI-01**: REL graph queries injected into AI step inputs
- [ ] **ECI-02**: "What worked before" context available to AI
- [ ] **ECI-03**: Provenance trail shown for AI recommendations
- [ ] **ECI-04**: Query paths for "best assets for this audience", "why this decision"

## v2 Requirements

### REL System Advanced

- **REL-10**: Temporal versioning (query graph as of past date)
- **REL-11**: Decision as first-class entities (provenance nodes)
- **REL-12**: Confidence scores on relationships
- **REL-13**: Negative relationships (explicit NOT related)
- **REL-14**: Schema evolution support

### Trust Ladder T2/T3

- **TRUST-01**: Tier 2 automated digest approval
- **TRUST-02**: Tier 3 autopilot with confidence thresholds

### Feedback Learning

- **LEARN-01**: Outcome data fed back into graph
- **LEARN-02**: "What worked" patterns surfaced automatically
- **LEARN-03**: False positive detection for learned patterns

## Out of Scope

| Feature                           | Reason                                       |
| --------------------------------- | -------------------------------------------- |
| Real-time collaboration           | Single-user focus per ROADMAP.md             |
| Full versioning of every relation | Defer to v2                                  |
| External data ingestion           | Keep controlled for v1                       |
| Multi-tenant enterprise           | Single-user MVP                              |
| Neo4j migration                   | MySQL with CTEs sufficient for current scale |

## Traceability

| Requirement | Phase   | Status   |
| ----------- | ------- | -------- |
| REL-01      | Phase 1 | Complete |
| REL-02      | Phase 1 | Complete |
| REL-03      | Phase 1 | Complete |
| REL-04      | Phase 1 | Complete |
| REL-05      | Phase 1 | Complete |
| WF-01       | Phase 2 | Complete |
| WF-02       | Phase 3 | Complete |
| WF-03       | Phase 3 | Complete |
| WF-04       | Phase 3 | Complete |
| WF-05       | Phase 4 | Complete |
| WFU-01      | Phase 5 | Complete |
| WFU-02      | Phase 5 | Complete |
| WFU-03      | Phase 5 | Complete |
| WFU-04      | Phase 5 | Complete |
| WFU-05      | Phase 5 | Complete |
| AI-01       | Phase 6 | Pending  |
| AI-02       | Phase 6 | Pending  |
| AI-03       | Phase 6 | Pending  |
| AI-04       | Phase 8 | Pending  |
| AI-05       | Phase 6 | Pending  |
| ECI-01      | Phase 7 | Pending  |
| ECI-02      | Phase 7 | Pending  |
| ECI-03      | Phase 7 | Pending  |
| ECI-04      | Phase 7 | Pending  |

**Coverage:**

- v1 requirements: 24 total
- Mapped to phases: 24
- Unmapped: 0 ✓

---

_Requirements defined: 2026-04-06_
_Last updated: 2026-04-08 after Phase 5 completion, Phase 6 ready_
