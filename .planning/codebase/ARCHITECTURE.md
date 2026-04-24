# Architecture

**Analysis Date:** 2026-04-21

## Pattern Overview

**Overall:** Hybrid Client-Server with Offline-First Architecture

**Key Characteristics:**

- React 18 frontend with Vite build system
- Express-style serverless API (Vercel-compatible)
- Offline-first with localStorage cache and sync queue
- Event-driven workflow execution engine
- Universal Agent Bridge for multi-protocol agent execution
- Relational Entity Graph (REL) for traceability
- Worker-based desktop execution for local resources

---

## Architectural Layers

### 1. Presentation Layer (Client)

**Purpose:** User interface and interaction handling

**Location:** `src/`

**Scope:**

- React components (JSX) organized by type (panels, modals, UI, viewers)
- Custom hooks for domain business logic (see Domain Layer)
- Context providers for global state (UserContext)
- Entry points: `src/main.jsx` → `src/App.jsx` → `src/TheBrain.jsx`

**Key Evidence:**

```javascript
// src/App.jsx lines 25-193 - Auth gate pattern
export default function App() {
  const [user, setUser] = useState(null);
  const [appData, setAppData] = useState(null);
  // bootstrap() loads all collections on auth
  // Renders AuthScreen or TheBrain based on auth state
}
```

**Patterns:**

- Lazy-loaded tab panels via `React.lazy()` (BrainTabsPanel loads 7 heavy components on demand)
- Composition-based layout: `TheBrain` orchestrates child panels and modals
- Error boundaries wrap major sections (`ErrorBoundary` component)
- Inline styling with shared constants (`C` colors, `S` styles from `utils/constants.js`)

---

### 2. Domain Logic Layer (Client Hooks)

**Purpose:** Encapsulate business logic per domain vertical

**Location:** `src/hooks/` (18 files, ~50KB total)

**Hooks Inventory:**

| Hook                     | Lines | Responsibility                               |
| ------------------------ | ----- | -------------------------------------------- |
| `useProjectLifecycle.js` | 9519  | Project CRUD, health calc, folder management |
| `useProjectBootstrap.js` | 8588  | Initial data loading, cache hydration        |
| `useFileCrud.js`         | 7027  | File create/read/update/delete with metadata |
| `useTaskOps.js`          | 4243  | Task creation, assignment, completion        |
| `useSessionOps.js`       | 6234  | Workflow session start/advance/complete      |
| `useDataSync.js`         | 6915  | Cache synchronization, conflict resolution   |
| `useAI.js`               | 4567  | AI chat, tool calls, provider abstraction    |
| `useTagOps.jsx`          | 4853  | Tag CRUD and entity linking                  |
| `useStagingOps.js`       | 2315  | Staging area filtering and promotion         |
| `useMetadata.js`         | 3048  | Metadata editor state                        |
| `useNotifications.js`    | 2081  | Real-time notification handling              |
| `useUndoRedo.js`         | 1855  | Command pattern for undo/redo                |
| `useBreakpoint.js`       | 857   | Responsive breakpoint detection              |

**Pattern:** Each hook manages its own local state via `useState`, side effects via `useEffect`, and exposes a rich object of state + callbacks. Hooks call directly into `src/api.js` methods which handle caching transparently.

**Example:**

```javascript
// src/hooks/useProjectLifecycle.js
export default function useProjectLifecycle({ initialProjects, onUpdate }) {
  const [projects, setProjects] = useState(initialProjects);
  const [hub, setHub] = useState(null);
  // CRUD functions call api.projects.save/delete/etc
  // onUpdate() callback notifies parent of changes
}
```

---

### 3. API Client Layer

**Purpose:** Unified HTTP client with offline support, caching, and error handling

**Location:** `src/api.js` (1054 lines), `src/cache.js` (460 lines), `src/sync.js` (363 lines)

**Client Architecture:**

**`api.js` Structure:**

- Token management: `token.get/set/clear()` (localStorage)
- Core request wrapper: `req(method, url, body)` (lines 28-81)
- Resource modules (exports):
  - `auth` - login, register, me, logout
  - `projects` - list, get, save, delete, archive
  - `staging`, `ideas`, `areas`, `goals`, `templates`
  - `tags`, `tasks`, `sessions`, `workflows`, `agents`
  - `ai` - chat, stream
  - `files` - upload, download, metadata
  - `comments`, `links`, `settings`, `integrations`
  - `notifications`, `trust`, `sync`

**Cache Structure:**

```javascript
brain_cache = {
  version: "2.4.0",
  isOnline: boolean,
  timestamp: ISOString,
  collections: {
    projects: { version: 1, synced_at, data: [...] },
    staging: { … },
    // 7 core collections + entityTags
  },
  writeQueue: [
    { id, type, resource, action, params, timestamp, status }
  ],
  conflictLog: [
    { id, resource, entityId, localVersion, serverVersion, resolution }
  ]
}
```

**Cache Operations:**

- `cache.init()` - Load from localStorage or create empty
- `cache.setCollection(name, data)` - Cache a collection
- `cache.getCollection(name)` - Retrieve collection
- `cache.queueWrite(type, resource, action, params)` - Queue for sync
- `cache.setOnline(status)` - Update connectivity state

**Pattern:** `req()` tries network first. On network error, checks if offline → returns cached data if available. On success, updates cache for GET requests. 401 errors bubble up (auth required, no fallback). 409 conflicts return `_conflict: true` flag.

**Evidence:**

```javascript
// src/api.js lines 54-61 - Automatic GET caching
if (method === 'GET') {
  const resource = _extractResource(url);
  if (resource) _cacheResponse(resource, data);
}
// lines 64-79 - Offline fallback
} catch (e) {
  if (e.message === 'Failed to fetch') {
    cache.setOnline(false);
    const cached = _getCachedData(url);
    if (cached) return cached;
  }
  throw e;
}
```

**Sync Engine (`sync.js`):**

- `isOnline()` - Hybrid check: `navigator.onLine` + API ping with caching
- `startMonitoring()` - Listen for browser `online`/`offline` events, set 5s interval when offline
- `syncWriteQueue()` - Retry queued writes with exponential backoff [1s, 2s, 4s, 8s, 16s]
- `callbacks`: `onSyncStart`, `onSyncComplete`, `onSyncError`

---

### 4. State Management Layer

**Purpose:** Global user state and derived mode behavior

**Location:** `src/contexts/UserContext.jsx` (48 lines)

**Provides:**

- `user` - Authenticated user object from JWT
- `userSettings` - User preferences (font, fontSize, assistance_mode)
- `setUserSettings` - Setter for preferences
- `currentMode` - Derived: 'coach' | 'assistant' | 'silent'

**Pattern:** React Context with `useMemo` for derived `currentMode`. `UserProvider` wraps entire authenticated app at `App.jsx` line 178.

**Mode Logic (`src/modeHelper.js`):**

```javascript
const MODE_MATRIX = {
  daily_checkin: { coach: 'mandatory', assistant: 'available', silent: 'off' },
  drift_alerts: { coach: 'alert', assistant: 'badge', silent: 'off' },
  // ... 7 feature domains
};
export function getMode(settings) {
  return settings?.assistance_mode === 'assistant'
    ? 'assistant'
    : settings?.assistance_mode === 'silent'
      ? 'silent'
      : 'coach';
}
export function shouldShow(feature, mode) {
  return !OFF_BEHAVIORS.includes(getBehavior(feature, mode));
}
```

---

### 5. API Server Layer

**Purpose:** HTTP endpoints for client and worker communication

**Location:** `api/` root files + `api/_lib/`

#### 5.1 Main Router (`api/data.js`)

**Role:** Single entry point for all client API calls (Vercel function)

**Route Pattern:** `/api/data?resource=<name>&action=<verb>`

**Handler Dispatcher:**

```javascript
// api/data.js lines 40-54 - Handler imports
import handleStaging from './_lib/handlers/staging.js';
import handleEntities from './_lib/handlers/entities.js';
import handleSessions from './_lib/handlers/sessions.js';
// ... 13 handlers total

// lines 139-200 - Request routing
const resource = req.query.resource;
const action = req.query.action;
const handler = HANDLERS[resource];
if (handler) return handler(req, res, { db, userId, ok, err });
```

**Authentication:** JWT from `Authorization: Bearer` header, extracted by `getAuth()`. `userId` passed to all handlers.

**Database:** Per-request connection via `mysql.createConnection()` (serverless constraint — no persistent pool).

#### 5.2 Specialized Endpoints

| Endpoint                      | Lines | Purpose                                           |
| ----------------------------- | ----- | ------------------------------------------------- |
| `api/agent-execute.js`        | 1584  | Agent function calling, AI execution with tools   |
| `api/workers.js`              | 1166  | Worker registration, SSE, polling, job assignment |
| `api/ai.js`                   | ~800  | AI chat abstraction (multi-provider)              |
| `api/agents.js`               | ~500  | Agent file registry and stats                     |
| `api/workflow-job.js`         | ~400  | Workflow job queuing and status                   |
| `api/provider-diagnostics.js` | ~500  | Provider health checks                            |
| `api/provider-test.js`        | ~200  | Provider connectivity testing                     |

#### 5.3 Handler Modules (`api/_lib/handlers/`)

**Each handler exports:** `default async function handler(req, res, { db, userId, ok, err })`

**Handlers:**

- `auth.js` (78) - Register/login/me (AUTH_EXEMPT)
- `entities.js` - Projects, areas, ideas, goals, templates CRUD
- `staging.js` - Staging operations
- `tasks.js` - Task management
- `sessions.js` - Workflow session lifecycle
- `workflows.js` - Workflow templates + instances + DAG validation (1184 lines)
- `files.js` - File metadata + content
- `upload.js` - File upload handling
- `settings.js` - User settings
- `sync.js` - Sync coordination, conflict resolution
- `notifications.js` - Notification CRUD + push
- `trust.js` - Trust ladder, approval gates
- `admin.js` - Admin-only operations
- `integrations.js` - External service connections

**Key Pattern - Capture to REL:**

```javascript
// Many handlers call captureToREL() automatically
async function captureToREL(db, { type, name, content, metadata, area_uri, project_uri, userId }) {
  const uri = `${type.toLowerCase()}:${Date.now()}`;
  await db.execute(`INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata) VALUES (?, ?, ?, 'complete', ?, ?, ?)`, [uri, name, type, content, content.substring(0, 180), JSON.stringify({...})]);
  // Link to area/project if provided
}
```

---

### 6. Database Abstraction Layer

**Purpose:** MySQL/TiDB connectivity and schema management

**Location:** `api/_lib/db/migrations/` (8 migration files)

**Connection Pattern:**

```javascript
function getDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
  });
}
```

**Migrations:**

- `0003_worker_tables.sql` - Worker connections + job queue
- `0011_add_entity_metrics.sql` - REL metrics
- `0012_add_last_activity_at.sql` - Workflow activity tracking
- `0013_add_retry_columns.sql` - Retry logic for workflows
- `0014_create_dead_letter_table.sql` - Dead letter queue
- `0015_add_timeout_pause_columns.sql` - Timeout handling
- `0016_add_dag_schema.sql` - DAG edges for workflows

**Evidence:** 20+ tables across functional areas (users, projects, tasks, workflows, agents, workers, REL, trust, wellness, sync).

---

### 7. Worker Execution Layer

**Purpose:** Desktop resource execution (video rendering, shell commands, local file access)

**Location:** `packages/spine-worker/` (standalone npm package)

**Components:**

- `src/index.js` - `SpineWorker` class (217 lines): orchestrates lifecycle
- `connector/SSEConnector.js` - Server-Sent Events for real-time job push
- `connector/PollingConnector.js` - Fallback long-polling
- `executors/RemotionExecutor.js` - Video rendering via Remotion
- `executors/ShellExecutor.js` - Shell command execution
- `capabilities/detector.js` - Auto-detect available tools (ffmpeg, git, etc.)
- `utils/logger.js` - Colored console logging

**Registration & Job Flow:**

1. Worker starts: `spine-worker` CLI → `new SpineWorker(config).start()`
2. Detects capabilities → `POST /api/worker?action=register`
3. Receives worker token (JWT with `type: 'worker'`)
4. Opens SSE stream to `/api/worker` (or polls)
5. Job arrives: `{ job_id, job_type, payload }`
6. Executor selected by `job_type` registry
7. Executes, sends progress updates via `PATCH /api/worker-callback`
8. Completes: `POST /api/worker-callback?action=complete` with results

**Evidence:**

```javascript
// packages/spine-worker/src/index.js lines 28-31
this.executors = {
  'video.render': new RemotionExecutor(this),
  'shell.execute': new ShellExecutor(this),
};
```

---

### 8. Agent & Workflow Engine

**Purpose:** Autonomous agent execution and multi-step workflow orchestration

**Location:** `src/agents.js`, `src/agentFunctions.js`, `src/genericWorkflowRunner.js`, `src/workflows.js`

#### 8.1 Agent System

**Architecture:**

- Agent definitions: markdown files in `public/agents/*.md` (frontmatter + body)
- Agent registry loads and caches definitions
- Execution via `api/agent-execute.js` (function calling)
- Function definitions (tools): `read_file`, `write_file`, `create_task`, `search_projects`, `mark_complete`, `request_review`
- Memories stored in `agent_memories` table with type (policy/preference/fact/episodic/trace)

**Evidence:**

```javascript
// src/agentFunctions.js lines 19-60 - Tool definitions
export const FUNCTION_DEFINITIONS = [
  {
    name: 'read_file',
    description: 'Read full content of a project file',
    parameters: {
      type: 'object',
      properties: { uri: { type: 'string', description: 'brain://...' } },
      required: ['uri'],
    },
  },
  {
    name: 'write_file',
    // ...
  },
];
```

#### 8.2 Workflow Engine

**Architecture:**

- Templates stored in `workflow_templates` (JSON with `steps[]` and `edges[]`)
- Instances in `workflow_instances` track execution state
- `genericWorkflowRunner.js` implements Brain-side DAG executor (Contract v1.2 compliant)
- DAG validation via DFS cycle detection before execution
- Step types: `ai.ask`, `ai.analyze`, `agent.run`, `worker.execute`, `human.approve`, `wait`, `batch`
- Trust ladder gates before sensitive steps
- Budget checking via `costGuard.js`
- Resume tokens for pause/resume authority

**Key Classes (`genericWorkflowRunner.js`):**

- `CycleDetectedError`
- `WorkflowError` (base)
- `WorkflowNotFoundError`, `WorkflowLoadError`, `WorkflowParseError`, `WorkflowValidationError`
- `ContractViolationError`
- `StepExecutionError`, `StepTimeoutError`

**Evidence:**

```javascript
// src/genericWorkflowRunner.js - DAG cycle detection
export function detectCycle(nodes, edges) {
  const adjacency = {};
  nodes.forEach((n) => (adjacency[n] = []));
  edges.forEach((e) => adjacency[e.from_step_index].push(e.to_step_index));
  const visited = new Set(),
    recursionStack = new Set();
  function dfs(node) {
    visited.add(node);
    recursionStack.add(node);
    for (const neighbor of adjacency[node]) {
      if (!visited.has(neighbor) && dfs(neighbor)) return true;
      if (recursionStack.has(neighbor)) return true;
    }
    recursionStack.delete(node);
    return false;
  }
}
```

---

### 9. Relational Entity Graph (REL)

**Purpose:** Complete data lineage and dependency tracking

**Location:** `src/entityGraph.js` (688 lines)

**Core Functions:**

```javascript
export async function createNode(db, uri, type, scope, memType, meta)
export async function realizeNode(db, uri, meta, outputPaths)
export async function linkNodes(db, sourceUri, targetUri, relationType)
export async function getEntity(db, uri)
export async function getParents(db, uri)
export async function getChildren(db, uri)
export async function searchRelational(db, query)
```

**Entity Types:** file, task, asset, workflow, agent, worker, email, competition

**Relation Types:** depends_on, generated_by, part_of, succeeded_by, version_of, input_to, output_from, blocks, relates_to, awaits_reply_by, responds_to

**Scope:** global, project, user, session

**Memory Types:** policy, preference, fact, episodic, trace

**Pattern:** Every execution creates REL nodes automatically. Files written by agents get `generated_by` edges to agent execution. Tasks get `depends_on` links to prior steps. Enables impact analysis and audit trails.

**Evidence:**

```javascript
// src/api/_lib/executors/UniversalAgentBridge.js lines 11, 630-637
import {
  createNode,
  realizeNode,
  linkNodes,
} from '../../../src/entityGraph.js';
// Pre-execute: createNode(uri, type, ...) status=pending
// Post-execute: realizeNode(uri, {outputPaths, …}) status=complete
// linkNodes(parentUri, childUri, 'generated_by') etc.
```

---

### 10. URI System

**Purpose:** Canonical addressing for all resources

**Location:** `src/uri.js` (478 lines)

**URI Patterns:**

```
brain://project/{id}                    - Project reference
brain://project/{id}/file/{path}        - File within project
brain://project/{id}/task/{taskId}      - Task within project
brain://goal/{id}                       - Goal reference
brain://staging/{id}                    - Staging item
brain://idea/{id}                       - Idea reference
brain://area/{id}                       - Life area reference
brain://agent/{agentId}                 - Agent reference
brain://workflow/{id}                   - Workflow template
brain://workflow/{id}/step/{stepNum}    - Workflow step
brain://user/{userId}/settings          - User settings
brain://context/{type}/{id}             - Generic context
```

**Validation:** `isValidURI(uri)` checks scheme and structure. Used throughout to guard against injection.

---

### 11. AI Integration Layer

**Purpose:** Multi-provider AI abstraction with fallback and cost control

**Location:** `api/_lib/providers.js`, `api/_lib/trustLadder.js`, `api/agent-execute.js`

**Providers:** Anthropic Claude, OpenAI GPT, Google Gemini, DeepSeek, Mistral, Moonshot, OpenRouter, Local (Ollama)

**Provider Interface:**

```javascript
class Provider {
  async chat(messages, options) {
    /* provider-specific */
  }
  async stream(messages, onToken) {
    /* streaming */
  }
}
```

**Trust Ladder (`trustLadder.js`):**

- Tiers: anonymous → guest → basic → trusted → admin
- Gates: Certain operations require manual approval at Tier 1
- Promotion: Track runs, approval rate, consecutive successes
- Regression: Auto-demote if ≥15% error rate in last 10 runs

**Cost Guard (`costGuard.js`):**

- Per-provider spending limits from user settings
- Daily/weekly budget enforcement
- Blocking when limit exceeded

**Evidence:** `api/agent-execute.js` uses `getProvider()` abstraction and `modelSupportsTools()` for function calling capability.

---

## Cross-Cutting Concerns

### Authentication & Authorization

- **Method:** JWT Bearer tokens (30-day expiry)
- **Issuer:** `api/_lib/handlers/auth.js` on login/register
- **Verification:** Every handler calls `getAuth(req)` → `jwt.verify(token, JWT_SECRET)`
- **Scope:** All queries filter by `user_id` from token
- **Worker Tokens:** Separate secret `WORKER_TOKEN_SECRET`, `type: 'worker'` claim

### Error Handling Strategy

1. **Network failures** → `src/api.js` `catch` returns cached data
2. **401 Unauthorized** → Clear token, redirect to login (handled in `App.jsx`)
3. **409 Conflict** → Return `_conflict: true` with server state, UI shows merge tool
4. **Worker failures** → Job status `failed`, error stored, retry based on step policy
5. **Workflow step errors** → Instance paused, manual intervention required
6. **Component errors** → `ErrorBoundary` catches, displays fallback UI
7. **Database errors** → Logged, return 500 without exposing internals

**Evidence:** `src/App.jsx` lines 54-71 - bootstrap uses `safeFetch` wrapper with cache fallback per-resource.

### Logging

- **Client:** `console.log/warn/error` with `[Module]` prefixes
- **Server:** `console` (captured by Vercel/Express)
- **Worker:** `logger` class from `packages/spine-worker/src/utils/logger.js` with chalk colors and levels (info, success, warn, error)

### Validation

- URI validation: `isValidURI()` in `uri.js` (scheme + parsing)
- DAG validation: `validateDAG()` in `workflows.js` handler (cycle detection + edge validation)
- Required fields: All handlers check `req.body` required keys
- Type guards: `safeJson()`, `parseInt()` with defaults, array checks

---

## Data Flow Diagrams

### Bootstrap Sequence

```
User opens app
  ↓
localStorage has token?
  ├─ No → Show AuthScreen
  └─ Yes → cache.init() from localStorage
          ↓
      authApi.me() → verify token, get user
          ↓
      Promise.all([
        projectsApi.list(), stagingApi.list(), ideasApi.list(),
        areasApi.list(), goalsApi.list(), templatesApi.list(),
        tagsApi.list(), tagsApi.listEntityTags()
      ])
          ↓
      cache.setCollection() for each
          ↓
      setAppData() with all collections
          ↓
      sync.startMonitoring() (network event listeners)
          ↓
      Render TheBrain with user + props
```

### Online Request Roundtrip

```
Component calls projectsApi.list()
  ↓
req('GET', '/api/data?resource=projects&action=list')
  ↓
fetch() → /api/data router
  ↓
Handler: handleEntities.list → SELECT * FROM projects WHERE user_id = ?
  ↓
db.execute(query)
  ↓
Handler returns ok(res, { projects: [...] })
  ↓
Response received, cache.setOnline(true)
  ↓
GET detected → cache collections.projects = response
  ↓
Return data to component
  ↓
Component.setState() → Re-render
```

### Offline Fallback

```
fetch() fails (NetworkError)
  ↓
catch (e)
  ↓
cache.setOnline(false)
  ↓
_getCachedData(url) → extract resource → cache.collections[resource]?.data
  ↓
Return cached { projects: [...] } or empty fallback
  ↓
Component renders stale data (unchanged)
  ↓
Write operations: cache.queueWrite(type, resource, action, params)
```

### Sync on Reconnect

```
window online event
  ↓
sync._onOnline() → ping API to confirm
  ↓
sync.isOnline() returns true
  ↓
sync.syncWriteQueue() pulls writeQueue
  ↓
For each queued write:
  Retry with exponential backoff
  On success: remove from queue
  On failure: update status, continue
  ↓
Refetch collections from server (optional)
  ↓
Merge conflicts via sync handler
  ↓
Update cache + notify UI
```

### Workflow Execution (Brain/Worker Contract v1.2)

```
User starts workflow
  ↓
sessions.create({ workflow_id, inputs })
  ↓
Workflow handler creates instance + step records
  ↓
WorkflowRunner.load(instanceId)
  ↓
Loop: getNextStep()
  ├─ Check gate (trustLadder.checkGate)
  ├─ Check budget (costGuard.checkBudget)
  ├─ Create exec package
  ├─ UniversalAgentBridge.route(package)
  │    ↓
  │   Select worker (capability match)
  │    ↓
  │   Job queued in job_queue
  │    ↓
  │   Worker receives via SSE/Polling
  │    ↓
  │   Executor runs (RemotionExecutor etc)
  │    ↓
  │   Worker POST /api/worker-callback?action=complete
  │    ↓
  │   Brain realizes node (entityGraph.realizeNode)
  │    ↓
  │   Advance step, check completion
  ↓
Until all steps complete or paused
  ↓
Notify user (notifications.create)
```

---

## Key Abstractions

### Resource Abstraction (API)

All CRUD uses uniform pattern: `?resource=name&action=verb`. Dispatched by `data.js` to handler modules. Enables adding new resources without modifying router.

### Worker Adapter Registry

Executors registered by capability string: `'video.render' → RemotionExecutor`, `'shell.execute' → ShellExecutor`. Bridge (`UniversalAgentBridge`) selects adapter based on execution package `execution_mode`.

### Hook Composition

Domain hooks are pure functions of props. Each hook is independently testable and replaces legacy monolithic component logic. Barrel export in `src/hooks/index.js`.

### Mode Matrix

Assistance mode (coach/assistant/silent) is a cross-cutting concern centralized in `modeHelper.js`. All feature visibility calls `shouldShow(feature, mode)`.

---

## Entry Points Summary

### Client

- **HTML:** `index.html` loads `src/main.jsx`
- **React:** `main.jsx` renders `<App />`
- **Router:** `App.jsx` decides auth screen vs main app
- **Main:** `TheBrain.jsx` - 4060 lines of orchestration (panels, modals, state)

### Server

- **Vercel Function:** Each `api/*.js` file is a serverless endpoint
- **Handler:** `data.js` for general CRUD, `worker.js` for worker management, `agent-execute.js` for AI
- **Startup:** `api/_lib/startup.js` runs orphan recovery on cold start

### Worker

- **CLI:** `packages/spine-worker/bin/spine-worker.js`
- **Class:** `SpineWorker` with `start()`, `register()`, event handlers

---

## Technical Decisions & Rationale

1. **Offline-first** - Cache layer makes app resilient, enables desktop workers without constant connectivity
2. **Serverless API** - Stateless handlers, per-request DB connections (no pool needed for TiDB serverless)
3. **Universal Agent Bridge** - Single routing layer abstracts all AI execution backends
4. **REL tracing** - Every entity tracked, enables audit, impact analysis, and memory
5. **Worker offloading** - Heavy jobs (video rendering, shell) run on user's desktop, not serverless
6. **File-based agents** - Markdown definitions versioned in git, no database schema changes needed
7. **JSONPath** - Conditional branching in workflows without custom DSL
8. **React Context over Redux** - Simpler global state for user/settings; domain state in hooks
9. **Custom hooks** - Extracted from 4000+ line monolith (`TheBrain.jsx`) into testable units
10. **Lazy tabs** - Code splitting reduces initial bundle from ~2MB to ~500KB

---

_Architecture analysis: 2026-04-21_
