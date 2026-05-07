# DEVELOPER GUIDE V3

> **Last Updated:** 2026-05-03  
> **Applies to:** Branch `S2-00-complete`  
> **Prerequisites:** Node.js 24+, pnpm, TiDB Cloud instance

---

## Contents

1. [Quick Start](#1-quick-start)
2. [Environment Setup](#2-environment-setup)
3. [Database Migrations](#3-database-migrations)
4. [Running Locally](#4-running-locally)
5. [Testing](#5-testing)
6. [Code Standards](#6-code-standards)
7. [Pre-Flight Checklist](#7-pre-flight-checklist)
8. [Commit & Push](#8-commit--push)
9. [Deployment](#9-deployment)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Quick Start

```bash
# Clone & install
git clone <repo>
cd the-brain-2
pnpm install

# Configure env
cp .env.example .env
# Edit .env with DB credentials, JWT_SECRET, provider API keys

# Run migrations
./scripts/run-migrations.sh

# Start dev server (Vite + Vercel dev)
pnpm dev
```

Visit `http://localhost:3000`.

---

## 2. Environment Setup

### Required Environment Variables

| Variable | Description |
|----------|-------------|
| `DB_HOST` | TiDB Cloud host (e.g., `gateway01.us-east-1.prod.aws.tidb.cloud`) |
| `DB_PORT` | TiDB port (usually `4000`) |
| `DB_USER` | TiDB username |
| `DB_PASSWORD` | TiDB password |
| `DB_NAME` | Database name (default `the_brain`) |
| `JWT_SECRET` | Random 32+ char secret for auth tokens |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, ... | AI provider keys (see PROVIDER_CONFIG.md) |
| `MOONSHOT_API_KEY`, `TOGETHER_AI_API_KEY` | Additional providers |
| `KILOCODE_API_KEY` | Kilo subscription key |
| `S3_BUCKET` (optional) | For file storage |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare R2 if used |

Create `.env` from `.env.example`. Never commit `.env`.

### Node & Package Manager

- **Node:** 24.x (use `fnm` or `nvm`)
- **Package manager:** pnpm (lockfile in repo)

---

## 3. Database Migrations

Migrations live in `src/migrations/` (sequential filenames). Apply all unapplied:

```bash
# Interactive (prompts for DB creds if not in .env)
node scripts/check-columns.js
# Or run manually:
mysql -h $DB_HOST -P $DB_PORT -u $DB_USER -p$DB_PASSWORD $DB_NAME < src/migrations/XXXX_description.sql
```

Migration files are additive; never modify applied migrations. Create new file for each change.

Current schema version: see `SQL_SCHEMA_STATE.md` (archived in favor of `REF_DOCS/SYSTEM_REFERENCE_V3.md`).

---

## 4. Running Locally

### Development Server
```bash
pnpm dev
```
Starts Vite dev server with hot reload and Vercel dev functions proxy.

### Vercel Dev
```bash
pnpm vercel-dev
```
Runs full Vercel dev environment including serverless functions.

### Database Connection
Local MySQL can be used for testing, but TiDB Cloud is the production target. Ensure SSL enabled (`ssl: { rejectUnauthorized: true }`).

---

## 5. Testing

### Unit Tests
```bash
pnpm test
```
Runs Jest with coverage. Located in `src/**/*.test.js`.

### Integration (Cypress)
```bash
pnpm cypress:open
```
Manual E2E scenarios in `cypress/e2e/`.

### Pre-Commit Checks
Git hooks run:
- `prettier --check`
- `eslint`
- `secret scan` (truffleHog / git-secrets)

Commit fails if any check fails. Fix with `pnpm format`.

---

## 6. Code Standards

- **Formatting:** Prettier (single quotes, 2 spaces, trailing commas where applicable). Run `pnpm format` before commit.
- **Linting:** ESLint (Airbnb base + custom rules). Address warnings.
- **Imports:** Use relative paths (`../_lib/handlers/...`). No absolute imports except alias `@` if configured.
- **Async/await:** Always; no promise chains.
- **Error handling:** Use `try/catch` with `err(res, msg, status)` for API errors; never `throw` unhandled.
- **SQL:** Use prepared statements (`?` placeholders) always — no string concatenation.
- **Transactions:** Any multi-table write must be wrapped in `BEGIN`/`COMMIT`/`ROLLBACK`. See `DEVELOPMENT_RITUAL.md` for transaction rules.

---

## 7. Pre-Flight Checklist

Before opening a PR or committing to main:

1. **Schema check:** `./check-all-schema.js` — confirms DB columns match expected.
2. **Migrations:** All new changes added as migration in `src/migrations/`.
3. **Tests:** `pnpm test` passes; add test for new behavior.
4. **Format:** `pnpm format` (Prettier) and `pnpm lint`.
5. **Secrets scan:** Git hook runs automatically; verify no false positives.
6. **Documentation:** Update relevant files in `REF_DOCS/` if changing endpoints, data model, or behavior.
7. **Session log:** Update `.planning/SESSION.md` with one‑line summary; detailed notes in `.planning/CHRONOLOGICAL.md`; record issues in `.planning/PAIN_LOG.md`.
8. **CTXO index:** If changing public symbols, consider running `ctxo_rebuild` to keep symbol index current (optional).

---

## 8. Commit & Push

Commit messages follow conventional format:

```
<type>(<scope>): <description>

[optional body]

Closes #<ticket>  (if applicable)
```

**Types:** `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `style`, `perf`, `ci`.

Example:
```
feat(06-03): add pre-flight provider health check to workflow execution

- integrate checkProviderHealth() before instance creation
- return 409 if zero providers available
- UI disables Start button with clear message

Closes #106
```

Commit to `S2-00-complete` branch (or feature branch off it). Push and open PR if required.

---

## 9. Deployment

Production runs on Vercel. Deploy via:

```bash
git push origin S2-00-complete   # triggers Vercel build
# or
vercel --prod
```

Environment variables must be set in Vercel project settings.

Database migrations run automatically on first request after deploy (via `initStartup`). Monitor `synthesis_audit` and error logs.

---

## 10. Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| `schema mismatch` errors | DB out of date | Run latest migration; check `CHECK_COLUMNS` |
| `provider rate limit` errors | All providers exhausted | Verify keys; check `provider-diagnostics`; add more keys |
| `transaction deadlock` | Retry with backoff; check lock ordering |
| `synthesis worker stuck` | Chunk processing failed; check `synthesis_audit` for errors; restart worker |
| ` orphaned entities` | Manual cleanup needed; run cleanup script or rel-explorer |

---

## 11. Reference Documentation

- **System Overview:** `REF_DOCS/SYSTEM_REFERENCE_V3.md`
- **API Contracts:** `REF_DOCS/API_REFERENCE_V3.md`
- **REL Model:** `REF_DOCS/REL_DICTIONARY_V3.md`, `REF_DOCS/REL_INDEX_V3.md`
- **Current Work:** `REF_DOCS/TICKETLIST_V3.md`
- **Agent Protocol:** `AGENTS.md` (root)
- **Development Ritual:** `DEVELOPMENT_RITUAL.md`

---

**Last review:** 2026-05-03 — X1-17 docs consolidation in progress
