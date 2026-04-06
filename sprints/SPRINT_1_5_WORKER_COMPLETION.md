# SPRINT_1.5_BRAIN_WORKER_COMPLETION.md
Status: ✅ ARCHIVED — complete and read-only
Completed: April 2026
Duration: TOO MANY DAYS!! 2/3 days of stress this can not happen again, we lost context and didnt keep the logs and files updated, ALMOST caught the drift!!! careful careful in future!!!



Goal: Complete and stabilise the Brain-Worker handshake so the generic runner reliably delegates to workers with proper two-way sync, error handling, and Contract compliance. No new features.
Alignment to Anchor + Contract v1.2: Brain owns workflow, relational realisation, gates, and permanent state. Workers execute and report only.
Depends on: Sprint 1 (generic runner + provider diagnostics). CURRENT_PAIN_LOG.md up to date.
Duration: 3–5 days

Pre-Sprint Checklist
- [ ] Read all five canonical docs + this file
- [ ] Review CURRENT_PAIN_LOG.md (provider cascade, Mistral tool bug, worker 503, resume issues)
- [ ] State alignment: "Starting Sprint 1.5. Alignment to Anchor + Contract v1.2: yes — completing reliable handshake."

Scope boundary: Only complete the handshake (resume, error classification, Contract enforcement, real HTTP wiring). No Smart Dump, no new pipelines, no Trust Ladder changes.

Test-Confirm-Proceed Rule (mandatory)
Any sub-step producing runnable code is NOT complete until Martin runs it, pastes full logs/output, and Agent confirms it works or fixes issues. Agent waits for logs.

TICKET 1.5-01: Robust Partial Sync & Resume Logic
Priority: BLOCKER
Touch: api/_lib/executors/UniversalAgentBridge.js (extend), src/genericWorkflowRunner.js (extend)
Risk: Medium

Sub-steps:
1. Add `resume_token` (UUID) to Execution Package and Result Package.
2. On Result Package `status: "partial"` or `"gate_request"`:
   - Brain realises proposed_entities (entityGraph calls only)
   - Saves current workflow state + resume_token in workflow_instances
   - Pauses and shows gate UI (TrustApprovalPanel or mode-aware)
3. On user/Brain decision: load resume_token, send next Execution Package with updated context.
4. Enforce worker cannot continue without valid resume_token from Brain.
5. Test: Run multi-step task with gate, approve it, confirm continuation. Paste full logs.
6. Document in CURRENT_PAIN_LOG.md.

Commit with alignment statement.

TICKET 1.5-02: Full Contract Enforcement in Runner
Priority: HIGH
Touch: src/genericWorkflowRunner.js — add enforcement layer
Risk: Low

Sub-steps:
1. After every Result Package, validate against Contract v1.2 (missing fields, unauthorised relational changes, correct status).
2. If violation: throw "ContractViolationError", log to pain log, stop execution.
3. Ensure Brain alone calls realizeNode/linkNodes — never worker.
4. Test with deliberately malformed Result Package (simulate worker creating links). Confirm error thrown.
5. Document in CURRENT_PAIN_LOG.md.

Commit with alignment statement.

TICKET 1.5-03: Real HTTP Wiring (Runner → Worker)
Priority: HIGH
Touch: src/genericWorkflowRunner.js and UniversalAgentBridge.js
Risk: Medium

Sub-steps:
1. Replace mock `executeStep()` with real call to UniversalAgentBridge (HTTP POST to worker /execute with callback_url).
2. Handle async callback pattern (202 Accepted → later POST to /api/worker-callback).
3. Test end-to-end with a simple step that reaches a worker. Paste full logs (including callback).
4. Document in CURRENT_PAIN_LOG.md.

Commit with alignment statement.

TICKET 1.5-04: End-to-End Handshake Validation
Priority: HIGH
Touch: Full runner + worker path
Risk: Medium

Sub-steps:
1. Run generic YouTube pipeline (or simpler test workflow) with at least one gate and one partial sync.
2. Confirm:
   - Worker pauses at gates
   - Brain realises all entities
   - Two-way sync works
   - Provider diagnostics show clear failure types
   - No Contract violations
3. Paste full logs/output for review.
4. Update CURRENT_PAIN_LOG.md with final observations.

Commit with alignment statement.

TICKET 1.5-05: Documentation & Transition
Priority: LAST
Touch: SYSTEM_REFERENCE.md, CURRENT_PAIN_LOG.md, ROADMAP.md, this file
Risk: Zero

Sub-steps:
1. Update SYSTEM_REFERENCE.md with handshake completion notes and reliable free-tier guidance.
2. Add final summary to CURRENT_PAIN_LOG.md.
3. Mark this file ARCHIVED.
4. Update ROADMAP.md: Sprint 1.5 → ARCHIVED, Sprint 2 → ACTIVE.

Commit with alignment statement.

Sprint 1.5 Validation Checkpoint (all must pass)
- Brain-Worker handshake works end-to-end with partial sync, gates, and reliable provider fallback
- Generic runner + handshake handles at least one full test pipeline with gates
- All relational realisation happens only in Brain
- Provider failures produce clear, classified logs
- CURRENT_PAIN_LOG.md updated for every ticket
- Every commit has alignment statement
- No regressions

When complete: Follow 1.5-05 transition steps.

What Moves to Sprint 2 (deferred)
- Trust Ladder tightening
- Langfuse / full observability
- REL deduplication
- Smart Dump (now safe after handshake is solid)
