# Ctxo Baseline Audit Report
**Date:** 2026-05-01
**Command:** `ctxo_get_symbol_importance --limit 20`

## Top 20 Most Important Symbols (by PageRank)

| Rank | Symbol | File | Score | Importers | Description |
|------|--------|------|--------|-----------|-------------|
| 1 | `generateURI` | `src/uri.js` | 0.007273 | 10 | Core URI generation function - most critical |
| 2 | `getFramework` | `src/utils/frameworkRegistry.js` | 0.003997 | 4 | Framework configuration lookup |
| 3 | `SpineAPI.request` | `packages/spine-worker/src/utils/api.js` | 0.003042 | 4 | Worker API communication |
| 4 | `workflowAction` | `src/communityWorkflows.js` | 0.003042 | 4 | Community workflow actions |
| 5 | `parseURI` | `src/uri.js` | 0.002998 | 4 | URI parsing function |
| 6 | `getPhaseConfig` | `src/utils/frameworkRegistry.js` | 0.00216 | 3 | Phase configuration lookup |
| 7 | `getMonthlySpend` | `api/_lib/costGuard.js` | 0.002028 | 1 | Cost tracking function |
| 8 | `SSEConnector.connect` | `packages/spine-worker/src/connector/SSEConnector.js` | 0.002003 | 1 | Server-sent events connection |
| 9 | `getAgents` | `src/agents.js` | 0.001654 | 2 | Agent registry function |
| 10 | `checkBudget` | `api/_lib/costGuard.js` | 0.001573 | 2 | Budget checking logic |

## Key Insights

- **URI functions dominate top ranks** - indicates REL system is central to architecture
- **Framework registry heavily used** - confirms multi-framework support is active
- **Cost guard functions appear** - billing/cost management is integrated
- **Worker communication critical** - Brain-Worker split is working as designed

## Recommendations

1. **Protect URI functions** - these are architectural foundations
2. **Monitor framework registry** - high usage suggests active feature
3. **Audit cost guard usage** - ensure all AI calls go through cost tracking
4. **Document worker API patterns** - these are cross-cutting concerns