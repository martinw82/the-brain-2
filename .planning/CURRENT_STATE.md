# CURRENT_STATE — Project Session State

> **Last updated:** 2026-05-07  
> **Rule:** This is the single source for "what just happened and what now".  
> **Agent reads:** Fourth (after AGENTS.md, DEV_RITUAL, CODE_ATLAS).

---

## Last Completed

**2026-05-07:** REL Pipeline Production-Readiness Fix Bundle — fully validated.
- X1-33: REL schema alignment complete (migration v54 adds name/domain/confidence/user_id/l0_raw/l1_summary/l2_insight + indexes). `schema.sql` baseline matches production (22 columns). Migration 0017 integrated as v53.
- X1-31: `workflow_steps` table dropped (migration v55). All guarded UPDATE code already removed. Confirmed absent.
- X1-32: Created `src/workflowSchema.test.js` (6 assertions) — all passing. Validates `workflow_edges` exists, `workflow_steps` absent.
- X1-30: Migration integration complete (v53 adds `workflow_edges`, `rel_entities.content`).
- Cross-user deduplication bug fixed and verified — `user_id` filter on all dedup layers.
- LLM relationships now persisted to `rel_entity_links` with title-based URI resolution.
- MAX_CAPTURE_SIZE (100KB) enforced on both capture endpoints.
- Exact dedup: `metadata.digest` now stored; exact duplicate detection works.
- REL-EVAL-01: Full pipeline test suite (A–F) executed — all 84 tests passed. REL production-ready.
- CTXO dead exports categorized (49 items → 4 categories). Documented.

**2026-05-04:** X1-20 Schema Migration Validation discovered missing 0017; X1-18 repo reorganization; X1-19 capture limit polish.

**2026-05-03:** U1-05 Batch B4 atomicity; X1-17 docs consolidation.

---

## Current Focus

**Phase:** X1 cleanup deferred work (post-audit consolidation)

**Active Ticket:** X1-34 (User Flow Validation Sweep — Live UI QA)

**Next In Sequence:**
1. 🔄 X1-34: Manual user flow sweep — blockers fixed (onboarding crash, daily check-in, process-now feedback, capture scroll, quick-dump, cross-user filter); ready for manual verification.
2. If all green: declare X1 phase complete; begin X1-02 Remotion, X1-03 Dumb Worker, X1-16 AICoach.
3. CTXO manual verification sweep (🔍 flagged exports) — deferred until after X1-34.

---

## Open Issues (top ≤5 from PAIN_LOG, ≤30 days)

- [x] **Onboarding wizard crash** — Fixed: replaced `selectedTemplate` → `selectedProjectTemplateId` in `OnboardingWizard.jsx`.
- [x] **Daily check-in modal on first login** — Fixed: added `onboardingCompleted` guard in `TheBrain.jsx`.
- [x] **Process Now button no feedback** — Fixed: added `processing` state + immediate toast in `PendingChatCard.jsx` / `QueuedTab.jsx`.
- [x] **Capture panel not scrollable** — Fixed: root container flex-column in `SmartDumpPanel.jsx`.
- [x] **Quick Dump quick-action dead** — Fixed: mapped `'dump'` action → `setModal('brain-dump')`; added `SmartDumpPanel` modal.
- [ ] **CTXO manual verification** — 49 flagged exports need runtime tracing before removal.
- [ ] **Pre-commit secret scan slowness** — still bypassed on large commits; optional improvement.
- [ ] **PHASE_INDEX.md** — already absent; remove any lingering references if found.
- [ ] ** REL video pipeline (X1-02)** — pending; Remotion integration next.

---

## System Health Snapshot

- **Database:** Migration baseline complete (rel_entities 22 columns, workflow_edges present, workflow_steps dropped). Migration system up to v55.
- **Critical Path (PageRank):** unchanged.
- **Dead Code:** 70.1% (mostly dynamic; verified dead subset small but needs sweep).
- **Boundary Violations:** 1 low-confidence.
- **Documentation:** REF_DOCS current; SESSION/CURRENT_STATE reflect latest fixes; REL-EVAL-01 documented.

---

## Quick References

- Master backlog: `REF_DOCS/TICKETLIST_V3.md` or `.planning/X1-TICKETS.md`
- Active ticket: `TICKET_ACTIVE.md` (if present)
- Session history: `DEV_LOG.md`
- Active issues: `PAIN_LOG.md`
- Completed tickets: `TICKET_ARCHIVE/`
- Code map: `CODE_ATLAS.md`
- Project purpose: AGENTS.md section 2
- REL readiness report: `REF_DOCS/REL_READINESS_REPORT.md`
- CTXO export triage: `REF_DOCS/CTXO_DEAD_EXPORT_CATEGORIZATION.md`

---

## Immediate Next Actions (Today)

1. ✅ REL test matrix (A–F) executed — 84/84 passed.
2. ✅ REL-EVAL-01 ticket created with results.
3. ✅ X1-30, X1-31, X1-32, X1-33 archived and pushed to GitHub.
4. Begin next X1 tickets: X1-02 Remotion, X1-03 Dumb Worker, X1-16 AICoach.
5. Perform CTXO manual verification sweep for 🔍 flagged exports.