# CURRENT_PAIN_LOG.md
Last updated: 2026-04-06 (Sprint 1.6 start — Foundation Hardening)

---

## STATUS KEY
- ✅ RESOLVED — fixed and confirmed working
- ⚠️ PARTIAL — partially fixed, needs verification
- 🔴 OPEN — not resolved, active problem
- 📋 DEFERRED — known, accepted, moved to later sprint
- ❓ UNCONFIRMED — fix was applied but never verified with logs/queries

---

## RESOLVED ITEMS

### ✅ S1-00: AI Provider "All providers failed" with no diagnostic info
**Resolved:** 2026-04-03
**Fix:** `classifyProviderError()` implemented with 9 error types. Two-step cascade with retry logic. Verbose logging per provider attempt.
**Evidence:** Steps 1-8 of YouTube pipeline completed with classified provider errors visible in logs.

### ✅ S1-00: Mistral tool calling bug (`content: null` fix)
**Resolved:** 2026-04-03
**Fix:** Assistant message now uses `content: null` when `tool_calls` present (not empty string).
**Note:** Fix was committed and deployed. Considered resolved because the end-to-end 12-step workflow completed successfully in Sprint 1.5. If Mistral errors resurface, re-investigate.

### ✅ Sprint 1.5: TiDB JSON double-parse (`JSON.parse([object Object])`)
**Resolved:** 2026-04-05
**Fix:** Added type-check before parsing — `if (typeof payload === 'string') { JSON.parse(payload) }` — applied to `job_queue` payload handling in `api/workflow-job.js`.
**Evidence:** End-to-end 12-step YouTube workflow completed without JSON parse errors.

### ✅ Sprint 1.5: Brain-Worker handshake (polling, job assignment, callback, workflow continuation)
**Resolved:** 2026-04-05
**Fix:** Full polling loop, async callback pattern, worker-callback endpoint, workflow advancement after worker job completes.
**Evidence:** Full 12-step YouTube pipeline (topic: alpha dog) executed end-to-end with Smart Worker (OpenClaw on Fly.io). All 12 steps completed.

### ✅ Sprint 1.5: Worker shows "busy" with stuck job
**Resolved:** 2026-04-05
**Fix:** "Reset Worker" button added to WorkerManagement UI. SQL reset also available.
**Evidence:** Worker reset flow tested during Sprint 1.5 session.

### ✅ Sprint 1.5: `api/worker-callback.js` column name bug (`context` vs `step_results`)
**Resolved:** 2026-04-04
**Fix:** Changed column reference from `context` to `step_results` in callback handler. Removed `context LIKE` filter, replaced with `status = 'running'`.
**Evidence:** Callback acknowledged correctly during real network test (localtunnel → Vercel).

### ✅ Sprint 1.5: `execution_location` field not respected by workflow engine
**Resolved:** 2026-04-05
**Fix:** `src/workflows.js` updated — `const isWorkerStep = step.worker_required === true || step.execution_location === 'worker'`
**Evidence:** Assumed resolved because end-to-end worker flow completed correctly. Unconfirmed with explicit per-step routing log — add to 1.6-03 audit.

---

## OPEN ITEMS

### 🔴 1.6-01: AI Provider Ghost API Problem — providers report errors but dashboards show no hits
**Opened:** 2026-04-05 (identified during Sprint 2 planning)
**Status:** Root cause unknown. Priority: BLOCKER for Sprint 2.
**Symptoms:**
- Kilo CLI free balancer → works reliably
- OpenClaw via Kilo → works reliably
- Brain (Vercel) → reports quota/rate limit errors after ~4 steps
- Google Gemini: Brain says "quota hit" but Google Cloud dashboard shows zero or very few API requests
- DeepSeek: appears in Brain logs but unclear if real hits are registering on DeepSeek platform
- Kilo: returns "insufficient credits" despite user having credits — likely a model tier or routing issue, not an actual credit problem
**Possible causes:**
- Brain may be routing through OpenRouter or Kilo gateway, then receiving that gateway's error message labelled as the underlying provider's error (misleading)
- Vercel serverless IP ranges may be blocked or rate-limited by some providers
- Model strings in `providers.js` may not match what the providers actually accept
**Sprint:** 1.6-01 — forensic HTTP logging, cross-reference with dashboards

### 🔴 1.6-02: SQL Schema incomplete — 23+ tables undocumented
**Opened:** 2026-04-05 (carried from Sprint 1.5 planning)
**Status:** 16/39+ tables documented. Actual live count unverified.
**Risk:** HIGH — Sprint 2 will touch the DB. Undocumented tables = unknown foreign key risks.
**Sprint:** 1.6-02 — full schema audit

### 🔴 1.6-03: REL entity and task creation unconfirmed
**Opened:** 2026-04-06
**Status:** REL graph code exists and was exercised in Sprint 1.5, but no query evidence confirms `rel_entities`, `rel_entity_links`, or `tasks` are being populated correctly.
**Specific concern:** Worker's `proposed_entities` in Result Package → UAB's `realiseProposedEntities()` → `entityGraph.createNode()` / `linkNodes()` chain — never queried to confirm actual DB writes.
**Sprint:** 1.6-03 — REL foundation audit with SQL queries

### 🔴 Kilo API misleading error messages
**Opened:** 2026-04-03
**Status:** Kilo returns "Insufficient credits or quota exhausted" for what may actually be model tier restrictions or rate limits on free models. Cannot distinguish between:
- Actually out of credits
- Rate limited on free tier
- Free model not accessible with current API key tier
**Sprint:** 1.6-01 — will be investigated as part of provider forensics

---

## DEFERRED ITEMS

### 📋 DeepSeek API key verification
**Deferred:** Carried from Sprint 1.5
**Status:** DeepSeek appears in logs but unconfirmed if real hits register. Env var set in Vercel. May be a free tier policy change (5M token signup bonus may have expired or changed).
**Sprint:** 1.6-01 — covered by provider forensics cross-reference

### 📋 No pre-flight provider health check before workflow start
**Deferred:** From Sprint 1.5 pain log
**Context:** Workflow fails silently mid-run when providers are exhausted. User has no warning before starting.
**Sprint:** Sprint 2 — provider health UI panel and pre-flight check in `executeWorkflow()`

### 📋 Video render step missing from pipeline (workflow stops at upload prep)
**Deferred:** From Sprint 1.5
**Context:** 12-step YouTube workflow generates storyboard but no actual rendered video. Remotion PoC scaffolding exists but not executed. GPU worker or Smart Worker with render capability needed.
**Sprint:** Sprint 3 or when Remotion PoC is validated

### 📋 Dumb Worker unproven in production
**Deferred:** From Sprint 1.5
**Context:** Smart Worker (OpenClaw) proven. Dumb Worker architecture documented but never tested end-to-end. Will be needed for GPU nodes and specialised hardware.
**Sprint:** Sprint 3

### 📋 Workflow Builder UI missing
**Deferred:** From Sprint 1.5
**Context:** All workflow step configuration requires direct JSON editing. No UI for assigning steps to Brain vs Worker, setting gates, or editing SOPs. Accepted constraint for Sprint 2.
**Sprint:** Sprint 3

### 📋 Localtunnel not suitable for production worker access
**Deferred:** From Sprint 1.5
**Context:** Tunnel dies after ~30 min inactivity. Production needs static IP, proper worker registry, or Cloudflare tunnel with stable subdomain.
**Sprint:** Sprint 2 (confirm Cloudflare tunnel is stable) or Sprint 3

### 📋 Callback reliability — no retry if Brain is down when worker POSTs
**Deferred:** From Sprint 1.5
**Context:** If Vercel is redeploying or cold-starting when worker tries to POST its result, the job result is lost. No retry queue.
**Sprint:** Sprint 3

### 📋 Trust Ladder T2/T3 escalation untested
**Deferred:** Sprint 2 planning
**Context:** Trust Ladder code exists and T1 gates work. T1→T2 promotion logic (20 runs, 90% approval) has not been validated with real runs. T3 not implemented yet.
**Sprint:** Sprint 2 (validate T1→T2 only, as part of pipeline testing)

### 📋 TrustApprovalPanel full UI integration untested
**Deferred:** From Sprint 1.5
**Context:** Code exists for gate pause → UI surface → user approve → resume flow. Was not fully tested in real gate flow during Sprint 1.5 (only unit-test simulated). S1-04 dry-run auto-approved gates.
**Sprint:** Sprint 2 — first real pipeline test will validate this

### 📋 Competition Hunter and B2B Outreach pipelines not ported to generic lego format
**Deferred:** Pipeline Expansion to Sprint 2
**Context:** Both pipelines exist as original JSON format. Need converting to generic format with `execution_location`, `relational_constraints`, `gates`, `success_criteria` per step. Neither has been run through the generic runner.
**Sprint:** Sprint 2 — E-01, E-02

### 📋 REL entity pruning (orphan detection) not implemented
**Deferred:** From Sprint 2 stub
**Context:** `pruneOrphans()` function exists in `entityGraph.js` but no UI to surface flagged entities for human review.
**Sprint:** Sprint 2 (after REL foundation audited in 1.6-03)

---

## UNCONFIRMED FIXES (need verification in Sprint 1.6)

### ❓ `execution_location` routing — confirmed in code but never explicitly verified with per-step logs
**Fix applied:** `src/workflows.js` — `isWorkerStep` now checks both `worker_required` and `execution_location === 'worker'`
**Gap:** No log entry from the Sprint 1.5 run that explicitly shows per-step routing decisions. Assumed correct because end-to-end flow worked, but the routing may have been coincidental (all worker steps were already `worker_required: true` in the original JSON).
**Verify in:** 1.6-03 audit — add a log line for step routing decision and confirm Worker steps vs Brain steps are correctly classified

### ❓ JSON column type-check applied to all relevant tables — only confirmed for `job_queue`
**Fix applied:** Sprint 1.5 — type-check before JSON.parse in job_queue handler
**Gap:** The TiDB JSON column list was never queried. Other tables with JSON columns (e.g., `workflow_instances.step_results`, `workflow_instances.pending_gate`, `worker_connections.capabilities`) may have the same issue in other handlers.
**Verify in:** 1.6-02 — query all JSON columns, cross-reference with handlers

---

## OBSERVATIONS (not bugs, but worth tracking)

### Smart Worker is the practical pattern — Dumb Worker theoretical only
**Noted:** 2026-04-05
**Context:** OpenClaw running with `*` wildcard capabilities on Fly.io executed the full 12-step workflow without explicit capability updates. Smart Worker auto-upgrades when Brain adds new capabilities. Dumb Worker requires manual updates per capability and has never been tested in production. This is accepted and documented in SYSTEM_REFERENCE.md §4.5.

### Free provider quota exhaustion is a constraint, not a bug
**Noted:** 2026-04-05
**Context:** After ~4 Brain-side steps, free tier providers (Google, Kilo free models, DeepSeek) are exhausted. This is expected behaviour of free tiers. The architectural response is: Worker handles heavy lifting (research, generation), Brain handles orchestration and gates. This is now the documented execution philosophy.
**Note:** This is separate from the Ghost API problem (1.6-01). Quota exhaustion is real — but we cannot confirm it until Ghost API is debugged and we know which calls are actually hitting providers.

### Brain-side AI reliability is lower than Worker-side
**Noted:** 2026-04-06
**Context:** Vercel serverless + free provider limits = unreliable for sustained AI work. Fly.io + OpenClaw + Kilo CLI free balancer = reliable. This informs the execution philosophy: Worker does the work, Brain does the coordination.
