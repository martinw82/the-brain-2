# X1 Deferred Work — Ticket List (Current as of 2026-05-03)

**Source:** `.planning/phases/X1-cleanup-deferred-work/`  
**Phase:** X1 — Cleanup & Deferred Work Consolidation  
**Status:** Most items pending; X1-17 active (docs consolidation)

---

## Legend

- ✅ DONE
- 🔄 KEPT (converted from delete to implement)
- ⏳ Pending
- ⚠️ Needs Verification

---

## Ticket Summary

| ID | Title | Status | Notes |
|----|-------|--------|-------|
| [X1-01](.planning/phases/X1-cleanup-deferred-work/X1-01.md) | Pre-flight provider health check before workflow start | ✅ DONE | Implemented `checkProviderHealth()` in `providers.js` + pre-flight in `workflows.js` |
| [X1-02](.planning/phases/X1-cleanup-deferred-work/X1-02.md) | Video render step (Remotion pipeline integration) | ⏳ Pending | PoC exists (`remotion/poc/`); production worker integration not complete |
| [X1-03](.planning/phases/X1-cleanup-deferred-work/X1-03.md) | Dumb Worker architecture production validation | ⏳ Pending | Spec exists; no deployment test yet |
| [X1-04](.planning/phases/X1-cleanup-deferred-work/X1-04.md) | Workflow Builder UI (visual editor) | ⏳ Pending | Deferred to v1.2+ |
| [X1-05](.planning/phases/X1-cleanup-deferred-work/X1-05.md) | Stable worker access (Cloudflare tunnel / static IP) | ⏳ Pending | Currently uses localtunnel; needs stable endpoint |
| [X1-06](.planning/phases/X1-cleanup-deferred-work/X1-06.md) | Worker callback retry mechanism | ⏳ Pending | Deferred |
| [X1-07](.planning/phases/X1-cleanup-deferred-work/X1-07.md) | Trust Ladder T2/T3 escalation validation | ⏳ Pending | Deferred |
| [X1-08](.planning/phases/X1-cleanup-deferred-work/X1-08.md) | TrustApprovalPanel full UI integration test | ⏳ Pending | Deferred |
| [X1-09](.planning/phases/X1-cleanup-deferred-work/X1-09.md) | Competition Hunter pipeline → generic format | ⏳ Pending | Deferred |
| [X1-10](.planning/phases/X1-cleanup-deferred-work/X1-10.md) | REL entity pruning UI (orphan detection & review) | ⏳ Pending | Deferred |
| [X1-11](.planning/phases/X1-cleanup-deferred-work/X1-11.md) | Moonshot AI (Kimi) provider implementation | ✅ DONE | Provider integrated in `ai.js`, `providers.js` |
| [X1-12](.planning/phases/X1-cleanup-deferred-work/X1-12.md) | Together AI dedicated endpoint support | ✅ DONE | Provider integrated |
| [X1-13](.planning/phases/X1-cleanup-deferred-work/X1-13.md) | Brain Dump char limit + multi-entity extraction | ⚠️ Incomplete — follow-up X1-19 | Partial: chunking OK; DB l0_raw TEXT (64KB) caps size; UI cap 50k; missing MAX_CAPTURE_SIZE; no processing indicator; X1-19 created |
| [X1-14](.planning/phases/X1-cleanup-deferred-work/X1-14.md) | New Project dialog simplification (template+framework merge) | ⏳ Pending | Deferred |
| [X1-15](.planning/phases/X1-cleanup-deferred-work/X1-15.md) | Graph Explorer UX enhancements (live links, navigation) | ⏳ Pending | Deferred |
| [X1-16](.planning/phases/X1-cleanup-deferred-work/X1-16.md) | AICoach.jsx component — implement as feature | 🔄 KEPT | Converted from "delete orphan" to "implement feature" — independent work |
| [X1-17](.planning/phases/X1-cleanup-deferred-work/X1-17-DOCS_CONSOLIDATION.md) | Documentation & Codebase Reconciliation — create REF_DOCS/, archive old docs, CTXO audit | 2026-05-03 | ✅ DONE | REF_DOCS/ created; CTXO audit done; DEVELOPMENT_DISCIPLINE updated; archive complete |
| [X1-18](.planning/phases/X1-cleanup-deferred-work/X1-18-ROOT_CLEANUP.md) | Repository Reorganization — root folder cleanup, script organization, obsolete file removal | 2026-05-03/04 | ✅ DONE | Root cleaned; scripts organized; obsolete docs archived; DEVELOPMENT_DISCIPLINE updated; commit pushed |
| [X1-19](.planning/phases/X1-cleanup-deferred-work/X1-19-CAPTURE_LIMIT_POLISH.md) | Brain Dump capture size limit (100KB) + processing UI polish | 2026-05-04 | ⏳ Pending | Created after X1-13 verification; needs DB migration (l0_raw→MEDIUMTEXT), env MAX_CAPTURE_SIZE, UI limit increase, processing indicator |

---

## Blockers & Dependencies

- **X1-17** must be complete before X1-18 (docs consolidation prerequisite)
- X1-18 does not block other X1 tickets but improves developer experience
- After X1-18, root will be lean: only essential code, config, REF_DOCS/, ARCHIVE/, scripts/

---

## How to Work a Ticket

1. Read the ticket file (`.planning/phases/X1-cleanup-deferred-work/X1-XX.md`)
2. Ensure `REF_DOCS/` is up to date (X1-17 outcome)
3. Create feature branch from `S2-00-complete`
4. Implement with care for existing patterns
5. Add tests if applicable
6. Update docs in `REF_DOCS/` if changing public behavior
7. Commit with conventional message referencing ticket ID
8. Push and mark ticket DONE in this list and in `X1-CLEANUP_PLAN.md`

---

**Maintained by:** Kilo (AI assistant)  
**Last updated:** 2026-05-03 — X1-17 complete, X1-18 ready to start
