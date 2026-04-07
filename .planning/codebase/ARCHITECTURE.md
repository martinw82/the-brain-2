# Architecture

**Analysis Date:** 2026-04-06

## Pattern Overview

**Overall:** React SPA with Vercel Serverless Backend + MySQL Database

**Key Characteristics:**

- Single-page React application with client-side routing via component state
- Backend API exposed as Vercel serverless functions
- JWT-based authentication with Bearer tokens
- Offline-first with localStorage cache fallback
- Domain-driven design with hooks encapsulating business logic

## Layers

### Frontend Layer (src/)

**Purpose:** React UI, state management, API client
**Location:** `src/`
**Contains:** Components, hooks, contexts, utilities
**Depends on:** React 18, external API
**Used by:** Browser (Vite dev server)

**Sub-layers:**

- `src/components/` - React UI components (views, panels, modals)
- `src/hooks/` - Domain logic hooks (data fetching, mutations, state)
- `src/contexts/` - React contexts (UserContext for auth state)
- `src/utils/` - Pure JavaScript utilities
- `src/api.js` - API client wrapper

### Backend Layer (api/)

**Purpose:** Serverless API endpoints
**Location:** `api/`
**Contains:** Vercel serverless functions
**Depends on:** MySQL database, JWT_SECRET env var
**Used by:** Frontend via HTTP

**Key endpoints:**

- `api/data.js` - Main router for CRUD operations
- `api/projects.js` - Project-specific endpoints
- `api/agent-execute.js` - Agent execution
- `api/ai.js` - AI chat completions
- `api/worker.js` - Worker management
- `api/workflow-job.js` - Workflow job queue

**Handler sub-layer:** `api/_lib/handlers/`

- `auth.js` - Registration, login, token verification
- `entities.js` - Areas, goals, templates, tags, links, search
- `tasks.js` - Task management
- `staging.js` - Staging/ideas
- `sessions.js` - Sessions, comments, daily-checkins
- `workflows.js` - Workflow templates and instances
- `files.js` - File metadata, summaries, scripts
- `notifications.js` - User notifications

### Database Layer

**Purpose:** Persistent data storage
**Location:** TiDB MySQL (cloud database)
**Client:** mysql2/promise
**Schema:** migrations in `src/migrations/`

## Data Flow

**1. User Login Flow:**

```
User enters credentials
  → src/api.js: auth.login()
  → POST /api/data?resource=auth&action=login
  → api/data.js → handlers/auth.js
  → Query users table, verify password
  → Return JWT token
  → Token stored in localStorage
```

**2. Data Fetch Flow:**

```
App bootstrap (src/App.jsx)
  → calls projectsApi.list(), stagingApi.list(), etc.
  →src/api.js: req('GET', url)
  → GET /api/data?resource=projects
  → api/data.js routes to handleEntities
  → Query projects table
  → Cache response in localStorage
  → Return data to React state
```

**3. Write Operation Flow:**

```
User action (e.g., create project)
  → Hook function (src/hooks/useProjectLifecycle.js)
  → API method (src/api.js: projects.create())
  → writeWithQueue() for offline support
  → POST /api/projects?action=create
  → Backend validates, inserts, returns result
  → On network failure: queue write for later sync
```

**4. Offline Sync Flow:**

```
Network recovers (online event)
  → src/sync.js monitors connection
  → Process queued writes from cache
  → Retry each queued operation
  → On success: remove from queue
  → On failure: mark pending, notify user
```

**State Management:**

- React useState for component-level state
- React Context (UserContext) for global user state
- localStorage via `src/cache.js` for offline data
- Write queue in localStorage (`cache.enqueueWrite`)

## Key Abstractions

### API Client (src/api.js)

**Purpose:** Unified HTTP client with offline support
**Examples:** `src/api.js` lines 28-81
**Pattern:**

- Single `req()` function handles GET/POST/PUT/DELETE
- Automatic JWT authentication via headers
- Cache fallback on network failure
- Write queue for offline mutations

**Usage:**

```javascript
import { projects, tasks, ai } from './api.js';
const { projects } = await projectsApi.list();
await tasksApi.create({ title: 'Task' });
```

### Domain Hooks (src/hooks/)

**Purpose:** Encapsulate domain logic and state
**Examples:** `src/hooks/useTaskOps.js`, `src/hooks/useProjectLifecycle.js`
**Pattern:** Custom React hooks that combine:

- API calls via api.js
- local state (useState)
- Effect handling (useEffect)
- Cache interaction

**Structure:**

```javascript
// useTaskOps.js pattern
export default function useTaskOps() {
  const [tasks, setTasks] = useState([]);

  const create = async (task) => {
    const result = await tasksApi.create(task);
    setTasks((prev) => [...prev, result]);
    return result;
  };

  return { tasks, create /* other methods */ };
}
```

### Backend Handlers (api/\_lib/handlers/)

**Purpose:** Route-specific business logic
**Examples:** `handlers/tasks.js`, `handlers/entities.js`
**Pattern:** Single async function per resource

- Receive `(req, res, context)` parameters
- Context provides `{ db, userId, ok, err, safeJson }`
- Direct SQL via mysql2promise
- Return via `ok(res, data)` or `err(res, message)`

**Structure:**

```javascript
// handlers/tasks.js pattern
export default async function handleTasks(req, res, { db, userId, ok, err }) {
  const { resource, action, id } = req.query;

  if (resource === 'tasks' && req.method === 'GET') {
    const [rows] = await db.execute('SELECT * FROM tasks WHERE user_id = ?', [
      userId,
    ]);
    return ok(res, { tasks: rows });
  }
  // ... other methods
}
```

### Project Lifecycle Hook (src/hooks/useProjectLifecycle.js)

**Purpose:** Orchestrates project-level operations
**Pattern:** Combines multiple API calls:

- File CRUD operations
- Stage management
- Health calculation
- Sync coordination

### Workflow Runner (src/components/WorkflowRunner.jsx)

**Purpose:** Execute multi-step workflows
**Pattern:**

- Template-driven step execution
- Gate evaluation for conditional branching
- Worker task queuing for async execution

## Entry Points

### Frontend Entry

**Location:** `src/main.jsx`
**Triggers:** Browser loads index.html, React mounts
**Responsibilities:**

- Initialize React StrictMode
- Mount App component to #root

**Location:** `src/App.jsx`
**Triggers:** On mount and after authentication
**Responsibilities:**

- Auth gate (show AuthScreen if logged out)
- Bootstrap all user data on login
- Initialize cache and sync monitoring
- Pass data to TheBrain component

**Location:** `src/TheBrain.jsx`
**Triggers:** After successful authentication
**Responsibilities:**

- Main application UI
- Tab-based navigation
- All feature components rendered here

### Backend Entry Points

**Location:** `api/data.js`
**Triggers:** Any API request with `?resource=...`
**Responsibilities:**

- JWT authentication
- Rate limiting
- Route to handler modules
- Error handling
- Database connection management

**Location:** `api/projects.js`
**Triggers:** Project-specific API calls
**Responsibilities:**

- File tree operations
- File content read/write
- Folder management

**Location:** `api/agent-execute.js`
**Triggers:** Agent execution requests
**Responsibilities:**

- Agent instantiation
- Tool execution
- Response streaming

### Worker System

**Location:** `api/workflow-job.js`
**Triggers:** Workflow job queue requests
**Responsibilities:**

- Job queuing
- Worker dispatch
- Status polling

**Location:** `api/worker-callback.js`
**Triggers:** Worker callback webhooks
**Responsibilities:**

- Receive worker results
- Update workflow state
- Trigger next steps

## Error Handling

**Strategy:** Graceful degradation with offline fallback

**Patterns:**

1. **API errors:** Return with HTTP status codes + error message
   - 401 Unauthorized (clear token, show login)
   - 409 Conflict (offline conflict)
   - 500 Server error (show toast)

2. **Network errors:** Automatic cache fallback
   - Try API first
   - On "Failed to fetch", try localStorage
   - Return cached data if available

3. **Write queue:** Offline writes queued
   - Enqueue before API call
   - On network error, keep in queue
   - Process on reconnect

4. **UI errors:** ErrorBoundary component
   - Catch React render errors
   - Show error state
   - Allow retry

## Cross-Cutting Concerns

**Authentication:** JWT via Bearer token in Authorization header

- Login returns token stored in localStorage
- All requests include token
- 401 triggers token clear and login screen

**CORS:** Handled in api/\_lib/cors.js

- Allow credentials
- Handle preflight OPTIONS

**Rate Limiting:** In-memory rate limit map (api/data.js)

- 100 requests per minute per user
- Return 429 when exceeded

**Input Sanitization:** Strip SQL injection patterns

- Remove comments: `-- # /* */`
- Preserve allowed keywords: action, status

**Logging:** Console.log in API handlers

- Request/response logging
- Error stack traces

---

_Architecture analysis: 2026-04-06_
