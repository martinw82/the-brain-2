# X1: Cleanup & Deferred Work Consolidation

**Status:** ⏳ NOT STARTED  
**Created:** 2026-04-29  
**Milestone:** v1.2 (or later)  
**Scope:** Consolidate all deferred technical debt and future work into tracked tickets

---

## Rationale

During v1.1 closeout, multiple deferred items were scattered across:
- `PAIN_LOG.md` (deferred section)
- `U1-04-DEBUG_UPDATE.md` (deferred to dedicated sessions)
- `CHRONOLOGICAL.md` (future sprint mentions)
- Various phase plan files (Sprint 2/3 items)

This phase collects them into a single tracked backlog with proper ticket IDs, acceptance criteria, and dependencies. No work is started — only documentation consolidation.

---

## Ticket Queue

| Ticket ID | Title | Original Source | Deferred To |
|-----------|-------|-----------------|-------------|
| X1-01 | Pre-flight provider health check before workflow start | PAIN_LOG 1.6-03 deferred | X1-01.md |
| X1-02 | Video render step (Remotion pipeline integration) | PAIN_LOG Sprint 1.5 deferred | X1-02.md |
| X1-03 | Dumb Worker architecture production validation | PAIN_LOG Sprint 1.5 deferred | X1-03.md |
| X1-04 | Workflow Builder UI (visual editor) | PAIN_LOG Sprint 1.5 deferred | X1-04.md |
| X1-05 | Stable worker access (Cloudflare tunnel / static IP) | PAIN_LOG Sprint 1.5 deferred | X1-05.md |
| X1-06 | Worker callback retry mechanism | PAIN_LOG Sprint 1.5 deferred | X1-06.md |
| X1-07 | Trust Ladder T2/T3 escalation validation | PAIN_LOG Sprint 1.5 deferred | X1-07.md |
| X1-08 | TrustApprovalPanel full UI integration test | PAIN_LOG Sprint 1.5 deferred | X1-08.md |
| X1-09 | Competition Hunter pipeline → generic format | PAIN_LOG Sprint 2 deferred | X1-09.md |
| X1-10 | REL entity pruning UI (orphan detection & review) | PAIN_LOG Sprint 2 deferred | X1-10.md |
| X1-11 | Moonshot AI (Kimi) provider implementation | PAIN_LOG 1.6-01 deferred | X1-11.md |
| X1-12 | Together AI dedicated endpoint support | PAIN_LOG Together AI note | X1-12.md |
| X1-13 | Brain Dump char limit + multi-entity extraction | U1-04-21 deferred | X1-13.md |
| X1-14 | New Project dialog simplification (template+framework merge) | U1-04-25 deferred | X1-14.md |
| X1-15 | Graph Explorer UX enhancements (live links, navigation) | U1-04-28 deferred | X1-15.md |
| X1-16 | AICoach.jsx removal (if unused after later integration) | U1-04-11 deferred | X1-16.md |

---

## Phase Structure

Each ticket lives in `X1-<n>.md` with standard fields:
- **Title** — clear, one-line summary
- **Original References** — files where this was deferred
- **Context** — why it was deferred; what depends on it
- **Scope** — what is in/out
- **Acceptance Criteria** — testable "done" conditions
- **Dependencies** — blocking items (if any)
- **Estimate** — t-shirt size or story points (to be filled during planning)

---

## Dependencies Graph

```
U1-04-21 (X1-13) ──┐
U1-04-25 (X1-14) ──┤ → All await v1.2 design/planning phase
U1-04-28 (X1-15) ──┘

Sprint 2 items (X1-07–X1-10) wait for Sprint 2 kickoff
Sprint 3 items (X1-02–X1-06) wait for Sprint 3 kickoff
Provider additions (X1-11–X1-12) independent; can slot any time
```

---

## Next Steps

1. Review and prioritize deferred tickets with product/roadmap
2. Estimate effort for each X1 ticket
3. Slot into v1.2 or later milestone planning
4. Create sub-phase directories if grouping (e.g., `X1-provider-additions/`, `X1-ui-enhancements/`)

---

**Last updated:** 2026-04-29T16:15:00+08:00
