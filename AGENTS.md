# AGENTS.md — Spine (the-brain-2)

**Read before coding.** Owner: Martin Wager (solo builder). Stack: React 18 + Vite / Vercel serverless / TiDB Cloud / JWT / Multi-provider AI.

## Commands

| Command                           | What                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server (proxies `/api/` → `localhost:3100`)                                                                                                            |
| `node scripts/local-server.js`    | API server (port 3100, Express wrapping Vercel handlers). In production run under **`brain-api.service`** (systemd), not manually. Needs `LOCAL_MODE=true` env. |
| `npm run build`                   | Syntax-check API files → run migrations → vite build                                                                                                            |
| `npm run test`                    | Jest (excludes integration tests). 10s timeout, jsdom env.                                                                                                      |
| `npm run test:all`                | Full suite: unit + critical path (needs DB)                                                                                                                     |
| `npm run test:critical`           | DB-critical path tests only (needs live DB, env vars)                                                                                                           |
| `npm run lint`                    | ESLint src (`*.js,*.jsx`). Ignores test files.                                                                                                                  |
| `npm run format`                  | Prettier — singleQuote, trailingComma es5, tabWidth 2                                                                                                           |
| `npm run db:setup`                | Run full `schema.sql` against DB                                                                                                                                |
| `npm run cypress:open`            | Cypress E2E                                                                                                                                                     |
| `npx jest path/to/test --verbose` | Single test file                                                                                                                                                |

## Services (brain-box, systemd)

| Unit                           | Command                                           | Notes                                                                                                          |
| ------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `brain-api.service`            | `node scripts/local-server.js` (:3100)            | A6 (2026-10-26). `Restart=always`; logs `logs/api-server.log`; unit source `deploy/systemd/brain-api.service`. |
| `brain-step-executor.service`  | `node scripts/step-executor.js`                   | 5s loop; logs `logs/step-executor.log`.                                                                        |
| `brain-python-runtime.service` | `python3 packages/agent-runtime/agent_runtime.py` | Worker; logs `logs/agent-runtime.log`.                                                                         |

All three are `enabled` and survive reboot. API health: `curl -s http://127.0.0.1:3100/api/health`.

## Architecture essentials

- **App entry**: `src/main.jsx` → `src/App.jsx` (auth gate, bootstrap) → `src/TheBrain.jsx` (orchestrator)
- **API server entry**: `api/data.js` (the main handler, `/api/data?resource=...`)
- **All domain logic in hooks** (`src/hooks/`), all panels receive single `ctx` prop, single `deps` object pattern
- **Bootstrap flow**: init cache → `auth.me()` → `Promise.all` with 10s timeouts loading projects, staging, ideas, areas, goals, templates, tags, rel_entity_tags → cache all → render
- **DB**: `schema.sql` is the single source of truth. **Edit schema.sql directly**, it's fully idempotent (`CREATE TABLE IF NOT EXISTS`, `INSERT IGNORE`). Migration runner (`scripts/migrate.js`) was deleted — `npm run db:setup` runs schema.sql fresh. Run `npm run db:setup` after any schema change.
- **API routing fixes**: `projects` and `rel-entities` resources now registered in `api/data.js` HANDLERS map.
- **Node**: 24.x. `legacy-peer-deps=true` in `.npmrc`. Postinstall pins `rollup@4.27.0`.

## Approval gates & notifications (A5)

- **Gate pause:** `api/_lib/executor/stepExecutor.js` `pauseAtGate()` sets `workflow_instances.status='awaiting_approval'` + `pending_gate`, creates the approval task, then calls `notifyGate()`.
- **Notify:** `api/_lib/notify.js` — inserts a `notifications` row (`type=gate_approval`, `action_url=?hub=<project_id>` so the Bell navigates to that project) and POSTs to Telegram when `TELEGRAM_BOT_TOKEN` **and** `TELEGRAM_CHAT_ID` are set in `.env`. Unconfigured = silent skip; failures are logged, never thrown (must not break the executor loop).
- **Approval:** POST `/api/data?resource=trust` with `{workflow_id, gate_name, decision:'approved', instance_id}` → `resumeWorkflow()` marks the gate step complete in `step_results`, advances `current_step_index` via `computeNextIndex` (exported from `stepExecutor.js`, DAG-aware) and closes the approval task. **Never "resume" a gate by only flipping status** — the executor would re-hit the same gate forever (that was a real bug, fixed 2026-10-17).
- `template_steps` lives on **`workflow_templates`**, not `workflow_instances`.
- **Restart to apply:** `sudo systemctl restart brain-step-executor` (executor) / `sudo systemctl restart brain-api` (api handlers). Both are systemd units now (A6); do not run `local-server.js` manually alongside the unit.

## Workflows — start, worker scoping (usage testing 2026-10-26)

- **Start a workflow server-side:** `POST /api/data?resource=workflow-instances` creates it `pending`; then `PUT /api/data?resource=workflow-instances&id=<id>` with `{action:'start'}` flips it to `running`. The step executor only processes `running|waiting_for_worker`.
- **Worker poll is user-scoped.** A worker registered under user A never sees user B's jobs. `brain-python-runtime.service` must use the primary user id (`5ac1f97d-…`); its unit source is `deploy/systemd/brain-python-runtime.service`.
- **`workflow_templates.icon`** exists (added 2026-10-26) and is required by template list/create/seed and version inserts.
- **Version history/rollback:** `action=versions|rollback` on `resource=workflows` must stay guarded before the generic GET/POST branches.
- **Stale jobs:** 1,764 broken May-2026 `shell.execute` jobs (`{command:"python3", args:[…]}`) were deleted 2026-10-26; `ShellExecutor` ignores `args`.

## Testing quirks

- CI (`phase0-gate.yml`) runs only `entityGraph.test.js` on PR/push to main
- `test:critical` creates real DB rows (user, project, files, comments, sessions) then cleans up — needs `DB_*` env vars
- 50% coverage threshold (branches, functions, lines, statements)
- `setupTests.js` mocks localStorage, matchMedia, fetch; clears mocks & localStorage afterEach
- jest.config ignores integration tests via `--testPathIgnorePatterns=integration` in the `test` script

## Architecture constraints

- **Pre-commit**: runs `format:check` + secret scanner (regex patterns for API keys, tokens, passwords). `npm run format` to auto-fix.
- **CSP** in `vercel.json` allows CDN scripts (`cdn.jsdelivr.net`), fonts (`fonts.googleapis.com`, `fonts.gstatic.com`), and API connects (`api.anthropic.com`, `api.openai.com`, etc.)
- **Synthesis pipeline** (`src/summaries.js`): L0 (raw) → L1 (summary 150 words) → L2 (insight). `rel_entities.status_detail` flows: `pending → pending_synthesis → l0_complete → l1_complete → l2_complete → active`
- **REL entities** use URI scheme `brain://project/{id}/file/{path}`, `brain://project/{id}/lead/{slug}`, etc.
- **Task assignee IDs**: `user`, `brain`, `tech-agent`, `cofounder-agent`, `spine-pm-[date]`

## Known issues worth flagging

1. Synthesis pipeline may be partially disconnected — verify `summaries.js` is wired to the `file-summaries` endpoint
2. `node_modules` committed to repo — don't add more committed deps
3. `workflow_instances` FK to `tasks` — potential creation-order issue (tasks table references workflow_instances, but workflow_instances is defined later in schema)
4. Multiple overlapping docs exist — this AGENTS.md is canonical for agent ops; other docs are secondary
5. `scripts/local-server.js` now performs a **graceful shutdown** on SIGTERM/SIGINT (fixed in A6, 2026-10-26). Run it via `brain-api.service`; restart with `sudo systemctl restart brain-api`. Never launch a second manual copy (port conflict).
6. Ensure `.env` has the correct TiDB Cloud credentials before starting the server. If the server was connected to a stale database, it will serve stale data silently — the health check at `/api/health` will still return `ok`.

## Diagnostics & Synthesis Verification

**Rule: Do NOT duplicate cascade lists.** The canonical `FREE_CASCADE` and `callCascade` live in `src/lib/llmCaller.js`. All diagnostics/synthesis code must import from there — no inline model lists.

### Diagnostics Tab (`/diagnostics`)

UI at `src/components/ProviderDiagnostics.jsx` — two main sections relevant to synthesis:

**1. Synthesis Status Strip**

- Reads `synthesis-status` endpoint (at `GET /api/data?resource=synthesis-status`)
- Shows: `pending_synthesis`, `pending_review`, `last_run_ago_minutes`, `today_cost_usd`, `daily_cap_usd`
- "Run Synthesis Queue" button fires `POST /api/data?resource=synthesis&action=run&run=true` (async)
- Polls `synthesis-status` every 5s while queue is active

**2. Test Synthesis (Dry Run)**

- Text area for input text + optional "Custom Prompt" toggle
- Fires `GET /api/data?resource=synthesis&action=run&run=true&dryRun=true&text=...&customPrompt=...` (synchronous)
- Hits `runSynthesis.js` handler which calls `callCascade` from `llmCaller.js` directly — no DB writes
- Returns full debug log + result inline

### Key Endpoints

| Endpoint                                                                    | File                                   | Purpose                                            |
| --------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------- |
| `POST /api/data?resource=synthesis&action=run&run=true`                     | `api/_lib/handlers/runSynthesis.js`    | Normal: fires synthesis worker (async/no response) |
| `GET /api/data?resource=synthesis&action=run&run=true&dryRun=true&text=...` | same                                   | Dry-run: synchronous, returns result + debug log   |
| `GET /api/data?resource=synthesis-status`                                   | `api/_lib/handlers/synthesisStatus.js` | Queue health (pending, cost, last run)             |

### Cascade Architecture

```
callLLM(text, model)
  ↓
callCascade(text)
  ↓ user has AI settings? → callUserGateway(model, text) → return
  ↓ no user settings
FREE_CASCADE (50+ free models, round-robin) → callProvider(model, text) per model (60s timeout)
  ↓ all free models fail?
PAID_CASCADE (paid models, round-robin) → callProvider(model, text) (60s timeout)
```

- `callProvider` (in `src/lib/llmCaller.js`) is the actual HTTP fetch + timeout logic
- `callCascade` orchestrates the entire fallback chain
- NEVER write duplicate fetch/cascade code. Always import from `llmCaller.js`.
- `api/provider-diagnostics.js` imports `callProvider` + `FREE_CASCADE` from `llmCaller.js` — always keep it that way

## Session protocol

**Start**: Read AGENTS.md + brain-status.md + REFACTOR_TASKS.md → `npm run test` baseline → ask Martin mode (Builder/Test User) + broken things.

**End**: `npm run format` → `npm run test` → update dev-log.md → if new endpoints added, update this file's architecture section → if schema changed, confirm migrate.js updated → summarize what was done, unfinished, and next steps.

## Agent feedback loop

CoFounder Agent files friction reports as tasks in project `spine-system-issues`. Check at session start:

```
GET /api/data?resource=tasks&project_id=spine-system-issues&status=pending
```

Priorities: critical=fix first, high=fix this session, medium=schedule, low=backlog. After fix, mark task complete + update dev-log.md.
