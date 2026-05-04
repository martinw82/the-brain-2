# CODE ATLAS — Project Code Dictionary

> **SESSION CONTEXT** (auto-maintained — last updated: 2026-05-04)
> - Phase: X1 cleanup deferred work (docs consolidation + root reorganisation complete)
> - Last Completed: X1-18 repository clean, X1-19 capture limit 100KB enforced [DEV_LOG#2026-05-04]
> - Active Ticket: None (manual QA / user-directed phase)
> - Next Planned: None (awaiting user direction: X1-02 Remotion, X1-03 Dumb Worker, X1-16 AICoach removal, or site walkthrough)
> - Critical Path (PageRank top 5): `uri.js::generateURI` → `frameworkRegistry::getFramework` → `SpineAPI.request` → `communityWorkflows.workflowAction` → `uri.js::parseURI`
> - Open Issues (from PAIN_LOG): PHASE_INDEX corrupted (delete), pre-commit scan slow on bulk moves, CTXO dead exports review needed
> - Health: 70% dead exports (mostly dynamic), 1 low-confidence boundary violation; REL sync coverage full (B4 verified)
> - Mission: Build a super AI agent & project management harness, fully context-aware via REL graph
>
> **Important:** Only the block above is auto-updated by the agent at session end. The remainder of this document is **locked** — any proposed change must be user-confirmed. Sections flagged with (!) may need attention (see PAIN_LOG).
>
> ---

## Table of Contents

1. [Feature → Implementation Map](#1-feature--implementation-map)
2. [Module Responsibility Map](#2-module-responsibility-map)
3. [Reusable Component Catalog](#3-reusable-component-catalog)
4. [Dependency Graph (Critical Flows)](#4-dependency-graph-critical-flows)
5. [Brain-Worker Boundary Map](#5-brain-worker-boundary-map)
6. [Data Flow Reference](#6-data-flow-reference)
7. [Common Reuse Patterns](#7-common-reuse-patterns)
8. [Ctxo Command Reference](#8-ctxo-command-reference)

---

## 1. Feature → Implementation Map

| Feature | Primary Module | Key Symbols | Related Files | REL Types | Ctxo Notes |
|---------|----------------|-------------|---------------|-----------|------------|
| **URI Generation** | `src/uri.js` | `generateURI()`, `parseURI()` | Core utility | All entities | **Most critical** (PageRank: 0.007273, 10 importers) |
| **Framework Registry** | `src/utils/frameworkRegistry.js` | `getFramework()`, `getPhaseConfig()` | Project creation | Projects | **High usage** (4 importers each) |
| **Task Modal (Create/Edit)** | `src/components/panels/BrainTabsPanel.jsx` + `TheBrain.jsx` | modal state, `handleEdit`, `updateTask()` | UI: BrainTabsPanel, TheBrain, TasksPanel, useTaskOps | Task | Recent changes (HEAD~10); now supports edit via `updateTask` |
| **Task CRUD API** | `api/_lib/handlers/tasks.js` | `handleTasks()` — POST/PUT/DELETE | Core task operations | Task (tasks table + rel_entities) | Dual-write: all mutations sync to both `tasks` and `rel_entities`; calls `queueSync()` for TASKS.md |
| **TASKS.md Sync** | `src/utils/tasksMdSync.js` | `syncTasksToMd()`, `syncMdToTasks()`, `queueSync()` | Task management | Task | Debounced (2s); invoked on create/complete/update/delete |
| **Synthesis Worker** | `src/synthesisWorker.js` | `runSynthesisWorker()` ⚠️ | Smart Dump engine | Chat, Task, Note, Goal | **Dead export** - investigate usage |
| **Deduplication Engine** | `src/deduplicationEngine.js` | `checkDuplicates()`, `performMerge()` | Entity processing | All entities | Active in synthesis pipeline |
| **Contradiction Resolver** | `src/contradictionResolver.js` | `check()`, `resolve()` | Entity conflicts | All entities | Active in synthesis pipeline |
| **Cost Guard** | `api/_lib/costGuard.js` | `checkBudget()`, `getMonthlySpend()` | AI usage tracking | Revenue_Event | **Critical** (2 importers) |
| **Worker API** | `packages/spine-worker/src/utils/api.js` | `SpineAPI.request()` | Brain-Worker comms | Workflows | **Cross-cutting** (4 importers) |
| **REL Graph Queries** | `src/entityGraph.js` | `queryGraph()` | Data access | All entities | **Foundation** (2 importers) |
| **AI Provider Mgmt** | `api/_lib/providers.js` | `checkProviderHealth()` ⚠️ | LLM orchestration | Workflows | **Dead export** - part of larger system? |
| **Agent Execution** | `api/agents.js` | `handler()` | LLM calls | Workflows | Recent changes (HEAD~10) |
| **AI Usage Logging** | `api/ai.js` | `handler()` | Cost tracking | Revenue_Event | Recent changes (HEAD~10) |
| **Data Router** | `api/data.js` | `handler()` | API gateway | All | Recent changes (HEAD~10) |

---

## 2. Module Responsibility Map

### Brain Layer (Decision & Orchestration)
**Role:** Owns workflow definitions, relational links, adaptive modes, Trust Ladder, Cost Guard, permanent state.

| Module | Responsibility | Key Functions | Dependencies |
|--------|----------------|----------------|--------------|
| `src/TheBrain.jsx` | Main state container, context provider | State management, UI coordination | All UI components |
| `src/workflows.js` | Workflow definitions (JSON) | `startWorkflow()`, `resumeWorkflow()` ⚠️ | Dead exports - investigate |
| `src/entityGraph.js` | REL graph queries | `queryGraph()`, `queryGraphWithLimit()` ⚠️ | Dead export - check usage |
| `src/memory.js` | Persistent memory | `getMemoryContext()` ⚠️ | Dead export - dynamic calls? |
| `src/temporalGovernance.js` | Time-based logic | `checkConflicts()` ⚠️ | Dead export - unused? |
| `src/workflowLearning.js` | Adaptive workflows | - | Minimal dependencies |

### Worker Layer (Execution)
**Role:** Executes LLM calls, file operations, external APIs. Reports back to Brain.

| Module | Responsibility | Key Functions | Dependencies |
|--------|----------------|----------------|--------------|
| `src/synthesisWorker.js` | Smart Dump processing | `runSynthesisWorker()` ⚠️ | Dead export - main entry point? |
| `src/agentFunctions.js` | Agent tool definitions | `executeFunction()` ⚠️ | Dead export - dynamic execution? |
| `src/lib/chunking.js` | Text chunking | Active | Synthesis pipeline |
| `src/deduplicationEngine.js` | Entity deduplication | Active | Synthesis pipeline |
| `src/contradictionResolver.js` | Conflict resolution | Active | Synthesis pipeline |

### API Layer (Request Handlers)
**Role:** Thin handlers that validate requests and call services.

| Module | Responsibility | Key Functions | Route |
|--------|----------------|----------------|-------|
| `api/data.js` | Main data router | `handler()` | `/api/data` |
| `api/agents.js` | Agent execution | `handler()` | `/api/agents` |
| `api/ai.js` | AI usage tracking | `handler()` | `/api/ai` |
| `api/projects.js` | Project CRUD | - | `/api/projects` |
| `api/worker.js` | Worker polling | - | `/api/worker` |
| `api/workflow-job.js` | Job queue | - | `/api/workflow-job` |
| `api/worker-callback.js` | Result callbacks | - | `/api/worker-callback` |

### Frontend UI (Presentation)
**Role:** Renders state, delegates business logic to hooks/utilities.

| Module | Responsibility | Key Components |
|--------|----------------|----------------|
| `src/components/panels/` | Main UI panels | BrainTabsPanel, TasksPanel, SynthesisInboxTab |
| `src/components/SmartDumpPanel/` | Synthesis UI | CaptureTab, QueuedTab, ReviewTab |
| `src/hooks/` | Business logic hooks | useTaskOps, useStagingOps, useTagOps |

### Utilities & Services
**Role:** Pure functions, cross-cutting concerns.

| Module | Responsibility | Key Exports |
|--------|----------------|-------------|
| `src/utils/tasksMdSync.js` | TASKS.md bidirectional sync | Active |
| `src/smartDump.js` | Dump parsing | `estimateTokens()`, `structuralDump()` ⚠️ |
| `src/uri.js` | URI generation/parsing | **Critical** - foundation |
| `src/utils/frameworkRegistry.js` | Framework configuration | **High usage** |
| `api/_lib/costGuard.js` | Cost management | **Critical** |

---

## 3. Reusable Component Catalog

### React Hooks (Business Logic)

| Hook | Purpose | Used In | Status |
|------|---------|---------|--------|
| `useTaskOps` | Task CRUD + REL sync | TasksPanel, BrainTabsPanel | ✅ Active |
| `useStagingOps` | Staging area management | BrainTabsPanel, StagingTab | ✅ Active |
| `useProjectLifecycle` | Project creation/bootstrap | BrainTabsPanel, BootstrapWizard | ✅ Active |
| `useSessionOps` | Session/chat management | BrainTabsPanel, HubEditor | ✅ Active |
| `useTagOps` | REL tag management | QuickTagRow, MetadataEditor | ✅ Active |
| `useDataSync` | Background polling | SynthesisInboxTab, SmartDumpPanel | ✅ Active |
| `useAI` | LLM provider abstraction | ProviderTest, SmartDump | ✅ Active |
| `useFileCrud` | File operations | HubEditorPanel | ✅ Active |
| `useMetadata` | File metadata | MetadataEditor | ✅ Active |
| `useNotifications` | UI notifications | Various components | ✅ Active |

### Utility Functions

| Utility | Purpose | Consumers | Status |
|---------|---------|-----------|--------|
| `generateURI()` | Core URI builder | All entity creation | ✅ **Critical** |
| `parseURI()` | URI parsing | Navigation, routing | ✅ **High usage** |
| `syncTasksToMd()` | File sync (tasks→MD) | Task approval handlers | ✅ Active |
| `syncMdToTasks()` | File sync (MD→tasks) | Manual sync, cron | ✅ Active |
| `checkDuplicates()` | Entity deduplication | Synthesis worker | ✅ Active |
| `performMerge()` | Entity merging | Synthesis worker | ✅ Active |
| `checkBudget()` | Cost validation | AI usage tracking | ✅ **Critical** |

### UI Components

| Component | Role | Props | Status |
|-----------|------|-------|--------|
| `EntityApprovalCard` | Review single entity | entity, onApprove, onDismiss | ✅ Active |
| `PendingChatCard` | Queued synthesis item | chat, onProcess | ✅ Active |
| `ProjectDropdown` | Project selector | value, onChange, locked | ✅ Active |
| `BulkActionBar` | Multi-select actions | selectedItems, actions | ✅ Active |

---

## 4. Dependency Graph (Critical Flows)

### Task Creation → DB → TASKS.md Sync
```
User clicks "Add Task" in BrainTabsPanel
  ↓ useTaskOps.addTask()
    ↓ POST /api/tasks → api/_lib/handlers/tasks.js::handleTasks()
      ↓ INSERT INTO tasks (UI table)
      ↓ INSERT INTO rel_entities (type=Task, domain=action_item)
      ↓ queueSync() → src/utils/tasksMdSync.js::syncTasksToMd()
        ↓ UPSERT project_files (TASKS.md content)
```
**Critical dependencies:** BrainTabsPanel → useTaskOps → tasks handler → tasksMdSync
**Ctxo blast radius:** All components must stay in sync

### Synthesis Pipeline (Capture → Process → Review)
```
SmartDumpPanel.CaptureTab submit
  ↓ POST /api/data?resource=brain-capture
    ↓ api/_lib/handlers/notes.js::createChat()
      ↓ INSERT rel_entities (type=Chat, status=pending_synthesis)
        ↓ synthesisWorker.runSynthesisWorker() [polled]
          ↓ chunking.js::chunkChat()
            ↓ providers.js::cascadeLLMCall()
              ↓ deduplicationEngine.js::checkDuplicates()
                ↓ contradictionResolver.js::check()
                  ↓ INSERT rel_entities (derived entities)
                    ↓ queueSync() → TASKS.md update
```
**Critical dependencies:** chunking → providers → dedup → contradiction → entity creation
**Failure points:** LLM provider failures, JSON parsing errors, DB constraint violations

### File Save → REL Entity Creation
```
Hub Editor save
  ↓ api/projects.js saveFile
    ↓ ensureFileEntity() → INSERT rel_entities (type=Asset, domain=file)
      ↓ generateURI() for file URI
        ↓ rel_entity_tags for file tags
```
**Critical dependencies:** URI generation → entity creation → tag sync
**REL integration:** Every saved file becomes a REL entity

---

## 5. Brain-Worker Boundary Map

### ✅ RESPECTED Boundaries (Good)

| Component | Layer | Does NOT | Correctly | Notes |
|-----------|-------|----------|-----------|-------|
| `src/TheBrain.jsx` | Brain | Make LLM calls | Orchestrates UI | ✅ |
| `src/synthesisWorker.js` | Worker | Create permanent entities | Reports proposals | ✅ |
| `api/agents.js` | API (Brain proxy) | Store business logic | Validates → calls services | ✅ |
| `src/components/TasksPanel.jsx` | UI | Contain business rules | Delegates to useTaskOps | ✅ |

### ⚠️ Potential Boundary Issues (From Dead Code Analysis)

| Component | Issue | Risk | Investigation Needed |
|-----------|-------|------|---------------------|
| `src/agentFunctions.js` | `executeFunction()` dead export | Dynamic execution? | Check for Function() constructor usage |
| `src/workflows.js` | `startWorkflow()` dead export | Configuration-driven? | Verify all workflow starts go through UI/API |
| `src/memory.js` | `getMemoryContext()` dead export | Internal usage? | Search for reflection/metaprogramming |
| Cost guard functions | Multiple dead exports | Called via config? | Audit all AI call sites |

### 🔴 Boundary Violations (If Found)

None currently identified in active code. Dead code analysis shows good separation maintained.

---

## 6. Data Flow Reference

### Synthesis: Capture → Process → Review → Approve
```
1. UI: SmartDumpPanel.CaptureTab → text input + project selection
2. API: brain-capture → rel_entities INSERT (Chat, pending_synthesis)
3. Worker: synthesisWorker polls → processes via LLM cascade
4. Worker: Reports Result Package → derived entities created
5. UI: ReviewTab shows EntityApprovalCards → user approves/rejects
6. API: relApprove → rel_entities status update + TASKS.md sync
```

**Key invariant:** Worker never creates permanent REL entities directly.

### Task: Create → Complete → Sync
```
1. UI: BrainTabsPanel → useTaskOps.addTask()
2. DB: Dual write (tasks + rel_entities)
3. UI: Task completion → status update
4. Sync: tasksMdSync.queueSync() → TASKS.md update
```

**Key invariant:** UI state changes trigger file sync via debounced queue.

---

## 7. Common Reuse Patterns

### Pattern: Dual-write to tasks + rel_entities
```javascript
// ALWAYS for Task creation - maintain both UI table and graph
INSERT INTO tasks (user_id, title, status, ...)
INSERT INTO rel_entities (type='Task', domain='action_item', uri=..., metadata={...})
```

### Pattern: Debounced file sync
```javascript
// From tasksMdSync.js - prevent file thrashing
const queueSync = debounce(() => {
  readFile() → parse() → upsert DB → updateFile()
}, 2000);
```

### Pattern: URI generation foundation
```javascript
// All entity creation starts here
const uri = generateURI('task', id);
// Then: rel_entities.uri = uri
```

### Pattern: Provider cascade with fallbacks
```javascript
// From providers.js - LLM reliability
try { provider1.call() }
catch { try { provider2.call() }
catch { try { provider3.call() } }}
```

---

## 8. Ctxo Command Reference

### Pre-Change Impact Analysis
```bash
# What will break if I change this?
ctxo_get_blast_radius --symbolId "src/utils/tasksMdSync.js::syncTasksToMd"

# Who uses this function?
ctxo_find_importers --symbolId "src/uri.js::generateURI"
```

### Post-Change Verification
```bash
# Did I create dead code?
ctxo_find_dead_code --includeTests false

# What changed in recent commits?
ctxo_get_changed_symbols --since HEAD~5
```

### Understanding Features
```bash
# Find symbols related to a topic
ctxo_get_ranked_context --query "synthesis" --tokenBudget 4000

# Get full context for complex changes
ctxo_get_context_for_task --symbolId "src/synthesisWorker.js" --taskType "fix"
```

---

## Maintenance Guidelines

### When to Update CODE_ATLAS
- ✅ Adding new features or modules
- ✅ Changing existing feature implementations
- ✅ Removing features (delete entries)
- ✅ Discovering new dependencies via Ctxo

### How to Update
1. Run relevant Ctxo commands to understand impact
2. Update affected entries with new symbols/files
3. Add new entries for new features
4. Delete entries for removed code
5. Commit with: `[INFRA] Update CODE_ATLAS for [feature/module]`

### Quality Checks
- [ ] All critical symbols from PageRank analysis documented
- [ ] Recent changes (HEAD~10) reflected in mappings
- [ ] Dead symbols removed from active documentation
- [ ] Ctxo queries included for verification

---

*This document is the foundation for understanding "what code does what" and "what depends on what". Keep it current as the codebase evolves.*