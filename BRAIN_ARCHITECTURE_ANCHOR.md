# BRAIN_ARCHITECTURE_ANCHOR.md
**Last updated:** April 2026 (Sprint 1 - Worker Architecture Complete)  
**Status:** Immutable reference. Do not modify without explicit architectural review.  
**Role:** Every ticket, PR, and session must open with alignment to this document.

**Sprint 1 Achievement:** Brain-Worker Handshake Complete ✅
- Smart Worker architecture implemented and tested
- Full 12-step workflow executed end-to-end (YouTube pipeline)
- Worker polling, job assignment, callback, and workflow continuation working

---

## 1. Core Vision

The Brain is a **personal operating system with adaptive intelligence**. Its purpose is high-level organisation and management of any type of project through a relational model: *"things rely on other things to make up parts of bigger things."*

The Brain is the **single persistent source** of:
- Architectural knowledge
- Relational context (L0/L1/L2 + URI addressing)
- State and memory across sessions
- Workflow definitions and dependency declarations
- Mode-driven coaching intelligence (Coach / Assistant / Silent)
- Trust Ladder authority and gate decisions
- Cost Guard enforcement
- All permanent entity creation and relational linking

The Brain remains the **omniscient orchestrator at all times.** Execution is delegated. Intelligence and decision-making are not.

---

## 2. The Three Adaptive Modes

These are a core feature of the Brain — not a UI detail. They must be preserved and respected in every sprint.

| Mode | Behaviour |
|---|---|
| **Coach** | Every significant action requires human review and approval. Maximum gate frequency. Best for new workflows or uncertain territory. |
| **Assistant** | Human reviews key decisions. Routine steps proceed automatically. The default mode. |
| **Silent** | Trusted workflows run with minimal interruption. Only high-risk actions trigger gates. Earned through track record. |

Mode logic lives **exclusively in the Brain**. Workers are never aware of mode — they only receive the resulting instruction package.

---

## 3. The Relational Model ("Things Rely on Other Things")

Everything in the Brain exists in relation to something else. A task is part of a workflow. A workflow is part of a project. A file belongs to a task. A supplier quote impacts three jobs. An Arduino experiment relates to a side project and a material order.

The REL Entity Graph is the implementation of this model. It is not a nice-to-have — it is the core of what makes the Brain different from a simple task list or prompt chain.

**REL principles:**
- Every permanent entity is created by the Brain after worker reports back — never by the worker directly.
- Cross-project links are first-class citizens — the Brain must be able to answer: "What else is affected if this changes?"
- The graph must remain queryable and debuggable. Complexity is acceptable if it serves the relational model. Complexity for its own sake is not.

---

## 4. Architecture: Brain / Worker Split

### Why this split exists (technical rationale — important)

The Brain runs in a **Vercel serverless / browser API environment**. In this environment:
- LLM tool-calling via API is complex, inconsistent across providers, and unreliable for multi-step execution
- Long-running tasks hit cold start and timeout limits
- Each provider implements tool-calling differently — maintaining compatibility is expensive

Desktop Workers (spine-worker, OpenClaw, cloud agents) run in a **CLI / local environment**. In this environment:
- LLM tool-calling via CLI is consistent and reliable regardless of provider
- Long-running, multi-step tasks execute without serverless constraints
- Provider switching is straightforward — the worker handles the call, not the Brain API layer

**This is not a workaround. It is the correct architectural decision.** The Brain handles what it does best (decisions, relational linking, orchestration, state). The Worker handles what it does best (execution, tool-calling, file operations, external APIs).

AI provider flexibility is a first-class requirement. The system must be able to swap or mix providers at the worker layer without the Brain caring which model executed a step — only the result and cost matter to the Brain.

### The A-with-B-Flex Model (locked)

**A (Brain as boss):** All workflow definitions, relational dependency declarations, mode logic, trust gates, and permanent state live in the Brain.

**B-Flex (realistic worker intelligence):** Workers may perform small local sub-orchestration (max 3 steps) for tasks that require it — e.g. keyword research, asset tagging, OCR processing. But every major decision, new entity, relational link, or trust gate routes back through the Brain for final authority.

**Two-way sync is allowed and expected** for complex workflows:
- Worker executes → reports intermediate result → Brain records, decides next step → sends next instruction back
- For simple tasks: Worker executes fully → sends complete Result Package → Brain records and links

The Brain always decides what becomes permanent state.

---

## 5. Workflow Architecture (Lego-Block Model)

Workflows are **not hardcoded domain pipelines**. They are generic, composable sequences of steps that the Brain assembles from reusable blocks.

**The three current production pipelines (YouTube Factory, Competition Hunter, B2B Outreach) are test vehicles and templates only.** They are proving grounds for the generic workflow engine — not the goal.

The goal: any workflow can be defined as a JSON structure in the Brain layer, assembled from reusable step blocks (research, summarise, generate, review, publish, etc.), with dependencies and relational links declared at definition time.

**Lego-block requirements:**
- Steps are self-contained and reusable across different workflows
- Dependencies between steps are declared, not assumed
- The Brain assembles the execution order — workers receive one step at a time
- Adding a new workflow = assembling existing blocks + defining new ones where needed, not rewriting the execution engine

---

## 6. Trust Ladder

| Tier | Name | Behaviour |
|---|---|---|
| T1 | Coach | Every gate requires human sign-off. Default for new agents and new workflows. |
| T2 | Assistant | Batch review. Human approves at key checkpoints. |
| T3 | Silent | Autopilot for proven workflows. High-risk actions always revert to T1 regardless of tier. |

**Progression criteria (configurable constants, not vibes):**
- T1 → T2: 20 consecutive approvals with <5% rejection rate + no high-risk failures
- T2 → T3: Same again + zero high-risk action failures across the batch period

**Risk categories (defined in agent configs):**
- HIGH-RISK: publish externally, spend money, send outreach → always T1 gate regardless of tier
- LOW-RISK: research, summarisation, internal draft → can escalate normally

Trust Ladder evaluation lives exclusively in the Brain. Workers pause and request — they never decide.

**Trust gate notifications:** Brain UI is primary. Worker-side notification (e.g. OpenClaw IM) is secondary. Push notifications (email/SMS) are a future addition. Never rely on worker-only notification for high-risk gates.

---

## 7. Cost Architecture

The Brain enforces a **configurable Cost Guard (user-defined spending cap, set in user settings)** across all providers and pipelines.

Cost transparency is a first-class feature — not an afterthought:
- Every agent call shows a pre-flight cost estimate before execution: *"This step will cost ~£0.09 — proceed?"*
- Every Smart Dump shows: *"Processing 47 files will cost ~£0.18 — proceed?"*
- Post-run breakdowns are always available
- The Cost Guard is never bypassed under any circumstances

Pre-call cost estimation uses LiteLLM's built-in helpers (`completion_cost`, pricing map, tiktoken). Estimation failures return `null` gracefully — they never block execution.

---

## 8. Agents

Agents are **ephemeral and stateless**. They:
- Receive a hydrated Execution Package from the Brain (SOP + context + constraints + cost ceiling)
- Execute their assigned steps
- Return a structured Result Package to the Brain
- Are then done — they hold no persistent state

The Brain is what persists. Agents are replaceable execution units.

Agent definitions should move toward **code-defined structures** (prompt template + tools + output schema) rather than pure markdown files. Markdown SOPs are acceptable for human-readable rules shared across agents, but execution logic must be in code so the Brain can validate inputs and outputs.

---

## 9. Anti-Drift Guardrails

Before any code change, answer these four questions. If any answer is "no", reject or redesign before proceeding.

1. Does this keep **workflow definitions and relational linking** in the Brain?
2. Does the **worker remain subordinate** — limited sub-orchestration is OK, but the Brain retains veto?
3. Is this change making workflows **more dynamic and lego-style** rather than more domain-specific?
4. Does it serve **high-level organisation of any project type** via "things rely on other things"?

---

## 10. Worker Types: Smart vs Dumb (Sprint 1 Implementation)

### Smart Workers (Universal Capability Pattern)
**Default mode for OpenClaw and similar integrated workers.**

- **Universal by default:** `{"*": {"available": true}}` - handles ALL job types
- **Opt-out pattern:** Only specify capabilities worker CANNOT do: `{"video.render": {"available": false}}`
- **Auto-upgrading:** When Brain adds new capabilities, Smart Workers automatically support them
- **Use case:** OpenClaw with built-in AI tools (web search, file write, code execution)

### Dumb Workers (Explicit Capability Pattern)
**For standalone scripts with limited, fixed capabilities.**

- **Must explicitly list ALL capabilities:** `{"shell.execute": true, "file.write": true}`
- **No wildcard:** Every capability must be declared
- **Manual updates required:** When Brain adds new capabilities, Dumb Workers must be updated
- **Use case:** Specialized GPU render node, specific API integration script

### Database Schema
```sql
worker_type ENUM('smart', 'dumb') DEFAULT 'dumb'
capabilities JSON  -- Object format for both types
```

### Capability Resolution Logic
```javascript
// Smart worker
if (workerType === 'smart') {
  const hasWildcard = caps['*']?.available === true;
  const explicitlyDisabled = caps[jobType]?.available === false;
  return hasWildcard && !explicitlyDisabled;
}

// Dumb worker  
if (workerType === 'dumb') {
  return caps[jobType]?.available === true || jobType === 'shell.execute';
}
```

### Production Finding (April 2026)
**Smart Workers are the practical choice.** OpenClaw running on Fly.io with `*` wildcard successfully executed:
- content.storyboard
- asset.plan  
- content.publish

All via the same worker instance without explicit capability updates.

---

## 11. What Lives Where (Quick Reference)

| Concern | Lives In |
|---|---|
| Workflow definitions | Brain |
| Relational linking (REL graph) | Brain |
| Trust Ladder logic and gates | Brain |
| Adaptive modes (Coach/Assistant/Silent) | Brain |
| Cost Guard and estimation | Brain |
| Permanent entity creation | Brain |
| All permanent state and memory | Brain |
| LLM tool-calling execution | Worker (CLI) |
| Multi-step task execution | Worker |
| File operations and external APIs | Worker |
| Asset generation (images, video, audio) | Worker |
| Intermediate result reporting | Worker → Brain |
| Provider selection per step | Worker (Brain passes model hint) |
| Worker type (smart/dumb) | Worker registration + DB |
| Capability matching | Brain (poll endpoint) |

---

## Ticket Alignment Statement (required on every ticket and PR)

```
Alignment to BRAIN_ARCHITECTURE_ANCHOR.md: [yes / no]
Compliant with BRAIN_WORKER_CONTRACT v1.2: [yes / no]
One sentence explanation: ___
```

If either is "no", the ticket must be redesigned before work begins.

---

## Appendix: Post-Sprint 1 Documentation

For detailed documentation of features built after Sprint 1, see:

| Document | Contents |
|----------|----------|
| `.planning/ROADMAP.md` | Phase-based roadmap (current) |
| `.planning/PHASE_INDEX.md` | All phases with code changes |
| `SYSTEM_REFERENCE_V2.md` | Comprehensive reference |
| `.planning/codebase/ARCHITECTURE.md` | Architecture patterns |

**Important:** All new work should be documented in:
- `.planning/PHASE_INDEX.md` - For the phase work
- `SYSTEM_REFERENCE_V2.md` - For system reference

See `DEVELOPMENT_DISCIPLINE.md` for update rituals.
