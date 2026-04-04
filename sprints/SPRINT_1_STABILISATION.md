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
**Status:** ✅ **COMPLETE** — 2026-04-04  
**Touch:** `public/agents/workflows/` — new file only, keep original untouched  
**Alignment to Anchor:** yes — workflow definition lives in Brain layer as generic JSON  
**Risk:** Low

---

### S1-02 Steps Completed

1. ✅ Open current YouTube Factory JSON
2. ✅ Rewrite as generic workflow definition — each step now has:
   - `id` — unique step identifier
   - `sop_ref` — reference to the SOP for this step type
   - `execution_location` — `"brain"` or `"worker"` per-step routing
   - `relational_constraints` — array of objects declaring required REL links
   - `gates` — array of gate conditions
   - `success_criteria` — what "done" looks like for this step
3. ✅ Save as `public/agents/workflows/video-auto-pipeline-generic.json` — original `video-auto-pipeline.json` kept untouched as reference
4. ✅ Update `SYSTEM_REFERENCE.md` — added §11 Workflow Template Format with execution_location documentation
5. ✅ Document result in `CURRENT_PAIN_LOG.md`

---

### Execution Location Decisions (S1-02 Outcome)

| Location | Steps | Rationale |
|----------|-------|-----------|
| **Brain** | research, script, script_review, retention_review, storyboard_review, keywords, assessment, pre_upload | Text generation, web search, analysis, UI gates |
| **Worker** | storyboard, asset_sourcing, render, upload_prep | File ops, CLI tools, Remotion rendering, asset downloading |

*Storyboard moved to Worker because Brain struggled with JSON generation. Assessment moved to Brain because it's text analysis. Review scheduled 2026-04-15.*

---

**Commit:** `[S1-02] YouTube Factory lego conversion — Alignment to Anchor+Contract: yes — 8 steps Brain, 4 steps Worker, execution_location documented`

---

## TICKET S1-03: Implement Controlled Two-Way Sync
**Priority:** HIGH — begins after S1-02 confirmed working  
**Status:** 🔴 **IN PROGRESS** — Awaiting TCP validation  
**Touch:** `api/_lib/executors/UniversalAgentBridge.js` — extended  
**Alignment to Anchor:** yes — Brain retains authority at every pause point per Contract v1.2 §3  
**Risk:** Medium

---

### S1-03 Steps (TCP Required)

#### Step 1 — Two-Way Sync Handling (gate_request/partial)
**Code implemented:** `UniversalAgentBridge.js`
- `realiseProposedEntities()` — Realises worker-proposed entities
- `storeTwoWaySyncState()` — Pauses execution
- `resumeWithBrainDecision()` — Only Brain can resume

> **TCP:** Martin runs test and pastes output. Agent confirms before proceeding.

---

#### Step 2 — Brain Authority Enforcement
**Code implemented:** `UniversalAgentBridge.js`
- `isPausedAwaitingBrain()` — Blocks worker self-resume
- Entry check in `executeViaUAB()` — Returns error if paused

> **TCP:** Martin tests that worker cannot bypass gate. Pastes logs. Agent confirms.

---

#### Step 3 — HTTP Async Callback Pattern
**Code implemented:**
- `OpenClawAdapter.js` — Sends `callback_url` in Execution Package
- `api/worker-callback.js` — Brain endpoint for results

> **TCP:** Martin runs example worker, triggers job, pastes both sides' logs. Agent confirms.

---

### Current Status

**Step 1:** 🔄 **AWAITING TEST**  
**Step 2:** 🔄 **AWAITING TEST**  
**Step 3:** 🔄 **AWAITING TEST**

**DO NOT PROCEED** until all TCP checkpoints pass.

---

### Test Instructions

#### Step 1 Test — Two-Way Sync Handling

**What to test:** Worker returns `status: "gate_request"`, Brain pauses and realises entities.

**How:**
```bash
# 1. Create a mock Result Package with gate_request status
# Save as test-gate-request.js and run
```

**Martin to paste:**
1. Command you ran
2. Console output showing:
   - `realiseProposedEntities` called
   - `TWO_WAY_SYNC_STATE` stored with status 'awaiting_brain_decision'
   - Database `workflow_instances.pending_gate` updated

---

#### Step 2 Test — Worker Cannot Self-Resume

**What to test:** Worker calling `executeViaUAB` while paused gets blocked.

**How:**
```bash
# 1. First trigger a gate (from Step 1 test)
# 2. Try to call executeViaUAB again with same execution_id
```

**Martin to paste:**
1. Second call attempt
2. Error message returned: "Execution is paused awaiting Brain decision"

---

#### Step 3 Test — HTTP Async Callback

**What to test:** Full async flow works end-to-end.

**How:**
```bash
# Terminal 1: Start the example worker
node docs/simple-worker-example.js

# Note the URL (e.g., http://localhost:3000 or ngrok URL)
```

```bash
# Terminal 2: Simulate Brain sending a job
curl -X POST http://localhost:3000/execute \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "test-001",
    "step_ref": "research",
    "callback_url": "https://httpbin.org/post",
    "sop": "Test SOP"
  }'
```

**Martin to paste:**
1. Worker's console output showing:
   - Received job
   - Returned 202 Accepted
   - Completed work
   - POSTed to callback_url
2. Callback response (from httpbin or your Brain URL)

---

### When All Tests Pass

Then and only then:
1. Mark S1-03 as **COMPLETE**
2. Update `CURRENT_PAIN_LOG.md`
3. Proceed to S1-04

---

### Current Implementation

```
Brain POST /execute → Worker
                           Worker does work
Brain ←── Result Package ───┘
   ↓
If status === 'gate_request' or 'partial':
   ↓
UAB.realiseProposedEntities() → entityGraph
   ↓
TWO_WAY_SYNC_STATE.set(executionId, paused)
   ↓
TrustApprovalPanel surfaces gate
   ↓
User decision → UAB.resumeWithBrainDecision(action)
   ↓
Brain sends next Execution Package → Worker
```

### HTTP Async Callback Pattern

```javascript
// 1. Brain POSTs job with callback URL:
POST http://worker-local-ip:3000/execute
{
  "task_id": "wi-123-research",
  "step_ref": "research",
  "callback_url": "https://brain.vercel.app/api/worker-callback",
  "sop": "Research topic using web search...",
  "context": { "inputs": {...}, "prior_outputs": [...] }
}

// 2. Worker returns immediately (202 Accepted):
{
  "accepted": true,
  "job_id": "job-uuid",
  "message": "Job accepted, processing asynchronously"
}

// 3. [Worker does work - minutes]

// 4. Worker POSTs result to callback URL:
POST https://brain.vercel.app/api/worker-callback
{
  "job_id": "job-uuid",
  "task_id": "wi-123-research",
  "status": "success",
  "usage": { "tokens": 1500, "cost_gbp": 0.03 },
  "manifest": { "proposed_entities": [...] },
  "insights": "Research completed"
}
```

**Why async?** Video rendering takes minutes — can't hold HTTP connection open.

### Brain Authority Enforcement

| Protection | Implementation |
|------------|----------------|
| Worker cannot bypass gate | `isPausedAwaitingBrain()` blocks execution entry |
| Only Brain resumes | `resumeWithBrainDecision()` is the only resume path |
| Token proof | Resume token generated by Brain, validated implicitly |
| Entity ownership | Only Brain calls `entityGraph` functions |

---

**Commit:** `[S1-03] Two-way sync + HTTP async callback — Alignment to Anchor+Contract: yes — Async pattern for long-running tasks`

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
