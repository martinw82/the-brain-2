# Feature Research

**Domain:** AI Orchestration Platform with Entity Graph and Workflow Automation
**Researched:** 2026-04-06
**Confidence:** MEDIUM

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature                        | Why Expected                                                   | Complexity | Notes                                                                                                                                         |
| ------------------------------ | -------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Workflow Visual Builder**    | Users cannot edit JSON directly; requires non-technical access | HIGH       | Current system uses JSON templates only. Deferred from Sprint 3 per CONCERNS.md. Visual node-based editor expected by users.                  |
| **Error Recovery with Retry**  | Workflows fail mid-run; users expect automatic retry           | MEDIUM     | CONCERNS.md flags no retry queue for worker callbacks. "Callback reliability gap" is a known bug.                                             |
| **Pre-flight Health Checks**   | Silent failures frustrate users                                | MEDIUM     | CONCERNS.md: "Pre-Flight Provider Health Check" flagged HIGH priority, deferred to Sprint 2. Users expect validation before execution starts. |
| **Workflow State Persistence** | Browser refresh or crash should not lose progress              | MEDIUM     | Current system uses in-memory executionState. No persistence between sessions.                                                                |
| **Basic Error Messages**       | Users need to understand what failed                           | LOW        | Current system logs errors but doesn't surface actionable messages to users.                                                                  |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable.

| Feature                             | Value Proposition                                                  | Complexity | Notes                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **REL Entity Graph Visualization**  | "Everything knows everything" vision requires graph UI             | HIGH       | Current REL system (src/entityGraph.js) is backend-only. No UI to visualize entity relationships. CONCERNS.md: "Two disconnected REL systems" need bridging.         |
| **Trust Ladder Automation**         | T1→T2→T3 escalation based on performance                           | MEDIUM     | CONCERNS.md: "workflow_trust aggregation not firing" - 10 trust_events but 0 workflow_trust rows. T2/T3 escalation untested. This IS a differentiator when working.  |
| **Human-in-the-Loop Gates**         | Pause workflows for approval - critical for controlled automation  | MEDIUM     | TrustApprovalPanel exists but full integration untested per CONCERNS.md. FlowRunner (competitor) markets this as core feature.                                       |
| **Entity Provenance Tracking**      | Trace any output back to source inputs                             | HIGH       | Current getLineage() function exists but no UI. Competitors like ArangoDB 4.0 emphasize "unified, current, and trusted business context."                            |
| **Smart Worker Integration**        | Reliable execution via dedicated workers vs. unreliable serverless | MEDIUM     | CONCERNS.md documents execution philosophy: "Worker does work, Brain does coordination." OpenClaw tested with full 12-step workflow. This is THE stability solution. |
| **Multi-Provider Fallback Cascade** | Automatic failover when providers fail                             | LOW        | Provider cascade system exists (CONCERNS.md). Degrades gracefully but needs better health checking.                                                                  |
| **Workflow Learning/Analytics**     | Track what works across runs                                       | MEDIUM     | src/workflowLearning.js exists but unused. Could surface success rates, common failure points.                                                                       |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems.

| Feature                      | Why Requested                                | Why Problematic                                                                   | Alternative                                                          |
| ---------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Real-time Collaboration**  | "Users want to work together simultaneously" | Creates conflict resolution complexity, CRDTs needed, eventual consistency issues | Keep single-user focus; export/import workflows for sharing          |
| **Infinite Context Windows** | "Never lose any information"                 | Cost scales quadratically, retrieval degrades, hallucinations increase            | Use entity graph for structured recall, not raw context              |
| **Fully Autonomous Agents**  | "Just let AI do everything"                  | Cost overruns, no human oversight, unpredictable outputs                          | Trust Ladder with explicit approval gates at T1/T2/T3                |
| **Multi-Tenant Enterprise**  | "Sell to teams"                              | Adds auth complexity, data isolation, compliance burden                           | Stay single-user focused; add team features after product-market fit |
| **Plugin Marketplace**       | "Extend functionality"                       | Security risks, API stability, moderation burden                                  | Curated integrations, not open marketplace                           |

## Feature Dependencies

```
[Visual Workflow Builder]
    └──requires──> [Workflow JSON Schema Formalization]
                       └──requires──> [Workflow State Persistence]

[REL Entity Graph UI]
    └──requires──> [REL System Unification]
                       └──requires──> [Bridge: User Tags ↔ REL Tags]
                       └──requires──> [Bridge: File Metadata → REL Metadata]
                       └──requires──> [Bridge: All Project Files → REL Entities]

[Trust Ladder T2/T3 Escalation]
    └──requires──> [workflow_trust Aggregation Fix]
                       └──requires──> [initWorkflowTrust() Integration]

[Workflow Retry Queue]
    └──requires──> [Callback Retry Logic]
                       └──requires──> [Dead Letter Queue for Failed Jobs]

[Smart Worker Stability]
    └──requires──> [Pre-flight Provider Health Check]
```

### Dependency Notes

- **Visual Workflow Builder requires Schema Formalization:** Current JSON templates have implicit structure. A visual builder needs explicit step types, validations, and UI component mapping.
- **REL UI requires System Unification:** CONCERNS.md documents two disconnected REL systems. Must bridge user tags (System A) to workflow outputs (System B) before meaningful visualization possible.
- **Trust Ladder T2/T3 requires workflow_trust fix:** CONCERNS.md: "workflow_trust aggregation not firing" - initWorkflowTrust() call missing in workflows.js.
- **Retry requires Callback Logic:** No retry queue exists. If Brain is down when Worker POSTs callback, job result may be lost.

## MVP Definition

### Launch With (v1)

Minimum viable product — what's needed to validate the concept.

- [ ] **Workflow Execution** (existing) — Run JSON templates via genericWorkflowRunner.js
- [ ] **REL Entity Graph Backend** (existing) — Core graph functions in src/entityGraph.js
- [ ] **Trust Ladder T1 Gates** (existing) — Pause at manual_review gates
- [ ] **Provider Cascade** (existing) — Fallback when primary fails
- [ ] **Basic Error Messages** — Surface actionable errors to users (not just console)

### Add After Validation (v1.x)

Features to add once core is working.

| Feature                              | Trigger                                           |
| ------------------------------------ | ------------------------------------------------- |
| **Pre-flight Provider Health Check** | Users frustrated by silent failures               |
| **Workflow Retry Logic**             | Workflows fail due to transient errors            |
| **Workflow State Persistence**       | Users request browser refresh survival            |
| **Trust Ladder T2/T3 Automation**    | Need automated escalation without manual approval |
| **Workflow Analytics**               | Want to understand what works                     |

### Future Consideration (v2+)

Features to defer until product-market fit is established.

| Feature                              | Why Defer                                |
| ------------------------------------ | ---------------------------------------- |
| **Visual Workflow Builder**          | High complexity, low user volume         |
| **REL Entity Graph UI**              | Nice for demos, not core value           |
| **Multi-Provider Cost Optimization** | Wait until usage justifies optimization  |
| **Team/Organization Features**       | Wait until single-user product validated |

## Feature Prioritization Matrix

| Feature                          | User Value | Implementation Cost | Priority |
| -------------------------------- | ---------- | ------------------- | -------- |
| Basic Error Messages             | HIGH       | LOW                 | P1       |
| Pre-flight Provider Health Check | HIGH       | MEDIUM              | P1       |
| Workflow Retry Logic             | HIGH       | MEDIUM              | P1       |
| Trust Ladder T2/T3 Automation    | HIGH       | MEDIUM              | P1       |
| Workflow State Persistence       | MEDIUM     | MEDIUM              | P2       |
| Workflow Analytics               | MEDIUM     | MEDIUM              | P2       |
| Visual Workflow Builder          | MEDIUM     | HIGH                | P3       |
| REL Entity Graph UI              | LOW        | HIGH                | P3       |

**Priority key:**

- P1: Must have for stable production
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

| Feature                   | LangGraph/CrewAI            | n8n/Zapier      | FlowRunner            | Our Approach                     |
| ------------------------- | --------------------------- | --------------- | --------------------- | -------------------------------- |
| **Visual Builder**        | Code-only                   | Node-based UI   | Node-based UI         | JSON templates → visual later    |
| **Entity/Memory Graph**   | LangGraph has Checkpointing | No native       | No native             | REL system IS the differentiator |
| **Human-in-Loop**         | Via LangGraph primitives    | Via nodes       | Native (core feature) | Trust Ladder system              |
| **Retry/Fault Tolerance** | Via LangChain               | Built-in        | Built-in              | Deferred - add via retry queue   |
| **Multi-Agent**           | CrewAI has agents           | Via workers     | Via agents            | Brain-Worker architecture        |
| **Provider Fallback**     | Via LangChain               | Via node config | Via config            | Provider cascade exists          |

### Key Differentiators for The Brain

1. **REL Entity Graph is Unique** — Most competitors treat memory as context windows or checkpoints. The Brain's REL graph provides structured provenance.

2. **Brain-Worker Execution Split** — Addresses the AI provider reliability issue (CONCERNS.md: free-tier exhaustion after ~4 steps). Smart Worker offloads heavy work.

3. **Trust Ladder** — T1→T2→T3 escalation based on performance metrics. Not seen in competitors as first-class feature.

## Sources

- CONCERNS.md (current codebase state)
- PROJECT.md (project context and roadmap)
- entityGraph.js (existing REL implementation)
- genericWorkflowRunner.js (existing workflow execution)
- agents.js (existing agent system)
- [State of AI Agent Memory 2026 - Mem0](https://mem0.ai/blog/state-of-ai-agent-memory-2026) — Memory system landscape
- [Best AI Orchestration Tools 2026 - Elementum](https://www.elementum.ai/blog/best-ai-orchestration-tools) — Enterprise orchestration
- [AI Agent Resilience Patterns Guide - AI Workflow Lab](https://aiworkflowlab.dev/article/ai-agent-resilience-production-retry-fallback-circuit-breaker-python) — Retry/circuit breaker patterns
- [FlowRunner Product](https://flowrunner.ai/product) — Human-in-loop competitor

---

_Feature research for: AI Orchestration Platform with Entity Graph_
_Researched: 2026-04-06_
