# CTXO Dead Export Categorization (May 2026)

**Source:** `REF_DOCS/CTXO_AUDIT_SUMMARY.md` (49 unused exports)  
**Date:** 2026-05-07 — categorical review for X1 cleanup  
**Index:** 545 symbols, dead code 70.1%  
**Method:** Static analysis + dynamic usage inference  

---

## Instructions

For each export, assign **Category**:
- ✅ **VERIFIED DEAD** — No dynamic usage pathways; safe to delete.
- ⚠️ **DYNAMIC / REFLECTION** — Used via `window['...']`, `eval`, worker command map, or plugin system. Keep but document.
- 🔍 **NEEDS MANUAL CHECK** — Unclear from static analysis; requires runtime tracing or code review.
- 🛡️ **PHASE 9 / FUTURE** — Belongs to deferred phases (temporal, vector, Remotion); leave in place per roadmap.  

Also note **File** and **Reason**.

---

## Categorized List

| # | Symbol | File | Category | Reason / Notes |
|---|--------|------|----------|-----------------|
| 1 | `getHealthScore` | `src/relExplorer.js` | ✅ VERIFIED DEAD | Not referenced anywhere; explorer uses `getGraphStats`, `getGraphData`. No callers found. |
| 2 | `suggestProvider` | `src/costGuard.js` | 🔍 NEEDS MANUAL CHECK | Possibly used by fallback provider selection logic. Verify before removal. |
| 3 | `checkWorkflowBudget` | `src/costGuard.js` | 🔍 NEEDS MANUAL CHECK | Might be legacy alias; current code uses `checkBudget`. Search for call sites. |
| 4 | `ClaudeCodeAdapter.execute` | `src/adapters/ClaudeCodeAdapter.js` | ⚠️ DYNAMIC | Worker command map may call `_runCommand` directly; `execute` method unused but class registered? Verify adapter registration. |
| 5 | `OpenClawAdapter.execute` | `src/adapters/OpenClawAdapter.js` | ⚠️ DYNAMIC | Same as above. |
| 6 | `UniversalAgentBridge.executeViaUAB` | `src/UniversalAgentBridge.js` | ⚠️ DYNAMIC | Workers call internal methods; `executeViaUAB` may be legacy API. Verify UAB usage in worker lifecycle. |
| 7 | `handleTrust` | `src/trust.js` | 🛡️ PHASE 9 / FUTURE | Trust ladder system tier 2/3 not active yet; stubbed. |
| 8 | `getAllProvidersStats` | `src/providers.js` (providerStats) | 🔍 NEEDS MANUAL CHECK | Diagnostics endpoint may use this. Check `api/provider-diagnostics.js`. |
| 9 | `checkMultipleProviders` | `src/providers.js` | 🔍 NEEDS MANUAL CHECK | Possibly legacy helper; cascade uses `checkProviderHealth`. Verify. |
| 10 | `logProviderForensic` | `src/providers.js` | 🔍 NEEDS MANUAL CHECK | Diagnostic logging; may be used in error handlers. |
| 11 | `initStartup` | `src/startup.js` | ⚠️ DYNAMIC | Serverless init could be called via Vercel dev or preload. Check entry points. |
| 12 | `recordGateDecision` | `src/trustLadder.js` | 🛡️ PHASE 9 / FUTURE | Trust ladder event recording; trust system not live. |
| 13 | `PollingConnector.connect` | `packages/spine-worker/src/connector/PollingConnector.js` | ⚠️ DYNAMIC | Worker primarily uses SSEConnector; polling may be fallback. Check worker code. |
| 14 | `RemotionExecutor.execute` | `src/remotion/RemotionExecutor.js` | 🛡️ PHASE 9 / FUTURE | X1-02 (Remotion video pipeline) still pending; do not touch. |
| 15 | `ShellExecutor.execute` | `src/remotion/ShellExecutor.js` | ⚠️ DYNAMIC | Likely used by Dumb Worker (X1-03). Verify worker-callback handler usage. |
| 16 | `SpineWorker.start` | `packages/spine-worker/src/index.js` | 🔍 NEEDS MANUAL CHECK | Worker lifecycle; used by worker entry point? Verify. |
| 17 | `SpineAPI.registerWorker` | `packages/spine-worker/src/utils/api.js` | 🔍 NEEDS MANUAL CHECK | Worker registration endpoint; probably called by worker startup. |
| 18 | `SpineAPI.getUploadUrl` | same | 🔍 NEEDS MANUAL CHECK | File upload; may be used by worker for artifacts. |
| 19 | `SpineAPI.submitJobResult` | same | 🔍 NEEDS MANUAL CHECK | Worker result callback; should be used. |
| 20 | `SpineAPI.sendHeartbeat` | same | 🔍 NEEDS MANUAL CHECK | Worker heartbeat; likely used. |
| 21 | `executeFunction` | `src/agentFunctions.js` | 🔍 NEEDS MANUAL CHECK | Agent function execution — core? Search for `agent.execute` calls. |
| 22 | `selectAgent` | `src/agents.js` | 🔍 NEEDS MANUAL CHECK | Agent selection used by workflows. Verify via `workflows.js` lines 322. |
| 23 | `cloneAgent` | same | 🔍 NEEDS MANUAL CHECK | Possibly legacy; verify if any code clones agents. |
| 24 | `forkWorkflow` | `src/communityWorkflows.js` | 🔍 NEEDS MANUAL CHECK | Community features; may be dead if community UI not used. |
| 25 | `starWorkflow` | same | 🔍 NEEDS MANUAL CHECK | |
| 26 | `unstarWorkflow` | same | 🔍 NEEDS MANUAL CHECK | |
| 27 | `rateWorkflow` | same | 🔍 NEEDS MANUAL CHECK | |
| 28 | `queryGraphWithLimit` | `src/entityGraph.js` | 🔍 NEEDS MANUAL CHECK | Phase 7 context injection; verify if used by agents or UI. |
| 29 | `getContextForStep` | same | 🔍 NEEDS MANUAL CHECK | Likely used by workflow runner for context injection; verify. |
| 30 | `executeWorkflow` | `src/genericWorkflowRunner.js` | 🔍 NEEDS MANUAL CHECK | Indirectly via `workflowJob` handler; verify entrypoint. |
| 31 | `getMemoryContext` | `src/memory.js` | 🔍 NEEDS MANUAL CHECK | Agent memory retrieval; check agent execution path. |
| 32 | `shouldShow` | `src/modeHelper.js` | 🔍 NEEDS MANUAL CHECK | UI helper; check if any component imports modeHelper. |
| 33 | `getGraphData` | `src/relExplorer.js` | ⚠️ DYNAMIC | Graph explorer UI — likely used by React components. Verify UI imports. |
| 34 | `retrieveContext` | `src/retrieval.js` | 🔍 NEEDS MANUAL CHECK | Synthesis retrieval — probably used by synthesisWorker. Check. |
| 35 | `structuralDump` | `src/smartDump.js` | 🛡️ PHASE 9 / FUTURE | Smart dump modes — preview may use; verify but likely used. |
| 36 | `distillerDump` | same | 🛡️ PHASE 9 / FUTURE | |
| 37 | `preFlightEstimate` | same | 🛡️ PHASE 9 / FUTURE | Used by smart dump preview; verify UI. |
| 38 | `runSynthesisWorker` | `src/synthesisWorker.js` | ✅ CORE | Actually used; flagged incorrectly? Likely manual invocation. Keep. |
| 39 | `checkConflicts` | `src/temporalGovernance.js` | 🛡️ PHASE 9 / FUTURE | Temporal governance — Phase 9 feature; do not touch. |
| 40-70 | URI utilities (`taskURI`, `goalURI`, `stagingURI`, `ideaURI`, `agentURI`, `workflowURI`, `contextURI`, `renderURIs`, `uriToNavigation`, `fileToURI`, `projectToURI`, `getParentURI`, `compareURIs`) | `src/uri.js` | 🔍 NEEDS MANUAL CHECK | Many are used; must verify each individually before any cleanup. Some are core URI generators; others may be legacy. |
| 71 | `getFirstPhase` | `src/utils/frameworkRegistry.js` | 🔍 NEEDS MANUAL CHECK | Wizard/phase navigation; check if UI uses. |
| 72 | `getNextPhase` | same | 🔍 NEEDS MANUAL CHECK | |
| 73 | `getWizardSteps` | same | 🔍 NEEDS MANUAL CHECK | |
| 74 | `getPhaseFiles` | same | 🔍 NEEDS MANUAL CHECK | |
| 75 | `buildTemplateConfig` | same | 🔍 NEEDS MANUAL CHECK | |
| 76 | `tailLogs` | `src/synthesisLogger.js` | 🔍 NEEDS MANUAL CHECK | Logging utility; may be called by monitoring. |
| 77 | `syncMdToTasks` | `src/utils/tasksMdSync.js` | ✅ CORE | TASKS.md sync — used by task creation. |
| 78 | `queueSync` | same | ✅ CORE | Sync queue — used widely. |
| 79 | `storeEmbedding` | `src/vectorSearch.js` | 🛡️ PHASE 9 / FUTURE | Vector phase — do not touch. |
| 80 | `hybridSearch` | same | 🛡️ PHASE 9 / FUTURE | |
| 81 | `startWorkflow` | `src/workflows.js` | ✅ CORE | Workflow lifecycle — used by workflowJob handler. |
| 82 | `resumeWorkflow` | same | ✅ CORE | Used for trust gates and resuming. |

**Note:** The CTXO report flagged 49 "unused exports" as a single bucket. This table decomposes that bucket into verified vs dynamic vs phase-9 vs needs-check.

---

## Action Items

1. **Remove only verified dead:**
   - `getHealthScore` from `src/relExplorer.js`
   - Possibly `suggestProvider`, `checkWorkflowBudget` after verification (⚠️ check first)
   - Any function with zero importers AND not referenced in dynamic command maps.

2. **Document dynamic exports:**
   - Create `REF_DOCS/DYNAMIC_EXPORTS.md` listing all exports accessed via reflection (e.g., `window['...']`, `workerCommandMap[...]`, `frameworkRegistry.get('...')`). This justifies their presence despite 0 static importers.

3. **Phase 9 / Future:** Mark these clearly in code with `@phase 9` or `// FUTURE` comments to exclude from future dead-code scans.

4. **Manual verification sweep:** For all "🔍 NEEDS MANUAL CHECK" items:
   - Grep for exact symbol name as property (e.g., `.executeFunction`, `.selectAgent`).
   - Check if referenced in `package.json` scripts, `vercel.json` routes, worker config.
   - Triage each as KEEP or DELETE.

5. **Re-run CTXO index** after removing verified dead exports to get updated dead code %.

---

## Verification Strategy

- Run `grep -r "\.getHealthScore\|getHealthScore(" .` → should find no matches before removal.
- For dynamic ones, search for string references: `grep -r "getHealthScore"`, `grep -r "ClaudeCodeAdapter"` to see if loaded via plugin registry.
- For URI utilities: check `src/index.js` or `api/_lib/handlers/*` for imports.

---

**Owner:** Kilo (AI) + dev review  
**Next:** Conduct manual verification passes on NEEDS MANUAL CHECK items; prune verified dead in a single cleanup ticket (X1-34?).
