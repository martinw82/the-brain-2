# SYSTEM_REFERENCE.md
**Product:** Spine (codebase: `the-brain-2`)  
**Repo:** martinw82/the-brain-2  
**Live URL:** the-brain-2.vercel.app  
**Last updated:** 2026-04-06 — Sprint 1.5 COMPLETE: Smart Worker architecture proven in production (OpenClaw end-to-end test passed)  
**Current version:** v2.2.1 (Brain OS with Worker Integration)  

> This document is a factual reference for the current state of the codebase. For architectural principles and rules, see `BRAIN_ARCHITECTURE_ANCHOR.md`. For Brain/Worker handshake protocol, see `BRAIN_WORKER_CONTRACT.md`. For active sprint, see `ROADMAP.md`.

--- 
---

## 1. Version History

| Version | Date | Milestone |
|---|---|---|
| v0.1 | Pre-2026 | Original concept (Next.js / Firebase / Genkit) |
| v1.0 | 2026-03-12 | React/Vite + TiDB + Vercel serverless, Phases 0–4 |
| v2.0 | 2026-03-15 | Agent orchestration, modes, workflows, memory |
| v2.1 | 2026-03-17 | Frontend refactor (14k → 4k lines), full test suite |
| v2.2 | 2026-03-25 | Brain OS: REL graph, Trust Ladder, UAB, 3 pipelines |
| v2.2.1 | 2026-04-01 | Brain ↔ Worker PoC complete (Sessions 057–058) |

---

## 2. Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 18 + Vite 6 | Modular: orchestrator + 11 hooks + 2 panels + 20+ components |
| Styling | Inline dark monospace | JetBrains Mono / Fira Code |
| API | Vercel serverless | **7/12 functions used — 5 slots remain** (critical constraint) |
| Database | TiDB Cloud Serverless (MySQL) | Free tier, EU-central-1, **46 tables** (verified via SQL_SCHEMA_STATE.md) |
| Auth | JWT + bcrypt | Register / login / sessions |
| AI | Multi-provider proxy | 10 providers — see §7 |
| Migrations | `scripts/migrate.js` + `src/migrations/` | Versioned v1–v32 applied + 0002_rel_foundation.sql + 0003_worker_system.sql + ai_usage + workflow_template columns |
| Deployment | Vercel | `vercel.json` present |
| Testing | Jest + React Testing Library | 175+ unit tests + 31 entity graph tests |
| CI | GitHub Actions | `phase0-gate.yml` runs entityGraph tests on every PR to main |

---

## 2.5 Worker Types

The Brain supports two worker types via the same Contract (see `BRAIN_WORKER_CONTRACT.md`):

| Type | Description | Example |
|------|-------------|---------|
| **Dumb Worker** | Standalone process, no built-in AI. Receives jobs, calls external AI API, returns results. | Bare machine running CLI scripts |
| **Smart Worker** | OpenClaw, ClaudeCode, or similar AI with native tools. Polls Brain directly, executes using own tools. | OpenClaw agent on a box |

Both use the same registration system (`worker_capabilities` table) and same Execution/Result packages.

---

## 2.6 Unified Search Architecture

The Brain implements a **unified search system** that combines tags and REL (Relational Entity Link) graph:

| Component | Description |
|-----------|-------------|
| **Tags** | User-defined labels on entities (via `entity_tags` table) |
| **REL Graph** | Relational links between entities (`rel_entities`, `rel_entity_links`) |
| **Unified Search** | Single search interface that uses both - smart queries can do multi-hop REL searches |

### How It Works:

1. **Single "Search" UI** - No separate REL search, just "Search" that is smart
2. **Multi-hop Queries** - LLM sitting on top knows how to traverse REL graph for deep knowledge
3. **Bi-directional Sync** - User tags ↔ REL entity tags synced (in progress)
4. **All Files → REL** - Bridge to ensure all project files create REL entities, not just workflow outputs

### Future Vision:
- "Everything knows everything" - deep knowledge via multi-hop REL queries
- LLM context built from REL traversal
- Visual REL graph explorer (future phase)

---

## 3. File & Folder Structure

```
the-brain-2/
├── src/
│   ├── TheBrain.jsx              # Orchestrator (~3,962 lines) — state, hook wiring, nav JSX
│   │
│   ├── hooks/                    # All business logic (11 hooks)
│   │   ├── useProjectCrud.js     # Project CRUD, file ops, onboarding, bootstrap (677 lines)
│   │   ├── useStagingOps.js      # Staging pipeline (82 lines)
│   │   ├── useSessionOps.js      # Ideas, sessions, checkins, training, outreach (191 lines)
│   │   ├── useNotifications.js   # Notification CRUD (77 lines)
│   │   ├── useTaskOps.js         # Task management + agent polling (109 lines)
│   │   ├── useAI.js              # Search, AI coach, context builder (148 lines)
│   │   ├── useTagOps.jsx         # Tag CRUD + QuickTagRow component (166 lines)
│   │   ├── useMetadata.js        # File metadata + AI suggestions (113 lines)
│   │   ├── useDataSync.js        # Seed defaults, cache sync, online status (218 lines)
│   │   ├── useUndoRedo.js        # Undo/redo history management
│   │   └── useBreakpoint.js      # Responsive breakpoints (mobile/tablet/desktop)
│   │
│   ├── components/
│   │   ├── panels/
│   │   │   ├── HubEditorPanel.jsx    # All 9 hub tab contents (1,480 lines)
│   │   │   └── BrainTabsPanel.jsx    # All 12 brain tab contents (2,150 lines)
│   │   ├── TrustApprovalPanel.jsx    # v2.2: unified approval inbox
│   │   ├── WorkflowRunner.jsx        # Workflow start/progress/controls
│   │   ├── AgentManager.jsx          # Agent registry UI
│   │   ├── FileSummaryViewer.jsx     # L0/L1 summary display
│   │   └── ...20+ modals, viewers, UI components
│   │
│   ├── utils/
│   │   ├── constants.js          # Design tokens, colours, touch targets
│   │   ├── projectFactory.js     # Project creation helpers
│   │   ├── fileHandlers.js       # File processing utilities
│   │   └── renderers.js          # Markdown + URI rendering
│   │
│   ├── entityGraph.js            # v2.2: REL entity graph (8 core functions)
│   ├── agents.js                 # Agent registry service (load, find, select, clone)
│   ├── workflows.js              # Workflow execution engine
│   ├── modeHelper.js             # Coach/Assistant/Silent behaviour matrix
│   ├── uri.js                    # brain:// URI utilities (12 functions)
│   ├── summaries.js              # L0/L1 summary generation utilities
│   ├── retrieval.js              # Recursive directory retrieval
│   ├── memory.js                 # Memory management (6 categories)
│   ├── agentFunctions.js         # Client-side function definitions for agent tool calling
│   ├── workflowLearning.js       # Workflow pattern analysis and suggestions
│   └── communityWorkflows.js     # Community workflow sharing/discovery
│
├── api/
│   ├── agent-execute.js          # Agent execution with function calling + provider fallback
│   ├── agents.js                 # Agent task execution (mode-aware)
│   ├── ai.js                     # Multi-provider AI proxy (streaming)
│   ├── data.js                   # Router hub — CRUD, auth, trust, workflows (14+ resource types)
│   ├── projects.js               # Project CRUD + file/folder operations
│   ├── worker.js                 # Desktop worker management (SSE, polling, job results)
│   ├── workflow-job.js           # Queue workflow steps for worker execution
│   └── _lib/
│       ├── trustLadder.js        # Trust Ladder tier logic
│       ├── costGuard.js          # Budget enforcement and provider fallback
│       ├── providers.js          # Centralised provider registry (10 providers)
│       ├── relTracking.js        # Shared REL entity registration utility (NEW — Session 058)
│       ├── cors.js               # CORS helpers
│       ├── crypto.js             # JWT / bcrypt helpers
│       └── executors/
│           ├── UniversalAgentBridge.js   # Routes to capable workers
│           ├── ClaudeCodeAdapter.js      # CLI subprocess adapter
│           ├── OpenClawAdapter.js        # HTTP/queue dual-path adapter
│           └── MCPAdapter.js             # MCP JSON-RPC over HTTP adapter
│
├── public/agents/
│   ├── system-dev.md             # 7 original system agents (v2.0)
│   ├── system-content.md
│   ├── system-strategy.md
│   ├── system-design.md
│   ├── system-research.md
│   ├── system-outreach.md
│   ├── system-finance.md
│   ├── system-relation-maintainer.md
│   ├── system-youtube-research.md    # YouTube pipeline agents
│   ├── system-youtube-script.md
│   ├── system-youtube-storyboard.md
│   ├── system-youtube-keywords.md
│   ├── system-youtube-retention.md
│   ├── system-assessment-v1.md
│   ├── system-competition-research.md
│   ├── system-competition-submitter.md
│   ├── system-inbound-monitor.md
│   ├── system-outreach-trade.md
│   ├── system-social-content.md
│   ├── system-content-humorous.md    # Content style variants
│   ├── system-content-professional.md
│   ├── system-content-fiction.md
│   ├── system-content-sad.md
│   ├── system-content-narrative.md
│   ├── system-content-persuasive.md
│   └── workflows/
│       ├── video-auto-pipeline.json          # YouTube Factory (12 steps, 3 trust gates) — ORIGINAL REFERENCE
│       ├── video-auto-pipeline-generic.json  # YouTube Factory — GENERIC LEGO FORMAT (Sprint 1)
│       ├── competition-pipeline.json         # Competition Hunter (6 steps, 2 gates)
│       ├── b2b-outreach-pipeline.json        # B2B Outreach (6 steps, 2 gates)
│       └── system-workflows.json             # 5 system workflow templates
│       # NOTE: Two-file state for YouTube — original kept as reference, generic is lego-block format per Contract v1.2
│
├── packages/
│   └── spine-worker/             # Desktop worker package (npm install + npm start)
│
├── scripts/
│   ├── migrate.js                # Versioned DB migrations v1–v32
│   └── run-tests.js              # Comprehensive test runner
│
├── src/migrations/
│   ├── 0001_add_updated_at.sql
│   └── 0002_rel_foundation.sql   # v2.2: 7 REL foundation tables
│
├── src/__tests__/                # 175+ Jest tests across 18 modules
├── src/config/
│   └── trustLadder.js            # Trust Ladder configuration constants
│
├── .github/
│   ├── workflows/phase0-gate.yml # CI: runs entityGraph tests on every PR
│   └── PULL_REQUEST_TEMPLATE.md  # Provenance + Trust Ladder compliance checklist
│
├── remotion/poc/                 # Remotion scaffolding (PoC pending execution)
│   ├── composition.tsx
│   └── storyboard JSON template
│
├── schema.sql                    # Full DB schema (source of truth alongside migrate.js)
├── vercel.json                   # Vercel deployment config
├── package.json                  # Dependencies + build scripts
└── index.html                    # Entry point (includes mermaid@10 CDN)
```

---

## 4. Database Schema (39 Tables)

### Core — v1.0
| Table | Purpose |
|---|---|
| `users` | Auth, settings JSON, onboarding status, ai_provider_settings |
| `projects` | Project records with health, phase, template |
| `project_files` | All files — includes `content_type` and `storage_ref` columns (migration v32) |
| `project_custom_folders` | User-defined folder structure per project |
| `staging` | Staging pipeline items |
| `ideas` | Quick capture ideas |
| `sessions` | Focused work sessions with duration tracking |
| `comments` | Comments on projects/files |
| `refresh_tokens` | JWT refresh token storage |

### Phase 1 Foundations
| Table | Purpose |
|---|---|
| `schema_migrations` | Migration tracking (name + executed_at) |
| `life_areas` | The five life areas (Business, Health, Relationships, Creative, Personal) |
| `goals` | Goal tracking with progress |
| `goal_contributions` | Project → Goal contribution links |
| `tags` | Tag definitions |
| `entity_tags` | Tag → entity links (existing UI tag system — separate from REL tags) |
| `entity_links` | Generic entity links (existing UI — separate from REL graph) |
| `templates` | Project templates |

### Phase 2–4 Features
| Table | Purpose |
|---|---|
| `file_metadata` | Extended metadata per file (category, status, AI suggestions) |
| `sync_state` | Local folder connection per project |
| `sync_file_state` | File hashes for change detection |
| `daily_checkins` | Daily energy/mood/progress tracking |
| `training_logs` | Kyokushin/training session records |
| `outreach_log` | B2B outreach tracking |
| `weekly_reviews` | Weekly review records |
| `notifications` | In-app notifications with type, message, read status |
| `project_integrations` | GitHub integration per project |

### v2.0 Infrastructure
| Table | Purpose |
|---|---|
| `ai_usage` | Per-user per-day token + cost tracking. Schema: user_id, date, **provider**, **model**, input_tokens, output_tokens, cost_usd. Unique key on (user_id, date, provider). |
| `user_ai_settings` | Deprecated — settings now stored in `users.settings` JSON column under `ai_provider_settings` key |
| `tasks` | Universal task queue — assignee_type: human/agent/integration |
| `file_summaries` | L0/L1 hierarchical summaries with content hash |
| `workflow_templates` | Workflow definitions — includes `inputs` JSON (field definitions) and `triggers` JSON (trigger config) columns (migration 005) |
| `workflow_instances` | Running workflow executions — includes `trust_tier INT DEFAULT 1` and `pending_gate TEXT` columns |
| `memories` | 6-category auto-extracted memory store |
| `community_workflows` | Community workflow sharing |
| `user_integrations` | External service integrations (GitHub, Google, Email) |
| `integration_sync_log` | Integration sync history |

### v2.2 Brain OS — REL Foundation (migration 0002_rel_foundation.sql)
| Table | Purpose |
|---|---|
| `rel_entities` | URI-keyed entity graph nodes. Every file/task/asset registers here before execution |
| `rel_entity_links` | Directed edges: `depends_on`, `generated_by`, `part_of`, `succeeded_by`, `version_of`, `input_to`, `output_from`, `blocks`, `relates_to`, `awaits_reply_by`, `responds_to` |
| `rel_entity_tags` | Tags on REL entities; supports `propagateTags()` inheritance |
| `worker_capabilities` | Worker registry for UAB routing — includes `connection_id` and `supported_protocols` JSON columns (updated migration 0003) |
| `execution_log` | Every worker execution: provider, cost_usd, tokens, duration, quality |
| `workflow_trust` | Trust Ladder state per workflow: current_tier, run_count, approval rates |
| `trust_events` | Audit log for every trust gate decision |

### Migration 0003 — Worker System (SSE-Based Job Delivery, 2026-03-28)
| Table | Purpose |
|---|---|
| `worker_connections` | Active desktop worker connections — connection_type ENUM(websocket/sse/polling), status, capabilities JSON, current_job, last_seen |
| `job_queue` | Jobs waiting for worker execution — job_type (video.render/shell.execute/file.process), status, priority, payload JSON, assigned_to worker_id, result JSON |
| `job_logs` | Per-job audit log — level (debug/info/warn/error), message, metadata JSON. Index on (job_id, timestamp) |

**Note on table count:** The 39-table figure predates migration 0003. Current live count is likely 42 (39 + worker_connections, job_queue, job_logs) — verify against live DB before citing a specific number.

---
## 4.5 Worker Types: Smart vs Dumb (Production Status)

**Last updated:** 2026-04-06  
**Status:** Smart Worker proven in production. Dumb Worker theoretical only.

### Type A: "Smart" Worker (Built-in AI) — PRODUCTION PROVEN ✅

**Implementation:** OpenClaw, ClaudeCode, or similar AI with native tool access polling Brain directly.

**Your Production Setup:**
- **Machine:** Fly.io box running OpenClaw AI
- **Connection:** Polls Brain directly via `GET /api/worker?action=poll`
- **Execution:** Uses own AI tools (file write, web search, exec, browser) — no external AI API needed
- **Registration:** `worker_type: 'smart'` in `worker_connections` table

**Capabilities Pattern (Universal + Opt-Out):**
```json
{
  "worker_type": "smart",
  "capabilities": {
    "*": { "available": true },
    "video.render": { "available": false }
  }
}

Production Finding (April 2026): OpenClaw successfully executed full 12-step YouTube workflow with universal wildcard capabilities. Smart Workers auto-upgrade when Brain adds new capabilities without re-registration.
Environment Variables (Fly.io Worker):
bash
Copy
export WORKER_ID="fly-worker"
export BRAIN_URL="https://the-brain-2.vercel.app"
export WORKER_TOKEN="jwt-from-brain-ui"
export POLL_INTERVAL=5000
# NO KILO_API_KEY needed — uses own AI
Type B: "Dumb" Worker (External AI) — THEORETICAL ONLY ⚠️
Implementation: Standalone Node.js script calling external AI API.
Status: Untested in production. Architecture documented but not validated.
Use Case: Specialized hardware (GPU render nodes) where AI assistant cannot run.
Requirements if implemented:
worker_type: 'dumb' in registration
Explicit capability listing required for every function
External AI API key (Kilo/OpenAI) required
Manual updates when Brain adds capabilities
From Brain's Perspective (Contract v1.3)
Both worker types are identical:
Worker registers with capabilities (Smart: {"*": true}, Dumb: explicit list)
Brain queues job for capability match
Worker polls GET /api/worker?action=poll or receives HTTP POST
Brain returns Execution Package per Contract v1.2 §1
Worker executes (however it wants)
Worker reports structured Result Package per Contract v1.2 §2
Key: Brain validates Result Package format, not execution method.
Current Production Worker State (2026-04-06)
Table
Attribute	Value
Worker ID	fly-worker
Type	smart
Status	online (last verified)
Capabilities	Universal (*) with video.render: false
Location	Fly.io via Cloudflare tunnel
Last Test	2026-04-05 — Full 12-step workflow executed
Database Schema
sql
Copy
worker_type ENUM('smart', 'dumb') DEFAULT 'dumb'
capabilities JSON  -- Object format for both types
Migration applied: migrations/010_add_worker_type.sql


---

## 5. API Endpoints

### Serverless Functions (7/12 used — 5 slots remain)

| File | Purpose |
|---|---|
| `api/agent-execute.js` | Agent execution with function calling + multi-provider fallback |
| `api/agents.js` | Agent task execution (mode-aware) |
| `api/ai.js` | Multi-provider AI proxy (streaming) |
| `api/data.js` | Router hub — all generic resources (see below) |
| `api/projects.js` | Project CRUD + file/folder operations |
| `api/worker.js` | Desktop worker management: SSE, polling, job results |
| `api/workflow-job.js` | Queue workflow steps for worker execution |

**Rule:** New code goes in `api/_lib/` as utilities, or is merged into an existing function file. Never create a new top-level `api/*.js` file without consuming a slot deliberately.

### Generic Resources via `/api/data?resource=`

```
projects · files · folders · life-areas · goals · contributions
tasks · workflows · workflow-instances · workflow-patterns
daily-checkins · training-logs · outreach
memories · community-workflows · integrations · file-summaries
mode-suggestions · auto-tasks · agent-stats
notifications · search · sync_state · sync-file-state
drift-check · ai-metadata-suggestions · scripts
trust (GET: pending gates / POST: record decision)
user-ai-settings (GET + PUT via users.settings JSON)
setup-db (POST: creates missing tables on live DB)
cleanup-orphans · cleanup-stale
```

### Key API Patterns
- Auth header: `Authorization: Bearer {jwt_token}`
- All mutation: `Content-Type: application/json`
- Trust gates: `GET ?resource=trust` for pending, `POST ?resource=trust` to record decision
- DB setup (emergency): `POST ?resource=setup-db` from browser console

---

## 6. Agent Layer

### Agent Architecture
- **Definitions:** `public/agents/system-*.md` — YAML frontmatter + system prompt body
- **Ephemeral:** agents spin up, execute, die — no persistent state
- **Immutable:** change prompt = new file with new version ID
- **Stats:** derived from `tasks` table (execution history, success rate, avg cost)
- **Naming convention:** `system-{name}-v{N}` for system agents; `{name}-v{N}-{project}-{date}` for user clones

### System Agent Roster (21 agents)

**Original 7 (v2.0):**
- `system-dev` — code.write, code.review, code.debug, code.test, code.deploy
- `system-content` — content.write, content.edit, content.social, content.email
- `system-strategy` — strategy.plan, strategy.research, strategy.analyze
- `system-design` — design.ui, design.assets, design.brand
- `system-research` — research.market, research.tech, research.competitor
- `system-outreach` — outreach management
- `system-finance` — financial tracking and analysis

**v2.2 Pipeline Agents (14 new):**
- YouTube: `system-youtube-research`, `system-youtube-script`, `system-youtube-storyboard`, `system-youtube-keywords`, `system-youtube-retention`, `system-assessment-v1`
- Competition: `system-competition-research`, `system-competition-submitter`
- B2B: `system-inbound-monitor`, `system-outreach-trade`, `system-social-content`
- Content styles: `system-content-humorous`, `system-content-professional`, `system-content-fiction`, `system-content-sad`, `system-content-narrative`, `system-content-persuasive`

**Maintenance:**
- `system-relation-maintainer` — daily orphan detection, circular dependency detection, graph health report

---

## 7. AI Provider System

### 10 Configured Providers

| Provider | Free Tier | Tool Calling | Env Var |
|---|---|---|---|
| Anthropic (Claude) | No | Yes | `ANTHROPIC_API_KEY` |
| OpenAI (GPT) | No | Yes | `OPENAI_API_KEY` |
| DeepSeek | No | Yes | `DEEPSEEK_API_KEY` |
| Moonshot (Kimi) | Yes (8K/32K) | Yes | `MOONSHOT_API_KEY` |
| Mistral | Yes (Tiny) | Yes | `MISTRAL_API_KEY` |
| OpenRouter | Yes (free models) | Varies | `OPENROUTER_API_KEY` |
| Google (Gemini) | Yes (Flash) | Yes | `GOOGLE_API_KEY` |
| Kilocode | No | Yes | `KILOCODE_API_KEY` |
| Groq | Yes | Limited | `GROQ_API_KEY` |
| Together AI | No | Yes | `TOGETHER_API_KEY` |

### Provider Fallback Chain (agent-execute.js)
```
User's configured provider (from users.settings.ai_provider_settings)
  ↓ fails
openrouter (free models)
  ↓ fails
groq (free tier)
  ↓ fails
google (Gemini free tier)
  ↓ fails
moonshot (free tier)
  ↓ all fail
503 error with diagnostics
```

### Key Files
- `api/_lib/providers.js` — centralised provider registry (models, pricing, tool support flags, free tier flags)
- `api/agent-execute.js` — execution with fallback chain
- `api/ai.js` — direct AI proxy (same provider logic)
- Provider settings stored in: `users.settings.ai_provider_settings` JSON column

---

## 7.5 Synthesis Worker (REL Entity Summarization)

The Synthesis Worker generates L0/L1 summaries for REL entities using AI.

### How to Use:
1. Go to **Provider Diagnostics** page in the Brain UI
2. Click the **Synthesis** tab
3. View pending entities (marked "pending" in rel_entities)
4. Click "Run Real Synthesis" to process

### Technical Details:
- Endpoint: `GET /api/data?resource=synthesis` and `POST /api/data?resource=synthesis&run=true`
- Uses server-side LLM calls (bypasses browser auth)
- Falls back to light extraction if LLM fails
- Creates entity summaries stored in `rel_entities.content_summary`

### Status:
- ✅ Working (fixed 2026-04-11)
- Accessible via Provider Diagnostics > Synthesis tab
- Future: Integrate into main UI as a discoverable feature


## 8. Production Pipelines

### YouTube Factory
- **Steps:** 12 (YT_RESEARCH → YT_SCRIPT → YT_RETENTION → YT_STORYBOARD → YT_SEO → YT_ASSESSMENT + asset/render/upload stages)
- **Trust gates:** 3 (post-script, post-storyboard, pre-upload)
- **Output:** Upload-ready video package in `pipeline-youtube/` namespaced paths
- **Inputs:** `topic` (required), `niche` (optional), `audience` (optional)

### Competition Hunter
- **Steps:** 6 (competition-research → 6 style writers → competition-submitter)
- **Trust gates:** 2 (review, submit)
- **Output:** Submitted competition entries

### B2B Outreach
- **Steps:** 6 (outreach-trade → inbound-monitor → social-content)
- **Trust gates:** 2 (review, send)
- **Output:** Sent emails + CRM updates

### System Workflow Templates (non-pipeline)
1. 🚀 Product Launch — 7 steps
2. ✍️ Content Sprint — 5 steps
3. 💡 Idea → Brief — 6 steps
4. 📊 Weekly Review — 6 steps
5. 🔒 Security Audit — 5 steps

---

## 9. Trust Ladder

| Tier | Name | Behaviour |
|---|---|---|
| T1 | Full review | Every gate reviewed by human. Default for all new pipelines. |
| T2 | Batch digest | Human reviews at key checkpoints |
| T3 | Autopilot | Minimal intervention. Must be earned. |

### Progression Thresholds (configurable in `src/config/trustLadder.js`)
- T1 → T2: 20 runs + 90% approval rate + 5 consecutive approvals
- T2 → T3: 40 runs + 95% approval rate + 10 consecutive approvals
- **Regression:** T3 → T2 automatically if ≥15% errors in last 10 runs, with 24h cooldown

### Key Files
- `api/_lib/trustLadder.js` — tier evaluation logic
- `src/config/trustLadder.js` — configurable thresholds
- `trust_events` table — full audit log
- `workflow_trust` table — per-workflow tier state
- `src/components/TrustApprovalPanel.jsx` — approval inbox UI

---

## 10. REL Entity Graph

### Core Functions (src/entityGraph.js)
1. `createNode()` — register entity before execution (status: pending)
2. `realizeNode()` — mark entity as real after successful execution
3. `linkNodes()` — create directed edge between entities
4. `getDependencies()` — get what an entity depends on
5. `getDependents()` — get what depends on an entity
6. `propagateTags()` — inherit tags from parent entities
7. `getLineage()` — full provenance chain root → output
8. `pruneOrphans()` — flag unlinked low-value entities
9. `queryGraph()` — flexible graph querying

### Shared Utility (api/_lib/relTracking.js — added Session 058)
- `registerOutputFiles()` — registers files in REL graph with linking
- `applyFileMetadata()` — applies tags, decisions, metrics, review flags
- `inferAssetClass()` — infers asset class from file path

### URI Scheme (brain://)
```
brain://project/{id}                    — project reference
brain://project/{id}/file/{path}        — specific file
brain://project/{id}/task/{taskId}      — task reference
brain://goal/{id}                       — goal reference
brain://staging/{id}                    — staging item
brain://idea/{id}                       — idea reference
brain://agent/{id}                      — agent reference
brain://workflow/{id}/step/{n}          — workflow step
```

---

## 11. Universal Agent Bridge (UAB)

**File:** `api/_lib/executors/UniversalAgentBridge.js`

Routes Execution Packages to capable workers. Creates REL nodes before execution, realizes them with `generated_by` edge on completion. Enforces Contract v1.2 compliance.

### Worker Selection
- Merges `worker_capabilities` (persistent registry) + `worker_connections` (active sessions)
- Prefers active connections over queued jobs
- Filters by declared capability — a `video.render` job won't be assigned to a worker without that capability

### Adapters
| Adapter | File | Method |
|---|---|---|
| ClaudeCode | `ClaudeCodeAdapter.js` | CLI subprocess |
| OpenClaw | `OpenClawAdapter.js` | HTTP push (direct) + job_queue fallback |
| MCP | `MCPAdapter.js` | JSON-RPC over HTTP; supports `tools/call` and `tools/list` |

### Worker Capabilities (auto-detected + config-declared)
- `browser` — Playwright / Puppeteer / Chrome detected
- `gpu` — nvidia-smi detection
- `video.render` — Remotion / FFmpeg
- Standard: code, content, research, outreach, etc.

### Worker Communication (HTTP Async Callback - S1-03) ✅ Tested

**Pattern:** Async callback for long-running tasks  
**Status:** Real network test passed (localtunnel → Vercel)

```
Brain POST /execute → Worker
  { job, callback_url: "https://brain.vercel.app/api/worker-callback" }
  
←── 202 Accepted ─── Worker
  { accepted: true, job_id: "..." }

[Worker does work - minutes]

Brain ←── POST callback_url ─── Worker
  { job_id, status, result, manifest }
```

**Why async?** Video rendering, asset downloading take minutes. Can't hold HTTP connection.

**Worker exposes:** `POST http://{worker-ip}:{port}/execute`
**Brain exposes:** `POST https://{brain-url}/api/worker-callback`

### Two-Way Sync (for gate_request/partial)

When worker returns `status: "gate_request"` or `"partial"`:

1. **Realise entities** — Brain calls `entityGraph.createNode()`/`linkNodes()` only
2. **Pause execution** — State stored in `TWO_WAY_SYNC_STATE` Map
3. **Surface to UI** — `workflow_instances.pending_gate` updated for TrustApprovalPanel
4. **Brain decides** — User approves/modifies/aborts via UI
5. **Resume with token** — `resumeWithBrainDecision()` generates resume token
6. **Worker continues** — Next `executeViaUAB()` sends new Execution Package

### Brain Authority Enforcement

| Check | Function | Purpose |
|-------|----------|---------|
| Pause check | `isPausedAwaitingBrain(executionId)` | Blocks worker self-resume |
| Resume control | `resumeWithBrainDecision(action, context)` | Only Brain can resume |
| Entity ownership | `realiseProposedEntities()` | Only Brain creates REL nodes |

### Result Package Statuses

| Status | Handling |
|--------|----------|
| `success` | Realise node, create output entities |
| `failed` | Log error, return failure |
| `gate_request` | Pause, realise entities, await Brain decision |
| `partial` | Pause, realise entities, await Brain decision |

---

## 12. Workflow Template Format (v2.0-generic)

Workflow templates in `/public/agents/workflows/` support a generic lego-block format with per-step execution location configuration.

### Execution Location

Each step specifies where execution happens:

```json
{
  "id": "research",
  "execution_location": "brain",  // "brain" | "worker"
  "capability": "content.research"
}
```

| Value | Execution Target | Use Case |
|-------|------------------|----------|
| `"brain"` | Vercel serverless (`api/agent-execute.js`) | Text generation, web search, UI gates, analysis |
| `"worker"` | Desktop worker via UniversalAgentBridge | File operations, CLI tools, video rendering, asset downloading |

### YouTube Factory Configuration (Sprint 1 Decision)

**8 steps → Brain:** research, script, script_review, retention_review, storyboard_review, keywords, assessment, pre_upload

**4 steps → Worker:** storyboard, asset_sourcing, render, upload_prep

*Rationale documented in workflow file metadata. Review scheduled for 2026-04-15 after 10 workflow runs.*

### Key Fields (Generic Format)

| Field | Purpose |
|-------|---------|
| `sop_ref` | Reference to SOP file (e.g., `youtube/youtube-research.md`) |
| `execution_location` | `"brain"` or `"worker"` — determines execution target |
| `relational_constraints` | REL graph constraints for Brain to enforce |
| `gates` | Array of gate conditions (trust, worker, cost) |
| `success_criteria` | Plain-language "done" definition |

### Two-File State

- `video-auto-pipeline.json` — Original format (reference only)
- `video-auto-pipeline-generic.json` — Generic lego format (active)

This preserves backward compatibility while migrating to Contract v1.2 compliance.

---

## 13. Frontend Patterns

### Hook Pattern
```js
const { doThing } = useHook({ state, setState, otherDeps })
```
All hooks accept a single `deps` object and return named operations.

### Panel Pattern
```jsx
<HubEditorPanel ctx={{ hub, saveFile, openFile, ... }} />
```
All panels receive a single `ctx` prop with state and callbacks.

### TheBrain.jsx Sections
- Lines 1–320: State declarations (59 useState, 11 custom hooks)
- Lines 320–1100: Hook wiring and computed values
- Lines 1100+: Top bar, navigation, modal JSX

### Build Commands
```bash
npm run dev              # localhost:5173
npm run build            # runs migrate.js first, then vite build
npm run format           # MUST run before every commit
npm test                 # unit tests (Jest)
npm run test:critical    # critical path tests (requires DB)
node scripts/run-tests.js # full suite
npm run test:coverage    # with coverage report
```

---

## 14. Critical Constraints

### Vercel Function Slots
**7/12 used. 5 slots remain.** Every `.js` file directly in `api/` (not in `api/_lib/`) counts as one function. Consolidate before adding new files.

### TiDB / MySQL JSON Column Rule
**Never use `DEFAULT '{}'` or any DEFAULT on JSON, TEXT, or BLOB columns.** TiDB strict mode rejects them. Handle defaults in application code.

### Pre-commit Hook
`.husky/pre-commit` runs Prettier against **all** `src/**/*.{js,jsx}` files, not just staged ones. Run `npm run format` before every commit or the push will fail.

### Cost Guard
`api/_lib/costGuard.js` enforces a user-configurable monthly spending cap (set in user settings — not hardcoded). Provider fallback order for cost efficiency: Haiku → Sonnet → Opus (Opus avoided at scale). Five functions: `getMonthlySpend`, `checkBudget`, `suggestProvider`, `recordCost`, `getProviderStats`.

### Modes
Agent behaviour is gated by assistance mode (Coach/Assistant/Silent). Mode is stored in `users.settings.assistance_mode`. Never hardcode mode-specific behaviour — always use `modeHelper.js`.

### PR Requirements
Every PR must include:
- Relation checklist (provenance, depends_on, succeeded_by) — mark N/A for code-only PRs
- Trust Ladder compliance statement
- Alignment to `BRAIN_ARCHITECTURE_ANCHOR.md`

---

## 15. Known Issues (as of Session 058)

### Active Blocker
- **AI provider selection** — "All AI providers failed" error on workflow steps. Likely cause: Vercel env vars for API keys not set or expired. Debug steps: check `[AgentExecute] Provider selection:` logs in Vercel dashboard, verify keys via curl, test individual providers. **This is the current Sprint 0 blocker.**

### Non-blocking Known Issues
- `beforeunload` prompt always shows when session active (intentional behaviour)
- Optimistic CRUD not rolled back on API failure (medium priority)
- `useMetadata` rapid file-switch race condition (no AbortController)
- OAuth flows for Gmail/LinkedIn not implemented — required for inbound monitor and LinkedIn outreach
- Checkpoint/resume schema for long-running agents not yet designed
- Remotion PoC scaffolding exists but has not been executed — render path unvalidated

### Fixed in Previous Sessions
- `agentExecution.status()` non-existent → replaced with `tasksApi.myTasks()` re-fetch
- `endSession` creating zero-duration DB records → guarded with `dur > 0 && focusId`
- `saveTraining` checkin sync fire-and-forget → now awaited
- `buildCtx` JSON.stringify crash on circular refs → wrapped in try/catch
- Workflow selection modal silently failing with no project selected → validated + auto-selects
- Workflow 500 error → added missing `trust_tier` + `pending_gate` columns to INSERT
- Double JSON encoding of tool call arguments → fixed
- `write_file` INSERT missing `user_id` column → fixed
- Provider settings reading from non-existent `user_ai_settings` table → moved to `users.settings` JSON

---

## 16. Quick Reference — Where to Find Things

| What you need | Where it is |
|---|---|
| State declarations | `src/TheBrain.jsx` lines 1–320 |
| Hook wiring | `src/TheBrain.jsx` lines 320–1100 |
| Project CRUD, file ops | `src/hooks/useProjectCrud.js` |
| Task management + agent polling | `src/hooks/useTaskOps.js` |
| AI / search / context builder | `src/hooks/useAI.js` |
| Hub tab content | `src/components/panels/HubEditorPanel.jsx` |
| Brain tab content | `src/components/panels/BrainTabsPanel.jsx` |
| Colours, design tokens | `src/utils/constants.js` |
| REL entity graph | `src/entityGraph.js` |
| Trust Ladder logic | `api/_lib/trustLadder.js` |
| Trust Ladder config | `src/config/trustLadder.js` |
| Universal Agent Bridge | `api/_lib/executors/UniversalAgentBridge.js` |
| Cost Guard | `api/_lib/costGuard.js` |
| AI provider registry | `api/_lib/providers.js` |
| Shared REL tracking | `api/_lib/relTracking.js` |
| Agent definitions | `public/agents/system-*.md` |
| Pipeline definitions | `public/agents/workflows/*.json` |
| DB schema + migrations | `scripts/migrate.js` + `schema.sql` |
| brain:// URI utilities | `src/uri.js` |
| Mode behaviour matrix | `src/modeHelper.js` |
| Workflow engine | `src/workflows.js` |
| Desktop worker package | `packages/spine-worker/` |
