# Architecture — The Brain v2.0

## Pattern

**Monolith SPA + Serverless API + External Database.**

A single-page React application deployed to Vercel, backed by Vercel Serverless Functions (Node.js) and a TiDB/MySQL database. The frontend is the entire UX; the backend is a thin REST API layer. An offline-first cache layer provides resilience.

```
┌──────────────────────────────────────────────────┐
│  Browser (React SPA)                             │
│  ┌─────────┐  ┌──────────┐  ┌────────────────┐  │
│  │ App.jsx  │→│TheBrain   │→│ Components/    │  │
│  │ (auth    │  │ (4010    │  │  panels/       │  │
│  │  gate)   │  │  lines,  │  │  Modals/       │  │
│  └─────────┘  │  orchestr)│  │  viewers/      │  │
│               └──────────┘  │  UI/            │  │
│  ┌─────────┐  ┌──────────┐  └────────────────┘  │
│  │ api.js  │  │cache.js  │  ┌────────────────┐  │
│  │ (970ln) │  │sync.js   │  │ Hooks/ (13)    │  │
│  └────┬────┘  └──────────┘  └────────────────┘  │
└───────┼──────────────────────────────────────────┘
        │ HTTPS (Bearer JWT)
┌───────┼──────────────────────────────────────────┐
│  Vercel Serverless Functions                     │
│  ┌────┴────┐  ┌──────────┐  ┌────────────────┐  │
│  │auth.js  │  │data.js   │  │ agent-execute  │  │
│  │projects │  │(router→  │  │ ai.js (proxy)  │  │
│  │worker   │  │handlers) │  │ integrations   │  │
│  └─────────┘  └──────────┘  │ workflow-job   │  │
│                             └────────────────┘  │
└───────────────────────┬──────────────────────────┘
                        │ mysql2/promise
                ┌───────┴───────┐
                │  TiDB / MySQL │
                │  (the_brain)  │
                │  ~30 tables   │
                └───────────────┘

         ┌───────────────────────────┐
         │  Desktop Worker (opt-in)  │
         │  packages/spine-worker/   │
         │  SSE/Polling ←→ api/worker│
         │  Executes: Remotion,      │
         │  shell commands, ffmpeg   │
         └───────────────────────────┘
```

## Layers

### 1. Presentation Layer (`src/`)

| Layer        | Location                  | Purpose                                                    |
| ------------ | ------------------------- | ---------------------------------------------------------- |
| Entry        | `src/main.jsx`            | React root mount                                           |
| Auth gate    | `src/App.jsx`             | Token check → AuthScreen or TheBrain                       |
| Orchestrator | `src/TheBrain.jsx`        | ~4010-line monolith component, state hub                   |
| Panels       | `src/components/panels/`  | BrainTabsPanel, HubEditorPanel                             |
| Modals       | `src/components/Modals/`  | Search, KeyboardShortcuts, AIProvider, Metadata            |
| Viewers      | `src/components/viewers/` | Audio, Video, Image, Binary renderers                      |
| UI atoms     | `src/components/UI/`      | SmallComponents: AreaPill, TagPill, Modal, Toast, etc.     |
| Pages        | `src/components/`         | ProjectHub, WorkflowRunner, AgentManager, GanttChart, etc. |

### 2. Domain Logic Layer (`src/hooks/`)

Custom hooks encapsulate business logic, extracted from TheBrain.jsx:

| Hook                  | Domain                                         |
| --------------------- | ---------------------------------------------- |
| `useFileCrud`         | File create/read/update/delete within projects |
| `useProjectLifecycle` | Project create, archive, delete                |
| `useProjectBootstrap` | New project scaffolding                        |
| `useStagingOps`       | Staging area management (inbox workflow)       |
| `useSessionOps`       | Work session tracking                          |
| `useTaskOps`          | Task CRUD, status transitions                  |
| `useAI`               | AI prompt/response handling                    |
| `useTagOps`           | Tag and entity-tag management                  |
| `useMetadata`         | File metadata operations                       |
| `useDataSync`         | Real-time data synchronization                 |
| `useNotifications`    | Notification state                             |
| `useUndoRedo`         | Undo/redo stack                                |
| `useBreakpoint`       | Responsive breakpoint detection                |

### 3. Client Infrastructure Layer (`src/`)

| Module                       | Purpose                                                           |
| ---------------------------- | ----------------------------------------------------------------- |
| `api.js` (970 lines)         | Single API client — all HTTP calls, offline fallback, write queue |
| `cache.js` (460 lines)       | localStorage abstraction — collections, write queue, conflict log |
| `sync.js` (363 lines)        | Network detection, exponential-backoff retry, write queue flush   |
| `entityGraph.js` (455 lines) | REL (Relational Entity Layer) — URI-based entity graph operations |
| `uri.js` (478 lines)         | `brain://` URI scheme parser and builder                          |
| `modeHelper.js`              | Assistance mode matrix (coach/assistant/silent)                   |
| `contexts/UserContext.jsx`   | React context for user + settings + current mode                  |

### 4. API Layer (`api/`)

Vercel Serverless Functions. Each file is one function slot (12 max).

| Endpoint           | Lines | Purpose                                                                  |
| ------------------ | ----- | ------------------------------------------------------------------------ |
| `auth.js`          | 119   | Register, login, profile (JWT + bcrypt)                                  |
| `data.js`          | 220   | **Router** — dispatches `?resource=` to handler modules                  |
| `projects.js`      | 736   | Project CRUD, file operations, folders, import                           |
| `ai.js`            | 684   | Multi-provider AI proxy (Anthropic, OpenAI, DeepSeek, Mistral, Moonshot) |
| `agent-execute.js` | 893   | Agent execution with function calling (tool use)                         |
| `agents.js`        | 456   | Agent configuration and stats                                            |
| `worker.js`        | 628   | Desktop worker registration, SSE/polling, job dispatch                   |
| `workflow-job.js`  | 248   | Job queue for worker-based workflow steps                                |
| `integrations.js`  | 214   | GitHub integration                                                       |
| `trust.js`         | 86    | Trust ladder gate checks                                                 |
| `upload.js`        | 76    | File upload (presigned URL generation)                                   |
| `quick-test.js`    | 144   | Testing endpoints                                                        |

### 5. Handler Modules (`api/_lib/handlers/`)

Imported by `data.js` — do not count as separate Vercel functions.

| Handler        | Resources                                                                |
| -------------- | ------------------------------------------------------------------------ |
| `entities.js`  | areas, goals, templates, contributions, tags, entity-tags, links, search |
| `staging.js`   | staging, ideas                                                           |
| `sessions.js`  | sessions, comments, daily-checkins, training-logs, weekly-review         |
| `tasks.js`     | tasks, auto-tasks, create-from-proposed                                  |
| `files.js`     | file_metadata, file-summaries, scripts                                   |
| `settings.js`  | settings, user-ai-settings, outreach-log, ai-metadata-suggestions        |
| `sync.js`      | sync-state, drift-check                                                  |
| `admin.js`     | export-all, import-all, agent-stats, wipe-user                           |
| `workflows.js` | workflows, workflow-instances                                            |

### 6. Agent Executor Adapters (`api/_lib/executors/`)

| Adapter                | Protocol                                                |
| ---------------------- | ------------------------------------------------------- |
| `UniversalAgentBridge` | Routes execution packages to workers, manages REL nodes |
| `ClaudeCodeAdapter`    | CLI subprocess execution                                |
| `OpenClawAdapter`      | WebSocket-based agent communication                     |
| `MCPAdapter`           | Model Context Protocol (stub)                           |

### 7. Desktop Worker (`packages/spine-worker/`)

Standalone Node.js package. Connects to cloud API via SSE or polling.

| Component          | Purpose                                                 |
| ------------------ | ------------------------------------------------------- |
| `SpineWorker`      | Main class — lifecycle, job dispatch                    |
| `SSEConnector`     | Server-Sent Events connection                           |
| `PollingConnector` | HTTP polling fallback                                   |
| `RemotionExecutor` | Video rendering via Remotion                            |
| `ShellExecutor`    | Arbitrary shell command execution                       |
| `detector.js`      | Auto-detect local capabilities (ffmpeg, remotion, etc.) |

### 8. Database Layer

TiDB/MySQL with ~30 tables (defined in `schema.sql`).

**Core tables:** users, projects, project_files, project_custom_folders, staging, ideas, sessions, comments, goals, goal_contributions, life_areas, tags, entity_tags, entity_links

**REL tables:** rel_entities, rel_entity_links, rel_entity_tags

**Workflow tables:** workflow_templates, workflow_instances, tasks, workflow_trust, trust_events

**Worker tables:** worker_capabilities, execution_log

**Tracking tables:** daily_checkins, training_logs, outreach_log, weekly_reviews, file_metadata, sync_state, sync_file_state

### 9. Support Infrastructure

| Module         | Location                                    | Purpose                        |
| -------------- | ------------------------------------------- | ------------------------------ |
| CORS           | `api/_lib/cors.js`                          | Per-request CORS headers       |
| Crypto         | `api/_lib/crypto.js`                        | API key encryption/decryption  |
| Cost Guard     | `api/_lib/costGuard.js`                     | AI spend limiting              |
| Trust Ladder   | `api/_lib/trustLadder.js`                   | Tiered trust enforcement       |
| Storage        | `api/_lib/storage/`                         | R2/S3 presigned URL generation |
| DB Migrations  | `scripts/migrate.js`, `scripts/migrations/` | Schema migration runner        |
| Backup/Restore | `scripts/backup.js`, `scripts/restore.js`   | Database backup utilities      |

## Data Flow

### Read Path

```
Component → hook → api.js (req()) → fetch(/api/data?resource=X)
  → data.js (router) → handler module → MySQL query
  → JSON response → api.js → cache.setCollection() → component setState
```

### Write Path (Online)

```
Component → hook → api.js (writeWithQueue()) → fetch(POST/PUT)
  → cache.enqueueWrite() → API call → cache.dequeueWrite() → response
```

### Write Path (Offline)

```
Component → hook → api.js (writeWithQueue()) → cache.enqueueWrite()
  → fetch fails → cache.updateWriteStatus('pending')
  → sync.js detects online → cache.flushWriteQueue() → retry with backoff
```

### Agent Execution Flow

```
User/Workflow → api/agent-execute.js
  → validate execution package + policy
  → select worker via UniversalAgentBridge
  → create REL node (pending) via entityGraph.createNode()
  → dispatch to adapter (ClaudeCode or OpenClaw)
  → agent executes with function calling tools (read_file, write_file, etc.)
  → realize REL node via entityGraph.realizeNode()
  → link output via entityGraph.linkNodes()
```

### Worker Job Flow

```
Workflow step (worker_required: true)
  → api/workflow-job.js: queue job in job_queue
  → Worker polls /api/worker?action=poll or receives SSE event
  → Worker executes locally (Remotion render, shell, etc.)
  → Worker uploads result to R2 via presigned URL
  → Worker POSTs /api/worker?action=result
  → Workflow engine advances to next step
```

## Key Abstractions

### brain:// URI Scheme

Uniform resource addressing across all entities:

```
brain://project/{id}                     — Project
brain://project/{id}/file/{path}         — File within project
brain://project/{id}/task/{taskId}       — Task
brain://goal/{id}                        — Goal
brain://workflow/{id}/step/{stepNum}     — Workflow step
brain://agent/{agentId}                  — Agent
brain://user/{userId}/settings           — User settings
```

Parser: `src/uri.js` (478 lines). Used by entityGraph, agent-execute, and file operations.

### REL (Relational Entity Layer)

`src/entityGraph.js` — Typed directed graph over MySQL. Entities have:

- **Status**: pending → active → complete/failed/orphaned
- **Relations**: depends_on, generated_by, part_of, succeeded_by, input_to, output_from, blocks, relates_to
- **Scopes**: global, project, user, session
- **Memory types**: policy, preference, fact, episodic, trace

### Assistance Modes

Three modes from `src/modeHelper.js`, controlled by `userSettings.assistance_mode`:

- **coach**: Mandatory check-ins, interruptive alerts, auto-triggers
- **assistant**: On-demand, preview mode, filtered notifications
- **silent**: Minimal, no notifications, manual triggers

The mode matrix controls behavior for: daily_checkin, drift_alerts, outreach_enforcement, ai_coach_tab, notifications, ai_tone, agent_trigger, workflow_advance.

### Trust Ladder

Tiered trust for workflow automation. Workflows gain trust through consecutive approvals:

- Tier 1: Every step requires human approval
- Tier 2: Non-destructive steps auto-approve
- Tier 3: Full autonomy (with audit log)

### Offline-First Cache

`src/cache.js` — localStorage-backed state mirror:

- **Collections**: Full dataset cached on bootstrap
- **Write queue**: Pending mutations queued when offline
- **Conflict log**: Tracks local vs server version conflicts
- **Version-aware**: Cache version checked on load, cleared on mismatch

## Entry Points

| Entry        | File                                        | Purpose                        |
| ------------ | ------------------------------------------- | ------------------------------ |
| Frontend     | `index.html` → `src/main.jsx`               | SPA bootstrap                  |
| Auth API     | `/api/auth`                                 | Login/register/profile         |
| Data API     | `/api/data?resource=`                       | All CRUD operations (router)   |
| Projects API | `/api/projects`                             | Project/file/folder operations |
| AI Proxy     | `/api/ai`                                   | Multi-provider AI requests     |
| Agent Exec   | `/api/agent-execute`                        | Agent tool-use execution       |
| Worker Mgmt  | `/api/worker`                               | Desktop worker lifecycle       |
| Job Queue    | `/api/workflow-job`                         | Queue jobs for workers         |
| Integrations | `/api/integrations`                         | GitHub integration             |
| DB Setup     | `scripts/db-setup.js`                       | Initialize database            |
| DB Migrate   | `scripts/migrate.js`                        | Run schema migrations          |
| Worker CLI   | `packages/spine-worker/bin/spine-worker.js` | Start desktop worker           |

## Deployment

- **Platform**: Vercel (framework: Vite)
- **Build**: `vite build` → `dist/` (static) + `api/` (serverless)
- **Database**: TiDB Cloud (MySQL-compatible, port 4000, SSL)
- **Storage**: Cloudflare R2 (presigned uploads)
- **Security headers**: CSP, HSTS, X-Frame-Options configured in `vercel.json`
- **AI providers**: Anthropic, OpenAI, DeepSeek, Mistral, Moonshot (user or env keys)
