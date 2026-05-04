## Session: 2026-05-04 — Site Audit + Auth Hardening, N+1 Fixes, Dead Code Removal

**Alignment:** X1-audit (implicit site audit) complete; critical blockers fixed before proceeding to X1-20 through X1-28.

### Completed This Session
- ✅ Full system audit (DB, API security, performance, code quality)
- ✅ DB schema fixes: created `workflow_steps`, `workflow_edges`; added `rel_entities.content` (migration 0017)
- ✅ Auth hardening: removed brain-capture/brain-context from AUTH_EXEMPT; implemented dual JWT-or-service-token auth; removed `'system'` fallback; added `SERVICE_USER_ID` service account
- ✅ Agents API: removed JWT_SECRET fallback (fail-stop)
- ✅ N+1 fixes: batch-fetch workflow_edges; batch-insert edges; added LIMIT 200 to dedup queries
- ✅ Batch tag propagation (multi-row INSERT)
- ✅ Dead code removal: ~450 lines duplicate staging code in BrainTabsPanel.jsx
- ✅ PropTypes added to 9 components; prop-types package installed
- ✅ Timeouts: 30s AbortController on synthesisWorker cascade, api/ai, api/agent-execute
- ✅ Error hygiene: removed stack traces from api/data.js responses
- ✅ Documentation updates: API_REFERENCE_V3.md (auth model, capture limits), .env.example (SERVICE_USER_ID, BRAIN_CAPTURE_TOKEN)
- ✅ All changes committed and pushed (12 commits)
- ✅ Session rituals: PAIN_LOG.md updated, CHRONOLOGICAL.md created/updated, SESSION.md updated

---

## Current State

**Documentation:** REF_DOCS/ canonical; API_REFERENCE_V3.md reflects auth changes; .env.example complete.

**Codebase:** Auth hardened; DB schema complete; N+1 queries resolved; timeouts enforced; dead code removed; PropTypes in place; errors sanitized at boundary.

**Tests:** Syntax validated; load test from X1-19 passed.

**Backlog status:**
- X1-20 through X1-28 tickets defined in `.planning/X1-TICKETS.md` (created this session; not yet started)
- Prior deferred tickets remain: X1-02 Remotion, X1-03 Dumb Worker, X1-04 Workflow Builder UI, X1-05 Stable worker access, X1-06 Worker callback retry, X1-07 Trust Ladder escalation, X1-08 TrustApprovalPanel UI test, X1-09 Competition Hunter generic, X1-10 REL entity pruning UI, X1-14 New Project dialog simplification, X1-15 Graph Explorer UX, X1-16 AICoach removal

---

## Immediate Next

Start **X1-20: Schema Migration Validation** — verify `workflow_steps` and `workflow_edges` tables are usable by application code, ensure all queries reference correct column names, and run integration checks on workflow creation/execution paths.

---

**Last updated:** 2026-05-04T15:30:00+08:00 — Audit complete; X1-20 ready to start
