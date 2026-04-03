-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

## Session 057 — 2026-03-25

**Branch:** `claude/brain-os-v2.2-update-R4QAc` → merged to main via PR #58
**Task:** Brain OS v2.2 — Full implementation
**Status:** ✅ Complete

### Overview

Implemented the full v2.2 PRD in one session: REL Entity Graph (Phase 0), Trust Ladder + Universal Agent Bridge (Phase 1), and three production pipelines — Competition Hunter, B2B Outreach, YouTube Factory (Phases 2-4). All code committed and pushed. 31 entity graph unit tests passing. Vite build succeeds.

### Phase 0 — REL Entity Graph

**New files:**

- `src/entityGraph.js` — 8 core functions: createNode, realizeNode, linkNodes, getDependencies, getDependents, propagateTags, getLineage, pruneOrphans, queryGraph
- `src/migrations/0002_rel_foundation.sql` — 7 new tables (rel_entities, rel_entity_links, rel_entity_tags, worker_capabilities, execution_log, workflow_trust, trust_events)
- `src/__tests__/entityGraph.test.js` — 31 unit tests with 5-node fixture graph
- `src/db/schema.ts` — Drizzle ORM definitions for new tables
- `schema.sql` — New table DDL for fresh installs
- `public/agents/system-relation-maintainer.md` — Daily graph audit agent
- `.github/PULL_REQUEST_TEMPLATE.md` — Provenance philosophy PR checklist
- `.github/workflows/phase0-gate.yml` — CI gate: blocks PRs that break entityGraph tests

**Decision:** Created new `rel_*` tables rather than modifying existing `entity_links`/`entity_tags`. Old tables remain for the UI tag system. Migration path: backfill later via `brain://{type}/{id}` URI conversion.

### Phase 1 — Trust Ladder + Universal Agent Bridge

**New files:**

- `api/_lib/trustLadder.js` — initWorkflowTrust, checkGate, recordGateDecision
- `api/_lib/costGuard.js` — £15/mo budget, 5 functions, provider fallback chain
- `api/_lib/executors/UniversalAgentBridge.js` — routes execution packages, creates REL nodes
- `api/_lib/executors/ClaudeCodeAdapter.js` — CLI subprocess (child_process.spawn), 1hr timeout
- `api/_lib/executors/OpenClawAdapter.js` — WebSocket/JSON-RPC (Phase 1 stub)
- `api/trust.js` — Unified GET (pending gates) + POST (record decision)
- `src/config/trustLadder.js` — Tier thresholds and regression rules
- `src/components/TrustApprovalPanel.jsx` — Approval inbox UI
- `remotion/poc/composition.tsx` + `storyboard-mock.json` + `FINDINGS.md` — Remotion PoC scaffolding (not yet executed)

**Trust tiers:**  
T1→T2: 20 runs + 90% approval + 5 consecutive  
T2→T3: 40 runs + 95% approval + 10 consecutive  
Regression: T3→T2 if ≥15% errors in last 10 runs, 24h cooldown

### Phase 2 — Competition Hunter

**New agents (8):** system-competition-research, system-competition-submitter, system-content-humorous, system-content-professional, system-content-fiction, system-content-sad, system-content-narrative, system-content-persuasive  
**New pipeline:** `public/agents/competition-batch-submit.json` (6 steps, 2 trust gates)

### Phase 3 — B2B Outreach

**New agents (3):** system-outreach-trade, system-inbound-monitor, system-social-content  
**New pipelines:** `public/agents/b2b-outreach-system.json`, `inbound-management.json`

### Phase 4 — YouTube Factory

**New agents (6+1):** system-youtube-research, system-youtube-script, system-youtube-storyboard, system-youtube-keywords, system-youtube-retention, system-assessment-v1, system-relation-maintainer  
**New pipeline:** `public/agents/video-auto-pipeline.json` (12 steps, 3 trust gates, ~$0.18/video)

### Critical Issues Discovered & Fixed

**Vercel Hobby 12-function limit:**  
Initially had 14 functions (7 existing + trust-decision.js + trust-pending.js + trustLadder.js + costGuard.js + 3 executor files). Build failed: "No more than 12 Serverless Functions can be added to a Deployment on the Hobby plan."  
Fix: moved library modules to `api/_lib/` (Vercel ignores this directory), merged trust endpoints into `api/trust.js`. Now at 8/12.

**TiDB JSON column DEFAULT:**  
Migration v21 had `step_results JSON DEFAULT '{}'` — TiDB strict mode rejected it. Fix: removed DEFAULT, handle in application code.

**Pre-commit Prettier scope:**  
`.husky/pre-commit` checks ALL `src/**/*.{js,jsx}`, not just staged files. Fixed by running `npm run format` before committing.

**ESM compatibility:**  
Renamed `babel.config.js` → `babel.config.cjs` and `jest.config.js` → `jest.config.cjs` for ESM module compatibility.

### Verification

- Entity graph tests: **31/31 passing**
- Vite build: **succeeds** (493KB bundle, 144KB gzipped)
- Prettier: **all files formatted**
- Serverless functions: **8/12 limit**

---

## Session 058 — 2026-03-28

**Branch:** `main`
**Task:** Documentation consolidation
**Status:** ✅ Complete

### Summary

Consolidated all documentation, removed redundancy, archived completed files, updated `brain-status.md` and `agent-brief.md` for v2.2.

### Files Updated

- `brain-status.md` — Updated for v2.2: Spine product name, 39 tables, v2.2 features, §6 Critical Constraints, documentation map
- `agent-brief.md` — Updated for v2.2: 5 new rules (REL graph, Vercel slots, JSON columns, Prettier, budget), updated codebase map, PR checklist
- `README.md` — Trimmed ~50%, updated for v2.2, added constraints section

### Files Created

- `CHANGELOG.md` — Condensed version history replacing redundant roadmap files

### Files Archived to `docs/archive/`

ROADMAP-v2.md, brain-roadmap.md, REFACTOR_TASKS.md, TEST-SUITE-FINAL.md, TEST-SUITE-SUMMARY.md, SESSION-PROMPT.md, the-brain-v2-2-userguide.md, agent-architecture-decision.md, agent-workflow-architecture.md, ARCHITECTURE-v2.md, BRAIN-OS-V2.2-UPDATE.md

### Notes

- dev-log.md was missing Session 057 (v2.2 work from 2026-03-25) — added above
- Product name Spine reflected in brain-status.md and agent-brief.md; README.md and URL unchanged
- Next priority: execute Remotion PoC, implement OAuth for Gmail (required for inbound monitor pipeline)

---

## Session 059 — 2026-03-30

**Branch:** `kimi-debug-round1`
**Task:** Complete AI Provider System + Fix Settings Save
**Status:** Complete

### Summary

Completed the full 10-provider AI system with correct API endpoints (Kilo Gateway, Kimi K2.5), then spent significant debugging time fixing the AI settings save functionality. Root cause: the `user_ai_settings` table was never created (migration not run) and the `ai_provider`/`ai_settings` columns don't exist on the live DB either. Solved by storing settings inside the existing `users.settings` JSON column.

### Provider System

**Files modified:**

- `api/_lib/providers.js` — Full registry with 10 providers, correct endpoints, model lists
- `api/ai.js` — Added 5 missing providers (openrouter, kilocode, google, groq, together), updated Kimi URL (.cn to .ai), added buildUrl for Google Gemini, updated ENV_API_KEYS
- `api/data.js` — Inline provider list synced with providers.js

**Endpoints fixed:**

- **Kilo Gateway:** `https://api.kilo.ai/api/gateway/chat/completions` (was fake kilocode.com)
- **Kimi/Moonshot:** `https://api.moonshot.ai/v1/chat/completions` (was .cn)
- **Google Gemini:** query-param API key via buildUrl pattern
- **Groq:** tool support enabled

**Model updates:**

- Kilo: kilo-auto/frontier, kilo-auto/balanced, kilo-auto/free + 8 popular models via gateway
- Kimi: kimi-k2.5, kimi-k2 + legacy moonshot-v1-\*
- Google: added gemini-2.0-flash-thinking-exp
- Groq: added llama-3.2-3b-preview, enabled tool support

### Settings Save Debugging (4 iterations)

1. handleSettings external handler only handled GET, returned null for PUT -> 500
2. Moved handler inline, removed from HANDLERS registry -> 400 "Unknown resource" (registry check killed request before inline handler)
3. Added placeholder to pass registry check -> user_ai_settings table doesn't exist
4. Switched to users.ai_settings column -> column doesn't exist either (migration 31 never run)
5. Final fix: store in users.settings JSON column under ai_provider_settings key
6. Connection handling: inline handler creates own localDb connection to avoid "closed state" error

**DB issue:** Live database has not run migrations 18 (user_ai_settings table) or 31 (ai_provider/ai_settings columns). The settings column exists from an older migration. All AI settings now stored as users.settings.ai_provider_settings JSON.

### Documentation Updated

- README.md - Provider list 5 to 10, API count 8 to 7, function listing corrected
- brain-status.md - Provider list, AI Provider System section, edit annotation

### Next Steps

- **Task B: File Creation** — Agent outputs (research, script, storyboard) must save to project_files table so workflow results persist
- Consider running pending migrations (18, 31) against production DB when credentials available
- Notifications table also missing — will cause 500 on load (non-blocking but noisy)
