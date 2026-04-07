# Pitfalls Research

**Domain:** AI Orchestration OS / Personal Productivity App with Entity Graph & Workflow Automation
**Researched:** 2026-04-06
**Confidence:** HIGH

## Critical Pitfalls

### Pitfall 1: Entity Disambiguation Error Compounding in REL Graph

**What goes wrong:**
The REL entity graph builds connected knowledge from project assets. When entity resolution accuracy drops below ~85%, errors compound exponentially across multi-hop queries. A single misidentified entity poisons every path traversing through it, making the entire graph unreliable.

**Why it happens:**
The project has TWO disconnected REL systems (confirmed in CURRENT_PAIN_LOG.md: System A = `entities`/`entity_links`/`entity_tags` with 0 rows, System B = `rel_entities`/`rel_entity_links` with 108/364 rows). This fragmentation makes entity resolution harder because the same real-world entity might exist in both systems with different identifiers.

**How to avoid:**

1. Unify the two REL systems first (Sprint 1.6-03 plan: 3 bridges)
2. Implement entity resolution validation before graph queries - track resolution confidence per entity
3. Add entity merge rate monitoring: alerts when merge rate spikes (indicates disambiguation failures)
4. For multi-hop queries requiring >3 hops, require human confirmation of critical paths

**Warning signs:**

- `rel_entity_links` growing faster than expected (improper merges creating duplicate links)
- Orphan nodes increasing without explanation
- Queries returning unrelated results for relational questions ("how does X feed into Y?")

**Phase to address:** Phase 2 (REL Graph Improvements) — requires System A/B unification as prerequisite

---

### Pitfall 2: Agent Loops Without Termination Limits

**What goes wrong:**
The think-act loop (agent reasons, selects tool, executes, observes result, iterates) runs indefinitely without hard limits. This causes infinite loops consuming provider quota rapidly. Real incident: Claude Code sub-agent ran 300+ iterations over 4.6 hours, consuming 27M tokens.

**Why it happens:**
The Brain-Worker architecture uses free-tier providers on Brain-side (~4 steps before exhaustion per PROJECT.md). Without iteration limits, workflows fail mid-run when quota depletes, leaving orphaned workflow states.

**How to avoid:**

1. Add hard iteration limit per workflow type (e.g., max 50 iterations for complex, 10 for simple)
2. Implement loop detection: if same tool+params called 3x consecutively, halt with diagnostic
3. Add cost guardrails: track token consumption per workflow, halt at 80% of expected quota
4. Add `continue-as-new` pattern for long workflows to reset event history

**Warning signs:**

- Workflow runs with 50+ identical tool calls
- Provider quota depleting faster than workflow progress
- Workflows stuck in "running" state for hours

**Phase to address:** Phase 2 (AI Agent Stability foundation) — requires iteration guard implementation

---

### Pitfall 3: No Cost Guardrails for Provider Quota Exhaustion

**What goes wrong:**
Free-tier providers (Google, Kilo, DeepSeek) exhaust after ~4 Brain-side steps (per PROJECT.md). Workflows fail mid-run with no warning, user has no visibility into remaining quota. The deferred item "No pre-flight provider health check" confirms this is unresolved.

**Why it happens:**
Provider cascades prioritize free models at the start of workflows without checking availability. No pre-flight validation. No runtime quota tracking. Silent failures where users see "step failed" without understanding it's a quota issue.

**How to avoid:**

1. Implement pre-flight provider health check before workflow start (deferred to Sprint 2 per CURRENT_PAIN_LOG.md)
2. Add real-time quota tracking: show remaining quota per provider in UI
3. Implement cost guard: halt workflow when cumulative cost exceeds threshold
4. Route heavy work to Worker (Fly.io/OpenClaw) which has reliable free tier, reserve Brain for orchestration only

**Warning signs:**

- "All providers failed" errors increasing mid-workflow
- Steps consistently failing at same workflow position (~step 4)
- User reports of incomplete workflows with no error context

**Phase to address:** Phase 2 (AI Provider Stability) — pre-flight checking deferred from Sprint 1.5, now Sprint 2

---

### Pitfall 4: Missing Heartbeats for Long AI Tasks

**What goes wrong:**
Long-running AI tasks (research, generation, multi-document synthesis) take minutes without heartbeats. The system may mark the task as failed and retry, creating duplicate calls, duplicate costs, and duplicate state mutations.

**Why it happens:**
The workflow engine doesn't heartbeat during LLM inference. If the Worker is slow or the provider is rate-limited, the orchestrator may restart the same step, resulting in duplicate work.

**How to avoid:**

1. Add heartbeat/ping mechanism in generic workflow runner during Worker callbacks
2. Explicit timeout configuration for each AI-calling step (calibrated to expected inference latency +headroom)
3. Pass progress indicators through heartbeat to allow graceful resumption on retry

**Warning signs:**

- Duplicate tool calls in workflow logs
- Step results appearing twice in `step_results`
- Cost reports showing 2x expected for single steps

**Phase to address:** Phase 1.6 (Foundation Hardening) — generic workflow runner already exists, needs heartbeat enhancement

---

### Pitfall 5: Human-in-the-Loop Without Timeout or Escalation

**What goes wrong:**
Trust ladder gates pause workflows waiting for human approval. Without timeout, workflows wait indefinitely if: notification fails, reviewer is unavailable, or the approval UI has a bug. The `trust_events` has 10 rows but `workflow_trust` has 0 rows (per CURRENT_PAIN_LOG.md) — the aggregation that enables escalation isn't working.

**Why it happens:**
Trust events fire and log but never aggregate into `workflow_trust` table. T1→T2 promotion logic cannot execute (root cause: missing `initWorkflowTrust()` call, now fixed in 1.6-03). Without aggregation, there's no escalation path, no timeout, no recovery.

**How to avoid:**

1. Verify aggregation is working: `workflow_trust` should have rows matching `trust_events`
2. Add timeout at approval handoff: if no signal within SLA (e.g., 24 hours), escalate or auto-approve
3. Implement explicit state tracking: submitted → acknowledged → approved/rejected → timed out
4. Add visibility: surface stuck approvals in UI, not just in logs

**Warning signs:**

- `workflow_trust` remaining at 0 rows after trust events fire
- Workflows stuck at gate step for >24 hours
- No escalation despite user absence

**Phase to address:** Phase 1.6 (Trust Ladder fixed) — verify aggregation in verification, phase 2 for escalation path

---

### Pitfall 6: Context Overflow in Agent Memory

**What goes wrong:**
Agents "forget" earlier instructions mid-conversation. Quality degrades as conversation grows. Agent contradicts its own earlier statements. Tool results from early calls are silently dropped when context fills.

**Why it happens:**
The system uses Vercel serverless with free-tier providers that have small context windows. Long workflows accumulate system prompt + conversation history + tool outputs, eventually exceeding context limits. No summarization or pruning of old context.

**How to avoid:**

1. Implement sliding window with summarization: compress older turns, keep recent context fresh
2. Compress tool outputs before adding to context (truncate, extract key facts only)
3. Monitor token usage per turn, alert at 70% of context limit
4. Use external memory (database) for long-running context, keep workflow state as references/cursors

**Warning signs:**

- Agent quality degrading at step 5+ in workflows
- Contradictory outputs between early and late steps
- Tool outputs "lost" (referenced but not present in context)

**Phase to address:** Phase 3 (State Management + Memory) — requires smart context management implementation

---

### Pitfall 7: Trust Ladder Aggregation Not Firing

**What goes wrong:**
Trust events log correctly but never aggregate into actionable trust state. The `trust_events` table has rows but `workflow_trust` remains at 0 — T1→T2 promotion cannot execute because there's no aggregate to evaluate.

**Why it happens:**
The `initWorkflowTrust()` call was missing from the workflow execution path. Fixed in 1.6-03, but the fix hasn't been verified with production workloads yet.

**How to avoid:**

1. Verify with SQL: `SELECT COUNT(*) FROM trust_events` vs `SELECT COUNT(*) FROM workflow_trust`
2. Add automated test: fire 20 trust events, verify row appears in `workflow_trust`
3. Log aggregation failures explicitly, don't silently skip

**Warning signs:**

- `trust_events` > 0 but `workflow_trust` = 0
- Trust ladder promotion never triggering despite successful gates

**Phase to address:** Phase 1.6 (Foundation Hardening) — fix applied, needs verification in current sprint

---

### Pitfall 8: Workflow Versioning Breaking After Agent Updates

**What goes wrong:**
An updated workflow (new prompt, tool changes, reasoning strategy) is deployed while previous instances are mid-execution. The new code has different activity sequences but Temporal replay attempts to match old history, causing non-determinism errors. In-flight tasks terminate unexpectedly.

**Why it happens:**
Agentic workflows are frequently updated (prompt engineering is iterative). Without version guards, changes break in-flight workflows. The code treats prompt changes as "safe" but wraps them in conditionals that change activity call patterns.

**How to avoid:**

1. Structural changes (new activity, removed step, reordered logic) require GetVersion() guards
2. Changes affecting only activity internals (prompt wording, temperature) can deploy without versioning
3. Major behavior changes: launch new workflow type, route new tasks to it, keep old type for in-flight tasks
4. Add health check: verify all in-flight workflows can replay before deploying changes

**Warning signs:**

- Workflows failing with "non-determinism error" after deployment
- Incomplete workflows after prompt/SOP updates
- No way to distinguish "new code bug" from "replay mismatch"

**Phase to address:** Phase 2 (Pipeline Expansion) — requires workflow versioning discipline as new pipelines are added

---

### Pitfall 9: Child Workflow Cancellation Failures in Multi-Agent Systems

**What goes wrong:**
The project uses Brain-Worker architecture with parallel execution. When user cancels a job, the main workflow terminates but Worker callbacks may continue executing, occupying Worker slots and consuming API credits. Shared state gets orphaned.

**Why it happens:**
No `ParentClosePolicy` configured on Worker callbacks. The Worker doesn't know the parent workflow was cancelled. May continue processing until completion, wasting resources.

**How to avoid:**

1. Configure `ParentClosePolicy` on Worker callbacks: `TERMINATE` or `REQUEST_CANCEL`
2. Check workflow status before callback processing: if parent is terminated, abort
3. Add compensation logic: cleanup resources when cancelled mid-execution

**Warning signs:**

- Workflow canceled but Worker still processing
- Cost continues after cancelation
- Orphaned jobs in worker queue

**Phase to address:** Phase 2 (Pipeline Expansion) — require Worker lifecycle policy as part of pipeline definition

---

### Pitfall 10: LLM Outputs Exceeding Payload Limits

**What goes wrong:**
Workflow steps returning multi-MB outputs (e.g., code analysis, document synthesis) crash workflow. If output stored directly in workflow state, exceeds 2MB limit → `BlobSizeLimitError`. Exceeds 4MB → workflow terminated non-recoverably.

**Why it happens:**
Development uses short outputs. Production under real workload produces much larger outputs. The claim check pattern (store in object store, return reference) isn't implemented.

**How to avoid:**

1. Implement claim check pattern: write large outputs to object store (or in-memory cache), return reference
2. Compress tool outputs before workflow state: truncate, extract key facts
3. Document output size limits per step type
4. Add validation: reject outputs exceeding limit before storage attempt

**Warning signs:**

- Workflow fails with payload size errors
- Large tool outputs causing failures at specific step types
- Inconsistent failures for "content-rich" workflows

**Phase to address:** Phase 3 (State Management) — requires output size management

---

### Pitfall 11: Infinite Loops in Workflow Automation

**What goes wrong:**
The generic workflow runner continues retrying failed steps indefinitely, creating runaway workflows. Each retry consumes quota, extends execution time, but makes no progress.

**Why it happens:**
No retry limits. Default retry logic has minimal backoff. A rate-limited provider met with immediate retry generates another 429, creating retry storm. No circuit breaker to stop retrying failing steps.

**How to avoid:**

1. Implement retry budget per step: max 3 retries, then fail with diagnostic
2. Classify errors: 429 (rate limit) → exponential backoff, 5xx → retry with backoff, 4xx → fail immediately
3. Add circuit breaker: if step fails 3x consecutively, abort workflow, don't continue
4. Log retry attempts with backoff timing to identify problematic steps

**Warning signs:**

- Workflows running for hours with no progress
- Same provider errors repeating in logs
- Provider rate limit errors increasing exponentially

**Phase to address:** Phase 2 (AI Agent Stability) — implement retry policy per error class

---

## Technical Debt Patterns

| Shortcut                           | Immediate Benefit     | Long-term Cost                           | When Acceptable     |
| ---------------------------------- | --------------------- | ---------------------------------------- | ------------------- |
| Skip pre-flight provider check     | Faster workflow start | Silent mid-run failures                  | Never in production |
| Skip entity resolution validation  | Faster graph queries  | Poisoned multi-hop queries               | Never in production |
| Hardcode iteration limits          | Simple implementation | Brittle when workflow complexity changes | Only in MVP         |
| Skip timeout on human gates        | Simpler approval UI   | Workflows stuck indefinitely             | Never               |
| Single retry policy for all errors | Simpler code          | Retry storms on rate limits              | Never in production |

---

## Integration Gotchas

| Integration                   | Common Mistake                        | Correct Approach                      |
| ----------------------------- | ------------------------------------- | ------------------------------------- |
| Vercel → Worker callback      | Callback when Vercel is cold-starting | Return 202 immediately, process async |
| Provider cascade              | Not checking provider availability    | Pre-flight health, fallback chain     |
| REL graph → workflow outputs  | Different entity ID schemes           | Unified namespace with bridging layer |
| Trust events → workflow_trust | Missing aggregation call              | Verify aggregation in test            |

---

## Performance Traps

| Trap                   | Symptoms                            | Prevention                        | When It Breaks            |
| ---------------------- | ----------------------------------- | --------------------------------- | ------------------------- |
| No cost guard          | Quota exhaustion mid-workflow       | Budget per workflow, halt at 80%  | At step 5+                |
| Context overflow       | Quality degradation, contradictions | Sliding window summarization      | At 3+ workflow cycles     |
| Duplicate Worker calls | 2x costs, duplicate state           | Heartbeats + idempotency check    | At rate-limited providers |
| Infinite loops         | Hours of execution, runaway costs   | Iteration limits + loop detection | After any failure pattern |

---

## Security Mistakes

| Mistake                               | Risk                        | Prevention                        |
| ------------------------------------- | --------------------------- | --------------------------------- |
| Full API keys in logs                 | Provider account compromise | `maskApiKey()` applied everywhere |
| No input sanitization on entity names | Prompt injection via entity | Sanitize entity name inputs       |
| Worker callback without auth          | Unauthorized job completion | Verify callback signature         |

---

## UX Pitfalls

| Pitfall                          | User Impact                       | Better Approach                         |
| -------------------------------- | --------------------------------- | --------------------------------------- |
| Silent workflow failures         | User doesn't know what went wrong | Clear error state + diagnostic info     |
| No progress visibility           | User abandons workflow            | Step-by-step progress in UI             |
| Quota exhaustion without warning | User blames app                   | Pre-flight availability + mid-run quota |

---

## "Looks Done But Isn't" Checklist

- [ ] **Trust aggregation:** `trust_events` logging → verify `workflow_trust` has rows (not just 0)
- [ ] **Provider health:** Pre-flight check showing provider availability → not just config check
- [ ] **Iteration limits:** Max iterations enforced → not just documented in code
- [ ] **Entity resolution:** Confidence tracking for multi-hop queries → not just graph exists
- [ ] **Workflow versioning:** GetVersion() for structural changes → not just prompt updates
- [ ] **Human timeout:** Timeout + escalation after SLA → not just "pending" state

---

## Recovery Strategies

| Pitfall                      | Recovery Cost | Recovery Steps                                        |
| ---------------------------- | ------------- | ----------------------------------------------------- |
| Infinite loop                | LOW           | Kill workflow, reset iteration counter, add detection |
| Provider quota exhaustion    | MEDIUM        | Switch to Worker execution, implement pre-flight      |
| Entity disambiguation        | HIGH          | Re-validate graph, purge incorrect merges             |
| Trust aggregation not firing | LOW           | Add `initWorkflowTrust()`, verify SQL                 |
| Workflow versioning break    | MEDIUM        | Rollback to previous version, add guards              |

---

## Pitfall-to-Phase Mapping

| Pitfall               | Prevention Phase             | Verification                            |
| --------------------- | ---------------------------- | --------------------------------------- |
| Entity disambiguation | Phase 2 (REL Graph)          | SQL queries on merge rate, orphan count |
| Infinite loops        | Phase 2 (AI Agent Stability) | Test with failure injection             |
| Provider quota        | Phase 2 (Provider Stability) | Pre-flight health check before run      |
| Trust aggregation     | Phase 1.6 (current)          | `workflow_trust` COUNT > 0              |
| Context overflow      | Phase 3 (State/Memory)       | Long workflow quality test              |
| Human timeout         | Phase 2 (Trust Ladder)       | Stuck approval test                     |
| Workflow versioning   | Phase 2 (Pipeline Expansion) | Mid-flight deploy test                  |

---

## Sources

- Xgrid: "Temporal AI Agent Failures: 11 Production Pitfalls" (2026-03) - HIGH confidence
- AgentWiki: "Common Agent Failure Modes" (2026-03) - HIGH confidence
- Sowmith.dev: "GraphRAG Looks Great Until Entity Resolution Breaks" (2025-11) - MEDIUM confidence
- CURRENT_PAIN_LOG.md: Project pain points (2026-04-06) - HIGH confidence
- CONCERNS.md: Codebase concerns (2026-04-06) - HIGH confidence

---

_Pitfalls research for: AI Orchestration OS with Entity Graph & Workflow Automation_
_Researched: 2026-04-06_
