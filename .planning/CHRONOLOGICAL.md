# CHRONOLOGICAL — Session History (reverse-chronological)

> **Policy:** Append-only session log. Each session gets a header with date and summary. Details live in DEV_LOG.md per task.
> **Agent writes:** At session end regardless of completion.
> **Location:** `.planning/CHRONOLOGICAL.md`

---

## 2026-05-04 — Site Audit + Critical Fixes (auth hardening, N+1 queries, dead code removal, timeouts)

**Tickets:** X1-audit (implicit), X1-20 through X1-28 (created but not started)

### Summary
Performed full system audit focusing on database integrity, API security, performance, and code quality. Applied essential fixes before proceeding with further tickets. Discovered and resolved missing DB schema, auth bypass vulnerabilities, N+1 queries, missing timeouts, and extensive dead code.

### What Was Done
- **Database audit:** Verified live TiDB schema via sql.txt and MySQL queries. Discovered `workflow_steps` and `workflow_edges` tables missing; `rel_entities.content` column missing. Created and applied migration `scripts/migrations/0017_fix_missing_schema.sql`.
- **Auth hardening:** Removed `brain-capture` and `brain-context` from AUTH_EXEMPT in `api/data.js`. Implemented dual JWT-or-service-token authentication. Added `SERVICE_USER_ID` env support for service-to-service calls. Removed `'system'` fallback in brain-capture handler; now requires valid `userId` from JWT or service token.
- **Agents API:** Removed JWT_SECRET fallback in `api/agents.js`; process now crashes fast if env var missing (fail-stop principle).
- **N+1 query fixes:**
  - Batch-fetched `workflow_edges` by template IDs in `api/_lib/handlers/workflows.js` (avoid per-template queries).
  - Batch-insert edges on workflow template creation (single multi-row INSERT).
  - Added `LIMIT 200` to deduplication candidate queries in `src/deduplicationEngine.js` to prevent full table scans.
- **Batch tag propagation:** Replaced per-row INSERT loop with single multi-row INSERT in `src/entityGraph.js` when propagating entity tags.
- **Dead code removal:** Removed ~450 lines of duplicate staging code in `src/components/panels/BrainTabsPanel.jsx` (lines 887-1338) that was never executed due to conflicting conditional.
- **PropTypes enforcement:** Installed `prop-types` package and added PropTypes to: `TheBrain.jsx`, `BrainTabsPanel.jsx`, `TasksPanel.jsx`, `ProjectHub.jsx`, `TrustApprovalPanel.jsx`, `ProjectCard.jsx`, `CaptureTab.jsx`, `ReviewTab.jsx`, `EntityApprovalCard.jsx`.
- **Timeouts:** Added 30-second AbortController to external AI calls in `src/synthesisWorker.js` (cascade fetch), `api/ai.js`, and `api/agent-execute.js`. Prevents indefinite hangs on provider outages.
- **Error hygiene:** Removed stack trace leakage from `api/data.js` error responses (kept verbose provider error messages for debugging).
- **Documentation:** Updated `REF_DOCS/API_REFERENCE_V3.md` to reflect service-token auth for brain-capture/brain-context and `MAX_CAPTURE_SIZE` default. Updated `.env.example` with `SERVICE_USER_ID` and `BRAIN_CAPTURE_TOKEN`.

### Issues Found / Blockers
- Syntax error introduced in `api/ai.js` during timeout implementation (unclosed try-catch-finally). Fixed immediately; file validated with `node --check`.
- Node.js engine mismatch: `package.json` requires `>=24.x`, environment running `v22.22.2`. Functionally works but production deployment should align.
- `PHASE_INDEX.md` binary corruption (NUL bytes) logged in PAIN_LOG — safe to delete after confirming no references.
- CTXO reports ~70% dead exports — mostly dynamic usage; flagged for categorical review but not urgent.
- `npm audit` reports 12 findings (moderate/high) — deferred to dedicated security pass.

### Commit History (this session)
- `[X1-20]` Apply migration 0017: create workflow_steps, workflow_edges; add content to rel_entities
- `[X1-21]` Harden api/data.js auth: remove AUTH_EXEMPT from brain-capture/brain-context, add service token support
- `[X1-22]` Require JWT_SECRET in api/agents.js (remove fallback)
- `[X1-23]` Fix N+1: batch-fetch workflow_edges in workflows handler, batch-insert on create
- `[X1-24]` Limit deduplication candidate queries to 200 rows
- `[X1-25]` Batch tag propagation with multi-row INSERT in entityGraph.js
- `[X1-26]` Remove ~450 lines dead duplicate staging code in BrainTabsPanel.jsx
- `[X1-27]` Add PropTypes to 9 components; install prop-types dependency
- `[X1-28-part1]` Add 30s AbortController to synthesisWorker.js cascade fetch
- `[X1-28-part2]` Add 30s AbortController to api/ai.js and api/agent-execute.js; fix syntax error
- `[X1-29]` Remove stack trace leakage from api/data.js error responses
- `[X1-docs-01]` Update API_REFERENCE_V3.md and .env.example with auth and timeout changes

### Files Changed
- `scripts/migrations/0017_fix_missing_schema.sql` (new)
- `api/data.js` (auth hardening)
- `api/agents.js` (JWT requirement)
- `api/_lib/handlers/workflows.js` (batch edge ops)
- `src/deduplicationEngine.js` (LIMIT 200)
- `src/entityGraph.js` (batch tag insert)
- `src/components/panels/BrainTabsPanel.jsx` (dead code removal)
- `src/TheBrain.jsx`, `src/components/panels/TasksPanel.jsx`, `src/components/ProjectHub.jsx`, `src/components/TrustApprovalPanel.jsx`, `src/components/ProjectCard.jsx`, `src/components/SmartDumpPanel/CaptureTab.jsx`, `src/components/SmartDumpPanel/ReviewTab.jsx`, `src/components/EntityApprovalCard.jsx` (PropTypes)
- `src/synthesisWorker.js` (timeout)
- `api/ai.js` (timeout + syntax fix)
- `api/agent-execute.js` (timeout)
- `REF_DOCS/API_REFERENCE_V3.md` (auth + capture limit docs)
- `.env.example` (service auth vars)

### Alignment
All changes align with BRAIN_ARCHITECTURE_ANCHOR.md (brain as single source of truth, worker transient executors, REL graph for connections) and BRAIN_WORKER_CONTRACT.md (handlers as thin validators, services do work). Fail-stop principle applied (JWT_SECRET required). Auth now supports external LLM apps via service token while maintaining JWT for UI.

---

## 2026-05-03/04 — X1-18 Complete; X1-13 & X1-19 Done

**Tickets:** X1-18 (repo reorg), X1-13 (audit verification), X1-19 (capture limit 100KB)

### Summary
Completed repository reorganization (clean root, scripts organized, obsolete docs archived). Verified X1-13 audit acceptance criteria. Implemented X1-19: enforced MAX_CAPTURE_SIZE (default 100KB), upgraded l0_raw to MEDIUMTEXT, load test passed (50KB in 2.9s).

... (previous entries preserved)

---
