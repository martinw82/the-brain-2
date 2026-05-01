# Dead Code Analysis Report
**Date:** 2026-05-01  
**Command:** `ctxo_find_dead_code --includeTests false`

## Summary Statistics
- **Total symbols analyzed:** 447
- **Reachable symbols:** 131 (29.3%)
- **Dead symbols:** 316 (70.7%)
- **Dead files:** 93
- **Unused exports:** 60+

## Critical Dead Code Findings

### Completely Dead Files (Zero Importers)
- `api/_lib/cors.js` - CORS handling (getCorsHeaders function)
- `api/_lib/crypto.js` - Cryptographic utilities
- `api/_lib/executors/MCPAdapter.js` - MCP executor (never used)
- `packages/spine-worker/src/connector/SSEConnector.js` - SSE connector
- `remotion/poc/composition.tsx` - Remotion proof-of-concept
- Many API handlers: admin.js, auth.js, files.js, notifications.js, sessions.js, etc.

### Major Unused Exports (High Impact)

#### Cost Guard Functions
- `suggestProvider` - Provider recommendation logic
- `checkWorkflowBudget` - Workflow-level budget checking

#### Executor Methods (Critical)
- `ClaudeCodeAdapter.execute` - Claude Code execution path
- `OpenClawAdapter.execute` - OpenClaw execution path
- `UniversalAgentBridge.executeViaUAB` - Universal bridge execution

#### Provider Functions
- `getAllProvidersStats` - Provider statistics aggregation
- `checkMultipleProviders` - Multi-provider health checks
- `logProviderForensic` - Provider debugging logs

#### Core System Functions
- `executeFunction` (agentFunctions.js) - Function execution
- `selectAgent` (agents.js) - Agent selection logic
- `cloneAgent` (agents.js) - Agent cloning
- `runSynthesisWorker` (synthesisWorker.js) - Synthesis execution

## Analysis

### Why So Much Dead Code? (70.7%)
1. **Rapid prototyping** - Many functions created but never integrated
2. **Abandoned features** - Executors, connectors, and adapters for unused services
3. **API consolidation** - Old handlers replaced by unified data.js router
4. **Worker architecture changes** - Spine worker components no longer used
5. **Proof-of-concepts** - Remotion, MCP, SSE connectors never productionized

### Immediate Action Items
1. **Safe to remove immediately:**
   - `cors.js`, `crypto.js` - unused utilities
   - MCP executor, SSE connector - abandoned integrations
   - Remotion POC - experimental code

2. **Need investigation:**
   - Cost guard functions - are these truly unused or called dynamically?
   - Executor methods - are these alternative execution paths?
   - Provider functions - part of larger provider management system?

3. **High-risk to remove:**
   - API handlers - might be called via dynamic routing
   - Core system functions - could be called via reflection or configuration

### Recommendations
1. **Create removal plan** - Start with obviously safe files (cors.js, crypto.js)
2. **Audit dynamic calls** - Check for Function constructor, eval, or reflection usage
3. **Preserve in git history** - Don't lose potentially useful code, just clean active codebase
4. **Update CODE_ATLAS** - Remove dead symbols from living documentation

### Cleanup Priority
- **High:** cors.js, crypto.js, MCPAdapter.js, SSEConnector.js, Remotion POC
- **Medium:** Unused exports in costGuard, providers, executors
- **Low:** API handlers (investigate dynamic routing first)
- **Never:** Core functions without 100% certainty