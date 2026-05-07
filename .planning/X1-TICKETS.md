# X1 Deferred Work — Master Ticket List

> **Status:** Active (X1 cleanup phase)
> **Convention:** When a ticket starts, copy its full description to `TICKET_ACTIVE.md`. When complete, archive to `TICKET_ARCHIVE/` with filename `X1-XX_YYYY-MM-DD_complete.md` and link here.
> **Next:** Pick from ⏳ tickets below in priority order (user may override).

---

## Legend

- ✅ DONE (archived)
- 🔄 IN PROGRESS (active in TICKET_ACTIVE.md)
- ⏳ Pending
- ⚠️ Needs Verification

---

## Ticket Table

| ID | Title | Status | Priority | Archive Link |
|----|-------|--------|----------|--------------|
| X1-01 | Pre-flight provider health check | ✅ DONE | High | [X1-01_2026-05-01_complete.md](TICKET_ARCHIVE/X1-01_2026-05-01_complete.md) |
| X1-02 | Video render step (Remotion pipeline integration) | ⏳ Pending | Medium | |
| X1-03 | Dumb Worker architecture production validation | ⏳ Pending | Medium | |
| X1-04 | Workflow Builder UI (visual editor) | ⏳ Pending | Low (v1.2+) | |
| X1-05 | Stable worker access (Cloudflare tunnel / static IP) | ⏳ Pending | Low | |
| X1-06 | Worker callback retry mechanism | ⏳ Pending | Low | |
| X1-07 | Trust Ladder T2/T3 escalation validation | ⏳ Pending | Low | |
| X1-08 | TrustApprovalPanel full UI integration test | ⏳ Pending | Low | |
| X1-09 | Competition Hunter pipeline → generic format | ⏳ Pending | Low | |
| X1-10 | REL entity pruning UI (orphan detection & review) | ⏳ Pending | Low | |
| X1-11 | Moonshot AI (Kimi) provider implementation | ✅ DONE | High | [X1-11_2026-05-01_complete.md](TICKET_ARCHIVE/X1-11_2026-05-01_complete.md) |
| X1-12 | Together AI dedicated endpoint support | ✅ DONE | High | [X1-12_2026-05-01_complete.md](TICKET_ARCHIVE/X1-12_2026-05-01_complete.md) |
| X1-13 | Brain Dump char limit + multi-entity extraction | ✅ DONE | High | [X1-13_2026-05-04_complete.md](TICKET_ARCHIVE/X1-13_2026-05-04_complete.md) |
| X1-14 | New Project dialog simplification (template+framework merge) | ⏳ Pending | Low | |
| X1-15 | Graph Explorer UX enhancements (live links, navigation) | ⏳ Pending | Low | |
| X1-16 | AICoach.jsx component — implement as feature OR remove orphan | 🔄 IN PROGRESS | Medium | |
| X1-17 | Documentation & Codebase Reconciliation — create REF_DOCS/, archive old docs, CTXO audit | ✅ DONE | Critical | [X1-17_2026-05-03_complete.md](TICKET_ARCHIVE/X1-17_2026-05-03_complete.md) |
| X1-18 | Repository Reorganisation — root folder cleanup, script organization, obsolete file removal | ✅ DONE | Critical | [X1-18_2026-05-04_complete.md](TICKET_ARCHIVE/X1-18_2026-05-04_complete.md) |
| X1-19 | Brain Dump capture size limit (100KB) + processing UI polish | ✅ DONE | High | [X1-19_2026-05-04_complete.md](TICKET_ARCHIVE/X1-19_2026-05-04_complete.md) |
| X1-20 | Schema Migration Validation — verify workflow_steps/workflow_edges usable | ✅ DONE | High | [X1-20_2026-05-04_complete.md](TICKET_ARCHIVE/X1-20_2026-05-04_complete.md) |
| X1-21 | Auth Hardening — remove AUTH_EXEMPT from brain-capture/brain-context | ✅ DONE | Critical | |
| X1-22 | Agents API fail-stop — require JWT_SECRET (no fallback) | ✅ DONE | High | |
| X1-23 | N+1 Query Fixes — batch-fetch/batch-insert workflow_edges | ✅ DONE | High | |
| X1-24 | Deduplication Query Limit — add LIMIT 200 to candidate queries | ✅ DONE | Medium | |
| X1-25 | Batch Tag Propagation — use multi-row INSERT in entityGraph.js | ✅ DONE | Medium | |
| X1-26 | Dead Code Removal — delete duplicate staging block in BrainTabsPanel.jsx | ✅ DONE | Low | |
| X1-27 | PropTypes Enforcement — add to 9 components; install prop-types | ✅ DONE | Low | |
| X1-28 | Timeouts on AI Calls — add 30s AbortController to synthesisWorker, ai, agent-execute | ✅ DONE | High | |
| X1-29 | Error Hygiene — remove stack traces from api/data.js responses | ✅ DONE | Medium | |
| **X1-30** | **Integrate workflow migrations into migrate.js and schema.sql** | ✅ DONE | High | [X1-30_2026-05-07_complete.md](TICKET_ARCHIVE/X1-30_2026-05-07_complete.md) |
| **X1-31** | **Remove workflow_steps table + cleanup guarded UPDATEs** | ✅ DONE | High | [X1-31_2026-05-07_complete.md](TICKET_ARCHIVE/X1-31_2026-05-07_complete.md) |
| **X1-32** | **Add integration test for workflow schema integrity** | ✅ DONE | Medium | [X1-32_2026-05-07_complete.md](TICKET_ARCHIVE/X1-32_2026-05-07_complete.md) |
| **X1-33** | **REL schema alignment — add missing columns (name,domain,l0_raw,l1_summary,l2_insight,confidence,user_id) to baseline** | ✅ DONE | Critical | [X1-33_2026-05-07_complete.md](TICKET_ARCHIVE/X1-33_2026-05-07_complete.md) |
| **X1-34** | **User Flow Validation Sweep — Live UI QA (signup → workflow)** | 🔄 IN PROGRESS | High | |
| X1-docs-01 | Documentation Updates — API_REFERENCE_V3.md auth model, .env.example service vars | ✅ DONE | Low | [X1-docs-01_2026-05-03_complete.md](TICKET_ARCHIVE/X1-docs-01_2026-05-03_complete.md) |

---

**Notes:**
- Completed tickets (✅) have been archived to `TICKET_ARCHIVE/` with full session logs
- Active ticket (🔄) has its full spec in `TICKET_ACTIVE.md`
- To start work: copy the ticket row's full description into `TICKET_ACTIVE.md`, update CURRENT_STATE, begin
- When the X1 batch is fully complete, this file will be archived and a new phase list created as needed

