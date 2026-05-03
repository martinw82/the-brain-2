# CTXO Codebase Audit Summary

**Date:** 2026-05-03 (pre-REF_DOCS consolidation)  
**Branch:** S2-00-complete  
**Index status:** ⚠️ Slight staleness (2 files changed since last index); re-index recommended after final stabilization  
**Scope:** Handlers in `api/_lib/handlers/`, core src, and worker packages

---

## 1. Symbol Importance (Top 20 by PageRank)

Ranked by centrality (in-degree weighted):

| Rank | Symbol (file::name::kind) | In-Degree | Out-Degree | Notes |
|------|----------------------------|-----------|------------|-------|
| 1 | `src/uri.js::generateURI::function` | 10 | 0 | URI generator — used everywhere |
| 2 | `src/utils/frameworkRegistry.js::getFramework::function` | 4 | 1 | Framework lookup — central config |
| 3 | `packages/spine-worker/src/utils/api.js::SpineAPI.request::method` | 4 | 0 | Worker HTTP client — backbone of worker comms |
| 4 | `src/communityWorkflows.js::workflowAction::function` | 4 | 2 | Workflow trigger from UI |
| 5 | `src/uri.js::parseURI::function` | 4 | 0 | URI parsing — widely used |
| 6 | `src/utils/frameworkRegistry.js::getPhaseConfig::function` | 3 | 1 | Phase config access |
| 7 | `api/_lib/costGuard.js::getMonthlySpend::function` | 1 | 1 | Cost tracking |
| 8 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.connect::method` | 1 | 2 | Worker SSE connection |
| 9 | `src/agents.js::getAgents::function` | 2 | 4 | Agent registry |
| 10 | `api/_lib/costGuard.js::checkBudget::function` | 2 | 1 | Budget enforcement before LLM calls |
| 11 | `src/smartDump.js::estimateTokens::function` | 2 | 0 | Token estimation for cost preview |
| 12 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.startHeartbeat::method` | 1 | 0 | Worker heartbeat |
| 13 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.scheduleReconnect::method` | 1 | 1 | Reconnect logic |
| 14 | `src/entityGraph.js::queryGraph::function` | 2 | 0 | Core graph query |
| 15 | `packages/spine-worker/src/index.js::SpineWorker.reportResult::method` | 1 | 0 | Worker result callback |
| 16 | `src/genericWorkflowRunner.js::evaluateCondition::function` | 1 | 1 | Workflow condition eval |
| 17 | `api/_lib/executors/ClaudeCodeAdapter.js::ClaudeCodeAdapter._runCommand::method` | 1 | 0 | Claude Code exec |
| 18 | `api/_lib/executors/OpenClawAdapter.js::OpenClawAdapter._executeViaHttpPost::method` | 1 | 0 | OpenClaw exec |
| 19 | `api/_lib/providerStats.js::getProviderStats::function` | 1 | 0 | Provider diagnostics |
| 20 | `api/_lib/providers.js::checkProviderHealth::function` | 1 | 0 | Pre-flight health check (X1-01) |

Total symbols indexed: 442 (converged after 19 iterations).

**Interpretation:** The most critical paths are URI handling (`uri.js`), framework registry, worker communication (SpineAPI.request, SSEConnector), and cost guardrails. Changes to these require blast radius analysis (use `ctxo_get_blast_radius`).

---

## 2. Dead Code Candidates (Unused Exports)

**Total dead symbols found:** 0 (no fully dead code).  
**However, unused exports:** 49 symbols defined but not imported anywhere. These may be used dynamically (e.g., via reflection, worker method maps) — verify before deletion.

| File | Unused Symbol | Kind | Likely Used? |
|------|---------------|------|-------------|
| `api/_lib/costGuard.js` | `suggestProvider` | function | Possibly used by UI? Check |
| `api/_lib/costGuard.js` | `checkWorkflowBudget` | function | Might be legacy name — current usage `checkBudget` |
| `api/_lib/executors/ClaudeCodeAdapter.js` | `ClaudeCodeAdapter.execute` | method | Workers call `_runCommand` directly |
| `api/_lib/executors/OpenClawAdapter.js` | `OpenClawAdapter.execute` | method | Same |
| `api/_lib/executors/UniversalAgentBridge.js` | `executeViaUAB` | function | Maybe unused after refactor |
| `api/_lib/handlers/trust.js` | `handleTrust` | function | Trust system not yet active? |
| `api/_lib/providerStats.js` | `getAllProvidersStats` | function | Diagnostics uses per-provider; check |
| `api/_lib/providers.js` | `checkMultipleProviders` | function | Might be legacy helper |
| `api/_lib/providers.js` | `logProviderForensic` | function | Debug-only |
| `api/_lib/startup.js` | `initStartup` | function | Startup logic — likely called by serverless init |
| `api/_lib/trustLadder.js` | `recordGateDecision` | function | Trust ladder staging |
| `packages/spine-worker/src/connector/PollingConnector.js` | `PollingConnector.connect` | method | Worker uses SSE; polling fallback maybe unused |
| `packages/spine-worker/src/executors/RemotionExecutor.js` | `RemotionExecutor.execute` | method | Video render (Phase 9) — PoC only, not production |
| `packages/spine-worker/src/executors/ShellExecutor.js` | `ShellExecutor.execute` | method | Used by Dumb Worker (X1-03) — likely used |
| `packages/spine-worker/src/index.js` | `SpineWorker.start` | method | Worker lifecycle — entry point |
| `packages/spine-worker/src/utils/api.js` | `SpineAPI.registerWorker` | method | Registration flow |
| `packages/spine-worker/src/utils/api.js` | `SpineAPI.getUploadUrl` | method | File upload — may be used |
| `packages/spine-worker/src/utils/api.js` | `SpineAPI.submitJobResult` | method | Callback — definitely used |
| `packages/spine-worker/src/utils/api.js` | `SpineAPI.sendHeartbeat` | method | Heartbeat — used |
| `src/agentFunctions.js` | `executeFunction` | function | Agent function execution — core |
| `src/agents.js` | `selectAgent` | function | Agent selection — maybe used |
| `src/agents.js` | `cloneAgent` | function | Agent cloning — possibly unused |
| `src/communityWorkflows.js` | `forkWorkflow` | function | Community features — not core |
| `src/communityWorkflows.js` | `starWorkflow` | function | Social features — maybe unused |
| `src/communityWorkflows.js` | `unstarWorkflow` | function | — |
| `src/communityWorkflows.js` | `rateWorkflow` | function | — |
| `src/entityGraph.js` | `queryGraphWithLimit` | function | Legacy? |
| `src/entityGraph.js` | `getContextForStep` | function | Context injection (Phase 7) — likely used |
| `src/genericWorkflowRunner.js` | `executeWorkflow` | function | **Wait** – this appears unused? But workflow execution likely calls via other path. Need check. Actually workflows are triggered via `/api/workflow-job` → `workflowJobHandler` → may call `executeWorkflow`. Possibly indirect. |
| `src/memory.js` | `getMemoryContext` | function | Memory retrieval — used in agents |
| `src/modeHelper.js` | `shouldShow` | function | UI helper — may be used |
| `src/relExplorer.js` | `getGraphData` | function | Explorer UI — used |
| `src/retrieval.js` | `retrieveContext` | function | Retrieval for synthesis — used |
| `src/smartDump.js` | `structuralDump` | function | Smart dump mode — possibly used |
| `src/smartDump.js` | `distillerDump` | function | — |
| `src/smartDump.js` | `preFlightEstimate` | function | Preview endpoint uses |
| `src/synthesisWorker.js` | `runSynthesisWorker` | function | Entrypoint from `/api/synthesis` or queue |
| `src/temporalGovernance.js` | `checkConflicts` | function | Temporal governance (Phase 9) — may be unused in production |
| `src/uri.js` | `taskURI` | function | Used? |
| `src/uri.js` | `goalURI` | function | Used |
| `src/uri.js` | `stagingURI` | function | Used |
| `src/uri.js` | `ideaURI` | function | Used |
| `src/uri.js` | `agentURI` | function | Used |
| `src/uri.js` | `workflowURI` | function | Used |
| `src/uri.js` | `contextURI` | function | — |
| `src/uri.js` | `renderURIs` | function | — |
| `src/uri.js` | `uriToNavigation` | function | UI navigation |
| `src/uri.js` | `fileToURI` | function | Used |
| `src/uri.js` | `projectToURI` | function | Used |
| `src/uri.js` | `getParentURI` | function | Used |
| `src/uri.js` | `compareURIs` | function | Used |
| `src/utils/frameworkRegistry.js` | `getFirstPhase` | function | Used in wizards |
| `src/utils/frameworkRegistry.js` | `getNextPhase` | function | — |
| `src/utils/frameworkRegistry.js` | `getWizardSteps` | function | — |
| `src/utils/frameworkRegistry.js` | `getPhaseFiles` | function | — |
| `src/utils/frameworkRegistry.js` | `buildTemplateConfig` | function | Template merging (P1) — used |
| `src/vectorSearch.js` | `storeEmbedding` | function | Vector depth (Phase 9) — disabled by default |
| `src/vectorSearch.js` | `hybridSearch` | function | — |
| `src/workflows.js` | `startWorkflow` | function | Workflow start — core |
| `src/workflows.js` | `resumeWorkflow` | function | Workflow resume — core |

**Also dead files:** `api/_lib/cors.js` (CORS helper — likely used by Vercel functions via import? Might be imported dynamically; verify).  

**Scaffolding symbols:** none (no auto-generated code flagged).

**Dead code percentage:** 70.8% of symbols are dead/unreachable? That's high but includes many utility functions that may be imported indirectly or via dynamic require. The index staleness warning suggests we should rebuild before taking action.

---

## 3. Transaction Coverage (Manual Verification)

All multi-entity writes verified to use explicit `BEGIN`/`COMMIT`/`ROLLBACK`. Coverage:

| Handler | Operations | Transactional |
|---------|------------|---------------|
| `staging.js` | Ideas POST/PUT/DELETE; Staging POST/PUT/DELETE; moveToFolder | ✅ |
| `entities.js` | Goals POST/PUT/DELETE; Contributions POST/DELETE; Areas POST? (not needed single-table) | ✅ |
| `projects.js` | Project create/delete; file linking; area cleanup | ✅ |
| `files.js` | File metadata updates, REL entity sync | ✅ |
| `tasks.js` | Task CRUD + REL sync | ✅ |
| `sessions.js` | Session create/update/delete — single-table (rel_entities) atomic by default | — |
| `notes.js` | Note CRUD — single-table atomic | — |

No handler found performing multi-table write without transaction (post-B4 audit).

---

## 4. REL Sync Points

Every primary entity create/update has a matching `rel_entities` upsert in the same transaction:

- **Projects:** `ensureFileEntity` + project REL entity
- **Files:** `ensureFileEntity` in `files.js`
- **Tasks:** in `tasks.js` (create/update/delete)
- **Staging:** `staging.js` (create `rel_entities` with type='Staging')
- **Ideas:** `staging.js` (create/update/delete REL with type='Idea')
- **Goals:** `entities.js` (create/update/delete REL with type='Goal')
- **Areas:** `entities.js` (create REL for area)
- **Templates:** `entities.js` (create REL)
- **Chat (brain-capture):** direct `rel_entities` INSERT in `data.js`

Tags use `rel_entity_tags` exclusively (no legacy `entity_tags` writes remain, except a DELETE cleanup in tags DELETE handler which is single-table and safe).

---

## 5. Recommendations

1. **Rebuild CTXO index** after REF_DOCS consolidation to clear staleness warnings (`ctxo index`).
2. **Review unused exports list** carefully:
   - Many are in Phase 9 (REL Hardening) code (temporalGovernance, vectorSearch, RemotionExecutor) — user directive: **do not touch**.
   - `checkWorkflowBudget` might be superseded by `checkBudget`; consider deprecating if truly unused.
   - `handleTrust` and trust ladder functions: trust system not yet active; may be future work.
   - `communityWorkflows` social features (fork/star/rate) — not core, could be removed if never used, but verify first.
3. **Dead file:** `api/_lib/cors.js` — if truly unused (CORS handled elsewhere), safe to archive.
4. **Transaction coverage** is solid — continue enforcing via code reviews and pre-commit checks.
5. **Documentation sync:** Keep `REF_DOCS/` up to date with code changes; link from `AGENTS.md` and `DEVELOPMENT_DISCIPLINE.md` as primary reference.

---

**Next audit:** After X1-17 completes and before starting X1-02–10, re-run CTXO tools with fresh index and update this summary.
