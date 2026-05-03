# X1: Cleanup & Deferred Work Consolidation

**Status:** ⏳ IN PROGRESS — Consolidated backlog; deferring all pending work until after docs/codebase reconciliation
**Created:** 2026-04-29
**Milestone:** v1.2+
**Scope:** Single source of truth for deferred work; current focus on system documentation and CTXO-based codebase audit

---

## Rationale

Deferred work was scattered across PAIN_LOG, phase plans, and debug files. X1 phase collected 16 tickets. Recent findings:
- Several tickets (X1-01, X1-11, X1-12) already completed as part of other phases
- X1-16 converted from "delete orphan" to "implement feature"
- Most tickets remain pending but are deferred until after system documentation reconciliation

**Current priority (2026-05-03):** Build unified reference docs (`REF_DOCS/`) and run CTXO codebase audit before tackling any deferred features.

---

## Ticket Queue (consolidated | last verified 2026-05-03)

| Ticket ID | Title | Original Source | Status | Notes |
|-----------|-------|-----------------|--------|-------|
| X1-01 | Pre-flight provider health check before workflow start | PAIN_LOG 1.6-03 | ✅ DONE | Implemented in `providers.js` + `workflows.js` pre-flight |
| X1-02 | Video render step (Remotion pipeline integration) | PAIN_LOG Sprint 1.5 | ⏳ Pending | PoC exists; production integration not done |
| X1-03 | Dumb Worker architecture production validation | PAIN_LOG Sprint 1.5 | ⏳ Pending | Spec exists; no deployment test |
| X1-04 | Workflow Builder UI (visual editor) | PAIN_LOG Sprint 3 | ⏳ Pending | Deferred to v1.2+ |
| X1-05 | Stable worker access (Cloudflare tunnel / static IP) | PAIN_LOG Sprint 3 | ⏳ Pending | Localtunnel used currently |
| X1-06 | Worker callback retry mechanism | PAIN_LOG Sprint 3 | ⏳ Pending | Deferred |
| X1-07 | Trust Ladder T2/T3 escalation validation | PAIN_LOG Sprint 2 | ⏳ Pending | Deferred |
| X1-08 | TrustApprovalPanel full UI integration test | PAIN_LOG Sprint 2 | ⏳ Pending | Deferred |
| X1-09 | Competition Hunter pipeline → generic format | PAIN_LOG Sprint 2 | ⏳ Pending | Deferred |
| X1-10 | REL entity pruning UI (orphan detection & review) | PAIN_LOG Sprint 2 | ⏳ Pending | Deferred |
| X1-11 | Moonshot AI (Kimi) provider implementation | PAIN_LOG 1.6-01 | ✅ DONE | Provider integrated in `ai.js`, `providers.js` |
| X1-12 | Together AI dedicated endpoint support | PAIN_LOG Together AI | ✅ DONE | Provider integrated |
| X1-13 | Brain Dump char limit + multi-entity extraction | U1-04-21 | ⚠️ Incomplete — follow-up X1-19 | Partial: chunking OK; DB l0_raw TEXT (64KB) limits size; UI cap 50k; missing MAX_CAPTURE_SIZE env; no processing indicator; X1-19 created to finish |
| X1-14 | New Project dialog simplification | U1-04-25 | ⏳ Pending | Deferred |
| X1-15 | Graph Explorer UX enhancements | U1-04-28 | ⏳ Pending | Deferred |
| X1-16 | AICoach.jsx component — implement as feature | U1-04-11 | 🔄 KEPT | Not deleted; converted to implementation ticket |
| X1-17 | Documentation & Codebase Reconciliation — create REF_DOCS/, archive old docs, CTXO audit | 2026-05-03 | ✅ DONE | REF_DOCS/ created; CTXO audit done; DEVELOPMENT_DISCIPLINE updated; archive complete |
| X1-18 | Repository Reorganization — root folder cleanup, script organization, obsolete file removal | 2026-05-03/04 | ✅ DONE | Root cleaned; scripts organized; obsolete docs archived; DEVELOPMENT_DISCIPLINE updated; commit pushed |
| X1-19 | Brain Dump capture size limit (100KB) + processing UI polish | 2026-05-04 | ⏳ Pending | Created after X1-13 verification; needs DB migration (l0_raw→MEDIUMTEXT), env MAX_CAPTURE_SIZE, UI limit increase, processing indicator |
---

## Completed During X1 Consolidation

- ✅ X1-01, X1-11, X1-12 marked DONE (verified in code)
- 🔄 X1-16 re-scoped: keep component, implement later
- 📋 All 16 tickets documented with acceptance criteria
- 🔗 Cross-references added to PAIN_LOG, CHRONOLOGICAL, PHASE_INDEX

---

## Current Focus (2026-05-03 onward)

**All pending X1 tickets (X1-02–10, X1-13–15) are deferred until after:**

1. **REF_DOCS/** creation — single source of truth for current system state
   - Generate from live codebase using CTXO tools + manual synthesis
   - Structure: `REF_DOCS/{system-reference, api-reference, rel-dictionary, developer-guide, ticketlist/}`

2. **Codebase CTXO Audit** — symbol index, dependency mapping, dead code detection
   - Use `ctxo_get_*` tools to map current state
   - Identify orphaned code, verify transaction coverage, REL sync points

3. **Archive Old Docs** — move `.planning/phases/` (except X1), `docs/archive/` to `ARCHIVE/` tree
   - Keep root lean: `AGENTS.md`, `SESSION.md`, `DEVELOPMENT_DISCIPLINE.md`, `REF_DOCS/`, `PLANS/`

4. **Update Root Guidance Files** — `SESSION.md` and `CHRONOLOGICAL.md` to point to `REF_DOCS/` as primary reference

---

## Dependencies for X1 Resumption

```
X1-17 (Docs Consolidation) must complete before:
├─ All other X1 tickets (X1-02–10, X1-13–15) — need accurate reference to implement
└─ v1.2 planning — backlog prioritization depends on clear system documentation

X1-16 (AICoach implementation) — independent, can start anytime after docs consolidation
```

---

## Phase Structure

Individual tickets (`X1-01.md` … `X1-16.md`) live in `.planning/phases/X1-cleanup-deferred-work/`. Each contains:
- Title + original reference
- Context + scope
- Acceptance criteria (testable)
- Dependencies
- Estimate (TBD — filled during v1.2 planning)

---

## Git Reference

```
HEAD: S2-00-complete
Latest: 7c8ed0c U1-05-06: B4 batch complete
X1 audit: 2026-05-03 session
```

**Files changed in this consolidation:**
- `.planning/phases/X1-cleanup-deferred-work/X1-CLEANUP_PLAN.md`
- `.planning/SESSION.md`
- `.planning/CHRONOLOGICAL.md`
- (pending) `REF_DOCS/*` — new unified reference

---

**Last updated:** 2026-05-03 — X1 status audit complete; deferring all pending work until after documentation reconciliation
