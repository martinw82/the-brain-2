# Codebase Structure

**Analysis Date:** 2026-04-21

## Directory Layout

```
brain-local/
├── api/                      # Serverless API (Vercel functions)
│   ├── _lib/                # Shared backend modules
│   │   ├── handlers/        # Resource handlers (13 files)
│   │   ├── executors/       # Agent adapters (4 files)
│   │   ├── db/              # Database migrations
│   │   │   └── migrations/  # SQL migration scripts (8 files)
│   │   ├── storage/         # File storage utilities
│   │   ├── providers.js     # AI provider registry
│   │   ├── trustLadder.js   # Trust tier logic
│   │   ├── relTracking.js   # REL entity tracking
│   │   ├── startup.js       # Cold-start orphan recovery
│   │   ├── cors.js          # CORS header injection
│   │   ├── crypto.js        # Encryption utilities
│   │   ├── costGuard.js     # Cost limit enforcement
│   │   └── providerStats.js # Usage metrics
│   ├── data.js              # Main API router (991 lines)
│   ├── agent-execute.js     # Agent function-calling execution (1584 lines)
│   ├── worker.js            # Worker management (1166 lines)
│   ├── ai.js                # AI chat abstraction
│   ├── agents.js            # Agent registry
│   ├── workflow-job.js      # Workflow job queue
│   ├── projects.js          # Project-specific endpoints
│   ├── provider-test.js     # Provider diagnostics
│   ├── provider-diagnostics.js # Health checks
│   └── worker-callback.js   # Worker result callbacks
├── src/                     # React frontend (ES modules)
│   ├── components/          # React components
│   │   ├── UI/             # Small reusable UI components
│   │   │   ├── index.js   # Barrel export
│   │   │   ├── SmallComponents.jsx (179 lines)
│   │   │   └── SmallComponents.test.jsx
│   │   ├── panels/        # Large layout panels
│   │   │   ├── BrainTabsPanel.jsx (2215 lines)
│   │   │   └── HubEditorPanel.jsx (1443 lines)
│   │   ├── Modals/        # Modal dialogs
│   │   │   ├── AIProviderSettings.jsx
│   │   │   ├── KeyboardShortcutsModal.jsx
│   │   │   ├── SearchModal.jsx
│   │   │   └── MetadataEditor.jsx
│   │   ├── viewers/       # File type viewers
│   │   │   ├── AudioPlayer.jsx
│   │   │   ├── BinaryViewer.jsx
│   │   │   ├── ImageViewer.jsx
│   │   │   └── VideoPlayer.jsx
│   │   ├── AgentManager.jsx (29308 bytes)
│   │   ├── EdgeEditor.jsx
│   │   ├── Editor.jsx
│   │   ├── ErrorBoundary.jsx
│   │   ├── FileTree.jsx, FileTreeInline.jsx
│   │   ├── GitHubIntegration.jsx
│   │   ├── HealthCheck.jsx
│   │   ├── OnboardingWizard.jsx
│   │   ├── BootstrapWizard.jsx
│   │   └── ... (other components)
│   ├── hooks/             # Custom React hooks (13 files)
│   │   ├── index.js       # Barrel export
│   │   ├── useAI.js
│   │   ├── useBreakpoint.js (+ test)
│   │   ├── useDataSync.js
│   │   ├── useFileCrud.js
│   │   ├── useMetadata.js
│   │   ├── useNotifications.js
│   │   ├── useProjectBootstrap.js
│   │   ├── useProjectLifecycle.js
│   │   ├── useSessionOps.js (+ test)
│   │   ├── useStagingOps.js
│   │   ├── useTagOps.jsx
│   │   ├── useTaskOps.js (+ test)
│   │   └── useUndoRedo.js (+ test)
│   ├── contexts/          # React contexts
│   │   └── UserContext.jsx (48 lines)
│   ├── utils/            # JavaScript utilities
│   │   ├── constants.js (235 lines) - Colors, styles, standard folders, status map
│   │   ├── projectFactory.js - Manifest builder, health calculator, default files
│   │   ├── frameworkRegistry.js - BUIDL framework phases and wizards
│   │   ├── modeHelper.js (+ test) - Assistance mode behavior
│   │   ├── relRegistry.js - Relation type constants
│   │   ├── renderers.js - Markdown, Mermaid, task parsing
│   │   ├── fileHandlers.js - File type detection
│   │   ├── sanitize.js - DOMPurify wrapper
│   │   ├── uri.test.js, constants.test.js, projectFactory.test.js, modeHelper.test.js
│   │   └── index.js
│   ├── integration/       # Integration tests
│   │   ├── api.test.js (296 lines)
│   │   └── critical-path.test.js
│   ├── pages/            # Top-level pages
│   │   └── WorkflowsPage.jsx
│   ├── api.js            # Frontend API client (1054 lines)
│   ├── cache.js          # Offline cache (460 lines)
│   ├── sync.js           # Sync engine (363 lines)
│   ├── entityGraph.js    # REL system (688 lines)
│   ├── agents.js         # Agent registry (365 lines)
│   ├── agentFunctions.js # Function calling (635 lines)
│   ├── genericWorkflowRunner.js - Workflow engine (~1580 lines)
│   ├── workflows.js      # Workflow definitions (897 lines)
│   ├── uri.js            # URI parsing/validation (478 lines)
│   ├── summaries.js      - AI summarization
│   ├── memory.js         - Memory system
│   ├── retrieval.js      - Context retrieval
│   ├── modeHelper.js     - Mode logic (74 lines)
│   ├── App.jsx          - Auth gate (194 lines)
│   └── TheBrain.jsx     - Main component (4060 lines)
├── packages/             # NPM packages (monorepo)
│   └── spine-worker/    # Desktop worker package
│       ├── bin/
│       │   └── spine-worker.js - CLI entry
│       ├── src/
│       │   ├── index.js - SpineWorker class
│       │   ├── connector/ - SSE/Polling connectors
│       │   ├── executors/ - Remotion, Shell executors
│       │   ├── capabilities/ - Detection
│       │   └── utils/ - Logger
│       └── package.json
├── migrations/          # Server-side migrations (legacy)
├── scripts/             # Build and utility scripts
│   ├── db-setup.js
│   ├── migrate.js
│   ├── backup.js
│   ├── run-tests.js
│   ├── test-critical.js
│   └── sync-tasks-to-file.js
├── public/              # Static assets (served as-is)
│   └── agents/          # Agent markdown definitions (file-based)
├── dist/                # Build output (generated)
├── docs/                # Documentation
│   └── archive/         # Deprecated docs
├── promos/              # Promotional materials
├── sprints/             # Sprint planning
├── remotion/            # Remotion video projects
│   └── poc/
├── .kilo/               # Kilo agent config
├── .github/             # GitHub workflows
├── .planning/           # Planning documents (generated)
├── .ctxo/               # Context overlay (generated)
├── node_modules/        # Dependencies
├── package.json         # Root package (the-brain)
├── vite.config.js       # Vite bundler config
├── vercel.json          # Vercel deployment config
├── tsconfig.json        # TypeScript config (if used)
├── .env.example         # Env var template (if exists)
├── .env.local           # Local overrides (gitignored)
├── .eslintrc*           # ESLint config
├── .prettierrc          # Prettier config
├── eslint.config.js     # ESLint flat config
├── prettier.config.js   # Prettier config
├── biome.json           # Biome config (if used)
├── .nvmrc               # Node version
├── .python-version      # Python version (if used)
├── Dockerfile           # Container config (if exists)
├── docker-compose.yml   # Docker compose (if exists)
├── README.md            # Project README
├── AGENTS.md            # Agent documentation
├── CHANGELOG.md         # Change log
├── CODE_OF_CONDUCT.md   # Conduct guidelines
├── CONTRIBUTING.md      # Contribution guide
└── LICENSE              # License file
```

---

## Directory Purposes

### `api/` — Backend Serverless Functions

**Purpose:** HTTP API endpoints (Vercel-compatible serverless functions)

**Structure:**

- Root-level files: Independent endpoints (each file = separate function)
- `_lib/`: Shared utilities imported by endpoints
- Each endpoint: Parse query/body → auth → DB → response

**Key files:**

- `data.js` - Main client router (covers 90% of client requests)
- `agent-execute.js` - Agent execution with function calling (most complex)
- `worker.js` - Worker lifecycle (registration, streaming, job assignment)

---

### `api/_lib/handlers/` — Request Handlers

**Pattern:** Each handler is a module exporting one default async function.

Signature: `(req, res, { db, userId, ok, err }) → void`

- `req`, `res` - Node request/response objects
- `db` - MySQL connection (closed automatically by wrapper)
- `userId` - Extracted JWT subject
- `ok(data, status?)` - Success helper: `res.status(status).json(data)`
- `err(msg, status?, details?)` - Error helper

**Handler mapping in `data.js`:**

```
?resource=auth     → auth.js
?resource=staging  → staging.js
?resource=projects → entities.js (with type filter)
?resource=ideas    → entities.js
?resource=areas    → entities.js
?resource=goals    → entities.js
?resource=templates→ entities.js
?resource=tasks    → tasks.js
?resource=sessions → sessions.js
?resource=workflows→ workflows.js
?resource=files    → files.js
?resource=settings → settings.js
?resource=sync     → sync.js
?resource=notifications → notifications.js
?resource=trust    → trust.js
?resource=integrations → integrations.js
?resource=admin    → admin.js
```

---

### `api/_lib/executors/` — AI Adapters

**Purpose:** Abstract execution backends (Claude Code, OpenClaw desktop, MCP)

**Pattern:** All implement same interface:

```javascript
{
  async execute(package) → { result, outputs, metrics }
  async cancel(jobId) → void
  async healthCheck() → { status, capabilities }
}
```

**`UniversalAgentBridge`** selects adapter based on `execution_package.execution_mode`:

- `'cli_subprocess'` → `ClaudeCodeAdapter` (local CLI)
- `'http'`, `'queue'`, `'websocket'` → `OpenClawAdapter`
- `'mcp'` → `MCPAdapter`

---

### `src/components/` — React Components

**Organization:** Grouped by type, not feature (deliberate for discoverability)

**File Naming:**

- Components: PascalCase + `.jsx` (e.g., `BrainTabsPanel.jsx`)
- Tests: Same name + `.test.jsx` (e.g., `useUndoRedo.test.js` inside `hooks/`)

**Barrel exports:**

- `src/components/UI/index.js` exports `AreaPill`, `TagPill`, `Dots`, `HealthBar`, `BadgeStatus`, `Modal`, `Toast`
- `src/components/` has no barrel — explicit imports used throughout

**Evidence:**

```javascript
// TheBrain.jsx lines 58-82 - Import structure pattern
import {
  AreaPill,
  TagPill,
  Dots,
  HealthBar,
  BadgeStatus,
  Modal,
  Toast,
} from './components/UI/SmallComponents.jsx';
import KeyboardShortcutsModal from './components/Modals/KeyboardShortcutsModal.jsx';
import HubEditorPanel from './components/panels/HubEditorPanel.jsx';
import OnboardingWizard from './components/OnboardingWizard.jsx';
```

---

### `src/hooks/` — Domain Logic Hooks

**Naming:** `use<Domain>.js` (camelCase)

**Scope:** Each hook manages a bounded context. Example `useProjectLifecycle`:

- State: `projects`, `hub`, `hubTab`, `comments`, `links`, `tasks`, `reviewFilter`
- Derived: `filteredProjects`, `activeAreaFilter`, `healthScores`
- Side effects: cache writes, sync queue
- Callbacks: `saveProject()`, `deleteProject()`, `createFile()`, `updateFile()`, `archiveProject()`

**Dependencies:** Hooks may call other hooks (e.g., `useDataSync` for cache updates). No circular dependencies (enforced by barrel single-level).

---

### `src/utils/` — Pure Utilities

**Pattern:** Functions only, no React. Easily testable.

**Key modules:**

- `constants.js` - Centralized design tokens: `C` (colors), `S` (style factories), `BREAKPOINTS`, `STATUS_MAP`, `ITEM_TAGS`, `STANDARD_FOLDERS`, `BUIDL_PHASES`
- `projectFactory.js` - `makeManifest(project)`, `calcHealth(project)`, `makeDefaultFiles(name, template)`
- `frameworkRegistry.js` - `FRAMEWORKS` object defining BUIDL framework with phase wizards
- `modeHelper.js` - Mode lookup and feature visibility
- `renderers.js` - `renderMd(text)`, `renderMermaid(code)`, `parseTasks(markdown)`
- `fileHandlers.js` - `getFileType(path)`, file icons by extension
- `relRegistry.js` - Relation type constants and descriptions
- `sanitize.js` - `sanitizeHtml(html)` via DOMPurify

---

### `src/integration/` — Integration Tests

**Purpose:** Client-side tests that hit API endpoints (requiring server running)

**Files:**

- `api.test.js` - Full API client test suite (296 lines)
- `critical-path.test.js` - Critical user journey tests

**Run with:** `npm run test:all` (script runs `scripts/run-tests.js`)

---

## Key File Locations (Quick Reference)

### Entry Points

| File                                 | Lines | Purpose                           |
| ------------------------------------ | ----- | --------------------------------- |
| `src/main.jsx`                       | ~20   | React root render                 |
| `src/App.jsx`                        | 194   | Auth gate, bootstrap orchestrator |
| `src/TheBrain.jsx`                   | 4060  | Main application component        |
| `api/data.js`                        | 991   | Main API router                   |
| `api/agent-execute.js`               | 1584  | Agent execution                   |
| `api/worker.js`                      | 1166  | Worker management                 |
| `packages/spine-worker/src/index.js` | 217   | Worker class                      |

### Core Logic

| File                             | Lines | Purpose                |
| -------------------------------- | ----- | ---------------------- |
| `src/entityGraph.js`             | 688   | REL entity system      |
| `src/genericWorkflowRunner.js`   | ~1580 | Workflow engine        |
| `src/workflows.js`               | 897   | Workflow definitions   |
| `src/agents.js`                  | 365   | Agent registry         |
| `src/agentFunctions.js`          | 635   | Function-calling tools |
| `src/uri.js`                     | 478   | URI parsing            |
| `api/_lib/handlers/workflows.js` | 1184  | Workflow API handler   |

### State & Sync

| File                               | Lines | Purpose           |
| ---------------------------------- | ----- | ----------------- |
| `src/cache.js`                     | 460   | Offline cache     |
| `src/sync.js`                      | 363   | Sync engine       |
| `src/contexts/UserContext.jsx`     | 48    | Global user state |
| `src/hooks/useProjectLifecycle.js` | 9519  | Project CRUD hook |

### Utilities

| File                             | Lines | Purpose          |
| -------------------------------- | ----- | ---------------- |
| `src/utils/constants.js`         | 235   | Design tokens    |
| `src/utils/projectFactory.js`    | 280   | Project builders |
| `src/utils/frameworkRegistry.js` | 299   | BUIDL framework  |
| `api/_lib/providers.js`          | ~500  | AI providers     |
| `api/_lib/trustLadder.js`        | ~200  | Trust logic      |

---

## Naming Conventions

### Files

| Type               | Pattern                              | Example                         |
| ------------------ | ------------------------------------ | ------------------------------- |
| React components   | PascalCase + `.jsx`                  | `BrainTabsPanel.jsx`            |
| React tests        | Same name + `.test.jsx`              | `useUndoRedo.test.js`           |
| JavaScript modules | camelCase + `.js`                    | `entityGraph.js`                |
| API endpoints      | kebab-case + `.js`                   | `agent-execute.js`              |
| Handlers           | camelCase matching resource          | `files.js`, `workflows.js`      |
| Hooks              | `use` + PascalCase                   | `useProjectLifecycle.js`        |
| Utilities          | camelCase descriptive                | `projectFactory.js`             |
| Configs            | `[name].config.js` or `.json`        | `vite.config.js`, `.prettierrc` |
| Migrations         | zero-padded sequential + description | `0016_add_dag_schema.sql`       |

### Directories

Directories use lowercase singular or grouped plural:

- `components/` (grouped by type)
- `hooks/` (grouped feature)
- `utils/` (utilities)
- `handlers/` (API handlers)
- `executors/` (AI executors)
- `panels/`, `modals/`, `viewers/`, `UI/` (component subgroups)

---

## Where to Add New Code

### New Frontend Feature

1. **Component** (if UI):
   - Create `src/components/FeatureName.jsx`
   - Add tests if non-trivial: `src/components/FeatureName.test.jsx`
   - Export from parent barrel if appropriate (e.g., `components/UI/index.js`)

2. **Hook** (if domain logic):
   - Create `src/hooks/useFeatureName.js`
   - Import and call from component
   - Add test: `src/hooks/useFeatureName.test.js`

3. **API methods** (if calling backend):
   - Add to `src/api.js` resource object (or create new resource)
   - Ensure `req()` wrapper used for offline support

4. **Constants** (if new tokens):
   - Add to `src/utils/constants.js` in appropriate section (`C` colors, `S` styles, or domain constants)

5. **Integration test** (if cross-cutting):
   - Add to `src/integration/` with descriptive name

---

### New Backend Feature

1. **Handler** (if new resource type):
   - Create `api/_lib/handlers/resource-name.js`
   - Export `default async function handler(req, res, { db, userId, ok, err })`
   - Implement actions (list, get, save, delete) via `req.query.action`
   - Register in `api/data.js` `HANDLERS` map

2. **API route** (if standalone endpoint):
   - Create `api/endpoint-name.js` (Vercel function)
   - Or extend existing endpoint file if closely related

3. **Database** (if new tables):
   - Create migration: `api/_lib/db/migrations/NNNN_description.sql`
   - Update existing handlers to query new tables

4. **REL integration** (if entity needs lineage):
   - Call `createNode()` when entity created
   - Call `realizeNode()` when entity completed
   - Call `linkNodes()` for dependencies

---

### New Workflow Template

1. **Definition** (stored in DB, not code):
   - Insert into `workflow_templates` via admin UI or direct DB
   - JSON: `{ name, description, steps: [{type, config}], edges: [{from_step_index, to_step_index}] }`

2. **Frontend** (if custom UI):
   - Extend `src/components/WorkflowRunner.jsx` or create new panel
   - Hook into `useSessionOps` to start workflow

3. **Step types** (if new step executor):
   - Add to `genericWorkflowRunner.js` `executeStep()` switch
   - Implement `execute<Type>()` function
   - Add worker capability if desktop-resourced

---

### New AI Provider

1. **Adapter class** in `api/_lib/providers.js`:
   - Extend base `Provider` class or implement compatible object
   - Implement `chat(messages, options)` and optionally `stream()`
   - Add to `PROVIDERS` map: `{ openai: OpenAIProvider, … }`

2. **Configuration** (if new env vars):
   - Document in `README.md` or `.env.example`
   - Add to `api/providers.js` init to read from `process.env`

3. **Function calling support** (if tool use):
   - Implement `modelSupportsTools(provider, model)` check
   - Map provider-specific tool format to OpenAI-style schema

---

### New Agent Type

**File-based (no code):**

1. Create `public/agents/my-agent.md` with frontmatter:
   ```yaml
   ---
   id: my-agent
   name: My Agent
   capabilities: [file.edit, task.create]
   permissions: [project:write]
   ---
   You are a specialized agent for...
   ```
2. Agent auto-loaded by `src/agents.js` on next fetch

**Custom executor (requires code):**

1. Add step type handler in `genericWorkflowRunner.js`
2. Or add new executor in `packages/spine-worker/src/executors/`

---

### New Utility Module

- **Frontend-only** → `src/utils/feature.js`
- **Shared (frontend + backend)** → duplicate in both `src/utils/` and `api/_lib/` (no cross-import due to serverless bundling)
- **Backend-only** → `api/_lib/feature.js`

---

### New Component Type

Add to appropriate subdirectory:

- Large page section → `src/components/panels/`
- Pop-up dialog → `src/components/Modals/`
- Small icon/button → `src/components/UI/`
- Media renderer → `src/components/viewers/`
- Standalone page → `src/pages/`

---

## Special Directories

### `.planning/`

- **Purpose:** Planning documents for Kilo codebase mapper
- **Generated by:** `/gsd-map-codebase` command
- **Contains:** `ARCHITECTURE.md`, `STRUCTURE.md`, `CONVENTIONS.md`, `TESTING.md`, `CONCERNS.md`, `STACK.md`, `INTEGRATIONS.md`
- **Commit:** Yes (part of repo)

### `.ctxo/`

- **Purpose:** Context overlay files (auto-generated codebase index)
- **Generated by:** `ctxo_*` tools (symbol indexing)
- **Contains:** `index/` with JSON symbol maps
- **Commit:** No (gitignored typically)

### `migrations/`

- **Purpose:** Server-side migration scripts (Node.js)
- **Contains:** `migrate.js`, `db-setup.js`, `backup.js`
- **Note:** Database schema also has SQL migrations in `api/_lib/db/migrations/`

### `public/agents/`

- **Purpose:** File-based agent definitions (Markdown with frontmatter)
- **Format:** Each `.md` file = one agent
- **Loaded by:** `src/agents.js` via `fetch('/agents/xxx.md')`

### `dist/`

- **Purpose:** Vite build output (static assets)
- **Generated by:** `npm run build`
- **Contents:** `assets/`, `index.html`, agent bundles
- **Deploy:** Yes (static hosting)

### `node_modules/`

- **Standard npm dependencies**

### `packages/spine-worker/`

- **Purpose:** Standalone desktop worker package (can be published separately)
- **Entry:** `bin/spine-worker.js` (CLI)

---

## File Counts (Approximate)

| Directory                | JS/JSX files | Test files |
| ------------------------ | ------------ | ---------- |
| `src/`                   | ~60          | ~15        |
| `src/components/`        | ~30          | ~3         |
| `src/hooks/`             | 13           | 6          |
| `src/utils/`             | 12           | 5          |
| `api/`                   | 12           | 0          |
| `api/_lib/handlers/`     | 13           | 0          |
| `api/_lib/executors/`    | 4            | 0          |
| `packages/spine-worker/` | 7            | 0          |

**Total JavaScript/JSX:** ~140 files

---

## Build Configuration

### Vite (`vite.config.js`)

```javascript
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/': { target: 'http://localhost:3100', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      external: [
        'child_process',
        'crypto',
        'fs',
        'path',
        'http',
        'https' /* ... */,
      ],
    },
  },
  optimizeDeps: { exclude: ['api'] },
});
```

**Implications:**

- Dev: Vite dev server proxies `/api/*` to `localhost:3100`
- Build: Node built-ins marked external (API runs serverless, not bundled)
- `api/` directory excluded from optimization (not client code)

### ESLint

- Config: `.eslintrc` or `eslint.config.js` (flat config)
- Plugins: `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`
- Extensions: `.js`, `.jsx`
- Rules: React Hooks exhaustiveness, no-unused-vars, jsx-a11y

**Evidence:** `package.json` scripts:

```json
"lint": "eslint src --ext .js,.jsx",
"lint:fix": "eslint src --ext .js,.jsx --fix"
```

### Prettier

- Config: `.prettierrc` or `prettier.config.js`
- Format: Single quotes, trailing commas, semi-colons
- Line width: 80-100 (observed in code)

**Evidence:** `package.json`:

```json
"format": "prettier --write src/**/*.{js,jsx}",
"format:check": "prettier --check src/**/*.{js,jsx}"
```

### Jest

- Config: `jest.config.*` or package.json jest field
- Environment: `jsdom`
- Setup: `@testing-library/jest-dom`
- Test matching: `**/*.test.js`, `**/*.test.jsx`
- Coverage: `--coverage` flag

**Evidence:** Project has 15+ test files in `src/`, `src/hooks/`, `src/utils/`.

---

## Scripts Reference

| Script                  | Purpose                                    |
| ----------------------- | ------------------------------------------ |
| `npm run dev`           | Start Vite dev server with API proxy       |
| `npm run build`         | Type-check API, run migrations, build Vite |
| `npm run preview`       | Serve built app locally                    |
| `npm run lint`          | ESLint check                               |
| `npm run lint:fix`      | ESLint fix                                 |
| `npm run format`        | Prettier format all                        |
| `npm run format:check`  | Prettier check                             |
| `npm test`              | Jest unit tests (exclude integration)      |
| `npm run test:watch`    | Jest watch mode                            |
| `npm run test:all`      | Run all tests (unit + integration)         |
| `npm run test:coverage` | Jest with coverage report                  |
| `npm run test:critical` | Run critical path tests only               |
| `npm run db:setup`      | Initialize database                        |
| `npm run db:migrate`    | Apply migrations                           |
| `npm run db:backup`     | Backup database                            |
| `npm run postinstall`   | Install rollup pinned version              |
| `npm run prepare`       | Husky git hooks setup                      |

---

## Environment Variables

**Required (production):**

```
JWT_SECRET                  # JWT signing key (64+ chars)
DB_HOST                    # MySQL/TiDB host
DB_PORT                    # Port number (default 4000)
DB_USER                    # Database username
DB_PASSWORD                # Database password
DB_NAME                    # Database name (default: the_brain)
```

**Optional (features):**

```
WORKER_TOKEN_SECRET        # Worker JWT secret (defaults to JWT_SECRET)
ANTHROPIC_API_KEY          # Claude access
OPENAI_API_KEY             # GPT access
GOOGLE_API_KEY             # Gemini access
DEEPSEEK_API_KEY           # DeepSeek access
MISTRAL_API_KEY            # Mistral access
MOONSHOT_API_KEY           # Moonshot access
```

**Development:**

```
NODE_ENV=development
PORT=3100                 # Local API server port (if using express directly)
```

**Not tracked in git:** `.env` files contain secrets. `.env.example` may be provided.

---

## Codebase Statistics

**Lines of Code (approximate):**

- `TheBrain.jsx`: 4060
- `genericWorkflowRunner.js`: ~1580
- `workflows.js`: 897
- `api/agent-execute.js`: 1584
- `api/worker.js`: 1166
- `api/data.js`: 991
- `BrainTabsPanel.jsx`: 2215
- `HubEditorPanel.jsx`: 1443
- `useProjectLifecycle.js`: 9519 (includes extensive logic)

**Total client+server JS:** ~50,000 lines

**Tests:** 15+ test files, ~3000 lines

---

## Database Table Map (High Level)

```
users
  ↓ 1:N
projects
  ↓ 1:N
project_files ──────┐
  ↓                 │
file_metadata       ├──→ rel_entities (REL)
  ↓                 │     ↓
project_custom_folders   rel_entity_links
                         ↓
ideas ─→ staging ─→ areas
  ↓                         ↓
tasks ──────────────────────┘ (depends_on links)
  ↓
execution_log
  ↓
agent_memories

goals ← goal_contributions ← tasks

workflow_templates → workflow_instances → workflow_versions
                        ↓
                    workflow_steps
                    workflow_edges (DAG)

agent_executions
  ↓
agent_memories

worker_connections ← job_queue

sessions
notifications
tags → entity_tags
```

---

## Getting Started for Developers

1. **Clone repo** → `git clone <repo>`
2. **Install deps** → `npm install`
3. **Setup env** → copy `.env.example` to `.env`, fill DB + JWT + API keys
4. **Init DB** → `npm run db:setup`
5. **Migrate** → `npm run db:migrate`
6. **Dev server** → `npm run dev` (Vite on :5173, API proxy to :3100)
7. **Run tests** → `npm test`
8. **Open** → `http://localhost:5173`

**Manual API testing:**

```bash
# Register
curl -X POST http://localhost:3100/api/data?resource=auth&action=register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"secret123"}'

# List projects (auth required)
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3100/api/data?resource=projects&action=list"
```

---

_Structure analysis: 2026-04-21_
