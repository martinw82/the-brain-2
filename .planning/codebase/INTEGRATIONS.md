# External Integrations

**Analysis Date:** 2026-04-21

## APIs & External Services

### AI Providers

**10 AI providers supported** (defined in `api/ai.js`):

| Provider               | SDK/Client      | Base URL                                                  | Auth Method                               | Environment Variable |
| ---------------------- | --------------- | --------------------------------------------------------- | ----------------------------------------- | -------------------- |
| **Anthropic (Claude)** | Native HTTP API | `https://api.anthropic.com/v1/messages`                   | `x-api-key` + `anthropic-version` headers | `ANTHROPIC_API_KEY`  |
| **OpenAI (GPT)**       | Native HTTP API | `https://api.openai.com/v1/chat/completions`              | Bearer token                              | `OPENAI_API_KEY`     |
| **DeepSeek**           | Native HTTP API | `https://api.deepseek.com/v1/chat/completions`            | Bearer token                              | `DEEPSEEK_API_KEY`   |
| **Google (Gemini)**    | Native HTTP API | `https://generativelanguage.googleapis.com/v1beta/models` | Query param `key`                         | `GOOGLE_API_KEY`     |
| **Groq**               | Native HTTP API | `https://api.groq.com/openai/v1/chat/completions`         | Bearer token                              | `GROQ_API_KEY`       |
| **Mistral AI**         | Native HTTP API | `https://api.mistral.ai/v1/chat/completions`              | Bearer token                              | `MISTRAL_API_KEY`    |
| **Moonshot (Kimi)**    | Native HTTP API | `https://api.moonshot.ai/v1/chat/completions`             | Bearer token                              | `MOONSHOT_API_KEY`   |
| **OpenRouter**         | Native HTTP API | `https://openrouter.ai/api/v1/chat/completions`           | Bearer token + Referer header             | `OPENROUTER_API_KEY` |
| **Kilo AI Gateway**    | Native HTTP API | `https://api.kilo.ai/api/gateway/chat/completions`        | Bearer token                              | `KILOCODE_API_KEY`   |
| **Together AI**        | Native HTTP API | `https://api.together.xyz/v1/chat/completions`            | Bearer token                              | `TOGETHER_API_KEY`   |

**Implementation:** `api/ai.js` (866 lines)

- Multi-provider proxy with user-configurable settings
- Rate limiting (10 requests/minute per user)
- Usage logging to `ai_usage` table
- System prompt builder with user context

### Agent/Worker Adapters

**Three execution adapters** in `api/_lib/executors/`:

| Adapter                  | Purpose                                       | Implementation                               |
| ------------------------ | --------------------------------------------- | -------------------------------------------- |
| **ClaudeCodeAdapter**    | Local CLI execution via `child_process.spawn` | `api/_lib/executors/ClaudeCodeAdapter.js`    |
| **MCPAdapter**           | HTTP JSON-RPC to MCP servers                  | `api/_lib/executors/MCPAdapter.js`           |
| **UniversalAgentBridge** | Generic agent bridging                        | `api/_lib/executors/UniversalAgentBridge.js` |

### Integration Providers

**Supported providers** (from `src/integrations.js`):

| Provider    | Purpose                                          | Endpoint                            |
| ----------- | ------------------------------------------------ | ----------------------------------- |
| **GitHub**  | Repository sync, issue creation, project linking | `api/_lib/handlers/integrations.js` |
| **Google**  | Calendar events, time blocking                   | `/api/data?resource=calendar-sync`  |
| **Slack**   | Notifications (configured)                       | -                                   |
| **Discord** | Notifications (configured)                       | -                                   |
| **Email**   | Task update notifications                        | `/api/data?resource=email-sync`     |

**Client module:** `src/integrations.js` - Exports `listIntegrations`, `addIntegration`, `removeIntegration`, `githubSyncRepos`, `githubCreateIssue`, `calendarCreateEvent`, `emailSendTaskUpdate`, `getSyncLogs`

## Data Storage

**Primary Database:**

- MySQL/TiDB (via mysql2 3.11.3 with promise API)
- Connection: Environment variables (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`)
- Default database: `the_brain`
- Default port: 4000 (TiDB Cloud) or 3306 (local MySQL)
- SSL: `rejectUnauthorized: true`

**File Storage:**

- Cloudflare R2 (S3-compatible)
- Implementation: `api/_lib/storage/index.js`
- Uses `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (lazy-loaded on first use)
- Presigned URL generation for direct uploads
- Env vars: `R2_ACCOUNT_ID` (or `CLOUDFLARE_ACCOUNT_ID`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`

**Caching:**

- In-memory cache via `src/cache.js`
- Browser localStorage for offline support
- IndexedDB for persistent browser storage (`brain_sync_storage` table)

## Authentication & Identity

**Auth Provider:**

- Custom JWT-based authentication
- Implementation: `jsonwebtoken` library
- Token storage: Browser localStorage
- Endpoints: `/api/data?resource=auth` (register, login, me)
- Password hashing: bcryptjs
- Secret: `JWT_SECRET` environment variable (required)

**User settings storage:**

- Encrypted API keys stored per user in `users.settings` table
- Encryption: `api/_lib/crypto.js` (decryptApiKey function)

## Monitoring & Observability

**Error Tracking:**

- Console logging throughout (`console.log`, `console.error`)
- No external error tracking service detected

**Logs:**

- Browser console logs
- Server-side console logging
- No structured logging service detected

## CI/CD & Deployment

**Hosting:**

- Vercel (inferred from `vercel.json`)
- Routes: `/api/*` for serverless functions
- Frontend: Vite-built SPA deployed to Vercel
- Hardcoded app URL: `https://the-brain-2.vercel.app`

**CI Pipeline:**

- Not fully detected in repository
- GitHub Actions: `.github/workflows/phase0-gate.yml` exists
- Husky configured for git hooks (`.husky/`)
- Test scripts: `npm test` (Jest), `npm run cypress:run` (Cypress)

**Testing Pipeline:**

- Jest for unit tests (`npm test`)
- Cypress for E2E tests (`npm run cypress:run`)
- Test coverage enforced at 50% threshold (jest.config.cjs)

## Environment Configuration

**Required env vars:**

```
# Database
DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME

# Auth
JWT_SECRET

# File Storage
R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME

# AI Providers (any subset)
ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_API_KEY, GROQ_API_KEY
DEEPSEEK_API_KEY, MISTRAL_API_KEY, MOONSHOT_API_KEY, OPENROUTER_API_KEY
KILOCODE_API_KEY, TOGETHER_API_KEY
```

**Configuration Location:**

- `.env` file (not committed)
- `.env.example` as template (not committed)

**Secrets location:**

- Environment variables (not in code)
- `.env` file support via dotenv

## Webhooks & Callbacks

**Incoming:**

- Worker callback: `/api/worker-callback.js` - Worker system callbacks
- No explicit webhook endpoints detected

**Outgoing:**

- Integration sync endpoints
- Agent/Worker execution results callback

---

_Integration audit: 2026-04-21_
