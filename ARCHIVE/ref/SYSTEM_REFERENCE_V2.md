<!-- ARCHIVED — superseded by REF_DOCS/SYSTEM_REFERENCE_V3.md -->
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

## Local Development

### Quick Start

```bash
# Install dependencies
npm install

# Start backend API server (port 3100)
./run-server.sh

# In another terminal, start frontend dev server (port 5173)
npm run dev
```

The frontend automatically proxies `/api/*` calls to the backend during development.

---

### Environment Variables

Copy `.env.example` to `.env` and fill in required keys:

| Variable | Purpose | Required? |
|----------|---------|-----------|
| `JWT_SECRET` | Sign session tokens | ✅ yes |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | TiDB/MySQL connection | ✅ yes |
| `DB_SSL` | TLS for DB connection (true/false) | optional |
| `ANTHROPIC_API_KEY`, `MISTRAL_API_KEY`, etc. | LLM provider credentials | optional (free cascade works without) |

`.env` is gitignored. Never commit real secrets.

---

### run-server.sh

Convenience wrapper that:
- CD's to project root
- Sources `.env` (and `.env.keys` if present)
- Exports `LOCAL_MODE=true`
- Executes `node scripts/local-server.js`

This starts an Express server on `http://localhost:3100` that wraps all Vercel-style API handlers for local use.

---

### Pre-commit Hooks

Husky runs on every `git commit`:

1. **Format check** — `npm run format:check` (starts with Prettier). Commit blocked if code is not formatted.
2. **Secret scanning** — `detect-secrets` scans staged files against `.secrets.baseline`. False positives can be audited via `npx detect-secrets audit .secrets.baseline`.

Baseline file (`.secrets.baseline`) whitelists files safely containing API keys (`.env.example`, fixtures, logs).

---

### Database Reset (Local Development)

From the frontend Settings → Danger Zone → "Delete all my data", or via curl:

```bash
curl -X POST http://localhost:3100/api/data?resource=wipe-user \
  -H "Content-Type: application/json" \
  -b "SESSION=<jwt-token>" \
  -d '{"confirm": "DELETE_ALL_MY_DATA"}'
```

This drops **all** user-scoped data across every table (REL, projects, files, tasks, workflows, etc.). Safe to run on local DB; the target DB is fully determined by the JWT's `user_id`.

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
- **Files:** `brain:/default-tasks-project/TASKS.md` synced on create/complete

---

## Smart Dump Reconciliation (S2)

### Overview

Smart Dump is the unified intake system for The Brain. It allows users to capture unstructured content (chat logs, meeting notes, emails) and have the system automatically extract structured REL entities (Tasks, Notes, Decisions, etc.) via LLM synthesis. Key components:

- **Capture API** (`brain-capture`) stores raw content as `Chat` entities.
- **Synthesis Worker** (`runSynthesisWorker`) processes pending Chats in background.
- **Deduplication Engine** prevents duplicate entity creation across chunks and existing REL.
- **Contradiction Resolver** flags conflicting entities for human review.
- **Hub & Global Views** integrate capture, review, and approval flows.
- **Settings** control cost caps, thresholds, and behavior.

**Textual lifecycle diagram:**

```
manual capture → Chat(pending_synthesis/captured)
               → worker processes → Chat(complete/llm_synthesis)
               → LLM extracts → Derived(pending_review/llm_extracted)
               ↓
          auto-approve? ──Yes→ Derived(complete/auto_approved) → create Task/Note/...
               ↓ No
          human review → Derived(complete/approved | orphaned/dismissed | pending/contradiction_flagged)
```

### Entity Lifecycle

| Entity Type | Status | Status Detail | Transitions |
|-------------|--------|---------------|-------------|
| **Chat** (source) | `pending_synthesis` | `captured` | → `processing` → `complete`/`failed` |
| | | `llm_synthesis` | after chunks processed |
| | | `parse_error` | on JSON failure |
| **Derived** (extracted) | `pending_review` | `llm_extracted` | → `complete/auto_approved` or `complete/approved` |
| | | `low_confidence` | if confidence < 0.5 |
| | | `contradiction_flagged` | if conflict detected |
| | `complete` | `auto_approved` | confidence ≥ threshold |
| | | `approved` | human approved |
| | | `dismissed` | human discarded |
| | `orphaned` | `dismissed` | no project assigned |

### Core Fields (S2 additions)

| Field | Type | Description |
|-------|------|-------------|
| `l0_raw` | TEXT | Full raw source content (unlimited) |
| `l1_summary` | VARCHAR(200) | One-sentence recap after synthesis |
| `l2_insight` | VARCHAR(500) | Key takeaway, decision, or blocker |
| `confidence` | DECIMAL(3,2) | LLM confidence 0.00–1.00 |
| `confidence_factors` | JSON | Breakdown of confidence scoring |
| `user_id` | VARCHAR(36) | User who captured the Chat (for task assignment and settings) |

### Project Routing

- If `project_uri` provided on capture, Chat is linked to that project.
- If omitted, Chat goes to global orphan pool (`status='pending_synthesis'`, `domain='general'`).
- During entity creation, `resolveProject()` attempts to match `suggested_project` from LLM; if none, falls back to Chat's `metadata.project_uri`; if still none, entities domain is `general`.
- In Review tab, user can assign orphan entities to a project; then the derived Task/Note is linked accordingly and TASKS.md updated.

### TASKS.md Sync (Decoupled)

**DB → file:** Debounced queue triggered on task create/complete/approve. Generates canonical markdown with headers, checkboxes, priority badges, and task IDs. File written to `brain:/default-tasks-project/TASKS.md`.

**File → DB:** Periodic cron (every 5 min) + manual "Sync Now" button parses markdown, creates new tasks (dual-write to `tasks` + `rel_entities`), and marks completed tasks.

Both directions are idempotent; duplicate detection by title prevents double-creation.

### Settings Keys

Settings are stored in `rel_entities` with `domain='settings'`. Smart Dump keys:

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `synthesis_batch_size` | integer | 10 | Max pending chats processed per run |
| `synthesis_interval_minutes` | integer | 30 | How often worker runs automatically |
| `auto_approve_threshold_task` | decimal (0-1) | 0.9 | Confidence required to auto-approve Tasks |
| `auto_approve_threshold_note` | decimal | 0.8 | Auto-approve Notes |
| `auto_approve_threshold_decision` | decimal | 0.85 | Auto-approve Decisions |
| `dedup_window_days` | integer | 30 | Only consider REL entities created in last N days for fuzzy dedup |
| `enable_contradiction_detection` | boolean | true | Toggle contradiction flagging |
| `daily_cost_cap_usd` | decimal | 5.00 | Maximum daily spend on LLM synthesis |

Access via `GET/PUT /api/data?resource=smart-dump-settings`.

### New Database Tables

- `synthesis_chunks` — stores each chunk's text and digest for audit/replay
- `synthesis_audit` — aggregated run statistics (cost, duration, counts)
- `deduplication_log` — every merge event with details
- `entity_contradictions` — contradiction records awaiting resolution

---

## 13. Quick Reference (continued)

### Smart Dump Utilities

| Utility | Purpose |
|---------|---------|
| `src/lib/chunking.js` | Split large text into overlapping chunks with line tracking |
| `src/deduplicationEngine.js` | 4-layer dedup: exact digest → title similarity → TF-IDF content |
| `src/contradictionResolver.js` | Detect direct, priority, temporal, assumption conflicts |
| `src/synthesisWorker.js` | Main orchestration worker |
| `src/utils/tasksMdSync.js` | Bidirectional sync between REL tasks and TASKS.md |
| `src/components/SmartDumpPanel/` | UI: Capture, Queued, Review tabs |
| `src/components/widgets/SynthesisStatusWidget.jsx` | Dashboard widget |

### Important Notes

- Cost estimation: $0.002 per chunk (approx). Actual varies by provider.
- Worker respects per-user `daily_cost_cap_usd` and will skip batch if over.
- Settings are per-user; system uses first Chat's user_id in batch or `system`.
- Contradictions only flagged between newly extracted entities; cross-check with existing REL not performed (deferred to S3).

---

_Last updated: 2026-04-29 (post-S2-07: devtools, admin endpoints, reliability)_

