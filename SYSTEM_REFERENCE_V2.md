# SYSTEM REFERENCE V2

> The Brain 2.0 - Comprehensive System Reference  
> Built from: PHASE_INDEX.md, codebase/ folder, and archived docs  
> Last Updated: 2026-04-13

---

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [Architecture Patterns](#2-architecture-patterns)
3. [Database Schema](#3-database-schema)
4. [API Endpoints](#4-api-endpoints)
5. [Phase Work Summary](#5-phase-work-summary)
6. [Worker Types](#6-worker-types)
7. [AI Providers](#7-ai-providers)
8. [Workflow System](#8-workflow-system)
9. [REL Entity Graph](#9-rel-entity-graph)
10. [Frontend Patterns](#10-frontend-patterns)
11. [Unified Search](#11-unified-search)
12. [Quick Reference](#12-quick-reference)

---

## 1. Tech Stack

### Languages & Runtime

- **JavaScript** (ES Modules) - Frontend and backend API
- **Node.js 24.x** - Runtime environment
- **React 18** - Frontend framework
- **Vite 6** - Build tool

### Database

- **TiDB Cloud Serverless** (MySQL) - Free tier
- **46 tables** verified (2026-04-13)

### Auth

- **JWT** + bcrypt - Register/login/sessions

### API

- **Vercel serverless** - 12 function slots used: data, projects, ai, agents, worker, workflow-job, worker-callback, agent-execute

### External Services

- Edge TTS - Voiceover generation
- Wikimedia - Stock images
- Multiple AI providers (10 configured)

---

## 2. Architecture Patterns

### Key Patterns (from codebase/ARCHITECTURE.md)

| Pattern                                              | Description                                               | Used In |
| ---------------------------------------------------- | --------------------------------------------------------- | ------- |
| Atomic dual-write                                    | Both entity_tags and rel_entity_tags written in same call | Phase 1 |
| ON DUPLICATE KEY UPDATE                              | Idempotent entity creation                                | Phase 1 |
| Exponential backoff                                  | Retry with increasing delay                               | Phase 3 |
| DAG conditional edges                                | Workflow branching                                        | Phase 4 |
| Provider cascade fallback                            | Primary fails → try next                                  | Phase 6 |
| Cost guardrails                                      | Max spend per workflow                                    | Phase 6 |
| Temporal validity windows                            | valid_from/valid_until on links                           | Phase 9 |
| L0 (raw) → L1 (summary) → L2 (insight) summarization | Hierarchical entity summaries                             | Phase 9 |

### Layers

- **API Layer**: Vercel serverless functions
- **Handler Layer**: Modular resource handlers
- **Database Layer**: TiDB Cloud
- **Frontend Layer**: React SPA

### Data Flow

1. User action → React component
2. API call → Vercel function
3. Handler processes → Database
4. Response → Cache → UI

---

## 3. Database Schema (46 Tables)

### Core Tables

- `users` - User accounts
- `projects` - Project metadata
- `project_files` - File tracking

### REL Graph Tables

- `rel_entities` (108 rows) - Entity graph
- `rel_entity_links` (364 rows) - Entity relationships
- `rel_entity_tags` - Entity tags

### Workflow Tables

- `workflow_templates` - Workflow definitions
- `workflow_runs` - Run instances
- `workflow_steps` - Step tracking

### Additional (46 total)

- `entity_tags`, `tags`, `staging_files`, `sessions`
- `tasks`, `notifications`, `trust_events`
- `worker_connections`, `worker_capabilities`
- And more (see SQL_SCHEMA_STATE.md)

---

## 4. API Endpoints

### Core

| Endpoint | Resource               | Description           |
| -------- | ---------------------- | --------------------- |
| GET/POST | `/api/data?resource=X` | CRUD for any resource |
| GET/POST | `/api/projects`        | Project ops           |
| POST     | `/api/ai`              | AI chat               |
| GET/POST | `/api/agents`          | Agent management      |
| POST     | `/api/agent-execute`   | Execute agent         |
| POST     | `/api/workflow-job`    | Workflow operations   |

### Tasks API (T1)

| Resource               | Description                    |
| ---------------------- | ------------------------------ |
| `tasks`                | CRUD for tasks                 |
| `tasks-sync-file`      | Sync TASKS.md file edits → REL |
| `auto-tasks`           | Get proposed tasks from DEVLOG |
| `create-from-proposed` | Create task from proposed      |

### Auth-Exempt

- `/api/data?resource=auth&action=login`
- `/api/data?resource=auth&action=register`
- `/api/health`

---

## 5. Phase Work Summary (GSD)

### Phase 1: REL System Unification ✅

- `ensureFileEntity()` - file-to-REL mapping
- Bidirectional tag sync
- `entity_metrics` table
- Auto-tagging skeleton files

### Phase 2: Workflow State Persistence ✅

- Step output persistence
- Cold-start resume
- Orphan detection

### Phase 3: Workflow Retry & Timeout ✅

- Exponential backoff
- Dead letter queue
- Timeout handling

### Phase 4: DAG Execution Engine ✅

- Conditional edges
- Parallel branches
- Cycle detection

### Phase 5: Workflow Builder UI ✅

- Drag-drop UI
- Step properties
- Version history

### Phase 6: AI Provider Stability ✅

- Cost estimation
- Provider cascade
- Trust gates

### Phase 7: Entity Context Injection ✅

- REL graph queries in AI steps
- Provenance trail

### Phase 8: Provider Diagnostics UI ✅

- Status dashboard
- Live API validation

### Phase 9: REL Hardening ✅ (2026-04-13)

- Fast Capture API (POST /api/rel/capture)
- Smart Dump (structural + distiller)
- Synthesis Worker (LLM creates L1)
- Temporal Governance
- Vector Search (disabled by default)
- REL Explorer

### Phase T1: Task System Overhaul ✅ (2026-04-21)

- TASKS.md ↔ REL bidirectional sync
- Due date field + display
- Multi-source task aggregation
- Task → Workflow auto-link

---

## 6. Worker Types

| Type             | Description                                           | Example                      |
| ---------------- | ----------------------------------------------------- | ---------------------------- |
| **Dumb Worker**  | CLI-only, no built-in AI. Calls external AI API       | Bare machine running scripts |
| **Smart Worker** | OpenClaw, ClaudeCode, or similar AI with native tools | OpenClaw agent on a box      |

Both use same registration (`worker_capabilities` table) and same Execution/Result packages.

---

## 7. AI Providers (10 Configured)

| Provider           | Free Tier         | Tool Calling | Env Var             |
| ------------------ | ----------------- | ------------ | ------------------- |
| Anthropic (Claude) | No                | Yes          | ANTHROPIC_API_KEY   |
| OpenAI (GPT)       | No                | Yes          | OPENAI_API_KEY      |
| DeepSeek           | No                | Yes          | DEEPSEEK_API_KEY    |
| Moonshot (Kimi)    | Yes (8K/32K)      | Yes          | MOONSHOT_API_KEY    |
| Mistral            | Yes (Tiny)        | Yes          | MISTRAL_API_KEY     |
| OpenRouter         | Yes (free models) | Varies       | OPENROUTER_API_KEY  |
| Google (Gemini)    | Yes (Flash)       | Yes          | GOOGLE_API_KEY      |
| Kilocode           | No                | Yes          | KILOCODE_API_KEY    |
| Groq               | Yes               | Limited      | GROQ_API_KEY        |
| Together AI        | No                | Yes          | TOGETHER_AI_API_KEY |

---

## 8. Workflow System

### Workflow Template Format (v2.0-generic)

```json
{
  "name": "Workflow Name",
  "steps": [
    { "id": "step1", "type": "brain/agent/worker", ... }
  ],
  "edges": [
    { "from": "step1", "to": "step2", "condition": "..." }
  ],
  "inputs": [...],
  "outputs": [...]
}
```

### Workflow Builder UI

- Located at: Brain UI → Workflow Builder tab
- Features: Drag-drop, step properties, import/export

---

## 9. REL Entity Graph

### URI Format

Phase 10 standardized all core UI entities to use the `brain://` scheme for tag consistency and deterministic addressing.

| Entity | URI Pattern |
|--------|-------------|
| Project | `brain://project/{projectId}` |
| Staging | `brain://staging/{stagingId}` |
| Idea | `brain://idea/{ideaId}` |
| Area | `brain://area/{areaId}` |
| Goal | `brain://goal/{goalId}` |
| File | `brain://project/{projectId}/file/{filePath}` |
| Task | `task:{taskId}` (legacy, may migrate later) |

Base REL types (Note, Person, Organisation, etc.) continue to use colon-delimited URIs (e.g., `note:domain:id`, `person:lead:001`).

### Memory Types

- `semantic` - General knowledge
- `episodic` - Events/experiences
- `policy` - Rules/guidelines
- `procedural` - How-to

### Key Functions

- `ensureFileEntity()` - Creates entity on file creation
- `queryGraph()` - Query entities
- `getLineage()` - Track lineage
- `getDependencies()` - Track dependencies

---

## 10. Frontend Patterns

### Core Components

- `TheBrain.jsx` - Main orchestrator (~4000 lines)
- 11 hooks for business logic
- 2 main panels: HubEditorPanel, BrainTabsPanel

### State Management

- React hooks (useState, useEffect)
- Custom hooks for domain logic

---

## 11. Unified Search

### Components

- **Tags**: User-defined labels (entity_tags table)
- **REL Graph**: Relational links (rel_entity_links)
- **Unified Search**: Single interface using both

### Vision

- Smart queries traverse REL graph
- Multi-hop relationships
- Future: Visual REL graph explorer

---

## 12. Quick Reference

### Key Locations

| What                 | Where                  |
| -------------------- | ---------------------- |
| API handlers         | `api/_lib/handlers/`   |
| Frontend components  | `src/components/`      |
| Database migrations  | `src/migrations/`      |
| Workflow definitions | DB: workflow_templates |
| REL entities         | DB: rel_entities       |

### Critical Constraints

- 5/12 Vercel slots remaining (CRITICAL)
- JWT required for most endpoints
- Cost guardrails before execution

---

## Appendix: File Origins

| Current Location                  | Former Location | Contents                  |
| --------------------------------- | --------------- | ------------------------- |
| `.planning/PHASE_INDEX.md`        | NEW             | All 9 phases consolidated |
| `.planning/VERIFICATION_INDEX.md` | NEW             | Phase verification status |
| `.planning/DOC_COMPARISON.md`     | NEW             | Gap analysis              |
| `SYSTEM_REFERENCE_V2.md`          | NEW (this)      | Complete reference        |
| `archive/SYSTEM_REFERENCE_V1.md`  | Moved from root | Old reference (pre-GSD)   |
| `archive/`                        | Various         | Old sprints, docs         |

---

_Last updated: 2026-04-13_

---

## Documentation

- `USER_GUIDE.md` - User guide for The Brain (how to use the system)
- `docs/REL_DICTIONARY.md` - REL entity and relationship type definitions
- `BRAIN_ARCHITECTURE_ANCHOR.md` - System architecture
- `ROADMAP.md` - Development roadmap

## Key Code References

### Provider Cascade (Phase 6)

- **Pattern:** Try providers in order, fallback on failure
- **Code:** `api/ai.js` - provider cascade logic
- **Trigger:** When AI call fails, try next provider in cascade

### LLM Synthesis Worker (Phase 9)

- **Pattern:** Generate L1 (refined summary) from entity content
- **Code:** `src/synthesisWorker.js`
- **Trigger:** Entity marked as "pending_synthesis"

### LLM API Prompt Logic

- **Pattern:** Unified prompt construction for AI calls
- **Code:** `api/ai.js` - prompt builders
- **Related:** `api/_lib/handlers/ai*.js`

### Workflow State Persistence (Phase 2)

- **Pattern:** Save step outputs after each completion
- **Code:** `api/workflow-job.js` - state handling

### DAG Execution (Phase 4)

- **Pattern:** Conditional edges and parallel branches
- **Code:** `src/workflows.js` - DAG engine

### REL Entity Tracking

- **Pattern:** File → REL entity mapping
- **Code:** `api/_lib/relTracking.js` - ensureFileEntity()
- **Trigger:** Any file created in project

### Trust Gate System

- **Pattern:** Human approval at decision points
- **Code:** `api/_lib/handlers/trust.js`
- **Trigger:** Workflow step marked as gate

### TASKS.md ↔ REL Bidirectional Sync (T1)

- **Pattern:** Task sync across UI, REL, and file
- **Code:** `api/_lib/handlers/tasks.js` - tasks, tasks-sync-file
- **UI:** "↻ File" button triggers reverse sync
- **Files:** `brain:/the-brain-2026/TASKS.md` synced on create/complete
