# External Integrations

**Analysis Date:** 2026-04-06

## APIs & External Services

### AI Providers

**Multiple AI providers supported** (see `api/_lib/providers.js`):

**Anthropic (Claude):**

- SDK/Client: Native HTTP API
- Base URL: `https://api.anthropic.com/v1/messages`
- Auth: `x-api-key` header
- Models: Claude 3.5 Sonnet, Claude 3.5 Haiku, Claude 3 Opus

**OpenAI (GPT):**

- SDK/Client: Native HTTP API
- Base URL: `https://api.openai.com/v1/chat/completions`
- Auth: `Bearer` token in Authorization header
- Models: GPT-4o, GPT-4o Mini, o3 Mini

**DeepSeek:**

- SDK/Client: Native HTTP API (OpenAI-compatible)
- Base URL: `https://api.deepseek.com/v1/chat/completions`
- Free tier: 5M tokens on signup
- Models: DeepSeek V3.2, DeepSeek R1

**Mistral AI:**

- SDK/Client: Native HTTP API
- Base URL: `https://api.mistral.ai/v1/chat/completions`
- Free tier available
- Models: Mistral Small, Mixtral 8x7B, Mistral Medium/Large

**OpenRouter:**

- SDK/Client: Native HTTP API (OpenAI-compatible)
- Base URL: `https://openrouter.ai/api/v1/chat/completions`
- Free tier: Many free models available
- Referer: `https://the-brain-2.vercel.app`

**Kilo AI Gateway:**

- SDK/Client: Native HTTP API
- Base URL: `https://api.kilo.ai/api/gateway/chat/completions`
- Free tier available
- Aggregates multiple providers

**Google (Gemini):**

- SDK/Client: Native HTTP API
- Base URL: `https://generativelanguage.googleapis.com/v1beta/models`
- Auth: Query parameter `key`
- Free tier: Gemini 2.5 Flash/Pro
- Models: Gemini 2.5 Flash Lite, Gemini 2.5 Pro, Gemini 1.5 Flash/Pro

**Groq:**

- SDK/Client: Native HTTP API
- Base URL: `https://api.groq.com/openai/v1/chat/completions`
- Free tier available
- Models: Llama 3.3 70B, Llama 3.1 8B

**Together AI:**

- SDK/Client: Native HTTP API
- Base URL: `https://api.together.xyz/v1/chat/completions`
- Models: Llama 3.2 3B, Llama 3.1 70B, Qwen 2.5 72B

### Integration Providers

**GitHub:**

- Purpose: Repository sync, issue creation
- Implementation: Server API at `/api/data?resource=github-sync`
- Auth: OAuth or token (stored per user)

**Google Calendar:**

- Purpose: Calendar events, time blocking
- Implementation: Server API at `/api/data?resource=calendar-sync`
- Auth: OAuth

**Email:**

- Purpose: Task update notifications
- Implementation: Server API at `/api/data?resource=email-sync`
- Auth: SMTP configuration

**Supported Providers Enum:**

- `PROVIDERS` object in `src/integrations.js`: GITHUB, GOOGLE, SLACK, DISCORD, EMAIL

## Data Storage

**Primary Database:**

- MySQL (via mysql2 3.11.3)
- Connection: Environment variables (`DATABASE_URL` or component vars)
- ORM: Direct mysql2 queries (no ORM layer detected)

**File Storage:**

- Cloudflare R2 (S3-compatible)
- Environment vars: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
- Implementation: `api/_lib/storage/index.js` - Presigned URL generation
- Uses `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`

**Caching:**

- In-memory cache (via `src/cache.js`)
- Browser localStorage for offline support
- Cache fallback for network failures

## Authentication & Identity

**Auth Provider:**

- Custom JWT-based authentication
- Implementation: `jsonwebtoken` library
- Token storage: Browser localStorage
- Endpoints: `/api/data?resource=auth` (register, login, me)
- Password hashing: bcryptjs

**Session Management:**

- JWT tokens for API authentication
- Bearer token in Authorization header
- User context: `src/contexts/UserContext.jsx`

## Monitoring & Observability

**Error Tracking:**

- Console logging throughout (`console.log`)
- No external error tracking service detected

**Logs:**

- Browser console logs
- Server-side console logging
- No structured logging service detected

## CI/CD & Deployment

**Hosting:**

- Vercel (inferred from API structure and `vercel.json` references)
- Routes: `/api/*` for serverless functions
- Frontend: Vite-built SPA

**CI Pipeline:**

- Not detected in repository
- Husky configured for git hooks (`package.json` prepare script)

**Testing Pipeline:**

- Jest for unit tests (`npm test`)
- Cypress for E2E tests (`npm run cypress:run`)
- Test coverage enforced at 50% threshold

## Environment Configuration

**Required env vars:**

- `DATABASE_URL` or components (DB_HOST, DB_USER, etc.) - MySQL connection
- `JWT_SECRET` - Token signing
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` - File storage
- AI provider API keys (per provider): `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, etc.
- OAuth credentials for integrations: GitHub, Google, etc.

**Secrets location:**

- Environment variables (not in code)
- `.env` file support (via dotenv)

## Webhooks & Callbacks

**Incoming:**

- Worker callback: `/api/worker-callback.js` - Worker system callbacks
- No explicit webhook endpoints detected

**Outgoing:**

- Integration sync logs: Server API endpoints
- Agent/Worker execution results

---

_Integration audit: 2026-04-06_
