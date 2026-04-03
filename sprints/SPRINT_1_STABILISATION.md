# SPRINT_1_STABILISATION.md
**Status:** 🔴 ACTIVE  
**Goal:** Stable Brain → Worker pipeline. Generic lego-block workflow engine proven on YouTube pipeline. Observability and cost visibility live.  
**Alignment:** Brain owns workflow definitions. Workers are proving grounds — not permanent hardcoded pipelines.  
**Depends on:** Sprint 0 archived. Canonical docs in repo root.  
**Duration:** 3–7 days  

---

## Pre-Sprint Checklist (do before first ticket)

- [ ] Read all four canonical docs + this file
- [ ] Verify live DB table count (expected ~42 after migration 0003 — see SYSTEM_REFERENCE.md §4)
- [ ] Check Vercel env vars for API keys (AI provider issue from Session 058)
- [ ] Create `CURRENT_PAIN_LOG.md` in repo root (first entry = pre-sprint state)
- [ ] State alignment: *"Starting Sprint 1. Alignment to Anchor + Contract: yes — [one sentence]."*

---

## TICKET S-01: Brain → Worker Smoke Test
**Priority:** BLOCKER — do first  
**Touch:** Existing pipelines, `agent-execute.js`, Universal Agent Bridge  
**Alignment to Anchor:** yes — observing without changing  
**Risk:** Zero — no code changes

Run the YouTube pipeline end-to-end via the current brain → worker connection.

- Document EVERY failure point, latency spike, cost overrun, gate friction, and provider error in `CURRENT_PAIN_LOG.md`
- Include: timestamps, input size, model used, exact error messages, which steps completed vs failed
- **Do not fix anything. Observe and document only.**
- Output: Populated `CURRENT_PAIN_LOG.md`

**Known going in:** AI provider selection failing ("All providers failed") — check Vercel env vars first. See Session 058 debug summary in SYSTEM_REFERENCE.md §14.

---

## TICKET S-02: Feature Freeze
**Priority:** BLOCKER  
**Touch:** Process only — no code  
**Alignment to Anchor:** yes

- No new agents, pipelines, Smart Dump work, or UI features until Sprint 1 validation checkpoint passes
- Existing pipelines untouched throughout this sprint

---

## TICKET C-01: Extract YouTube Pipeline into Generic Brain-Owned Workflow Engine
**Priority:** HIGH  
**Touch:** Brain-side workflow definitions, `agent-execute.js`, new generic runner module  
**Risk:** Medium — assess S-01 pain log before starting  
**Alignment to Anchor:** yes — this is the core lego-block move

The YouTube pipeline has hardcoded step logic. This ticket makes it the proving ground for a generic workflow engine that can run any workflow — not just YouTube.

- Extract hardcoded YouTube pipeline steps into a Brain-owned JSON/template structure
- Structure: `{ workflow_id, steps: [{ step_id, type, sop, dependencies[], gate_conditions[], cost_ceiling_gbp }] }`
- Brain assembles execution order. Worker receives one self-contained Execution Package per step
- Generic runner in Brain takes any workflow definition in this format — does not know or care about YouTube specifically
- **Test:** Run YouTube pipeline through new generic engine. Output must be identical to before
- **Success gate:** Competition Hunter pipeline can be expressed in the same JSON format without touching the runner

---

## TICKET C-02: Trust Ladder Tightening
**Priority:** HIGH  
**Touch:** Trust Ladder logic — extend only, do not replace  
**Risk:** Medium — run audit step first  
**Alignment to Anchor:** yes — Trust Ladder lives exclusively in Brain

**Step 1 — Audit (no code changes):**
- Document exactly where tier is stored, what triggers progression, and how tier affects gate behaviour
- Output: brief `TRUST_LADDER_AUDIT.md` note (can be a section in CURRENT_PAIN_LOG.md if short)

**Step 2 — Implement:**
- Replace vague "earned through track record" with configurable thresholds stored in `src/config/trustLadder.js`:
  - T1 → T2: 20 consecutive approvals + <5% rejection rate
  - T2 → T3: same again + zero high-risk failures
- Define HIGH-RISK actions in agent configs (publish externally, spend money, send outreach) — always require human sign-off regardless of tier
- Trust gate on long worker tasks: Brain UI (primary) + worker-side notification via connected executor (e.g. OpenClaw IM) if available
- All gate evaluation logic stays in the Brain. Worker only pauses and sends `gate_request` Result Package

---

## TICKET C-03: Observability + Cost Estimation
**Priority:** HIGH  
**Touch:** New utility files only + `agent-execute.js` wrapper  
**Risk:** Low — additive  
**Alignment to Anchor:** yes — cost transparency is a Brain-layer feature

**O-01: Langfuse Setup**
- Install Langfuse SDK
- Create `src/utils/observability.js` with client instance
- Connect to Langfuse cloud free tier (no credit card required)
- Verify one test trace appears in dashboard before wiring into production flows

**O-02: Wrap Execution with Tracing**
- Add Langfuse trace start/end around existing agent/worker execution in `agent-execute.js`
- Capture: agent name, input summary, output summary, model, tokens, cost, duration, pass/fail
- Existing logic unchanged — wrapping only

**O-04: Pre-Call Cost Estimator**
- New file: `src/utils/costEstimator.js`
- Use LiteLLM helpers (`completion_cost`, pricing map, tiktoken)
- `estimateTokens(input)` and `estimateCost(model, inputTokens, estimatedOutputTokens)`
- Returns `{ estimated_cost_gbp, confidence }`. Fails gracefully with `null` — never blocks execution

**O-05: Cost Dashboard Panel**
- New React component (additive — do not modify existing dashboard)
- Shows: cost per last 10 runs, monthly total vs user-defined cost cap, pending gates, top 3 error types
- Pre-run estimate at every gate: *"This step will cost ~£0.09 — approve?"*
- If no estimate available: *"Cost unknown — proceed at own risk"*

---

## TICKET C-04: REL Entity Graph — Audit + Deduplication
**Priority:** MEDIUM  
**Touch:** `src/entityGraph.js` — registration functions only  
**Risk:** Medium — audit first  
**Alignment to Anchor:** yes — REL graph lives in Brain, Brain realises all permanent entities

**Step 1 — Audit (no code changes):**
- Document: table structure, average query times on real data, duplicate entity rate, oldest entities, broken cross-project links
- Add findings to `CURRENT_PAIN_LOG.md`

**Step 2 — Implement:**
- Before registering any new entity, compute content hash and check for near-duplicate
- If near-duplicate found: update existing entity rather than creating new row
- Worker sends `proposed_entities[]` with `temp_id` and `content_hash`
- Brain realises canonical entities and returns canonical IDs — workers never create permanent entities directly

---

## Sprint 1 Validation Checkpoint

Run the YouTube pipeline end-to-end after all tickets are complete. All of the following must be true:

1. Brain defines the full workflow via the generic engine (not hardcoded)
2. Worker receives Execution Packages and returns Result Packages correctly
3. Trust gates appear in Brain UI with confidence score + cost estimate
4. Langfuse traces visible in dashboard
5. Cost estimate shown before every execution step
6. No new unresolved entries in `CURRENT_PAIN_LOG.md`
7. Test suite still green

**If anything fails:** revert the relevant ticket, document in `CURRENT_PAIN_LOG.md`, fix before declaring Sprint 1 complete.

**When complete:** Update this file status to ✅ ARCHIVED. Update ROADMAP.md to set Sprint 2 as ACTIVE. Write Sprint 2 detailed tickets based on what Sprint 1 revealed.
