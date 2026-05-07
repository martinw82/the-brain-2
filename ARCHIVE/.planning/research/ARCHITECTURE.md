# Architecture Research: AI Orchestration with Entity Graphs and Workflow Automation

**Domain:** Personal Productivity / AI Orchestration OS  
**Researched:** 2026-04-06  
**Mode:** Ecosystem (subsequent milestone)  
**Confidence:** MEDIUM-HIGH

## Executive Summary

This research examines how AI orchestration platforms with entity graphs and workflow automation are typically structured, building on The Brain 2.0's existing Brain-Worker architecture. The ecosystem has converged on several patterns: DAG-based workflow execution, entity graph-backed memory systems, multi-agent coordination through graph nodes, and human-in-the-loop approval gates.

**Key findings:**

1. **Graph-native orchestration** (LangGraph, CrewAI) has become the dominant pattern — workflows are directed graphs (DAGs), not linear chains
2. **Durable execution** is critical for production AI — stateless execution breaks on long-running workflows
3. **Entity graphs serve dual purposes:** both data relationships AND agent memory/context
4. **Stateful agents** require explicit state schemas with checkpointing for reliability
5. **Human-in-the-loop gates** should be explicit gate nodes in the execution graph, not ad-hoc callbacks

---

## Component Boundaries

The existing Brain-Worker architecture maps to ecosystem patterns as follows:

### Proposed Components

| Component              | Responsibility                                             | Communicates With           | Ecosystem Analog         |
| ---------------------- | ---------------------------------------------------------- | --------------------------- | ------------------------ |
| **Brain Orchestrator** | Workflow DAG execution, gate evaluation, step sequencing   | REL Graph, Worker Queue, UI | LangGraph's `StateGraph` |
| **REL Entity Graph**   | Entity storage, relationship tracking, lineage queries     | Brain, Worker, Tasks        | Graphiti / Neo4j memory  |
| **Worker Queue**       | Async task dispatch, callback handling, result aggregation | Brain, External AI APIs     | Celery / Temporal        |
| **Trust Gate System**  | Human approval evaluation, risk scoring                    | Brain, UI                   | AgentPatterns HITL       |
| **State Manager**      | Workflow instance state, checkpointing, resume             | Brain, Database             | LangGraph Checkpointer   |

### Existing to Preserve

The current architecture already has these components working:

- `api/data.js` — API router
- `api/_lib/handlers/workflows.js` — JSON template workflow runner
- `src/entityGraph.js` — REL graph functions
- `api/workflow-job.js` — Worker queue
- Trust ladder system in `trustLadder.js`

### Integration Gap

Current gaps preventing full ecosystem parity:

| Gap                          | Current State              | Needed                                |
| ---------------------------- | -------------------------- | ------------------------------------- |
| Workflow state persistence   | In-memory, lost on restart | Checkpoint DB with resume capability  |
| Entity graph as agent memory | Static relationships only  | Dynamic queries for context retrieval |
| DAG execution                | Linear step execution      | Conditional edges, parallel branches  |
| Durable execution            | No retries on failure      | Guaranteed at-least-once with replay  |
| Trust gate integration       | Ad-hoc callback            | First-class gate nodes in DAG         |

---

## Data Flow

### Current Data Flow (Linear)

```
[User Action] → [Brain: decide next step] → [Execute Step] → [Gate?]
                                                            ↓
                                                   [Worker: async task]
                                                            ↓
                                                   [Callback: resume]
```

### Recommended Data Flow (Graph-Based)

```
[Workflow Instance]
      ↓
[Load State from Checkpoint] ← (resume from failure)
      ↓
[Current Step Node] ──conditional_edge──→ [Gate Node] ──approval──→ [Next Step]
      │                                                   ↓
      ├──parallel_edge─────────────────────────────→ [Branch B]
      ↓
[Execute Step] ──→ [Update REL Graph] ──→ [Checkpoint State]
      ↓
[Worker: dispatch] ──→ [Callback: receive] ──→ [Update State]
```

### Key Data Movements

| Flow           | Origin → Destination   | What's Sent                  |
| -------------- | ---------------------- | ---------------------------- |
| Workflow start | Brain → State Manager  | template_id, initial_context |
| Step execution | State Manager → Worker | step_config, input_context   |
| Entity update  | Worker → REL Graph     | created_entities, links      |
| Gate request   | State Manager → UI     | gate_type, context, options  |
| Gate approval  | UI → State Manager     | decision, feedback           |
| Checkpoint     | State Manager → DB     | full state snapshot          |
| Resume         | Any → State Manager    | instance_id, from_checkpoint |

---

## Suggested Build Order

Based on dependencies between components:

### Phase 1: foundation (Week 1)

**Build first:** Workflow state persistence + checkpointing

**Rationale:** Without durable state, adding parallel execution or retry logic causes data loss. The existing workflow engine runs in-memory — adding checkpoint persistence is the foundation for everything else.

```
Dependencies: None (greenfield in this scope)
```

**Includes:**

- `workflow_instances` table — id, template_id, current_step, state_json, status, created_at, updated_at
- Checkpoint on every step completion
- Resume from last checkpoint on restart
- API endpoint: `POST /api/workflow-job?action=resume`

### Phase 2: graph-execution (Week 2)

**Build second:** DAG execution with conditional edges

**Rationale:** Once state persists, you can branch conditionally. This enables smart workflows that adapt based on output (e.g., "if research reveals X, skip step 4").

```
Dependencies: Phase 1 complete
```

**Includes:**

- Workflow template supports conditional edges (if/else logic)
- Parallel branch execution (run A and B concurrently)
- Edge conditions stored in template JSON
- Branch result aggregation

### Phase 3: rel-memory (Week 3)

**Build third:** REL entity graph as agent context source

**Rationale:** With DAG execution working, agents can query the REL graph for context. This replaces "blind" step execution with context-aware execution.

```
Dependencies: Phase 2 complete
```

**Includes:**

- Step input includes relevant entities from REL query
- `queryGraph(entity_type, tags, limit)` helper
- Entity suggestions for next steps
- Lineage-aware context ("what created this?")

### Phase 4: trust-gates (Week 4)

**Build fourth:** First-class gate nodes in workflow DAG

**Rationale:** Gate nodes become explicit graph nodes rather than ad-hoc callbacks. This makes workflows self-documenting and enables gate analytics.

```
Dependencies: Phase 3 complete
```

**Includes:**

- Gate node type in workflow template
- Gate evaluation function (risk scoring)
- Approval persistence (trust_events table)
- Gate analytics (avg approval time, rejection rate)

### Phase 5: agent-stability (Week 5)

**Build fifth:** Worker reliability improvements

**Rationale:** With all infrastructure in place, Worker can be made more robust through retries, timeouts, and result verification.

```
Dependencies: Phase 4 complete
```

**Includes:**

- Exponential backoff retry on Worker failure
- Timeout per step (configurable)
- Result verification schema
- Dead letter queue for failed steps
- Worker health monitoring

---

## Patterns to Follow

### Pattern 1: Checkpointed State

**What:** Persist workflow state after every step completion  
**When:** Any workflow with >2 steps  
**Example:**

```javascript
// In workflow-runner
async function executeStep(instance, step) {
  const result = await step.execute();

  // Checkpoint BEFORE returning
  await db.execute(
    `UPDATE workflow_instances 
     SET current_step = ?, state_json = ?, status = ?
     WHERE id = ?`,
    [step.index, JSON.stringify(state), 'running', instance.id]
  );

  return result;
}
```

**Current gap:** The Brain's workflow engine doesn't checkpoint. Implement in Phase 1.

### Pattern 2: Conditional Edge Evaluation

**What:** Route to different next step based on output  
**When:** Output affects downstream steps  
**Example:**

```javascript
// In workflow-runner
const nextStep = step.outEdges.find((edge) => {
  if (edge.condition) {
    return evaluateCondition(edge.condition, step.output);
  }
  return true; // default edge
});
```

**Current gap:** Linear execution only. Implement in Phase 2.

### Pattern 3: Entity Context Injection

**What:** Query REL graph and inject relevant entities into step input  
**When:** Step benefits from knowing related entities  
**Example:**

```javascript
async function getStepContext(step, projectId) {
  const relevant = await queryGraph({
    type: step.input.entityType,
    tags: step.input.requiredTags,
    limit: 5,
  });

  return { ...step.input, context: relevant };
}
```

**Current gap:** Steps receive only their direct input, no graph context. Implement in Phase 3.

### Pattern 4: Explicit Gate Nodes

**What:** Gate is a first-class node type, not a callback  
**When:** Human approval required  
**Example:**

```javascript
// Workflow template (JSON)
{
  "steps": [
    { "id": "generate", "type": "worker", "next": "gate" },
    { "id": "gate", "type": "humanApproval", "onApprove": "publish", "onReject": "revise" }
  ]
}
```

**Current gap:** Trust ladder via callback, not explicit node. Implement in Phase 4.

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Stateful In-Memory Execution

**What:** Workflow state held only in serverless function memory  
**Why bad:** Vercel cold starts destroy state; long workflows lose all progress  
**Instead:** Checkpoint to database, resume on next invocation

### Anti-Pattern 2: Ad-Hoc Callbacks

**What:** Human approval via arbitrary callback URL  
**Why bad:** No audit trail, no retry logic, breaks on timeout  
**Instead:** First-class gate nodes with state persistence

### Anti-Pattern 3: Blind Step Execution

**What:** Each step receives only its defined input, no context from previous steps  
**Why bad:** AI makes poor decisions without relationship context  
**Instead:** Inject relevant entities from REL graph as context

### Anti-Pattern 4: Fire-And-Forget Dispatch

**What:** Worker dispatched with no state tracking  
**Why bad:** No retry, no timeout handling, silent failures  
**Instead:** Track dispatch state, result verification, dead letter queue

---

## Scalability Considerations

| Concern             | At 10 workflows                 | At 100 workflows            | At 1000 workflows            |
| ------------------- | ------------------------------- | --------------------------- | ---------------------------- |
| **State storage**   | Single workflow_instances table | Add instance_state_history  | Partition by user_id         |
| **REL queries**     | Simple queries OK               | Add indexes on tags, type   | Add read replicas            |
| **Worker dispatch** | Single queue OK                 | Priority queues             | Separate queues per template |
| **Checkpoints**     | On every step                   | On every step + async flush | Batch checkpoint writes      |

---

## Sources

- **HIGH:** LangGraph documentation — graph-based workflow patterns (2025-2026)
- **HIGH:** AgentPatterns.ai — human-in-the-loop frameworks, gate placement patterns
- **MEDIUM:** Temporal.io blog — durable execution for AI agents
- **MEDIUM:** Neo4j Agentic Architecture Guide — entity graph for AI memory
- **MEDIUM:** Cordum AI Workflow Orchestration — governance + reliability (2026)
- **LOW:** Various Medium posts on LangGraph/CrewAI patterns (multiple sources)

---

## Roadmap Implications

### Recommended Phase Structure

Based on research, suggested phase ordering:

1. **Phase W1 (Foundation):** Checkpointed workflow state
   - Why first: Without durable state, everything else breaks
   - Addresses: Worker reliability, resume capability

2. **Phase W2 (Flow Control):** DAG execution with conditionals
   - Why second: Builds on checkpointed state
   - Addresses: Workflow flexibility, parallel execution

3. **Phase W3 (Intelligence):** REL graph as context source
   - Why third: Requires DAG execution working
   - Addresses: Nuanced AI decisions, entity relationships

4. **Phase W4 (Trust):** First-class gate nodes
   - Why fourth: Requires graph execution to route through gates
   - Addresses: Audit trail, approval tracking

5. **Phase W5 (Reliability):** Worker stability improvements
   - Why fifth: Requires all infrastructure in place
   - Addresses: Retry logic, timeouts, dead letters

### Research Flags for Phases

| Phase                | Likely Needs Deeper Research                         |
| -------------------- | ---------------------------------------------------- |
| W1: Checkpointing    | Checkpoint schema design, resume recovery edge cases |
| W2: DAG execution    | Conditional edge expression language                 |
| W3: Entity queries   | Query performance at scale, caching strategy         |
| W4: Gate nodes       | Gate evaluation algorithm, risk scoring              |
| W5: Worker stability | Retry backoff strategy, timeout defaults             |

---

## Confidence Assessment

| Area                 | Confidence | Notes                                           |
| -------------------- | ---------- | ----------------------------------------------- |
| Component boundaries | HIGH       | Matches existing architecture pattern           |
| Data flow            | HIGH       | Follows established LangGraph patterns          |
| Build order          | MEDIUM     | Dependency reasoning sound, actual sequence tbd |
| Patterns to follow   | HIGH       | Verified across multiple ecosystem sources      |
| Anti-patterns        | HIGH       | Based on documented production failures         |

---

## Open Questions

- **Q1:** Should the state checkpoint also include Worker result history?
  - Tradeoff: Larger state, more replay capability vs. simpler resume
- **Q2:** Does the REL graph query happen at step input or step execution time?
  - Tradeoff: Earlier = more context available, later = more accurate
- **Q3:** How are workflow templates versioned?
  - Tradeoff: Semantic versioning vs. simplified migration

These questions should be resolved during phase-specific research.
