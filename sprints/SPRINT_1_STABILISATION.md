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
- [ ] Check Vercel env vars for API keys (AI provider issue from Session 058 — already in CURRENT_PAIN_LOG.md)
- [x] `CURRENT_PAIN_LOG.md` exists and has first entry
- [ ] State alignment: *"Starting Sprint 1. Alignment to Anchor + Contract: yes — [one sentence]."*

**Scope boundary:** No Smart Dump, no new pipelines, no Trust Ladder changes, no Langfuse, no REL graph deduplication. One goal: working generic runner. Everything else is Sprint 2+.

---

## TICKET S1-01: Generic Workflow Runner Skeleton (Brain-side)

**Goal:** Create a clean, reusable runner that loads JSON workflows and drives steps while obeying the Contract.  
**Touch:** `src/genericWorkflowRunner.js` (new file) or `src/workflows.js` (extension — decide and document the choice in commit)  
**Alignment to Anchor:** yes — Brain owns all workflow logic and relational realisation per Contract v1.2  
**Risk:** Medium  

**Sub-steps (do in this exact order):**

**Step 0 — Observe before coding (mandatory):**
- **Martin runs the existing YouTube pipeline manually and pastes the output/error logs here. Agent waits for this input before writing any code.**
- Document every error, provider failure, completed step, and unexpected behaviour from those logs in `CURRENT_PAIN_LOG.md`
- **Do not fix anything.** This is a baseline snapshot only.
- **If errors occurred and the pipeline did not complete — that is expected and fine.** The errors are not fixed directly. They inform how the generic runner is built in Steps 1–7 and how the pipeline is converted in S1-02. The fix happens by building the runner correctly and running the pipeline through it again — not by patching the old broken version. A pipeline that fails Step 0 and passes the Sprint 1 validation checkpoint is the correct outcome.

**Step 1 — Create the runner file:**
- Create `src/genericWorkflowRunner.js` (or document why you extended `src/workflows.js` instead)
- Add one-line comment at top: `// Generic runner – Brain owns all workflow logic and relational realisation per Contract v1.2`

**Step 2 — Add `loadWorkflow(templateId)`:**
- Reads from `public/agents/workflows/*.json`
- Returns the parsed workflow object
- Throws clearly if file not found or JSON invalid

**Step 3 — Add `executeWorkflow(instanceId, workflowData)`:**
- Validates workflow JSON has a `steps` array — throw clear error if missing
- For each step in order:
  - Builds an Execution Package per `BRAIN_WORKER_CONTRACT v1.2` (include `relational_constraints` and `gate_list`)
  - Calls `UniversalAgentBridge` with the package
  - Awaits the Result Package
  - If `status === "gate_request"` or `"partial"` → pause and call existing gate handling (`TrustApprovalPanel` or `modeHelper`)
  - If `status === "success"` → call `entityGraph.realizeNode()` and `linkNodes()` for every item in `manifest.proposed_entities`
  - Log step result to `CURRENT_PAIN_LOG.md`

**Step 4 — Add Contract violation detection:**
- If Result Package violates the Contract (missing required fields, worker attempted to create relational links itself) → throw a clear, named error and stop execution
- Do not silently continue past a Contract violation

**Step 5 — Test:**
- Call the runner with the existing YouTube template (do not modify the template yet)
- Confirm it runs at least the first step without crashing
- Document result in `CURRENT_PAIN_LOG.md`

**Commit:** `S1-01 Generic runner skeleton – Alignment to Anchor + Contract v1.2: yes – Brain owns steps and realisation`

---

## TICKET S1-02: Convert YouTube Factory to Lego Format

**Goal:** Rewrite the YouTube pipeline as a proper generic workflow definition.  
**Touch:** `public/agents/workflows/` — new file only, keep original as reference  
**Alignment to Anchor:** yes — workflow definition lives in Brain layer as generic JSON  
**Risk:** Low  

**Sub-steps:**

1. Open the current YouTube Factory JSON/template
2. Rewrite it as a generic workflow definition. Each step must have:
   - `id` — unique step identifier
   - `sop_ref` — reference to the SOP for this step type
   - `relational_constraints` — array of objects declaring required REL links
   - `gates` — array of gate conditions
   - `success_criteria` — what "done" looks like for this step
3. Save as `public/agents/workflows/video-auto-pipeline-generic.json` — keep original `video-auto-pipeline.json` untouched as reference
4. Add a short note to `SYSTEM_REFERENCE.md` documenting the new generic format and the two-file state
5. **Test:** Run the generic version through the runner from S1-01. Confirm it behaves identically to the old hardcoded version for the first 2–3 steps
6. Document result in `CURRENT_PAIN_LOG.md`

**Commit with alignment statement.**

---

## TICKET S1-03: Implement Controlled Two-Way Sync

**Goal:** Runner handles partial results and gate requests correctly — worker pauses, Brain decides, execution resumes.  
**Touch:** `api/_lib/executors/UniversalAgentBridge.js` — extend, do not replace  
**Alignment to Anchor:** yes — Brain retains authority at every pause point per Contract v1.2 §3  
**Risk:** Medium  

**Sub-steps:**

1. In `UniversalAgentBridge.js`, add handling for Result Package `status: "gate_request"` or `"partial"`:
   - **On partial/gate:**
     - Realise any `proposed_entities` in the Brain via `entityGraph` calls (Brain only — never worker)
     - Pause execution
     - Surface appropriate UI (existing `TrustApprovalPanel` or mode-aware gate)
     - Wait for user/Brain decision
     - Send next Execution Package with updated context once decision is made
2. Ensure the worker cannot continue until Brain explicitly replies — add a flag or state check to enforce this
3. **Test:** Run a step that triggers a gate. Confirm worker pauses, Brain UI shows the gate, and execution resumes correctly on approval
4. Document all observations in `CURRENT_PAIN_LOG.md`

**Commit with alignment statement.**

---

## TICKET S1-04: Basic Validation & Alignment

**Goal:** Runner enforces Contract rules automatically, not just on trust.  
**Touch:** `src/genericWorkflowRunner.js` — additive validation function only  
**Alignment to Anchor:** yes — structural enforcement of Brain authority  
**Risk:** Low  

**Sub-steps:**

1. Add a lightweight `validateWorkflow(workflowData)` function in the runner that checks:
   - No step defines its own sub-workflow
   - All gates route back to the Brain
   - Relational constraints are present where expected
   - Throws a clear named error for each violation type
2. Run the full converted YouTube pipeline end-to-end using the generic runner
3. Document all findings in `CURRENT_PAIN_LOG.md` — what passed, what failed, what was unexpected

**Commit with alignment statement.**

---

## TICKET S1-05: Documentation Update

**Goal:** Canonical docs reflect Sprint 1 reality.  
**Touch:** `SYSTEM_REFERENCE.md`, `CURRENT_PAIN_LOG.md`, this sprint file, `ROADMAP.md`  
**Alignment to Anchor:** yes — documentation discipline per DEVELOPMENT_DISCIPLINE.md  
**Risk:** Zero  

**Sub-steps:**

1. Update `SYSTEM_REFERENCE.md` with:
   - New generic runner file location and one-line usage example
   - Note on two-file state for YouTube pipeline (generic + original reference)
2. Add a final summary entry to `CURRENT_PAIN_LOG.md` covering Sprint 1 outcome
3. **When validation checkpoint below passes:**
   - Update this file's header: `Status: ✅ ARCHIVED`
   - Update `ROADMAP.md` sprint table: Sprint 1 → ARCHIVED, Sprint 2 → ACTIVE
   - Open `SPRINT_2_PIPELINE_EXPANSION.md` and write full detailed tickets based on what Sprint 1 revealed

**Commit:** `S1-05 Sprint 1 docs update – Alignment to Anchor + Contract v1.2: yes – Sprint 1 complete`

---

## Sprint 1 Validation Checkpoint

Run the full YouTube pipeline end-to-end using the generic runner. **All of the following must be true before declaring Sprint 1 complete:**

1. Generic runner exists and executes the YouTube pipeline as a lego template
2. Competition Hunter and B2B Outreach pipelines load as templates without error (runner doesn't need to execute them — just load and validate)
3. All relational realisation happens only in the Brain (`entityGraph` calls never made by worker)
4. Worker pauses correctly at gates and for meaningful intermediate partial results
5. Two-way sync works without violating the Contract
6. `CURRENT_PAIN_LOG.md` has entries from this sprint covering each ticket
7. Every commit in Sprint 1 contains the alignment statement
8. **Test suite still green** — run `npm test` and confirm no regressions
9. No new unresolved Contract violations in the codebase

**If anything fails:** revert the relevant ticket, document in `CURRENT_PAIN_LOG.md`, fix before declaring complete.

**When complete:** Follow S1-05 transition steps above.

---

## What Moves to Sprint 2

The following were in the original Sprint 1 plan and are deliberately deferred:

- **Trust Ladder tightening** (C-02) — Trust Ladder exists and works. Threshold improvements are not blocking the runner.
- **Langfuse / Observability** (C-03) — important but not a runner blocker. Sprint 2.
- **REL Entity Graph deduplication** (C-04) — audit can happen as a pain log entry this sprint; dedup fix is Sprint 2.
