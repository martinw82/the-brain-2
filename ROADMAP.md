# ROADMAP.md
**Last updated:** April 2026  
**Alignment to Anchor + Contract:** All sprints keep workflow definitions and relational linking in the Brain. Workers execute, report, and remain subordinate.

---

## Current Status

**Active Sprint:** Sprint 0 — Documentation Lock  
**Next Sprint:** Sprint 1 — Brain → Worker Pipeline Stabilisation + Generic Workflow Engine

---

## Sprint 0 — Documentation Lock
**Duration:** 1–2 days max  
**Goal:** Four canonical documents live in the repo root. Team has read them. Pain log exists.

### Actions

- [x] Create `BRAIN_ARCHITECTURE_ANCHOR.md`
- [x] Create `BRAIN_WORKER_CONTRACT.md`
- [x] Create `DEVELOPMENT_DISCIPLINE.md`
- [x] Create `ROADMAP.md` (this file)
- [ ] Archive all old documentation into `/archive` with date prefix
- [ ] Run smoke test (S-01 below) and populate `CURRENT_PAIN_LOG.md`
- [ ] Confirm every team member / coding agent has read the four canonical docs

**Success gate:** All four docs live in root. `CURRENT_PAIN_LOG.md` exists and is populated. No old docs remain in root.

---

## Sprint 1 — Stabilisation + Generic Workflow Engine
**Alignment:** Brain owns workflow definitions. Workers are proving grounds for the generic engine, not permanent hardcoded pipelines.  
**Duration:** 3–7 days  

---

### TICKET S-01: Brain → Worker Smoke Test (BLOCKER)
**Touch:** Existing pipelines, `agent-execute.js`, Universal Agent Bridge  
**Alignment to Anchor:** yes — observing without changing

- Run the YouTube pipeline end-to-end via the current brain → worker connection.
- Document EVERY failure point, latency spike, cost overrun, gate friction, and provider error in `CURRENT_PAIN_LOG.md`.
- Include: timestamps, input size, model used, exact error messages, which steps the worker completed vs failed.
- **Do not fix anything. Observe and document only.**
- Output: Populated `CURRENT_PAIN_LOG.md`

---

### TICKET S-02: Feature Freeze (BLOCKER)
**Touch:** Process only  
**Alignment to Anchor:** yes

- No new agents, pipelines, Smart Dump work, or UI features until Sprint 1 is signed off.
- Existing pipelines untouched.

---

### TICKET C-01: Extract YouTube Pipeline into Generic Brain-Owned Workflow Engine
**Touch:** Brain-side workflow definitions, `agent-execute.js`, new generic runner module  
**Risk:** Medium — assess S-01 pain log first  
**Alignment to Anchor:** yes — this is the core lego-block move

The YouTube pipeline currently has hardcoded step logic. This ticket makes it the proving ground for a generic workflow engine.

- Extract hardcoded YouTube pipeline steps into a Brain-owned JSON/template structure.
- Structure: `{ workflow_id, steps: [{ step_id, type, sop, dependencies[], gate_conditions[], cost_ceiling_gbp }] }`
- The Brain assembles the execution order. The Worker receives one self-contained Execution Package per step.
- The generic runner in the Brain takes any workflow definition in this format and orchestrates it — it does not know or care about YouTube specifically.
- **Test:** Run the YouTube pipeline through the new generic engine. Output must be identical to before.
- **Success gate:** One other pipeline (Competition Hunter) can be expressed in the same JSON format without touching the runner.

---

### TICKET C-02: Trust Ladder Tightening (integrates T-01/T-02 from Hardening Plan)
**Touch:** Trust Ladder logic — extend only, do not replace  
**Risk:** Medium — run T-01 audit first  
**Alignment to Anchor:** yes — Trust Ladder lives exclusively in Brain

**Audit first (T-01):** Document exactly where tier is stored, what triggers progression, and how tier affects gate behaviour. Output `TRUST_LADDER_AUDIT.md`.

**Then implement:**
- Replace vague "earned through track record" with configurable thresholds (20 consecutive approvals + <5% rejection rate → T2; same + zero high-risk failures → T3).
- Define HIGH-RISK actions (publish, spend, outreach) that always require human sign-off regardless of tier.
- Trust gate on long worker tasks: Brain UI (primary) + worker-side notification via connected executor (e.g. OpenClaw IM) if available.
- All gate evaluation logic stays in the Brain. Worker only pauses and sends `gate_request` Result Package.

---

### TICKET C-03: Observability + Cost Estimation (integrates O-01/O-02/O-04/O-05 from Hardening Plan)
**Touch:** New utility files, `agent-execute.js` wrapper only  
**Risk:** Low — additive  
**Alignment to Anchor:** yes — cost transparency is a Brain-layer feature

**O-01: Langfuse Setup**
- Install Langfuse SDK. Create `src/utils/observability.js`.
- Connect to Langfuse cloud free tier. Verify one test trace appears in dashboard.
- Do not wire into production flows yet.

**O-02: Wrap Execution with Tracing**
- Add Langfuse trace start/end around existing agent/worker execution in `agent-execute.js`.
- Capture: agent name, input summary, output summary, model, tokens, cost, duration, pass/fail.
- Existing logic unchanged — wrapping only.

**O-04: Pre-Call Cost Estimator**
- New utility: `src/utils/costEstimator.js`
- Use LiteLLM helpers (`completion_cost`, pricing map, tiktoken).
- Functions: `estimateTokens(input)` and `estimateCost(model, inputTokens, estimatedOutputTokens)`
- Returns `{ estimated_cost_gbp, confidence }`. Fails gracefully — never blocks execution.

**O-05: Cost Dashboard Panel**
- New React component/panel (additive — do not modify existing dashboard).
- Shows: cost per last 10 runs, monthly total vs cost cap, pending gates, top 3 error types.
- Pre-run estimate shown at every gate: *"This step will cost ~£0.09 — approve?"*

---

### TICKET C-04: REL Entity Graph — Audit + Deduplication (integrates R-01/R-02 from Hardening Plan)
**Touch:** `src/entityGraph.js` — registration functions only  
**Risk:** Medium — audit first  
**Alignment to Anchor:** yes — REL graph lives in Brain, Brain realises all permanent entities

**Audit first (R-01):** Document table structure, average query times, duplicate rate, oldest entities, broken cross-project links. Output `ENTITY_GRAPH_AUDIT.md`.

**Then implement:**
- Add hash-based deduplication: before registering a new entity, compute content hash, check for near-duplicate, update existing rather than creating new row.
- Ensure all entity registration happens in the Brain after worker reports proposed entities via Result Package — never directly from worker.
- Worker sends `proposed_entities[]` with `temp_id` and `content_hash`. Brain realises canonical entities and returns canonical IDs.

---

### Sprint 1 Validation Checkpoint
Run the YouTube pipeline end-to-end after all four C-tickets are complete. Confirm:
1. Brain defines the full workflow via the generic engine
2. Worker receives Execution Packages and returns Result Packages correctly
3. Trust gates appear in Brain UI
4. Cost estimate shown before execution
5. Langfuse traces visible in dashboard
6. No new entries in `CURRENT_PAIN_LOG.md` that weren't there before

If anything fails: revert the relevant ticket and fix before declaring Sprint 1 complete.

---

## Sprint 2 — Pipeline Expansion + REL Graph Improvements
**Alignment:** Prove the lego-block engine works for multiple workflow types.  
**Depends on:** Sprint 1 validation checkpoint passing.

---

### TICKET E-01: Port Competition Hunter and B2B Outreach to Generic Engine
- Express both pipelines as Brain-owned JSON workflow definitions using the engine built in C-01.
- These are template proofs — they demonstrate the engine handles different workflow types without changes to the runner.
- Do not improve or expand the pipelines themselves during this ticket. Port only.

---

### TICKET E-02: Two-Way Sync for Complex Workflows
**Alignment:** Supports realistic A-with-B-flex worker intelligence without leaking Brain authority

- Implement the partial Result Package / two-way sync pattern from `BRAIN_WORKER_CONTRACT.md` section 3.
- Worker can send `status: partial` at meaningful milestones.
- Brain records intermediate state to REL graph, applies mode logic, returns next instruction.
- Test with a workflow that has genuine branching decisions mid-task.

---

### TICKET R-03: REL Entity Graph — Pruning (Flag Only)
- Scheduled job that flags (never deletes) low-value/old entities for human review.
- "Pending cleanup" view surfaced in Brain UI.

---

### TICKET R-04: Visual REL Graph Explorer
- Lightweight visual viewer in React frontend (use D3.js or existing dependency — check before adding new ones).
- Plain-English search: *"show everything linked to Kitchen Job 2026"*
- Node/edge diagram with click-through to entity details.
- Additive — all existing table views remain.

---

## Sprint 3 — State Management + Smart Dump
**Depends on:** Sprints 1 and 2 stable and validated.

---

### TICKET M-01/M-02/M-03: State Management Cleanup (from Hardening Plan)
- Audit `TheBrain.jsx` (M-01 — assessment only, output `THEBRAIN_AUDIT.md`)
- Incrementally extract state clusters into dedicated hooks (M-02 — one extraction at a time, test suite green after each)
- Add session checkpointing to TiDB at each major gate (M-03 — minimum viable, no LangGraph required)

---

### Smart Dump Feature (SD-01 through SD-06)
**Only begins when:** brain → worker pipeline is proven stable, generic workflow engine handles multiple pipeline types, and Sprints 1–2 are signed off.

Tickets remain as defined in `SPINE_HARDENING_PLAN_ARCHIVE.md` (see `/archive`). Summary:

- **SD-01:** Staging schema (new TiDB tables only)
- **SD-02:** File ingestion worker (OCR, transcription, text extraction via existing bridge)
- **SD-03:** Smart Dump analysis agent (queries REL graph, outputs structured suggestions)
- **SD-04:** Suggestion UI + cost what-if (grouped by confidence, one-tap approve/reject, cost shown before processing)
- **SD-05:** Post-dump summary + follow-on triggers
- **SD-06:** Guided onboarding modal (first use only — briefing a new apprentice)

---

## Sprint 4 — Dogfooding + Validation
**Duration:** 2–4 weeks of real use before any broader release.

- Use the hardened system on real scattered projects daily.
- Track: time saved, rejection rate, cost accuracy, intervention frequency.
- Adjust thresholds, prompts, and UI based on real usage — not assumptions.
- Only after this sprint: consider open-sourcing, public release, or additional contributors.

---

## Overall Success Criteria

| Criteria | Target |
|---|---|
| Existing pipelines | No regressions — function exactly as before |
| Generic workflow engine | Any workflow can be expressed as Brain-owned JSON and executed |
| Test suite | Green throughout all sprints |
| Cost Guard | Always respected and always visible before execution |
| Trust gates | Clear confidence score + cost estimate + plain-language reason at every gate |
| Brain authority | All permanent state and relational links created by Brain only |
| Worker compliance | Workers execute, report, pause at gates — never decide autonomously |
| User experience | Feels like a trainable apprentice, not a magic button |

---

## Archived Plans

The original detailed `SPINE_HARDENING_PLAN.md` is preserved in `/archive/SPINE_HARDENING_PLAN_2026_04.md`. Individual ticket detail from that plan (especially Smart Dump SD-01 through SD-06) is still valid and referenced above. This `ROADMAP.md` is the single active planning document.
