# External Integrations

## Database

### TiDB Cloud (MySQL-compatible)

- **Driver:** `mysql2` (promise-based)
- **Connection:** `mysql.createConnection()` per-request (serverless pattern)
- **SSL:** Enabled with `rejectAuthorization: true`
- **Schema:** 30+ tables covering users, projects, files, staging, ideas, sessions, goals, training, outreach, workflows, trust ladder, worker connections, job queue, sync state, entity graph
- **Full-text search:** `FULLTEXT INDEX` on `project_files.content`
- **Migrations:** `scripts/migrate.js` with `schema_migrations` versioning table

### Key Tables

| Table                                               | Integration Purpose                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| `users`                                             | User accounts, settings                                               |
| `projects`                                          | Project metadata, JSON fields for tags/blockers/skills/integrations   |
| `project_files`                                     | File storage (LONGTEXT, base64 — planned migration to object storage) |
| `workflow_templates` / `workflow_instances`         | Workflow engine state                                                 |
| `worker_connections`                                | Desktop worker registry                                               |
| `job_queue`                                         | Worker job dispatch                                                   |
| `workflow_trust` / `trust_events`                   | Trust ladder state                                                    |
| `rel_entities` / `rel_entity_links`                 | Relational entity graph (Brain OS v2.2)                               |
| `execution_log`                                     | Cost/token tracking per run                                           |
| `daily_checkins` / `training_logs` / `outreach_log` | Health/productivity tracking                                          |
| `ai_usage`                                          | Per-user AI token/cost tracking                                       |

## AI Providers (Multi-Provider Proxy)

All routed through `api/ai.js` — single proxy endpoint. Provider selection: user setting → env fallback.

### Anthropic (Claude) — Default Provider

- **Endpoint:** `https://api.anthropic.com/v1/messages`
- **Auth:** `x-api-key` header
- **Version:** `2023-06-01`
- **Beta:** `prompt-caching-2024-07-31` (cache control on system prompts)
- **Default model:** `claude-sonnet-4-6`
- **Pricing:** $3/M input, $15/M output, $3.75/M cache write, $0.3/M cache read

### OpenAI (GPT)

- **Endpoint:** `https://api.openai.com/v1/chat/completions`
- **Auth:** Bearer token
- **Default model:** `gpt-4o`
- **Pricing:** $2.5/M input, $10/M output

### Moonshot AI (Kimi)

- **Endpoint:** `https://api.moonshot.cn/v1/chat/completions`
- **Auth:** Bearer token
- **Default model:** `moonshot-v1-8k`
- **Pricing:** $1/M input, $2/M output

### DeepSeek

- **Endpoint:** `https://api.deepseek.com/v1/chat/completions`
- **Auth:** Bearer token
- **Default model:** `deepseek-chat`
- **Pricing:** $0.14/M input, $0.28/M output

### Mistral AI

- **Endpoint:** `https://api.mistral.ai/v1/chat/completions`
- **Auth:** Bearer token
- **Default model:** `mistral-medium`
- **Pricing:** $0.5/M input, $1.5/M output

### AI Cost Management

- **Budget:** GBP 15/month hard cap
- **Alert threshold:** 80% of budget
- **Hard cap:** 95% of budget
- **Provider fallback order:** `claude-haiku` → `claude-sonnet` → `claude-opus`
- **Downgrade:** Auto-downgrades to cheaper provider when alert threshold exceeded
- **Tracking:** `execution_log` table with per-run cost, tokens, provider

## GitHub Integration

- **API:** GitHub REST API v3 (`https://api.github.com`)
- **Auth:** Personal access token (stored per-project in `project_integrations` table)
- **User-Agent:** `TheBrain-App`
- **Features:**
  - Repository connection/disconnection per project
  - Branch selection
  - Live commit feed (last 5 commits)
  - Repo metadata (stars, forks, issues, description)
  - Sync status tracking
- **CSP:** `https://api.github.com` in `connect-src`

## Cloudflare R2 (Object Storage)

- **SDK:** `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (dynamic import)
- **Endpoint:** `https://{accountId}.r2.cloudflarestorage.com`
- **Auth:** `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
- **Default bucket:** `spine-uploads`
- **Features:** Presigned PUT URL generation for direct worker uploads
- **Usage:** Workflow artifact uploads, file storage migration target

## Desktop Worker System (Spine)

### Communication Protocols

- **SSE (Server-Sent Events):** Real-time job delivery from `api/worker.js` → worker
  - Endpoint: `/api/worker?action=sse&token={workerToken}`
  - Events: `connected`, `heartbeat`, `job_assigned`
  - Heartbeat: 30-second intervals
  - Job check: 2-second polling interval within SSE stream

- **Polling (Fallback):** HTTP polling for environments without SSE support
  - Endpoint: `/api/worker?action=poll`
  - Interval: 10 seconds (configurable)

### Worker Auth

- **Token:** JWT with `{ worker_id, user_id, type: 'worker' }` claims
- **Secret:** `WORKER_TOKEN_SECRET` (falls back to `JWT_SECRET`)
- **Expiry:** 7 days

### Worker Capabilities

- `video.render` — Remotion video rendering
- `shell` — Shell command execution
- `ffmpeg` — FFmpeg video processing

### Job Flow

```
Workflow step (worker_required: true)
  → Queue job in `job_queue` table
  → Worker receives via SSE or poll
  → Worker executes locally (Remotion render, shell, etc.)
  → Worker uploads result to R2 (presigned URL)
  → Worker POSTs result to `/api/worker?action=result`
  → Workflow engine advances to next step
```

## Agent Execution System

### Execution Adapters

| Adapter             | Protocol                                   | Status                 |
| ------------------- | ------------------------------------------ | ---------------------- |
| `ClaudeCodeAdapter` | CLI subprocess (`child_process.spawn`)     | Active                 |
| `OpenClawAdapter`   | WebSocket JSON-RPC (`ws://localhost:8765`) | Active                 |
| `MCPAdapter`        | Model Context Protocol                     | Stub (not implemented) |

### Universal Agent Bridge

- Routes execution packages to workers based on capabilities
- Creates REL entity graph nodes on handoff (`createNode` → `realizeNode`)
- Integrates with trust ladder gate checks before execution

## Auth System

- **Provider:** Self-hosted JWT (no third-party auth provider)
- **Password hashing:** bcryptjs (cost factor 12)
- **Token format:** JWT with `{ userId, email }` claims
- **Token expiry:** 30 days
- **Token storage:** Client-side `localStorage` (`brain_token`)
- **API key encryption:** AES-256-GCM via `api/_lib/crypto.js` for stored AI provider keys

## CSP Allowed External Origins

From `vercel.json` Content-Security-Policy:

| Domain                         | Purpose              |
| ------------------------------ | -------------------- |
| `https://api.anthropic.com`    | Anthropic Claude API |
| `https://api.openai.com`       | OpenAI API           |
| `https://api.deepseek.com`     | DeepSeek API         |
| `https://api.mistral.ai`       | Mistral API          |
| `https://api.moonshot.cn`      | Moonshot API         |
| `https://api.github.com`       | GitHub API           |
| `https://cdn.jsdelivr.net`     | CDN scripts          |
| `https://fonts.googleapis.com` | Google Fonts CSS     |
| `https://fonts.gstatic.com`    | Google Fonts files   |

## Remotion (Video Pipeline)

- **Location:** `remotion/poc/` — proof of concept
- **Status:** POC stage with `composition.tsx` and storyboard mock data
- **Execution:** Rendered on desktop workers via `npx remotion render`
- **Pipeline integration:** Workflows queue `video.render` jobs → worker picks up → renders locally → uploads to R2
