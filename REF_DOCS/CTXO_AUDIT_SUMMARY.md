# CTXO Codebase Audit Summary (Fresh Index)

**Date:** 2026-05-03 (post X1-17, index rebuilt)  
**Branch:** S2-00-complete  
**Index:** 545 symbols (1158 files indexed)  
**Dead code %:** 70.1% (mostly unused exports, likely dynamic)  
**Drift events:** 0 | **Boundary violations:** 1 (low confidence)

---

## 1. Symbol Importance (Top 20 by PageRank)

| Rank | Symbol (file::name::kind) | In-Deg | Out-Deg | Notes |
|------|---------------------------|--------|---------|-------|
| 1 | `src/uri.js::generateURI::function` | 12 | 0 | Core URI generator — used everywhere |
| 2 | `src/utils/frameworkRegistry.js::getFramework::function` | 4 | 1 | Framework lookup — central config |
| 3 | `packages/spine-worker/src/utils/api.js::SpineAPI.request::method` | 4 | 0 | Worker HTTP client — backbone of worker comms |
| 4 | `src/communityWorkflows.js::workflowAction::function` | 4 | 2 | Workflow trigger from UI |
| 5 | `src/uri.js::parseURI::function` | 4 | 0 | URI parser — widely used |
| 6 | `src/utils/frameworkRegistry.js::getPhaseConfig::function` | 3 | 1 | Phase config accessor |
| 7 | `api/_lib/costGuard.js::getMonthlySpend::function` | 1 | 1 | Cost tracking |
| 8 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.connect::method` | 1 | 2 | Worker SSE connection |
| 9 | `src/lib/chunking.js::sha256::function` | 1 | 0 | Chunk dedup hash — critical for synthesis |
| 10 | `src/agents.js::getAgents::function` | 2 | 4 | Agent registry |
| 11 | `api/_lib/costGuard.js::checkBudget::function` | 2 | 1 | Budget enforcement before LLM calls |
| 12 | `src/smartDump.js::estimateTokens::function` | 2 | 0 | Token estimation for cost preview |
| 13 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.startHeartbeat::method` | 1 | 0 | Worker heartbeat |
| 14 | `packages/spine-worker/src/connector/SSEConnector.js::SSEConnector.scheduleReconnect::method` | 1 | 1 | Reconnect logic |
| 15 | `src/utils/tasksMdSync.js::generateTasksMarkdown::function` | 1 | 1 | TASKS.md generation |
| 16 | `src/utils/tasksMdSync.js::parseTaskLine::function` | 1 | 0 | TASKS.md parser |
| 17 | `src/entityGraph.js::queryGraph::function` | 2 | 0 | Core graph query |
| 18 | `src/deduplicationEngine.js::DeduplicationEngine.normalizeTitle::method` | 1 | 0 | Dedup title normalization |
| 19 | `src/uri.js::projectURI::function` | 2 | 1 | Project URI builder |
| 20 | `packages/spine-worker/src/index.js::SpineWorker.reportResult::method` | 1 | 0 | Worker result callback |

**Interpretation:** The core graph framework (uri, frameworkRegistry), worker communication (SpineAPI, SSEConnector), synthesis (chunking, dedup, smartDump), and task sync are the most central components. Changes to these require blast radius analysis.

---

## 2. Dead Code Candidates

**Truly dead (0 importers):**

| Symbol | File | Why likely dead |
|--------|------|-----------------|
| `getHealthScore` | `src/relExplorer.js` | Not referenced anywhere; explorer uses other metrics |

**Dead files:** `.kilo/plans/seed-templates.js` — appears to be a one-off script; archive if not needed.

**Unused exports (49 items)** — may be used dynamically or via reflection:

- `suggestProvider`, `checkWorkflowBudget` (costGuard) — possibly legacy; current code uses `checkBudget`
- `ClaudeCodeAdapter.execute`, `OpenClawAdapter.execute`, `UniversalAgentBridge.executeViaUAB` — workers call internal `_runCommand` directly
- `handleTrust` (trust.js) — trust system not active yet
- `getAllProvidersStats` (providerStats) — diagnostics uses per-provider
- `checkMultipleProviders`, `logProviderForensic` (providers) — maybe legacy helpers
- `initStartup` (startup.js) — serverless init may call indirectly; verify
- `recordGateDecision` (trustLadder) — trust ladder stubbing
- `PollingConnector.connect` — worker uses SSE; polling fallback maybe unused
- `RemotionExecutor.execute` — video render PoC (X1-02) — **do not touch** (Phase 9 area)
- `ShellExecutor.execute` — used by Dumb Worker (X1-03) — likely used
- `SpineWorker.start`, `SpineAPI.registerWorker`, `SpineAPI.getUploadUrl`, `SpineAPI.submitJobResult`, `SpineAPI.sendHeartbeat` — worker lifecycle — verify usage (some definitely used)
- `executeFunction` (agentFunctions.js) — agent function execution — core?
- `selectAgent`, `cloneAgent` (agents.js) — agent selection — verify
- Community workflows: `forkWorkflow`, `starWorkflow`, `unstarWorkflow`, `rateWorkflow` — not core, could be removed if unused
- `queryGraphWithLimit`, `getContextForStep` (entityGraph) — Phase 7 context injection — likely used
- `executeWorkflow` (genericWorkflowRunner.js) — may be called indirectly via workflow-job handler
- `getMemoryContext` (memory.js) — used in agents?
- `shouldShow` (modeHelper.js) — UI helper
- `getGraphData` (relExplorer.js) — explorer UI — used
- `retrieveContext` (retrieval.js) — synthesis retrieval — used
- `structuralDump`, `distillerDump`, `preFlightEstimate` (smartDump.js) — smart dump modes; preview uses preFlightEstimate
- `runSynthesisWorker` (synthesisWorker.js) — entrypoint
- `checkConflicts` (temporalGovernance.js) — Phase 9 temporal — **do not touch**
- `taskURI`, `goalURI`, `stagingURI`, `ideaURI`, `agentURI`, `workflowURI`, `contextURI`, `renderURIs`, `uriToNavigation`, `fileToURI`, `projectToURI`, `getParentURI`, `compareURIs` (uri.js) — many are used; verify each
- `getFirstPhase`, `getNextPhase`, `getWizardSteps`, `getPhaseFiles`, `buildTemplateConfig` (frameworkRegistry) — some may be legacy
- `tailLogs` (synthesisLogger.js) — logging utility
- `syncMdToTasks`, `queueSync` (tasksMdSync.js) — TASKS.md sync — used
- `storeEmbedding`, `hybridSearch` (vectorSearch.js) — Phase 9 vector — **do not touch**
- `startWorkflow`, `resumeWorkflow` (workflows.js) — core workflow control

**Recommendation:** Review the unused exports list with the team before removal; many are likely used via indirect mechanisms (e.g., worker method maps, reflection, or UI event handlers). Do not delete anything in Phase 9 (temporalGovernance, vectorSearch, RemotionExecutor) per user directive.

---

## 3. Transaction Coverage (Re-Verified)

All multi-entity writes still transactional post-B4:

| Handler | Operations Covered |
|---------|-------------------|
| `staging.js` | Ideas/Staging POST/PUT/DELETE; moveToFolder (file move + REL) |
| `entities.js` | Goals POST/PUT/DELETE; Contributions POST/DELETE; Areas (single-table) |
| `projects.js` | Project CRUD, file linking, import, delete cascade |
| `files.js` | File metadata updates + REL sync |
| `tasks.js` | Task CRUD + TASKS.md sync (deferred) + REL sync |
| `sessions.js` | Session CRUD — single-table (rel_entities) atomic by default |
| `notes.js` | Note CRUD — single-table atomic |
| `relApprove.js` | Approval moves entity from pending to complete — transactional |

No regressions detected.

---

## 4. REL Sync Points

Each primary entity create/update/delete is paired with corresponding `rel_entities` entry in the same transaction:

| Entity | Handler | Sync Method |
|--------|---------|-------------|
| Project | `projects.js` | `ensureFileEntity` + project REL |
| File | `files.js` | `ensureFileEntity` |
| Task | `tasks.js` | direct `rel_entities` upsert |
| Staging | `staging.js` | direct `rel_entities` upsert (type='Staging') |
| Idea | `staging.js` | direct `rel_entities` upsert (type='Idea') |
| Goal | `entities.js` | direct `rel_entities` upsert (type='Goal') |
| Area | `entities.js` | direct `rel_entities` upsert (type='Area') |
| Template | `entities.js` | direct `rel_entities` upsert (type='Template') |
| Chat (brain-capture) | `data.js` | direct INSERT with `status='pending_synthesis'` |

Tags: exclusively via `rel_entity_tags` (no legacy `entity_tags` writes).

---

## 5. Recommendations

1. **Refresh CTXO index regularly** — after substantial merges, run `ctxo index` to keep symbol index current.
2. **Review unused exports** — categorize into:
   - Legacy (remove): `suggestProvider`, `checkWorkflowBudget`, `handleTrust`, `getAllProvidersStats`, `checkMultipleProviders`, `logProviderForensic`, `initStartup` (maybe), `recordGateDecision` (maybe), community workflows if unused.
   - Dynamic usage (keep): worker executors (`execute` methods, `SpineAPI.*`), URI helpers, `getHealthScore` (dead — remove).
3. **Dead file:** `.kilo/plans/seed-templates.js` — archive or delete if not needed.
4. **Maintain REF_DOCS/** — update after any endpoint or schema change; treat as living reference.
5. **Proceed with X1 deferred** — X1-02–10, X1-13–15, X1-16 can be tackled now that docs are stabilized; prioritize X1-13 (Brain Dump limits) if not already satisfied.

---

**Next:** After X1-17 final sign-off, resume deferred tickets. Before starting any, verify `REF_DOCS/` matches reality and update if needed.