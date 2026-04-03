# SPRINT_1_STABILISATION.md
**Status:** 🔴 ACTIVE  
**Goal:** Build and prove the generic lego-block workflow runner in the Brain layer. YouTube pipeline runs through it end-to-end. Two-way sync works. No new features.  
**Alignment:** Brain owns all workflow logic and relational realisation. Workers execute and report. Nothing else.  
**Depends on:** Sprint 0 archived. Canonical docs in repo root. `CURRENT_PAIN_LOG.md` exists.  
**Duration:** 3–7 days  

---

## Pre-Sprint Checklist (do before first ticket)

- [ ] Read all five canonical docs + this file
- [ ] Verify live DB table count (expected ~42 after migration 0003 — see SYSTEM_REFERENCE.md §4)
- [ ] Check Vercel env vars for AI keys (provider issue already in `CURRENT_PAIN_LOG.md`)
- [x] `CURRENT_PAIN_LOG.md` exists and has first entry
- [ ] State alignment: *"Starting Sprint 1. Alignment to Anchor + Contract v1.2: yes — [one sentence]."*

**Scope boundary:** No Smart Dump, no new pipelines, no Trust Ladder changes, no Langfuse, no REL graph deduplication. One goal: working generic runner. Everything else is Sprint 2+.

---

## Test-Confirm-Proceed Rule (applies to every ticket in this sprint)

Any sub-step that produces runnable code is **not complete** until:
1. **Martin runs it** and pastes the output/logs back to the agent
2. **Agent reviews the logs** — confirms working, or identifies and fixes the issue
3. **Only then** does work proceed to the next sub-step

Agent does not move forward on assumption. If Martin has not yet pasted logs, agent waits. This rule applies to every numbered step below that produces executable code.

---

## TICKET S1-00: Provider Diagnostic & Robust Fallback Layer
**Priority:** BLOCKER — complete before any S1-01 coding begins  
**Touch:** `api/_lib/providers.js` — extend only. `api/agent-execute.js` — extend error handling only  
**Alignment to Anchor:** yes — execution reliability and cost transparency are Brain-layer concerns  
**Risk:** Low — additive only, no existing logic removed

**Context:** The multi-provider free-tier fallback system is architecturally correct. The problem is that all failure modes currently collapse into "all providers failed" with no diagnostic information. Rate limits, tool calling incompatibility, credit exhaustion, wrong model strings, and wrong endpoints all look identical from the outside. This causes misdiagnosis. This ticket adds a classification and logging layer so every failure mode is distinguishable before runner work begins.

---

### S1-00 Step 1 — Add `classifyProviderError()` to `api/_lib/providers.js`

Add a function `classifyProviderError(provider, model, error, response)` that returns one of these named types:

| Error Type | Trigger | Fallback Action |
|---|---|---|
| `KEY_INVALID` | HTTP 401 | Log clearly, skip provider permanently this session |
| `INSUFFICIENT_CREDIT` | HTTP 402 or credit error in body | Mark provider exhausted, skip permanently |
| `RATE_LIMITED` | HTTP 429 | Log retry-after if present, skip for now, allow retry after cooldown |
| `MODEL_NOT_FOUND` | HTTP 404 on model | Log bad model string, try next model on same provider if available |
| `TOOL_CALLING_UNSUPPORTED` | HTTP 200 but no `tool_calls` block when tools were required | Do not treat as success — classify as failure, try next model/provider |
| `CONTEXT_TOO_LONG` | HTTP 400 with token limit message | Log token count, skip to provider with larger context |
| `ENDPOINT_WRONG` | Connection refused or DNS failure | Log full endpoint attempted, skip provider |
| `TIMEOUT` | No response within threshold | Retry once on same provider, then skip |
| `UNKNOWN` | Anything else | Log full raw error and response body, skip provider |

> **TCP:** Martin runs a test call after this step and pastes the output. Agent confirms classifier returns correct type before proceeding.

---

### S1-00 Step 2 — Flag tool-calling support per model in provider registry

- Add `tool_calling: true/false` to every model entry in `api/_lib/providers.js`
- Fallback chain must skip models where `tool_calling: false` when the step requires tools
- This prevents silent failures where a model returns HTTP 200 but ignores the tools instruction

> **TCP:** Martin confirms the flag exists on at least 3 providers with mixed values. Agent reviews before proceeding.

---

### S1-00 Step 3 — Update fallback chain in `agent-execute.js`

- Every provider attempt passes its error through `classifyProviderError()`
- Fallback chain uses the classification to decide next action — not just "try next"
- Chain never marks a call successful if tools were required but `tool_calls` is absent from response

> **TCP:** Martin runs a workflow step and pastes logs. Agent confirms each provider attempt shows a classified failure or success before proceeding.

---

### S1-00 Step 4 — Add verbose logging to every provider attempt

Every attempt logs in this format:

```
[Provider] Attempting moonshot/moonshot-v1-8k
[Provider] FAILED: RATE_LIMITED (429) — retry-after: 60s — moving to next provider
[Provider] Attempting openrouter/google/gemma-7b-it:free
[Provider] FAILED: TOOL_CALLING_UNSUPPORTED — model returned 200 but no tool_calls block — moving to next
[Provider] Attempting google/gemini-flash
[Provider] SUCCESS — tokens: 1240, cost: $0.00, duration: 2.3s
```

> **TCP:** Martin triggers a multi-provider fallback and pastes the full log output. Agent confirms each failure type is visible and distinct before proceeding.

---

### S1-00 Step 5 — Document in `CURRENT_PAIN_LOG.md`

- Record which providers were tested, which failure types were observed, and any surprises
- Note which models confirmed as tool-calling capable vs not

**Commit:** `S1-00 Provider diagnostic layer — Alignment to Anchor + Contract v1.2: yes — all provider failures now classified and logged`

---

## TICKET S1-01: Generic Workflow Runner Skeleton (Brain-side)
**Priority:** HIGH — begins after S1-00 is complete and confirmed  
**Touch:** `src/genericWorkflowRunner.js` (new file) or `src/workflows.js` (extension — document choice in commit)  
**Alignment to Anchor:** yes — Brain owns all workflow logic and relational realisation per Contract v1.2  
**Risk:** Medium

---

### S1-01 Step 0 — Observe existing pipeline before coding (mandatory)

- **Martin runs the existing YouTube pipeline manually and pastes the output/error logs here**
- Agent waits for this input — does not write any code until logs are received
- Agent documents every error, provider failure, completed step, and unexpected behaviour in `CURRENT_PAIN_LOG.md`
- **Do not fix anything.** This is a baseline snapshot only
- **If the pipeline did not complete — that is expected and fine.** Errors inform how the runner is built. The fix comes from building the runner correctly and running through it again — not by patching the old version

---

### S1-01 Step 1 — Create the runner file

- Create `src/genericWorkflowRunner.js` (or document why `src/workflows.js` was extended instead)
- Add comment at top: `// Generic runner – Brain owns all workflow logic and relational realisation per Contract v1.2`

> **TCP:** Martin confirms the file exists and the comment is present. Agent proceeds.

---

### S1-01 Step 2 — Implement `loadWorkflow(templateId)`

- Reads from `public/agents/workflows/*.json`
- Returns the parsed workflow object
- Throws a clear named error if file not found or JSON is invalid

> **TCP:** Martin runs `loadWorkflow()` with the YouTube template ID and pastes output. Agent confirms it returns a valid object before proceeding.

---

### S1-01 Step 3 — Implement `executeWorkflow(instanceId, workflowData)`

- Validates workflow JSON has a `steps` array — throws clear error if missing
- For each step in order:
  - Builds an Execution Package per `BRAIN_WORKER_CONTRACT v1.2` (include `relational_constraints` and `gate_list`)
  - Calls `UniversalAgentBridge` with the package
  - Awaits the Result Package
  - If `status === "gate_request"` or `"partial"` → pause and call existing gate handling (`TrustApprovalPanel` or `modeHelper`)
  - If `status === "success"` → Brain calls `entityGraph.realizeNode()` and `linkNodes()` for every item in `manifest.proposed_entities`
  - Logs every step result to `CURRENT_PAIN_LOG.md`

> **TCP — Step 3b:** Martin runs `executeWorkflow()` against the YouTube template and pastes the full output and logs. Agent reviews — confirms it ran, identifies any failures, fixes before proceeding to Step 4.

---

### S1-01 Step 4 — Add Contract violation detection

- If Result Package is missing required fields → throw a clear named error and stop
- If worker attempted to create relational links itself → throw a clear named error and stop
- Never silently continue past a Contract violation

> **TCP:** Martin triggers a test with a deliberately malformed Result Package and pastes output. Agent confirms the correct named error was thrown before proceeding.

---

### S1-01 Step 5 — Final test

- Run the runner with the existing YouTube template
- Confirm at least the first step completes without crashing
- Document result in `CURRENT_PAIN_LOG.md`

> **TCP:** Martin pastes the full output. Agent confirms step 1 completed or diagnoses and fixes the failure before declaring S1-01 done.

**Commit:** `S1-01 Generic runner skeleton — Alignment to Anchor + Contract v1.2: yes — Brain owns steps and realisation`

---

## TICKET S1-02: Convert YouTube Factory to Lego Format
**Priority:** HIGH — begins after S1-01 confirmed working  
**Touch:** `public/agents/workflows/` — new file only, keep original untouched  
**Alignment to Anchor:** yes — workflow definition lives in Brain layer as generic JSON  
**Risk:** Low

---

### S1-02 Steps

1. Open current YouTube Factory JSON
2. Rewrite as generic workflow definition — each step must have:
   - `id` — unique step identifier
   - `sop_ref` — reference to the SOP for this step type
   - `relational_constraints` — array of objects declaring required REL links
   - `gates` — array of gate conditions
   - `success_criteria` — what "done" looks like for this step
3. Save as `public/agents/workflows/video-auto-pipeline-generic.json` — keep original `video-auto-pipeline.json` untouched as reference
4. Add a short note to `SYSTEM_REFERENCE.md` about the new generic format and the two-file state

> **TCP:** Martin runs the generic version through the runner and pastes output for steps 1–3. Agent confirms it behaves identically to the old version before proceeding.

5. Document result in `CURRENT_PAIN_LOG.md`

**Commit with alignment statement.**

---

## TICKET S1-03: Implement Controlled Two-Way Sync
**Priority:** HIGH — begins after S1-02 confirmed working  
**Touch:** `api/_lib/executors/UniversalAgentBridge.js` — extend, do not replace  
**Alignment to Anchor:** yes — Brain retains authority at every pause point per Contract v1.2 §3  
**Risk:** Medium

---

### S1-03 Steps

1. In `UniversalAgentBridge.js` add handling for Result Package `status: "gate_request"` or `"partial"`:
   - Realise any `proposed_entities` in the Brain only via `entityGraph` calls
   - Pause execution
   - Surface appropriate UI (existing `TrustApprovalPanel` or mode-aware gate)
   - Wait for user/Brain decision
   - Send next Execution Package with updated context once decision is made
2. Add flag or state check to ensure worker cannot continue until Brain explicitly replies

> **TCP:** Martin runs a step that triggers a gate and pastes the output. Agent confirms worker paused, gate appeared in Brain UI, and execution resumed on approval before proceeding.

3. Document all observations in `CURRENT_PAIN_LOG.md`

**Commit with alignment statement.**

---

## TICKET S1-04: Basic Validation & Alignment
**Priority:** MEDIUM — begins after S1-03 confirmed working  
**Touch:** `src/genericWorkflowRunner.js` — additive validation function only  
**Alignment to Anchor:** yes — structural enforcement of Brain authority  
**Risk:** Low

---

### S1-04 Steps

1. Add `validateWorkflow(workflowData)` function that checks:
   - No step defines its own sub-workflow
   - All gates route back to the Brain
   - Relational constraints present where expected
   - Throws a clear named error for each violation type
2. Run the full converted YouTube pipeline end-to-end using the generic runner

> **TCP:** Martin pastes the full end-to-end run output. Agent reviews — documents all findings (what passed, what failed, what was unexpected) in `CURRENT_PAIN_LOG.md` before declaring S1-04 done.

**Commit with alignment statement.**

---

## TICKET S1-05: Documentation Update
**Priority:** LAST — only after validation checkpoint passes  
**Touch:** `SYSTEM_REFERENCE.md`, `CURRENT_PAIN_LOG.md`, this sprint file, `ROADMAP.md`  
**Alignment to Anchor:** yes — documentation discipline per DEVELOPMENT_DISCIPLINE.md  
**Risk:** Zero

---

### S1-05 Steps

1. Update `SYSTEM_REFERENCE.md`:
   - Add generic runner file location and one-line usage example
   - Note two-file state for YouTube pipeline (generic + original reference)
   - Note provider diagnostic layer added in S1-00
2. Add final summary entry to `CURRENT_PAIN_LOG.md` covering Sprint 1 outcome
3. Transition:
   - Update this file header: `Status: ✅ ARCHIVED`
   - Update `ROADMAP.md` sprint table: Sprint 1 → ARCHIVED, Sprint 2 → ACTIVE
   - Open `SPRINT_2_PIPELINE_EXPANSION.md` and write full detailed tickets based on what Sprint 1 revealed

**Commit:** `S1-05 Sprint 1 docs update — Alignment to Anchor + Contract v1.2: yes — Sprint 1 complete`

---

## Sprint 1 Validation Checkpoint

Run the full YouTube pipeline end-to-end using the generic runner. **All of the following must be true before declaring Sprint 1 complete:**

1. Provider diagnostic layer live — every provider failure produces a classified, readable log entry
2. Generic runner exists and executes the YouTube pipeline as a lego template
3. Competition Hunter and B2B Outreach pipelines load and validate as templates without error (no need to execute them)
4. All relational realisation happens only in the Brain — `entityGraph` calls never made by worker
5. Worker pauses correctly at gates and meaningful partial results
6. Two-way sync works without violating the Contract
7. `CURRENT_PAIN_LOG.md` has entries from every ticket in this sprint
8. Every commit contains the alignment statement
9. Test suite still green — run `npm test` and confirm no regressions
10. No new unresolved Contract violations in the codebase

**If anything fails:** revert the relevant ticket, document in `CURRENT_PAIN_LOG.md`, fix before declaring complete.

**When complete:** Follow S1-05 transition steps above.

---

## What Moves to Sprint 2

Deliberately deferred — not forgotten:

- **Trust Ladder tightening** — exists and works, threshold improvements are not blocking the runner
- **Langfuse / cost estimator** — important but not a runner blocker
- **REL Entity Graph deduplication** — audit findings go in pain log this sprint, fix is Sprint 2
