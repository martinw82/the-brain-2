# Technology Stack

## Runtime & Language

- **Language:** JavaScript (ES Modules, `"type": "module"`)
- **Runtime:** Node.js 24.x
- **Target:** Browser + Serverless (Vercel Functions)

## Frontend

| Technology           | Version         | Purpose                            |
| -------------------- | --------------- | ---------------------------------- |
| React                | 18.3.x          | UI framework                       |
| Vite                 | 6.0.0           | Build tool / dev server            |
| @vitejs/plugin-react | 4.3.x           | React fast refresh / JSX transform |
| DOMPurify            | 3.3.x           | XSS sanitization                   |
| Rollup               | 4.27.0 (pinned) | Module bundler (Vite dependency)   |

### UI Components (35 components in `src/components/`)

Key panels: `AICoach.jsx`, `ProjectHub.jsx`, `AgentManager.jsx`, `WorkflowRunner.jsx`, `GitHubIntegration.jsx`, `WorkerStatusPanel.jsx`, `TrustApprovalPanel.jsx`, `GanttChart.jsx`, `MarkdownEditor.jsx`, `Editor.jsx`

Key viewers: `MarkdownPreview.jsx`, `MermaidRenderer.jsx`, `FileSummaryViewer.jsx`, viewers/ directory

Modals: `DailyCheckinModal.jsx`, `TrainingLogModal.jsx`, `OutreachLogModal.jsx`, `WeeklyReviewPanel.jsx`, `SyncReviewModal.jsx`, `BootstrapWizard.jsx`, `OnboardingWizard.jsx`

### Frontend Architecture

- **State:** React Context (`src/contexts/`)
- **Hooks:** Custom hooks in `src/hooks/`
- **API client:** `src/api.js` — centralized REST wrapper with offline cache fallback + write queue
- **Main orchestrator:** `src/TheBrain.jsx` (~4000 lines)
- **Offline support:** `src/cache.js` — IndexedDB-backed caching with write queue for sync
- **Entry:** `src/main.jsx` → `src/App.jsx`

## Backend (Serverless)

| Technology         | Purpose                         |
| ------------------ | ------------------------------- |
| Vercel Functions   | Serverless API (12 slot limit)  |
| mysql2             | TiDB/MySQL database driver      |
| jsonwebtoken (JWT) | Auth token signing/verification |
| bcryptjs           | Password hashing                |
| dotenv             | Environment variable loading    |

### API Routes (`api/`)

| File               | Purpose                                  |
| ------------------ | ---------------------------------------- |
| `auth.js`          | Register, login, profile (JWT-based)     |
| `data.js`          | Main data router (delegates to handlers) |
| `ai.js`            | Multi-provider AI proxy                  |
| `agent-execute.js` | Agent execution with tools               |
| `integrations.js`  | GitHub integration                       |
| `projects.js`      | Project file CRUD                        |
| `trust.js`         | Trust ladder gates                       |
| `worker.js`        | Desktop worker management (SSE/polling)  |
| `workflow-job.js`  | Job queue for workers                    |
| `upload.js`        | File uploads                             |
| `agents.js`        | Agent configuration                      |
| `quick-test.js`    | Quick test endpoints                     |

### Handler Modules (`api/_lib/handlers/`)

`admin.js`, `entities.js`, `files.js`, `sessions.js`, `settings.js`, `staging.js`, `sync.js`, `tasks.js`, `workflows.js`

### Agent Executors (`api/_lib/executors/`)

| Adapter                   | Purpose                                      |
| ------------------------- | -------------------------------------------- |
| `ClaudeCodeAdapter.js`    | CLI subprocess execution (shell commands)    |
| `OpenClawAdapter.js`      | WebSocket/JSON-RPC for browser automation    |
| `MCPAdapter.js`           | Model Context Protocol (stub)                |
| `UniversalAgentBridge.js` | Routes execution packages to capable workers |

### Core Lib (`api/_lib/`)

| Module             | Purpose                                                 |
| ------------------ | ------------------------------------------------------- |
| `cors.js`          | CORS header management                                  |
| `crypto.js`        | AES-256-GCM API key encryption/decryption               |
| `costGuard.js`     | Monthly AI spend budget (GBP 15 cap, provider fallback) |
| `trustLadder.js`   | 3-tier trust system (approval → batch → autopilot)      |
| `storage/index.js` | S3-compatible presigned URL generation (Cloudflare R2)  |

## Desktop Worker (`packages/spine-worker/`)

- **Package:** `@spine/worker` (v0.1.0)
- **Dependencies:** commander, chalk, inquirer, node-fetch, eventsource, fs-extra
- **Communication:** SSE (Server-Sent Events) or polling
- **Capabilities:** video.render, shell, ffmpeg
- **Binary:** `spine-worker` CLI

## Video Pipeline (Remotion)

- **Location:** `remotion/poc/` (proof of concept)
- **Status:** POC with composition.tsx, storyboard mock data
- **Execution:** Workers render locally via `npx remotion render`

## Testing

| Framework                 | Version | Purpose                          |
| ------------------------- | ------- | -------------------------------- |
| Jest                      | 30.3.x  | Unit testing (jsdom environment) |
| @testing-library/react    | 16.3.x  | React component testing          |
| @testing-library/jest-dom | 6.9.x   | DOM assertion matchers           |
| Cypress                   | 15.12.x | E2E testing                      |
| babel-jest                | 30.3.x  | JSX/ESM transform for tests      |

- **Config:** `jest.config.cjs` — 50% coverage thresholds, jsdom env
- **Babel:** `babel.config.cjs` — preset-env + preset-react
- **Coverage:** Branches, functions, lines, statements at 50% minimum

## Linting & Formatting

| Tool                      | Version | Purpose                |
| ------------------------- | ------- | ---------------------- |
| ESLint                    | 10.0.x  | Linting (flat config)  |
| eslint-plugin-react       | 7.37.x  | React rules            |
| eslint-plugin-react-hooks | 7.0.x   | Hooks rules            |
| eslint-plugin-jsx-a11y    | 6.10.x  | Accessibility rules    |
| Prettier                  | 3.8.x   | Code formatting        |
| Husky                     | 9.1.x   | Git hooks (pre-commit) |

## Deployment

- **Platform:** Vercel
- **Config:** `vercel.json` — CSP headers, API rewrites, security headers
- **Framework:** Vite (framework detection)
- **Build:** `node scripts/migrate.js && npx vite build`
- **Production URL:** `the-brain.app` (from CORS defaults)

## Environment Variables

| Variable                                                                      | Purpose                             |
| ----------------------------------------------------------------------------- | ----------------------------------- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`                     | TiDB Cloud connection               |
| `JWT_SECRET`                                                                  | JWT signing secret                  |
| `API_KEY_ENCRYPTION_SECRET`                                                   | AES-256-GCM key encryption          |
| `ANTHROPIC_API_KEY`                                                           | Anthropic Claude (default provider) |
| `OPENAI_API_KEY`                                                              | OpenAI GPT                          |
| `MOONSHOT_API_KEY`                                                            | Moonshot AI (Kimi)                  |
| `DEEPSEEK_API_KEY`                                                            | DeepSeek                            |
| `MISTRAL_API_KEY`                                                             | Mistral AI                          |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Cloudflare R2 storage               |
| `ALLOWED_ORIGINS`                                                             | CORS allowed origins                |
| `WORKER_TOKEN_SECRET`                                                         | Worker auth tokens                  |

## Build Scripts

| Command                 | Purpose                                  |
| ----------------------- | ---------------------------------------- |
| `npm run dev`           | Vite dev server                          |
| `npm run build`         | Migrate + Vite production build          |
| `npm test`              | Jest (excludes integration)              |
| `npm run test:all`      | Full test suite via scripts/run-tests.js |
| `npm run lint`          | ESLint                                   |
| `npm run format`        | Prettier                                 |
| `npm run db:setup`      | Database setup                           |
| `npm run db:migrate`    | Run migrations                           |
| `npm run db:backup`     | Database backup                          |
| `npm run cypress:open`  | Cypress E2E                              |
| `npm run test:critical` | Critical path tests                      |

## Database Migrations

- **Location:** `api/_lib/db/migrations/`
- **Runner:** `scripts/migrate.js`
- **Schema:** `schema.sql` (578 lines, MySQL/TiDB compatible)
