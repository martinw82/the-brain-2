# Research Summary: AI Orchestration with Entity Graphs and Workflow Automation

**Project:** The Brain 2.0  
**Domain:** Personal Productivity / AI Orchestration OS  
**Researched:** 2026-04-06  
**Overall confidence:** MEDIUM-HIGH

## Executive Summary

This research examines how AI orchestration platforms with entity graphs and workflow automation are typically structured. The ecosystem has converged on several key patterns that should inform the Brain 2.0 roadmap:

1. **Graph-native orchestration** (LangGraph pattern) has become dominant — workflows are DAGs, not linear chains
2. **Durable execution** with checkpointing is critical for production AI systems
3. **Entity graphs serve dual purposes:** data relationships AND agent context/memory
4. **Trust gates should be explicit** first-class nodes in the execution graph

The Brain 2.0 existing Brain-Worker architecture aligns well with these patterns but gaps exist in checkpoint persistence, DAG execution, and entity-as-context capabilities.

## Key Findings

**Stack:** Existing architecture (React + Vercel + TiDB) is adequate; need software layer additions

- Add: Workflow state checkpointing (Phase 1)
- Add: DAG execution engine (Phase 2)
- Add: Entity context injection (Phase 3)

**Architecture:** The Brain 2.0 already has core components:

- Brain Orchestrator (workflow runner)
- REL Entity Graph (entity relationships)
- Worker Queue (async task dispatch)
- Trust Ladder (human approval)

**Critical gap:** State persistence — current workflow engine runs in-memory and loses state on Vercel cold starts or Worker failures.

## Implications for Roadmap

Based on research, the suggested phase structure for Sprint 2+:

### Recommended Build Order

1. **Phase W1: Checkpointed State** — Add database persistence for workflow instances
   - Addresses: Worker reliability, resume after failure
   - Avoids: Silent data loss on cold starts

2. **Phase W2: DAG Execution** — Support conditional edges and parallel branches
   - Addresses: Workflow flexibility, context-aware routing
   - Avoids: Linear-only execution

3. **Phase W3: Entity Context** — Inject REL graph queries into step inputs
   - Addresses: Nuanced AI decisions with relationship context
   - Avoids: Blind step execution without history

4. **Phase W4: Gate Nodes** — First-class human approval nodes in DAG
   - Addresses: Audit trail, approval tracking
   - Avoids: Ad-hoc callbacks

5. **Phase W5: Worker Stability** — Retry logic, timeouts, dead letters
   - Addresses: Production reliability
   - Avoids: Silent Worker failures

### Phase Ordering Rationale

- Phase W1 must come first — without durable state, adding features causes data loss
- Phase W2 requires W1 — checkpointing enables branching
- Phase W3 requires W2 — DAG routing enables context injection
- Phase W4 requires W3 — graph execution routes through gates
- Phase W5 requires all infrastructure — Worker improvements need stable foundation

### Research Flags

| Phase Topic     | Likely Pitfall             | Mitigation                                  |
| --------------- | -------------------------- | ------------------------------------------- |
| Checkpointing   | Schema migration on update | Version checkpoints, backward compatibility |
| DAG execution   | Infinite loops             | Add max iteration guard                     |
| Entity queries  | Slow at scale              | Add caching layer                           |
| Gate evaluation | Over-gating                | Risk-based gate thresholds                  |

## Confidence Assessment

| Area         | Confidence | Notes                                |
| ------------ | ---------- | ------------------------------------ |
| Stack        | HIGH       | Existing architecture adequate       |
| Features     | HIGH       | Gaps identified through research     |
| Architecture | HIGH       | Component boundaries match ecosystem |
| Pitfalls     | MEDIUM     | Based on production reports          |

## Gaps to Address

1. **Checkpoint persistence:** No state persistence between workflow steps — must implement DB storage
2. **DAG execution:** Linear step execution only — need conditional edges
3. **Entity context:** Steps don't query REL graph for context — need injection layer
4. **Gate integration:** Ad-hoc callbacks — need first-class nodes
