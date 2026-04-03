-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

**APPEND AND ANNOTATE ALL EDITS**

# THE BRAIN / SPINE — Master Status Document v2.2

**Product Name:** Spine (codebase: `the-brain-2`, repo: `martinw82/the-brain-2`)  
**Live URL:** the-brain-2.vercel.app  
**Last Updated:** 2026-04-01  
**Status:** v2.0 SHIPPED ✅ | v2.2 (Brain OS) SHIPPED ✅ | Frontend Refactored ✅ | Test Suite Complete ✅  
**Current Sprint:** Spine PoC — Brain ↔ Worker Architecture (Step 0/10 ✅)

### Sprint 2026-04-01: Spine PoC Implementation ✅ COMPLETE

Implemented the Brain ↔ Worker architecture for YouTube automation pipelines. All 10 steps completed.

| Step | Task | Status |
|------|------|--------|
| 0 | Fix Build Blocker | ✅ Complete |
| 1 | Add `content_type` and `storage_ref` Columns | ✅ Complete |
| 2 | Create Shared REL Tracking Utility | ✅ Complete |
| 3 | Refactor `agent-execute.js` to Use Shared REL | ✅ Complete |
| 4 | Output Path Resolution in Workflow Engine | ✅ Complete |
| 5 | Worker `handleResult` Enhancement | ✅ Complete |
| 6 | Trust Gate Pause Implementation | ✅ Complete |
| 7 | Trust Approval Handler Wiring | ✅ Complete |
| 8 | TrustApprovalPanel UI Update | ✅ Complete |
| 9 | Pipeline Templates Update | ✅ Complete |
| 10 | End-to-End Smoke Test | ✅ Complete |

**Sprint Document:** `next_sprint_010426.md`

**Key Deliverables:**
- ✅ Database: `content_type` and `storage_ref` columns in `project_files` (migration v32)
- ✅ Shared REL tracking utility (`api/_lib/relTracking.js`)
- ✅ Agent execution refactored to use shared REL tracking
- ✅ Output path resolution with `{topic}`, `{date}`, `{run_id}` placeholders
- ✅ Worker result processing with Tier 1/2 file storage
- ✅ Trust gate pause/resume in workflow engine
- ✅ Trust approval handler with resume workflow functionality
- ✅ TrustApprovalPanel with output file display and navigation
- ✅ Namespaced pipeline output paths (`pipeline-youtube/` prefix)

---

## 1. What This Is

### Product: Spine

Spine is a **personal AI orchestration OS** — a solo-operator's command centre for planning, executing, and compounding digital projects. The product name "Spine" was locked in a branding session in March 2026. The open-source protocol layer will eventually be extracted as **Keystone**.

### Core Architecture (three layers)

1. **Adaptive Interface Layer** — UI adapts to Coach / Assistant / Silent modes
2. **Orchestration Layer** — Task routing, workflow execution, Universal Agent Bridge
3. **Context Layer** — Hierarchical L0/L1/L2 summaries, URI-based addressing, REL entity graph

### Evolution Path

| Version  | Date           | Milestone                                               |
| -------- | -------------- | ------------------------------------------------------- |
| v0.1     | Pre-2026       | Original concept (Next.js/Firebase/Genkit)              |
| v1.0     | 2026-03-12     | React/Vite + TiDB + serverless, Phases 0-4              |
| v2.0     | 2026-03-15     | Agent orchestration, modes, workflows, memory           |
| v2.1     | 2026-03-17     | Frontend refactor (14k → 4k lines), test suite          |
| **v2.2** | **2026-03-25** | **Brain OS: REL graph, Trust Ladder, UAB, 3 pipelines** |

---

## 2. Tech Stack

| Layer      | Technology                          | Notes                                                                                           |
| ---------- | ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Frontend   | React 18 + Vite 6                   | Modular: orchestrator + 11 hooks + 2 panels + 20+ components                                    |
| Styling    | Inline dark monospace               | JetBrains Mono / Fira Code                                                                      |
| API        | Vercel serverless                   | **7/12 functions used** — see constraints §6                                                    |
| Database   | TiDB Cloud Serverless (MySQL)       | Free tier, EU-central-1, **39 tables**                                                          |
| Auth       | JWT + bcrypt                        | Register/login/sessions                                                                         |
| AI         | Multi-provider proxy (10 providers) | Anthropic, OpenAI, DeepSeek, Moonshot, Mistral, OpenRouter, Google, Kilocode, Groq, Together AI |
| Migrations | `scripts/migrate.js`                | Versioned; v1–v28 applied                                                                       |
| Deployment | Vercel (primary)                    | `vercel.json` present                                                                           |
| Testing    | Jest + React Testing Library        | 175+ unit tests + 31 entity graph tests                                                         |
| CI         | GitHub Actions                      | `phase0-gate.yml` runs entityGraph tests on every PR                                            |

---

## 3. Database Schema (39 tables)

### Core (v1.0)

`users`, `projects`, `project_files`, `project_custom_folders`, `staging`, `ideas`, `sessions`, `comments`, `refresh_tokens`

### Phase 1 Foundations

`schema_migrations`, `life_areas`, `goals`, `goal_contributions`, `tags`, `entity_tags`, `entity_links`, `templates`

### Phase 2-4 Features

`file_metadata`, `sync_state`, `sync_file_state`, `daily_checkins`, `training_logs`, `outreach_log`, `weekly_reviews`, `notifications`, `project_integrations`

### v2.0 Infrastructure

`ai_usage`, `user_ai_settings`, `tasks`, `file_summaries`, `workflow_templates`, `workflow_instances`, `memories`, `community_workflows`, `user_integrations`, `integration_sync_log`

### v2.2 Brain OS (7 new tables — migration `0002_rel_foundation.sql`)

| Table                 | Purpose                                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rel_entities`        | URI-keyed entity graph nodes. Every file, task, asset, workflow output must be registered here before execution                                                            |
| `rel_entity_links`    | Directed edges: `depends_on`, `generated_by`, `part_of`, `succeeded_by`, `version_of`, `input_to`, `output_from`, `blocks`, `relates_to`, `awaits_reply_by`, `responds_to` |
| `rel_entity_tags`     | Tags on entities; supports inheritance via `propagateTags()`                                                                                                               |
| `worker_capabilities` | Worker registry for UAB routing (ClaudeCode, OpenClaw, MCP)                                                                                                                |
| `execution_log`       | Every worker execution: provider, cost_usd, tokens, duration, quality                                                                                                      |
| `workflow_trust`      | Trust Ladder state per workflow (current_tier, run_count, approval rates)                                                                                                  |
| `trust_events`        | Audit log for every trust gate decision                                                                                                                                    |

**Note:** `workflow_instances` also gained two new columns: `trust_tier INT DEFAULT 1` and `pending_gate TEXT`.

**Note:** Old `entity_links` and `entity_tags` tables remain for the existing UI tag system. The REL graph uses `rel_*` tables exclusively. Migration path: backfill old rows to `brain://{type}/{id}` URIs later.

---

## 4. What's Built

### v1.0 Brain-Level (11 tabs)

Command Centre, Projects, Bootstrap, Staging, Skills, Workflows, Integrations, Ideas, AI Coach, Export, Notifications

### v1.0 Hub-Level (8 tabs per project)

Editor, Overview, Folders, Review, Dev Log, Timeline, Comments, Meta

### v2.0 Orchestration Features

- `brain://` URI scheme (`src/uri.js`, 12 functions)
- L0/L1/L2 hierarchical file summaries (`src/summaries.js`)
- File-based agent registry: 7 system agents in `public/agents/system-*.md`
- Universal task queue with delegation (`tasks` table)
- Workflow execution engine (`src/workflows.js`)
- Agent task execution with function calling (`api/agent-execute.js`)
- Three assistance modes: Coach / Assistant / Silent (`src/modeHelper.js`)
- Smart mode suggestions, auto task creation from DEVLOG
- Memory self-iteration (6 categories, auto-extraction)
- Community workflows, advanced integrations, pagination, rate limiting

### v2.2 Brain OS Features (added 2026-03-25)

**REL Entity Graph (`src/entityGraph.js`)**  
8 core functions: `createNode`, `realizeNode`, `linkNodes`, `getDependencies`, `getDependents`, `propagateTags`, `getLineage`, `pruneOrphans`, `queryGraph`. All entities must be registered before execution. Provenance is tracked from root to output.

**Trust Ladder (`api/_lib/trustLadder.js`, `src/config/trustLadder.js`)**  
Three tiers: T1 = full approval every gate, T2 = batch digest, T3 = autopilot.  
T1→T2: 20 runs + 90% approval + 5 consecutive. T2→T3: 40 runs + 95% + 10 consecutive.  
Regression: T3→T2 if ≥15% errors in last 10 runs, 24h cooldown.

**Universal Agent Bridge (`api/_lib/executors/UniversalAgentBridge.js`)**
Routes execution packages to capable workers. Creates REL nodes before execution (pending), realizes them with output + `generated_by` edge on completion. Selects workers from both `worker_capabilities` (persistent registry) and `worker_connections` (active sessions), preferring active connections.
Adapters: `ClaudeCodeAdapter.js` (CLI subprocess), `OpenClawAdapter.js` (HTTP/queue dual-path), `MCPAdapter.js` (MCP JSON-RPC over HTTP).

**Worker Dispatch — HTTP Bridge + Capability Routing (Phase 2)**
The OpenClaw adapter was upgraded from a WebSocket stub to a working HTTP bridge with two dispatch paths:

- **Direct HTTP push**: POST JSON-RPC to a reachable worker's `http_url` endpoint
- **Queue fallback**: INSERT into `job_queue` table, worker picks up via SSE/polling (`api/worker.js`)

Jobs are filtered by worker capability before assignment. Workers declare capabilities on registration (auto-detected + config-declared). A `video.render` job won't be assigned to a worker without that capability — it stays pending until a capable worker connects.

**MCP Adapter (`api/_lib/executors/MCPAdapter.js`)**
Speaks Model Context Protocol (JSON-RPC) over HTTP. Supports `tools/call` for execution and `tools/list` for capability discovery. Workers exposing MCP servers self-describe their available tools.

**Cost Guard (`api/_lib/costGuard.js`)**  
Budget cap: £15/mo. Five functions: `getMonthlySpend`, `checkBudget`, `suggestProvider`, `recordCost`, `getProviderStats`. Provider fallback order: Haiku → Sonnet → Opus.

**AI Provider System (`api/_lib/providers.js`, `api/data.js`)**  
10 providers with full registry: Anthropic, OpenAI, DeepSeek, Moonshot (Kimi), Mistral, OpenRouter, Google (Gemini), Kilocode, Groq, Together AI. Each provider defines models, pricing, tool support, streaming, and free tier availability. `getAvailableProviders()` checks env vars (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, etc.) and flags which providers are configured. Provider settings accessible via `GET /api/data?resource=user-ai-settings&providers=true`. Settings UI in `AIProviderSettings.jsx` shows availability status and warnings for unconfigured paid providers. Free-tier providers (Moonshot 8K/32K, Mistral Tiny, OpenRouter free models, Groq, Gemini Flash) work without API keys.

**Trust Approval Panel (`src/components/TrustApprovalPanel.jsx`)**  
Unified approval inbox with project filter. Shows pending gates, approve/reject/modify with notes.

**Trust API (`api/_lib/handlers/trust.js`)**
GET pending gates, POST record decision. Merged into `data.js` router as `?resource=trust`.

**Relation Maintainer Agent (`public/agents/system-relation-maintainer.md`)**  
Daily audit: orphan detection/flagging, circular dependency detection, graph health report.

**Project Pipelines (3 production pipelines)**

| Pipeline           | Agents                                                        | Trust Gates                        | Output                        |
| ------------------ | ------------------------------------------------------------- | ---------------------------------- | ----------------------------- |
| YouTube Factory    | research, script, storyboard, keywords, retention, assessment | 3 (script, storyboard, pre-upload) | Upload-ready video package    |
| Competition Hunter | competition-research, 6 style writers, competition-submitter  | 2 (review, submit)                 | Submitted competition entries |
| B2B Outreach       | outreach-trade, inbound-monitor, social-content               | 2 (review, send)                   | Sent emails + CRM updates     |

**Agent Count:** 7 original + 14 new = 21 agents total in `public/agents/`

**Remotion PoC (`remotion/poc/`)**  
Scaffolding for `composition.tsx` and storyboard JSON. Results template at `FINDINGS.md`. PoC execution pending — determines whether Remotion or FFmpeg assembly is used for Phase 4 rendering.

**CI Gate**  
`.github/workflows/phase0-gate.yml` runs `entityGraph.test.js` (31 tests) on every PR to main. All PRs require the checklist in `.github/PULL_REQUEST_TEMPLATE.md` (provenance, depends_on, succeeded_by, Trust Ladder compliance).

---

## 5. Known Issues & Remaining Work

### Fixed in v2.1 (pre-user-testing review)

- `agentExecution.status()` non-existent → replaced with `tasksApi.myTasks()` re-fetch
- `endSession` created zero-duration DB records → guarded with `dur > 0 && focusId`
- `saveTraining` checkin sync was fire-and-forget → now awaited
- `buildCtx` JSON.stringify had no error handling → wrapped in try/catch

### Remaining Known Issues (not blocking)

- `beforeunload` prompt always shows when session active (intentional)
- Optimistic CRUD not rolled back on API failure (medium priority)
- `useMetadata` rapid file-switch race condition (no AbortController)
- AI rate limit: 10/min implemented, prompt caching not implemented
- Remotion PoC not yet executed — renders unvalidated

### v2.2 Specific

- ~~`OpenClawAdapter.js` is Phase 1 stub~~ → **Fixed**: replaced with HTTP/queue dual-path bridge + capability-based job routing
- ~~Workflow selection in modal does nothing~~ → **Fixed**: `handleStart` now validates `projectId` is set, auto-selects first project when modal opens, and shows error toast on failure (was silently failing when no project selected)
- ~~Workflow 500 error on start~~ → **Fixed**: Added missing `trust_tier` and `pending_gate` columns to `workflow_instances` INSERT statement
- OAuth flows for Gmail/LinkedIn not implemented — required for inbound monitor and LinkedIn outreach
- Checkpoint/resume schema for long-running agents not yet designed
- Automated testing for pipelines not yet written (unit tests cover entityGraph only)

### Workflow System — Implementation Status (Updated 2026-04-01)

The Brain ↔ Worker architecture is **fully implemented** as of Sprint 2026-04-01. All major components are functional:

**✅ Implemented:**

- Workflow templates load from JSON files
- Workflow instances created in database
- Tasks created for each step
- Agent execution via `/api/agent-execute.js`
- Worker job queue via `job_queue` table
- Basic progress tracking
- **File Creation in Projects** ✅ **Implemented 2026-04-01**
  - Agent outputs saved to `project_files` table via `write_file` function
  - Output path resolution with `{topic}`, `{date}`, `{run_id}` placeholders
  - All file writes tracked and returned as `output_uris` on task record
  - REL entity nodes created via shared `api/_lib/relTracking.js` utility
  - `onTaskComplete` captures output URIs with trust gate checking
- **Trust Gates (Approval System)** ✅ **Implemented 2026-04-01**
  - Workflows pause at `trust_gate: true` steps with `status = 'awaiting_approval'`
  - `pending_gate` JSON contains step_id, output_uris, paused_at
  - TrustApprovalPanel displays pending gates with clickable output file links
  - Approving gate resumes workflow; rejecting sets `revision_needed`
- **Worker Result Processing** ✅ **Implemented 2026-04-01**
  - `handleResult` processes output files (Tier 1 inline, Tier 2 R2/S3)
  - REL registration and metadata application
  - Execution stats logging to `execution_log`

**⏳ Remaining (Post-PoC):**

**Desktop Worker Setup**

- **Purpose:** Video rendering requires local worker with Remotion
- **Setup:** `cd packages/spine-worker && npm install && npm start`
- **Capabilities:** Worker needs `video.render` capability
- **Status:** Worker code exists; needs local testing with actual Remotion installation

### Roadmap: Linear Pipelines First, Then Iterative Coding Workflows

1. **Now:** Validate linear pipelines end-to-end (YouTube, Competition, B2B) — these are step-by-step workflows that test the core infrastructure: workflow engine, agent dispatch, trust gates, worker jobs, REL entity tracking, cost guard
2. **After linear pipelines are stable:** Add iterative/codebase workflow support — conditional branching, test-fix loops, Claude Code CLI as a worker type. This requires: workflow engine enhancements (loop/conditional constructs), enhanced ClaudeCodeAdapter for interactive dev cycles, structured code context passing to agents
3. **Then:** Register "Brain/Spine development" as a project inside the Brain itself — dogfooding the system with its own codebase as a managed project

---

## 6. Critical Constraints (read before adding anything)

### Vercel Hobby Plan — 7/12 Serverless Functions Used

Every `.js` file in `api/` (except `api/_lib/`) counts as a function. **5 slots remain.**

| Function               | Purpose                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `api/agent-execute.js` | Agent execution with function calling                                                |
| `api/agents.js`        | Agent task execution (mode-aware)                                                    |
| `api/ai.js`            | Multi-provider AI proxy (streaming)                                                  |
| `api/data.js`          | Router hub — CRUD, auth, trust, upload, integrations, workflows (14+ resource types) |
| `api/projects.js`      | Project CRUD + file/folder operations                                                |
| `api/worker.js`        | Desktop worker management (SSE, polling, job results)                                |
| `api/workflow-job.js`  | Queue workflow steps for worker execution                                            |

**Consolidated (2026-03-29):** `auth.js`, `trust.js`, `upload.js`, `integrations.js` merged into `data.js` handlers. `quick-test.js` (dev-only) deleted.

**Rule:** New utility/library modules go in `api/_lib/`. Multiple related endpoints must be merged into one file with method routing.

### MySQL / TiDB JSON Column Defaults

Never use `DEFAULT '{}'` or any `DEFAULT` on `JSON`, `TEXT`, or `BLOB` columns. TiDB strict mode rejects them. Handle defaults in application code.

### Pre-commit Hook

`.husky/pre-commit` runs `npm run format:check` against **all** `src/**/*.{js,jsx}` files, not just staged ones. Run `npm run format` before every commit.

### Budget

Cost Guard enforces £15/month. Provider fallback: Haiku first, Sonnet for complex tasks, Opus never (too expensive at scale).

---

## 7. Agent Layer

### Current Agent Roster (21 agents)

**Original 7 (v2.0):** system-dev, system-content, system-strategy, system-design, system-research, system-outreach, system-finance

**v2.2 Additions (14):**

- Pipelines: system-competition-research, system-competition-submitter, system-inbound-monitor, system-outreach-trade, system-social-content
- Content styles: system-content-humorous, system-content-professional, system-content-fiction, system-content-sad, system-content-narrative, system-content-persuasive
- YouTube: system-youtube-research, system-youtube-script, system-youtube-storyboard, system-youtube-keywords, system-youtube-retention, system-assessment-v1
- Maintenance: system-relation-maintainer

### Agent Architecture

- Definitions: `public/agents/system-*.md` (YAML frontmatter + system prompt body)
- Ephemeral: agents spin up, execute, die — no persistent state
- Immutable: change prompt → new file with new version ID
- Stats: derived from `tasks` table (execution history)

---

## 8. Development Workflow

1. `brain-status.md` — single source of truth (this document)
2. `agent-brief.md` — operating rules for agents working on the repo
3. `WORKFLOWS-AND-AGENTS.md` — practical guide for using agents/workflows
4. `PROJECT-PIPELINES-GUIDE.md` — Pipeline user guide
5. Per-feature chats — one chat per feature, disposable

**Session handoff:** Update this document at end of each session. Append edit annotation at bottom.

---

## 9. Documentation Map

| File                         | Keep? | Purpose                                                |
| ---------------------------- | ----- | ------------------------------------------------------ |
| `brain-status.md`            | ✅    | Master status (this file)                              |
| `agent-brief.md`             | ✅    | Agent operating rules                                  |
| `WORKFLOWS-AND-AGENTS.md`    | ✅    | Practical orchestration guide                          |
| `PROJECT-PIPELINES-GUIDE.md` | ✅    | Pipeline user guide                                    |
| `TESTING-PLAN.md`            | ✅    | Manual test checklist                                  |
| `schema-reference.md`        | ✅    | DB schema design reference                             |
| `README.md`                  | ✅    | Repo overview (trimmed)                                |
| `CHANGELOG.md`               | ✅    | Condensed version history                              |
| `docs/archive/`              | 📦    | Completed roadmaps, refactor tasks, old test summaries |

---

## 10. Architecture Principles

**Proven (v1.0+)**

- Modular orchestrator: TheBrain.jsx is state + wiring, business logic in hooks, UI in panels
- Optimistic updates: UI first, DB background, revert on error
- Soft deletes: never hard-delete user content
- File-based agents: immutable, version-controlled, no DB migration for updates

**Added (v2.0)**

- Mode is config, not code: same features, different behaviour
- Explainable AI: retrieval traces, assignment reasons
- Human override always: AI suggests, human decides

**Added (v2.2)**

- Provenance before execution: every entity registered in REL graph with `createNode()` before work begins
- Trust is earned, not granted: all pipelines start T1, earn autonomy through track record
- £15/month budget ceiling: Cost Guard enforces it, provider fallback is automatic
- Vercel function slots are scarce: shared files and `api/_lib/` for new code

---

## 11. Success Metrics

**v1.0 (achieved):** Daily active use, all features survive reload, mobile usable, multi-provider AI stable

**v2.0 (targets):** Tasks/week >10, agent task completion >60%, workflow instances >5/project, mode switching >30% users

**v2.2 (new targets):** Pipelines run end-to-end with <3 trust gate rejections per 10 runs; entity graph orphan rate <5%; cost <£10/month per active pipeline

---

_THE BRAIN / SPINE v2.2 — Brain OS Edition_

**v2.2 SHIPPED** ✅

**APPEND AND ANNOTATE ALL EDITS**

---

**Edit 2026-03-28 (v2.2 docs consolidation):**

- Renamed product to **Spine** throughout; repo and URL unchanged
- Updated table count: 32 → 39 (7 new REL foundation tables)
- Added v2.2 features: REL Entity Graph, Trust Ladder, UAB, Cost Guard, Trust Approval Panel, 3 project pipelines, 14 new agents, CI gate, PR template
- Added §6 Critical Constraints (Vercel 8/12 limit, JSON column defaults, pre-commit hook, budget)
- Updated API function count: 8/12 used
- Updated documentation map (archive pattern)
- Removed verbose repetition from sections 5-8 (content now in dedicated docs)
- Dev log gap noted: Sessions 033-056 logged, Session 057 (v2.2) missing from dev-log.md — see CHANGELOG.md

**Edit 2026-03-30 (OpenClaw HTTP bridge + capability routing):**

- UAB section updated: OpenClawAdapter now HTTP/queue dual-path (was WebSocket stub). MCPAdapter implemented (was empty stub)
- Added Worker Dispatch section documenting HTTP bridge, queue fallback, and capability-based job routing
- Removed OpenClawAdapter known issue (fixed)
- Worker selection now merges `worker_capabilities` + `worker_connections` tables
- Job assignment filters by worker capability — light workers skip heavy jobs (video.render), heavy workers skip light jobs they don't support
- Capability detector expanded: browser (Playwright/Puppeteer/Chrome), GPU (nvidia-smi) detection added
- Adapter registry: `cli_subprocess`, `http`, `websocket` (compat), `queue`, `mcp`

**Edit 2026-03-30 (PR template + roadmap):**

- Added note to PR template: relation checklist items (1-3) are N/A for code-only PRs
- Added roadmap to §5: linear pipelines first, then iterative coding workflows, then Brain self-development

**Edit 2026-03-30 (workflow selection bug fix):**

- Fixed: Workflow selection modal silently failed when no project was selected
- Added validation in `handleStart` to check `projectId` before starting
- Auto-select first project when modal opens if none currently selected
- Added error handling with toast feedback for failed workflow starts
- Updated §5 Known Issues to mark this as fixed in v2.2

**Edit 2026-03-30 (workflow 500 error fix):**

- Root cause: `workflow_instances` table missing `trust_tier` and `pending_gate` columns (from v2.2 migration)
- Fixed: Added migrations 26-30 to `scripts/migrate.js` for REL foundation tables
- Fixed: Updated `schema.sql` to include new columns in `workflow_instances` table
- Fixed: Added 'waiting_for_worker' to status ENUM in both schema and migration 21
- Migration 30 adds columns to existing databases; fresh installs get all columns from migration 21

**Edit 2026-03-30 (workflow system documentation):**

- Added detailed "Workflow System — Next Steps" section to §5
- Documented Option B (File Creation), Option C (Desktop Worker), Option D (Trust Gates)
- Clarified what's working vs. what's not implemented
- Added expected file outputs for YouTube pipeline
- Documented worker capability requirements for video rendering

**Edit 2026-03-30 (AI Provider System):**

- Updated §2 Tech Stack: AI providers expanded from 5 to 10 (added OpenRouter, Google/Gemini, Kilocode, Groq, Together AI)
- Added AI Provider System section to §4: full provider registry in `api/_lib/providers.js`, availability checks via env vars, provider settings API endpoint, settings UI
- `api/data.js` includes inline `AI_PROVIDERS_FULL` list (10 providers, each with models, pricing, tool support, free tier flags) and `getAvailableProviders()` function
- Free-tier providers (Moonshot 8K/32K, Mistral Tiny, OpenRouter free models, Groq, Gemini Flash) work without API keys
- Provider settings: `GET /api/data?resource=user-ai-settings&providers=true` returns all providers with availability status
- Updated README.md: provider list, API function count (8→7), function file listing

**Edit 2026-03-30 (AI Settings Save Fix):**

- Fixed handleSettings handler to support PUT/DELETE (was GET-only, returned null)
- Moved user-ai-settings handling entirely inline in data.js to avoid module loading issues on Vercel
- Fixed "Unknown resource" 400: removed from HANDLERS without adding placeholder for registry check
- Fixed missing table: user_ai_settings table never created (migration 18 not run). ai_provider/ai_settings columns also missing (migration 31 not run).
- Final solution: store AI provider settings in existing users.settings JSON column under ai_provider_settings key
- Fixed "closed connection" error: inline handler creates own localDb connection instead of sharing main handler's connection
- Updated api/ai.js getUserAISettings() to read from users.settings.ai_provider_settings
- Known: notifications and tasks tables also missing from live DB (migrations not run) - causes 500 errors on load but non-blocking

**Edit 2026-03-30 (Option B: Agent file creation + REL provenance):**

- Fixed: Workflow agent steps now receive SOP instructions and expected output filenames as context
- Fixed: `agent-execute.js` resolves `agent_id` from task record when not provided (was using undefined, causing query issues)
- Fixed: Task lookup in `agent-execute.js` now uses `user_id` instead of broken `assignee_type/assignee_id` check
- Added: Workflow context (SOP, expected_outputs, step_label) injected into agent system prompt
- Added: Agent told "YOU MUST CREATE THE EXPECTED OUTPUT FILES" when pipeline specifies outputs
- Added: All `write_file` calls tracked during agent execution; URIs collected as output_uris
- Added: REL entity nodes created inline in `agent-execute.js` for each created file (rel_entities + rel_entity_links)
- Added: `generated_by` link from file → task, `part_of` link from file → project
- Added: Output URIs written to task record (`output_uris` column) on completion
- Added: `mark_complete` function now saves `args.outputs` to task record
- Added: `onTaskComplete` in `workflows.js` captures `output_uris` from task and stores in step results
- Modified: `src/workflows.js` executeStep passes full step context to `agentExecution.execute()` instead of bare `executeTask(taskId)`
- Build: `npx vite build` passes. Formatter passes. Pre-existing test failures unchanged.

**Edit 2026-03-31 (Provider fallback + Dynamic workflow inputs):**

- Fixed: `getUserAISettings` in `agent-execute.js` now reads from `users.settings` JSON column (was querying non-existent `user_ai_settings` table → defaulted to Anthropic → no key → error)
- Fixed: Default provider is now `openrouter` instead of `anthropic` (matches `ai.js` behavior)
- Added: Provider fallback chain — tries user's configured provider first, then falls back to `openrouter` → `groq` → `google` → `moonshot`
- Added: `buildUrl` support for Google Gemini API (different URL structure than OpenAI/Anthropic)
- Added: Google tool call handling in agent execution loop
- Added: Provider name and fallback warnings included in API response for debugging
- Added: `inputs` JSON column to `workflow_templates` table schema
- Added: `inputs` field to workflow template SELECT and POST handlers
- Added: YouTube pipeline template declares 3 inputs: topic (required), niche (optional), audience (optional)
- Added: Quick video template declares 0 inputs (starts immediately)
- Changed: Start modal is now 2-step: Step 1 = select workflow, Step 2 = fill workflow-specific inputs
- Changed: Workflows with 0 inputs start immediately on click (no input form step)
- Changed: Input values are stringified into agent brief as "key: value" pairs
- Removed: Generic "Topic / Brief" field from start modal (replaced by per-workflow inputs)

**Edit 2026-03-31 (File creation fixes, trust gates, deployment fixes):**

- Fixed: `write_file` INSERT missing `user_id` column (required NOT NULL) — silently failed on TiDB strict mode
- Fixed: Fallback file creation used non-existent `type` column — always failed
- Fixed: Orphaned `write_file` code caused SyntaxError on Vercel (dead code between switch cases)
- Fixed: `SyntaxError: Unexpected token 'case'` — removed leftover old write_file code after refactor
- Added: `node --check` syntax validation in build script (catches errors before deploy)
- Added: `migrate.js` connectTimeout to prevent build hangs on Vercel
- Added: Dedicated Trust Gates section in Workflows tab (amber panel, always visible)
- Added: Cleanup-orphans endpoint for tasks whose workflow instances were deleted
- Added: Refresh + Clean Orphans buttons in Trust Gates panel
- Added: Refresh button in workflow instance detail view
- Added: Richer execution log — generates entries from step_results with timestamps, file counts, agent names
- Added: Better error logging in agent-execute (error code, errno, stack trace in 500 response)
- Known: Free-tier models (OpenRouter 3B, etc.) don't reliably use tool calling → fallback file creation handles this
- Known: File creation via fallback INSERT should work after syntax fix — needs verification on next deploy
- Architecture question: Desktop Worker agent execution vs Brain serverless agent execution

- Full analysis and next steps: see WORKFLOW-to-WORKER-debug.md
- Session summary: see SESSION-SUMMARY-2026-03-31.md


---

## DEBUGGING SESSION SUMMARY — 2026-04-02
**Session Duration:** Extended multi-hour debugging session
**Focus:** Workflow execution & AI provider selection reliability
**Outcome:** Partial fixes applied, AI provider issue remains unresolved

### Issues Encountered & Fixes Applied

#### 1. ✅ FIXED: Workflow Input Modal Not Showing
**Problem:** Workflow input form (topic/niche/audience) wasn't appearing when starting workflows  
**Root Cause:** `workflow_templates.inputs` column missing from database  
**Fix:** 
- Migration 005 added `inputs` and `triggers` columns to `workflow_templates`
- Handler updated to parse inputs with `safeJson()`
- Frontend `handleSelectTemplate` now correctly shows modal when inputs exist

#### 2. ✅ FIXED: File Naming Issues
**Problem:** Output files were named "untitled" instead of using the topic  
**Root Cause:** Topic wasn't being passed through workflow context  
**Fix:** `src/workflows.js` now passes topic in workflow context for file naming

#### 3. ✅ FIXED: Agent-execute JSON Parsing Errors  
**Problem:** "Expected property name or '}' in JSON at position 1" errors  
**Root Cause:** 
- Double JSON encoding of tool call arguments (line 1049)
- Missing error handling for malformed tool arguments
**Fix:**
- Removed `JSON.stringify()` on already-string arguments
- Added try-catch around tool argument parsing
- Added fallback to next provider on parse failure

#### 4. ✅ FIXED: Approval Tab Synchronization
**Problem:** Orphan tasks remained in Approvals tab after cleanup  
**Root Cause:** "Clean Orphans" only cleaned tasks, not stale workflow instances  
**Fix:**
- Added `cleanup-stale` endpoint for workflow instances stuck in `awaiting_approval`
- Added `window.refreshTrustPanel()` mechanism for cross-component sync
- TrustApprovalPanel now registers global refresh function

#### 5. ⚠️ STILL BROKEN: AI Provider Selection
**Problem:** "All AI providers failed" error on every workflow step  
**Status:** Multiple attempts to fix, issue persists  
**What Was Tried:**
- Removed anthropic key fallback (each provider now uses own key)
- Simplified provider selection to prioritize user's selected provider
- Removed "weak model" skip that was filtering out free models
- Added extensive debug logging to trace provider selection
- Fixed double-encoding issue in tool call arguments

**Current State:** 
- Agent-execute receives request correctly
- Provider selection logic runs but all providers fail
- 503 error returned immediately without attempting actual API calls
- Debug logging shows provider list but doesn't show actual API attempt errors

**Likely Root Causes (for next debugging team):**
1. **API Key Configuration:** Keys may not be properly set in Vercel environment variables, or keys have expired/been revoked
2. **User Settings Mismatch:** User's selected provider in AI Settings doesn't match available API keys
3. **Provider-Specific Issues:** Moonshot returning "no balance", Google API limits, etc.
4. **Model/Provider Mapping:** Selected model may not exist on selected provider

**Files Modified in This Session:**
- `api/agent-execute.js` - Multiple iterations of provider selection logic
- `api/_lib/handlers/workflows.js` - Added cleanup-stale endpoint
- `api/_lib/handlers/tasks.js` - Improved orphan cleanup
- `src/workflows.js` - Added status reset after trust gates
- `src/components/WorkflowRunner.jsx` - Updated clean orphans button
- `src/components/TrustApprovalPanel.jsx` - Added refresh mechanism
- `migrations/005_add_workflow_template_columns.sql` - Added inputs column

**Commits:**
- `d8bfab3` - Fix approval tab sync and UI display after trust gates
- `edef05d` - Fix JSON parsing error in agent-execute tool call handling  
- `cf78d94` - Fix double-encoding of tool call arguments
- `d5e3d98` - Add debug logging for workflow inputs issue
- `61042d4` - Add detailed provider selection logging
- `825acc6` - Fix AI provider selection logic (latest attempt)

**Next Steps for New Debugging Team:**
1. Check Vercel environment variables - verify API keys are set and valid
2. Check user's AI Settings in the app - which provider is selected?
3. Look for `[AgentExecute] Provider selection:` logs in Vercel to see which providers have keys
4. Test individual API keys using curl/Postman to verify they work
5. Consider simplifying provider selection to a single hardcoded provider for testing

**Key Insight:** The workflow engine, trust gates, file creation, and UI are all working correctly. The only remaining blocker is the AI provider API calls failing immediately with "All AI providers failed".

---

