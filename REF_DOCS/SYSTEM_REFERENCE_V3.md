# SYSTEM REFERENCE V3

> The Brain 2.0 — Current System State  
> Generated: 2026-05-03 (post B4 audit, X1 cleanup active)  
> Source: live codebase + CTXO audit (pending)  
> Previous: SYSTEM_REFERENCE_V2.md (2026-04-13) — archived

---

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [Architecture Patterns](#2-architecture-patterns)
3. [Database](#3-database)
4. [API Layer](#4-api-layer)
5. [Workers](#5-workers)
6. [AI Providers](#6-ai-providers)
7. [REL Entity Graph](#7-rel-entity-graph)
8. [Synthesis & Smart Dump](#8-synthesis--smart-dump)
9. [Transactions & Atomicity](#9-transactions--atomicity)
10. [Development Workflow](#10-development-workflow)
11. [Current Focus & Deferred Work](#11-current-focus--deferred-work)

---

## 1. Tech Stack

- **Runtime:** Node.js 24.x, Vercel serverless
- **Frontend:** React 18 + Vite 6
- **Database:** TiDB Cloud (MySQL-compatible), ~50 tables
- **Auth:** JWT + bcrypt
- **External:** Edge TTS, Wikimedia, 10+ AI providers

---

## 2. Architecture Patterns

| Pattern | Description | Introduced |
|---------|-------------|------------|
| Atomic dual-write | Legacy `entity_tags` + `rel_entity_tags` simultaneous write (Phase 1) | Phase 1 |
| ON DUPLICATE KEY UPDATE | Idempotent entity creation (REL) | Phase 1 |
| **Explicit transaction blocks** | All multi-entity writes wrapped `BEGIN`/`COMMIT`/`ROLLBACK` | U1-05 (B1–B4) |
| Exponential backoff | Retry with increasing delay | Phase 3 |
| DAG conditional edges | Workflow branching | Phase 4 |
| Provider cascade fallback | Primary fails → next provider | Phase 6 |
| Cost guardrails | Workflow spend caps | Phase 6 |
| Temporal validity windows | `valid_from`/`valid_until` on links | Phase 9 |
| L0→L1→L2 summarization | Hierarchical entity summaries | Phase 9 |

**Layers:** API → Handler → Database → Frontend.

---

## 3. Database

**Core tables:** `users`, `projects`, `project_files`, `tasks`, `goals`, `ideas`, `staging`, `areas`, `templates`, `contributions`, `sessions`, `tags`.

**REL graph:** `rel_entities` (~108 rows), `rel_entity_links` (~364), `rel_entity_tags`.

**Synthesis & Quality:** `synthesis_chunks`, `synthesis_audit`, `entity_contradictions`, `deduplication_log`.

**Workflow & Worker:** `workflow_templates`, `workflow_instances`, `worker_connections`, `worker_capabilities`, `execution_log`.

Legacy tables (`entities`, `entity_links`, `entity_tags`) remain but are **empty** — superseded by REL.

Full schema: see `SQL_SCHEMA_STATE.md`.

---

## 4. API Layer

### Main Data Router
`/api/data?resource=<name>` — unified CRUD handler. Resources:

- **Core entities:** `projects`, `files` (file_metadata, file-summaries, scripts), `tasks`, `areas`, `goals`, `contributions`, `ideas`, `staging`
- **REL & graph:** `rel-entity-tags`, `links` (entity_links legacy), `search`, `rel-relationships`, `rel-explorer`, `rel` (fast capture), `entity` (generic), `temporal`, `vector`
- **Sessions & logging:** `sessions`, `comments`, `daily-checkins`, `weekly-review`, `training-logs`, `synthesis-logs`, `synthesis-status`
- **Workflow:** `workflow-entity`, `smart-dump`, `smart-dump-preview`, `rel-approve`, `entity-contradictions`, `resolve-contradiction`
- **Other:** `tags`, `templates`, `settings`, `sync`, `admin`

All resources support standard CRUD; some have custom actions (e.g., `staging` → `moveToFolder`, `brain-capture` endpoint separate).

### Additional Endpoints

| Endpoint | Handler | Purpose |
|----------|---------|---------|
| `POST /api/projects?action=create` | `api/projects.js` | Create project + initial skeleton |
| `GET/POST /api/ai` | `api/ai.js` | AI chat and tool calls |
| `GET/POST /api/agents` | `api/agents.js` | Agent registry & execution |
| `POST /api/agent-execute` | `api/agent-execute.js` | Run agent step |
| `GET/POST /api/workflows` | `api/_lib/handlers/workflows.js` | Workflow CRUD |
| `POST /api/workflow-job` | `api/workflow-job.js` | Start workflow instance |
| `POST /api/worker-callback` | `api/workflow-job.js` | Worker step callback |
| `POST /api/synthesis` | `api/_lib/handlers/runSynthesis.js` | Run synthesis worker manually |
| `GET /api/provider-diagnostics` | `api/provider-diagnostics.js` | Provider health status |
| `POST /api/data?resource=brain-capture` | `api/data.js` (inline) | Capture chat → synthesis queue |
| `POST /api/data?resource=rel-approve` | `relApprove.js` | Approve synthesized entity |
| `POST /api/data?resource=dedup-check` | `contradictions.js` | Pre-check duplicates |
| `POST /api/data?resource=resolve-contradiction` | `contradictions.js` | Resolve flagged contradiction |
| `GET /health` | — | Health check |

Full resource matrix: see `API_REFERENCE_V3.md`.

---

## 5. Workers

| Type | Description | Capabilities |
|------|-------------|--------------|
| **Smart Worker** (OpenClaw) | Full AI agent with built-in tools, can run anywhere | All job types (content.research, content.script, video.render, shell.execute, etc.) |
| **Dumb Worker** | CLI-only executor; no native AI; relies on external LLM via API | `shell.execute`, `file.process`, potentially `video.render` (not yet validated) |

Workers register capabilities in `worker_capabilities`. Scheduling prefers workers with matching capability; fallback cascade to other workers if `worker_required: false`.

---

## 6. AI Providers (10 configured)

| Provider | Free Tier | Tool Calling | Env Var |
|----------|-----------|--------------|----------|
| Anthropic (Claude) | No | Yes | ANTHROPIC_API_KEY |
| OpenAI (GPT) | No | Yes | OPENAI_API_KEY |
| DeepSeek | No | Yes | DEEPSEEK_API_KEY |
| Moonshot (Kimi) | Yes (8K/32K) | Yes | MOONSHOT_API_KEY |
| Mistral | Yes (Tiny) | Yes | MISTRAL_API_KEY |
| OpenRouter | Yes (free models) | Varies | OPENROUTER_API_KEY |
| Google (Gemini) | Yes (Flash) | Yes | GOOGLE_API_KEY |
| Kilocode | No | Yes | KILOCODE_API_KEY |
| Groq | Yes | Limited | GROQ_API_KEY |
| Together AI | No | Yes | TOGETHER_AI_API_KEY |

Provider health check (`checkProviderHealth`) and cascade fallback configured. Pre-flight provider availability check before workflow start (X1-01) implemented.

---

## 7. REL Entity Graph

### Model
- `rel_entities`: entity nodes (uri, name, type, domain, status, l0_raw, l1_summary, l2_insight, metadata)
- `rel_entity_links`: directed edges (`source_uri`, `target_uri`, `relation_type`, `confidence`, `valid_from`, `valid_until`)
- `rel_entity_tags`: user-defined tags (join with `tags` table)

### URI Scheme

| Entity | URI Pattern |
|--------|-------------|
| Project | `brain://project/{projectId}` |
| File | `brain://project/{projectId}/file/{filePath}` |
| Task | `brain://task/{taskId}` (legacy `task:{taskId}` still accepted) |
| Staging | `brain://staging/{stagingId}` |
| Idea | `brain://idea/{ideaId}` |
| Goal | `brain://goal/{goalId}` |
| Area | `brain://area/{areaId}` |
| Note | `note:{uuid}` or `brain://note/{uuid}` |
| Chat | `chat:{uuid}` |
| Template | `brain://template/{templateId}` |
| Metric | `brain://metric/{metricId}` |
| Campaign | `brain://campaign/{campaignId}` |
| Asset | `brain://asset/{assetId}` |
| Workflow | `brain://workflow/{workflowId}` |

### Domains & Status

Common domains: `intake` (staging, ideas), `action_item` (tasks, goals), `general`, `chat_dump`, `idea`, `insight`, `decision`, `content`, `competition`, `video`, etc.

Status values: `complete`, `pending_synthesis`, `captured`, `processing`, `llm_synthesis`, `approved`, `dismissed`, `contradiction_flagged`, `low_confidence`.

`status_detail` provides finer state (e.g., `pending_synthesis`, `auto_approved`, `edited`).

### Sync Guarantees
Every write to a primary table (projects, files, tasks, staging, ideas, goals, contributions) is accompanied by a matching `rel_entities` create/update **in the same transaction**. Tag operations use `rel_entity_tags` exclusively (legacy `entity_tags` empty).

---

## 8. Synthesis & Smart Dump

1. **Capture:** `POST /api/data?resource=brain-capture` creates `Chat` entity (`status=pending_synthesis`, `status_detail='captured'`, full `l0_raw`).
2. **Worker:** `src/synthesisWorker.js` reads pending chats, chunks content (`src/lib/chunking.js`), calls LLM via `src/lib/llmCaller.js` with `prompts/synthesis_v4.md` (factor-level confidence JSON). `llmCaller` first tries user's configured AI gateway (`base_url` + `api_key` from settings), falls back to a round-robin FREE_CASCADE across 6 providers (Mistral → Kilo → NVIDIA → Google → Groq → OpenRouter, one model per provider per round to avoid rate limits, 15s timeout per model).
3. **Processing per chunk:** extract entities (Task, Note, Goal, etc.) with `confidence`, `l0_raw`, `l1_summary`, `l2_insight`, line references.
4. **Merge:** cross-chunk duplicate detection (exact digest, title similarity, TF-IDF), contradiction detection (negation, priority, temporal).
5. **Review:** entities queued in Review tab (`/review`), user can Approve, Edit, Dismiss, or Resolve contradiction.
6. **Commit:** on approval, entities inserted into main tables (`tasks`, `ideas`, etc.) + corresponding `rel_entities` entries (all transactional).
7. **Observability:** `synthesis_chunks`, `synthesis_audit`, `entity_contradictions`, `deduplication_log` tables.

Auto-approve thresholds: Task 0.90, Decision 0.85, Note/Insight 0.80, Goal 0.85, Metric 0.80.

---

## 9. Transactions & Atomicity

**Rule:** Any operation affecting ≥2 tables or requiring REL sync **must** wrap in `BEGIN`/`COMMIT`/`ROLLBACK`.

Verified coverage (U1-05 audit):
- **B1:** Projects (create, update, import), Files (save, delete), Folders (add) — transactional
- **B2:** Tasks (all CRUD) — transactional, REL sync
- **B3:** Staging (create, update, moveToFolder, delete) — transactional, includes file system moves and REL cleanup
- **B4:** Ideas (POST/PUT/DELETE) — transactional, tag links atomic
- **B4:** Goals (POST/PUT/DELETE) — transactional, hierarchical cascade + REL; Contributions (POST/DELETE) — transactional with `current_amount` delta

No separate `entity_tags` writes remain; all tagging via `rel_entity_tags` is single-table and atomic by nature.

---

## 10. Development Workflow

- **Pre-flight checklist:** Run `./check-all-schema.js`, `npm test`, ensure DB connectivity.
- **Migrations:** `src/migrations/` — sequential SQL files.
- **Run locally:** `npm run dev` (Vite + Vercel dev).
- **Format:** `npx prettier --write .`; hooks enforce format+secret scan on commit.
- **Session handoff:** Update `.planning/SESSION.md` (one-liner), `CHRONOLOGICAL.md` (detailed), `PAIN_LOG.md` (issues), `STATE.md` (phase/ticket).
- **CTXO tools:** `ctxo_get_*` for symbol importance, blast radius, dead code, changed symbols.

See `DEVELOPER_GUIDE_V3.md` for full procedures.

---

## 11. Current Focus & Deferred Work

**Active (X1-17):** Documentation & Codebase Reconciliation
- Build `REF_DOCS/` as single source of truth
- Run CTXO audit → `CTXO_AUDIT_SUMMARY.md`
- Archive obsolete docs (pre-2026-05-03) to `ARCHIVE/`
- Update root guidance (AGENTS.md, DEVELOPMENT_DISCIPLINE.md) to point to `REF_DOCS/`

**Deferred (X1 backlog):** See `TICKETLIST_V3.md` and `.planning/phases/X1-cleanup-deferred-work/`. Highlights:
- X1-02: Video render (Remotion) production integration
- X1-03: Dumb Worker validation
- X1-04: Workflow Builder UI
- X1-05: Stable worker access (Cloudflare tunnel)
- X1-06: Worker callback retry
- X1-07–X1-10: Trust ladder, TrustApprovalPanel, Competition Hunter generic, REL pruning
- X1-13: Brain Dump char limit & multi-entity (likely done, needs verification)
- X1-14: New Project dialog simplification
- X1-15: Graph Explorer UX enhancements
- X1-16: AICoach.jsx implementation

**Completed:** X1-01 (pre-flight health), X1-11 (Moonshot AI), X1-12 (Together AI).

All other X1 items deferred until after docs consolidation.

---

**Maintained by:** Kilo (AI assistant)  
**Next update:** After CTXO audit completes  
**Related docs:** `REF_DOCS/00-INDEX.md`, `API_REFERENCE_V3.md`, `REL_DICTIONARY_V3.md`, `DEVELOPER_GUIDE_V3.md`, `TICKETLIST_V3.md`
