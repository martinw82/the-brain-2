# Codebase Concerns

**Analysis Date:** 2026-04-06

---

## Tech Debt

### Provider Reliability Issues

**Issue:** Free-tier provider exhaustion limits Brain-side AI execution to ~4 steps before quota depletion  
**Files:** `api/_lib/providers.js`, `api/agent-execute.js`  
**Impact:** Workflows fail mid-run when Brain attempts heavy AI work  
**Fix approach:** Documented in ROADMAP.md Sprint 2 — move heavy AI work to Worker execution

### JSON Column Type-Check Gaps

**Issue:** TiDB JSON columns may be double-parsed if returned as strings in handlers other than `job_queue`  
**Files:** `api/workflow-job.js`, `api/_lib/handlers/workflows.js`  
**Impact:** `JSON.parse([object Object])` errors in other handlers  
**Fix approach:** Apply type-check pattern `typeof payload === 'string' ? JSON.parse(payload) : payload` to all JSON column handlers

### Two Disconnected REL Systems

**Issue:** Legacy system (`entities`, `entity_links`, `entity_tags` — 0 rows) and active system (`rel_entities` 108 rows, `rel_entity_links` 364 rows) are not bridged  
**Files:** `src/entityGraph.js`, `api/_lib/relTracking.js`, `api/_lib/handlers/entities.js`  
**Impact:** "Everything knows everything" vision impossible without connecting user tags (System A) to workflow outputs (System B)  
**Fix approach:** Sprint 1.6-03 plan: 3 bridges (ALL project files → REL entities, user tags ↔ REL tags, file_metadata → REL metadata)

### workflow_trust Aggregation Not Firing

**Issue:** `trust_events` has 10 rows but `workflow_trust` has 0 rows — T1→T2 promotion logic cannot execute  
**Files:** `api/_lib/trustLadder.js`, `src/workflows.js`  
**Impact:** Trust Ladder gates cannot automatically escalate to T2/T3  
**Fix approach:** Sprint 1.6-03 fixed by adding `initWorkflowTrust()` call in `workflows.js`

### Date Storage Inconsistency

**Issue:** Several tables store dates as VARCHAR(8) YYYYMMDD or VARCHAR(10) YYYY-MM-DD instead of DATETIME  
**Files:** `daily_checkins`, `training_logs`, `goals`, `outreach_log`, `weekly_reviews`  
**Impact:** Inconsistent date handling, sorting issues  
**Fix approach:** Do not add new VARCHAR date columns (documented in SQL_SCHEMA_STATE.md §6)

### Unused Legacy Tables

**Issue:** `worker_capabilities` (0 rows), legacy `entities`/`entity_links`/`entity_tags` tables exist but unused  
**Files:** Database schema  
**Impact:** Confusion about which system is authoritative  
**Fix approach:** Candidates for archive after Sprint 2 validates REL foundation

---

## Known Bugs

### Localtunnel Worker Disconnection

**Issue:** Tunnel dies after ~30 minutes of inactivity  
**Files:** `packages/spine-worker/src/connector/PollingConnector.js`  
**Trigger:** Workflow run after period of inactivity  
**Workaround:** Manual reconnection or use Smart Worker with stable endpoint

### Callback Reliability Gap

**Issue:** No retry queue if Brain is down when worker POSTs callback result  
**Files:** `api/worker-callback.js`  
**Trigger:** Vercel redeploying or cold-starting during worker callback  
**Workaround:** None — job result may be lost

---

## Security Considerations

### API Key Logging

**Risk:** Full API keys could be exposed in console logs  
**Files:** `api/_lib/providers.js`  
**Current mitigation:** `maskApiKey()` function masks first 8 and last 4 characters  
**Recommendations:** Review all log statements ensure no full keys appear

### No Input Sanitization in Some Handlers

**Risk:** User input may not be sanitized before DB insertion  
**Files:** Various handlers in `api/_lib/handlers/`  
**Current mitigation:** Likely handled by parameterization  
**Recommendations:** Audit all user-provided fields before DB writes

---

## Performance Bottlenecks

### Brain-Side AI Execution

**Problem:** Vercel serverless + free provider limits = unreliable for sustained AI work  
**Files:** `api/agent-execute.js`, `api/_lib/providers.js`  
**Cause:** Cold starts, free tier rate limits  
**Improvement path:** Worker does the work, Brain does coordination (documented execution philosophy)

### Database Connection per Request

**Problem:** No connection pooling visible — each request creates new connection  
**Files:** `api/data.js`, `api/agent-execute.js`  
**Cause:** `getDb()` creates connection on each call  
**Improvement path:** Implement connection pooling for production

---

## Fragile Areas

### Generic Workflow Runner

**Files:** `src/genericWorkflowRunner.js`  
**Why fragile:** Complex state machine with gates, worker callbacks, step results aggregation  
**Safe modification:** Add logging before state changes, verify with test workflow  
**Test coverage:** Unit test exists (`src/genericWorkflowRunner.test.js`)

### Trust Ladder Logic

**Files:** `api/_lib/trustLadder.js`, `src/config/trustLadder.js`  
**Why fragile:** T1→T2 promotion (20 runs, 90% approval) untested in production  
**Safe modification:** Add logging to promotion checks, verify with actual workflow runs  
**Test coverage:** Not fully tested with real gate flows

### Worker Callback Handler

**Files:** `api/worker-callback.js`  
**Why fragile:** Polling loop, job status updates, workflow advancement all tightly coupled  
**Safe modification:** Isolate each concern, add transaction support  
**Test coverage:** Tested in Sprint 1.5 but no dedicated unit tests

---

## Scaling Limits

### Free Provider Quota

**Current capacity:** ~4 Brain-side AI steps before quota exhaustion  
**Limit:** Free tier provider limits (varies by provider)  
**Scaling path:** Use paid providers or move to Worker execution model

### Vercel Serverless

**Current capacity:** Cold start delays, execution time limits  
**Limit:** Vercel free tier: 10s function execution, 1000s per day  
**Scaling path:** Upgrade to Vercel Pro or use dedicated Worker for heavy work

---

## Dependencies at Risk

### Provider API Stability

**Risk:** Free model IDs change without notice (e.g., DeepSeek 402, models returning 404)  
**Impact:** Workflows fail when provider changes API or removes free tier  
**Migration plan:** Monitor provider dashboards, maintain fallback cascade, remove broken models

### TiDB JSON Behavior

**Risk:** JSON column behavior may vary by TiDB version  
**Impact:** `JSON.parse([object Object])` errors  
**Migration plan:** Standardize type-check before parse across all handlers

---

## Missing Critical Features

### Pre-Flight Provider Health Check

**Problem:** No verification before workflow start that providers are available  
**Blocks:** User starts workflow, fails silently mid-run  
**Priority:** HIGH — deferred from Sprint 1.5

### Workflow Builder UI

**Problem:** All workflow step configuration requires direct JSON editing  
**Blocks:** Non-technical users from modifying workflows  
**Priority:** MEDIUM — deferred to Sprint 3

### Video Render Pipeline

**Problem:** Workflow stops at upload prep — no actual video rendering  
**Blocks:** YouTube pipeline cannot produce final video  
**Priority:** MEDIUM — Remotion PoC exists but not integrated

### Dumb Worker Production Validation

**Problem:** Only Smart Worker tested in production  
**Blocks:** GPU nodes and specialized hardware workers  
**Priority:** LOW — deferred to Sprint 3

---

## Test Coverage Gaps

### Trust Ladder T2/T3 Escalation

**What's not tested:** T1→T2 promotion logic (20 runs, 90% approval threshold)  
**Files:** `api/_lib/trustLadder.js`, `src/config/trustLadder.js`  
**Risk:** Promotion logic may not fire correctly  
**Priority:** HIGH

### TrustApprovalPanel Full UI Integration

**What's not tested:** Gate pause → UI surface → user approve → resume flow  
**Files:** UI components, `api/_lib/handlers/trust.js`  
**Risk:** Real gate flow may not complete correctly  
**Priority:** HIGH

### Worker Callback Retry

**What's not tested:** Callback failure when Brain is unavailable  
**Files:** `api/worker-callback.js`  
**Risk:** Job results lost during Brain downtime  
**Priority:** MEDIUM

### Competition Hunter / B2B Outreach Pipeline Port

**What's not tested:** Legacy pipelines not converted to generic lego format  
**Files:** Workflow JSON files in `public/agents/pipelines/`  
**Risk:** Pipelines may not execute correctly with generic runner  
**Priority:** MEDIUM

---

## Deferred Items Summary

| Item                             | Deferred To | Priority | Impact                       |
| -------------------------------- | ----------- | -------- | ---------------------------- |
| Pre-flight provider health check | Sprint 2    | HIGH     | Silent workflow failures     |
| Video render step                | Sprint 3    | MEDIUM   | Incomplete YouTube pipeline  |
| Dumb Worker validation           | Sprint 3    | LOW      | Can't use GPU nodes          |
| Workflow Builder UI              | Sprint 3    | MEDIUM   | No UI for workflow editing   |
| Localtunnel production           | Sprint 2/3  | MEDIUM   | Worker disconnections        |
| Callback retry queue             | Sprint 3    | HIGH     | Lost job results             |
| T2/T3 Trust escalation           | Sprint 2    | HIGH     | No automatic promotion       |
| REL entity pruning UI            | Sprint 2    | LOW      | Orphan entities not surfaced |
| Competition/B2B pipeline port    | Sprint 2    | MEDIUM   | Legacy pipelines not running |

---

## Observations

### Smart Worker Proven — Dumb Worker Theoretical

**Context:** OpenClaw running with `*` wildcard capabilities executed full 12-step workflow. Dumb Worker requires manual capability updates and has never been tested. This is now the documented pattern.

### Free Provider Exhaustion is Expected

**Context:** After ~4 Brain-side steps, free tier providers exhaust. Architectural response: Worker handles heavy lifting, Brain handles orchestration. This is documented in SYSTEM_REFERENCE.md.

### Brain-Side AI Reliability Lower Than Worker

**Context:** Vercel serverless + free provider limits = unreliable. Fly.io + OpenClaw + Kilo CLI = reliable. Execution philosophy: Worker does work, Brain does coordination.

---

_Concerns audit: 2026-04-06_
