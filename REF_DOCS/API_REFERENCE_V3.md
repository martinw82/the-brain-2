# API REFERENCE V3

> **Current as of:** 2026-05-03  
> **Base URL:** `/api`  
> **Auth:** JWT Bearer token required for all endpoints unless marked exempt.

---

## Table of Contents

1. [Unified Data API (`/api/data`)](#1-unified-data-api)
2. [Projects API](#2-projects-api)
3. [AI Chat](#3-ai-chat)
4. [Agents](#4-agents)
5. [Agent Execution](#5-agent-execution)
6. [Workflows](#6-workflows)
7. [Workflow Job & Worker Callback](#7-workflow-job--worker-callback)
8. [Worker Status](#8-worker-status)
9. [Synthesis & Smart Dump](#9-synthesis--smart-dump)
10. [REL Explorer & Approvals](#10-rel-explorer--approvals)
11. [Deduplication & Contradictions](#11-deduplication--contradictions)
12. [Provider Diagnostics](#12-provider-diagnostics)
13. [Health Check](#13-health-check)

---

## 1. Unified Data API (`/api/data`)

**Pattern:** `GET/POST/PUT/DELETE /api/data?resource=<resource>&[id=<id>]&[action=<action>]`

All resources share common query parameters: `?resource=...`, optional `id`, `project_id`, `user_id` filters, pagination (`page`, `limit`). Body is JSON.

### Resource Index

| Resource | Methods | Handler | Description |
|----------|---------|---------|-------------|
| **staging** | GET, POST, PUT, DELETE | `staging.js` | Intake staging items; `POST action=moveToFolder` approves to project file |
| **ideas** | GET, POST, PUT, DELETE | `staging.js` | Ideas CRUD (uses same handler, `action`=createIdea/updateIdea/deleteIdea) |
| **rel** | POST | `entities.js` | Fast capture: create generic REL entity (Chat, Note, etc.) |
| **entity** | GET, POST, PUT, DELETE | `entities.js` | Generic entity CRUD by type |
| **smart-dump** | GET, POST | `entities.js` | Smart dump ingestion endpoint (unified on brain-capture) |
| **synthesis** | POST | `runSynthesis.js` | Manually trigger synthesis worker for a chat |
| **temporal** | GET | `entities.js` | Temporal entity queries |
| **vector** | GET | `entities.js` | Vector similarity search |
| **rel-explorer** | GET | `relExplorer.js` | Graph exploration data for UI |
| **areas** | GET, POST, PUT, DELETE | `entities.js` | Life areas (categories) |
| **goals** | GET, POST, PUT, DELETE | `entities.js` | Goals with hierarchical parent-child support |
| **templates** | GET, POST, PUT, DELETE | `entities.js` | Project/entity templates |
| **contributions** | GET, POST, DELETE | `entities.js` | Goal contributions (progress entries) |
| **tags** | GET, POST, PUT, DELETE | `entities.js` | Tag definitions (color, category) |
| **rel-entity-tags** | GET, POST, DELETE | `entities.js` | Tag assignments to REL entities (bulk ops supported) |
| **links** | GET, POST, DELETE | `entities.js` | Entity relationship links (uses rel_entity_links) |
| **search** | GET | `entities.js` | Global search across entities |
| **rel-relationships** | GET | `entities.js` | Relationship type definitions |
| **workflow-entity** | GET, POST, PUT, DELETE | `entities.js` | Workflow definitions (new format) |
| **synthesis-logs** | GET | `synthesisLogs.js` | Logs of synthesis runs |
| **synthesis-status** | GET | `synthesisStatus.js` | Current synthesis queue status |
| **rel-approve** | POST | `relApprove.js` | Approve a synthesized entity (promote to first-class) |
| **smart-dump-preview** | POST | `smartDumpPreview.js` | Pre-capture cost/length validation |
| **entity-contradictions** | GET | `contradictions.js` | List contradictions for an entity |
| **resolve-contradiction** | POST | `contradictions.js` | Resolve a contradiction flag |
| **sessions** | GET, POST, PUT, DELETE | `sessions.js` | User sessions (brain dump sessions) |
| **comments** | GET, POST, PUT, DELETE | `sessions.js` | Comments on sessions/entities |
| **daily-checkins** | GET, POST, PUT, DELETE | `sessions.js` | Daily check-in notes |
| **training-logs** | GET, POST, PUT, DELETE | `sessions.js` | Training/exercise logs |
| **weekly-review** | GET, POST, PUT, DELETE | `sessions.js` | Weekly review entries |
| **tasks** | GET, POST, PUT, DELETE | `tasks.js` | Tasks CRUD |
| **auto-tasks** | GET | `tasks.js` | Get proposed/auto-generated tasks |
| **create-from-proposed** | POST | `tasks.js` | Create task from proposed entry |
| **tasks-sync-file** | POST | `tasks.js` | Sync TASKS.md file changes to REL |
| **file_metadata** | GET, POST, PUT | `files.js` | File metadata and summaries |
| **file-summaries** | GET, POST | `files.js` | File content summaries |
| **scripts** | GET, POST, PUT, DELETE | `files.js` | Shell script storage for workers |
| **brain-capture** | POST | `data.js` (inline) | Capture raw brain dump → Chat entity (`status=pending_synthesis`) → synthesis queue |

**Notes:**
- Methods listed are those implemented; 405 Method Not Allowed for others.
- POST often supports bulk operations via `?action=bulk`.
- DELETE typically requires `id` query param.
- `brain-capture` is auth-exempt (requires none or service token).
- **Payload limit:** `MAX_CAPTURE_SIZE` environment variable controls maximum content size in characters (default 100,000). Exceeding returns HTTP 413. Frontend enforces same limit with warning at 80% capacity.

---

## 2. Projects API

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/projects` | GET, POST | `projects.js` | List user's projects; create new project (with optional template/framework) |
| `/api/projects/:id` | GET, PUT, DELETE | `projects.js` | Get, update, or delete a specific project |
| `/api/projects/:id/files` | POST | `projects.js` | Upload file to project |
| `/api/projects/:id/import` | POST | `projects.js` | Import project from ZIP or external source |

Projects are top-level containers. Creation auto-generates skeleton files and initial `staging` area. Project deletion cascades to files and REL entities.

---

## 3. AI Chat

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/ai` | POST | `ai.js` | Chat completion with tool calling; respects provider cascade and cost guardrails |

Request: `{ messages, tools?, model?, provider? }`. Response: `{ content, usage, provider }`.

---

## 4. Agents

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/agents` | GET, POST | `agents.js` | List registered agents; create/update agent definition |
| `/api/agent-execute` | POST | `agent-execute.js` | Execute a single agent step (used by workflows) |

Agents are modular AI workers with their own prompts and tools. Execution uses UniversalAgentBridge to route to appropriate adapter (OpenClaw, Claude Code, MCP).

---

## 5. Workflows

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/workflows` | GET, POST, PUT, DELETE | `_lib/handlers/workflows.js` | Workflow definition CRUD (JSON template) |
| `/api/workflow-job` | POST | `workflow-job.js` | Start a workflow instance; returns `instance_id` |
| `/api/workflow-job/:instance_id` | GET | `workflow-job.js` | Get instance status/step results |

Workflow steps can be `agent`, `worker`, `human`, `script`. Execution locations: `'brain'` (AI), `'worker'` (desktop), `'cloud'` (serverless).

---

## 6. Worker Callback & Status

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/worker-callback` | POST | `workflow-job.js` | Worker reports step completion (success/failure) |
| `/api/worker` | GET, POST | `worker.js` | Worker registration, heartbeat, capability advertisement |
| `/api/worker-capabilities` | GET | `worker.js` | List all registered workers and their capabilities |

Workers poll `/api/worker-job` for assignments (not listed; internal).

---

## 7. Synthesis & Smart Dump

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/data?resource=brain-capture` | POST | `data.js` (inline) | Capture raw text → Chat entity (`status=pending_synthesis`) |
| `/api/data?resource=synthesis` | POST | `runSynthesis.js` | Run synthesis worker manually on a chat |
| `/api/data?resource=synthesis-logs` | GET | `synthesisLogs.js` | List synthesis audit records |
| `/api/data?resource=synthesis-status` | GET | `synthesisStatus.js` | Queue length, last run age, today's cost |
| `/api/data?resource=smart-dump-preview` | POST | `smartDumpPreview.js` | Pre-flight validation: size, cost estimate, parses immediately |
| `/api/data?resource=rel-approve` | POST | `relApprove.js` | Approve a synthesized entity (moves from `pending_synthesis` to `complete`) |
| `/api/data?resource=entity-contradictions` | GET | `contradictions.js` | List contradictions for a given entity |
| `/api/data?resource=resolve-contradiction` | POST | `contradictions.js` | Mark a contradiction resolved |

Smart Dump flow: capture → chunk → LLM → dedup/contradiction → review → approve → main tables.

---

## 8. REL Explorer & Approvals

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/data?resource=rel-explorer` | GET | `relExplorer.js` | Force-graph data for visualization |
| `/api/data?resource=rel-entity-tags` | GET, POST, DELETE | `entities.js` | Tag management (bulk attach/detach) |
| `/api/data?resource=links` | GET, POST, DELETE | `entities.js` | Entity relationship links |
| `/api/data?resource=search` | GET | `entities.js` | Full-text search across entities |

---

## 9. Deduplication & Contradictions

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/data?resource=dedup-check` | POST | (in `contradictions.js`) | Pre-capture duplicate check (4-layer) |
| `/api/data?resource=entity-contradictions` | GET | `contradictions.js` | List flagged contradictions |
| `/api/data?resource=resolve-contradiction` | POST | `contradictions.js` | Resolve or dismiss contradiction |

---

## 10. Provider Diagnostics

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/provider-diagnostics` | GET | `provider-diagnostics.js` | Health status per provider (available, latency, error) |
| `/api/check-provider` | POST | `provider-diagnostics.js` | Manual health check trigger (internal) |

---

## 11. Health Check

| Endpoint | Methods | Handler | Description |
|----------|---------|---------|-------------|
| `/api/health` | GET | (Vercel) | Returns `{ status: 'ok' }` — used by uptime monitors |

---

**Notes:**
- All `/api/data` resources support standard pagination (`page`, `limit`) where list is returned.
- Error responses: `{ error: string, details?, timestamp }`
- Rate limiting: 200 req/min per user (configurable).
- For full request/response schemas, see handler source files (they include inline JSDoc comments).

*This reference generated from codebase (2026-05-03). Minor omissions possible; consult handler code for definitive contracts.*
