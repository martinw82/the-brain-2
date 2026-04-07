# Codebase Structure

**Analysis Date:** 2026-04-06

## Directory Layout

```
the-brain-2/
├── api/                    # Vercel serverless backend
│   ├── _lib/             # Shared backend code
│   │   ├── handlers/     # API route handlers
│   │   ├── executors/   # Agent executors
│   │   ├── db/         # Database migrations
│   │   └── storage/    # Storage utilities
│   ├── worker.js       # Worker management API
│   ├── data.js        # Main API router
│   ├── projects.js   # Project endpoints
│   ├── ai.js         # AI chat endpoint
│   └── agent-execute.js  # Agent execution
├── src/                  # React frontend source
│   ├── components/      # React UI components
│   ├── hooks/         # Domain logic hooks
│   ├── utils/         # Pure utilities
│   ├── contexts/      # React contexts
│   ├── migrations/    # Database migrations
│   ├── api.js        # Frontend API client
│   ├── cache.js      # Offline cache
│   ├── sync.js       # Offline sync
│   ├── main.jsx      # React entry
│   └── App.jsx       # App root component
├── public/              # Static assets
│   └── agents/        # Public workflow templates
├── docs/              # Documentation
├── archive/           # Old/outdated docs
├── scripts/          # Build scripts
├── jest.config.cjs   # Test config
├── babel.config.cjs  # Babel config
├── vite.config.js    # Vite config
├── eslint.config.js # ESLint config
└── package.json    # Dependencies
```

## Directory Purposes

### api/ (Backend)

**Purpose:** Vercel serverless API functions

**Contains:**

- Route handlers (data.js, projects.js, ai.js, agent-execute.js, worker.js, workflow-job.js)
- Shared library code in \_lib/

**Key files:**

- `api/data.js` - Main router, dispatches to handlers by resource param
- `api/projects.js` - Project CRUD and file operations
- `api/agent-execute.js` - Agent execution via executors
- `api/ai.js` - AI chat completions
- `api/worker.js` - Worker registration and management

### api/\_lib/handlers/

**Purpose:** Route-specific backend logic

**Contains:**

- `auth.js` - Login, register, token verification
- `entities.js` - Areas, goals, templates, tags, links, search
- `tasks.js` - Task CRUD and actions
- `staging.js` - Staging/ideas CRUD
- `sessions.js` - Sessions, comments, daily-checkins
- `workflows.js` - Workflow templates and instances
- `files.js` - File metadata, summaries
- `notifications.js` - User notifications
- `settings.js` - User settings
- `sync.js` - Sync state, drift detection
- `trust.js` - Trust/approval system

**Pattern:** Each handler exports default async function with `(req, res, context)` signature

### api/\_lib/executors/

**Purpose:** Agent execution implementations

**Contains:**

- `OpenClawAdapter.js` - OpenClaw agent executor
- `UniversalAgentBridge.js` - Universal agent bridge
- `MCPAdapter.js` - MCP protocol adapter
- `ClaudeCodeAdapter.js` - Claude Code executor

### api/\_lib/db/migrations/

**Purpose:** Database schema migrations
**Contains:** SQL migration files

### src/ (Frontend)

**Purpose:** React application source

**Contains:**

- Components, hooks, contexts, utilities
- Entry points (main.jsx, App.jsx, TheBrain.jsx)
- API client and cache

### src/components/

**Purpose:** React UI components

**Naming:** PascalCase `.jsx` files

**Organization:**

- `src/components/` - Top-level components
  - `TheBrain.jsx` - Main app container (4038 lines)
  - `Editor.jsx` - Code editor
  - `FileTree.jsx` / `FileTreeInline.jsx` - File navigation
  - `ProjectHub.jsx` - Project dashboard
  - `WorkflowRunner.jsx` - Workflow execution UI
  - `AgentManager.jsx` - Agent management
  - `AICoach.jsx` - AI coaching
- `src/components/UI/` - Reusable UI primitives
  - `SmallComponents.jsx` - Buttons, badges, modals, toasts
- `src/components/Modals/` - Modal dialogs
  - `SearchModal.jsx`, `AIProviderSettings.jsx`, `KeyboardShortcutsModal.jsx`
- `src/components/panels/` - Panel components
  - `HubEditorPanel.jsx`, `BrainTabsPanel.jsx`
- `src/components/viewers/` - File viewers
  - `ImageViewer.jsx`, `VideoPlayer.jsx`, `MarkdownPreview.jsx`

### src/hooks/

**Purpose:** Domain logic encapsulated as React hooks

**Naming:** camelCase `.js` files, prefix `use`

**Contains:**

- `useTaskOps.js` - Task CRUD and actions
- `useProjectLifecycle.js` - Project operations
- `useProjectBootstrap.js` - Initial project setup
- `useStagingOps.js` - Staging operations
- `useSessionOps.js` - Session management
- `useNotifications.js` - Notification handling
- `useUndoRedo.js` - Undo/redo state
- `useBreakpoint.js` - Responsive breakpoints
- `useFileCrud.js` - File operations
- `useAI.js` - AI interactions
- `useTagOps.jsx` - Tag operations
- `useMetadata.js` - Metadata operations
- `useDataSync.js` - Offline sync

**Pattern:** Custom hooks combining:

- API calls via src/api.js
- useState for local state
- useEffect for side effects
- Cache interaction

### src/utils/

**Purpose:** Pure JavaScript utilities

**Naming:** camelCase `.js` files

**Contains:**

- `constants.js` - App constants, config values
- `sanitize.js` - HTML/URI sanitization
- `renderers.js` - Rendering utilities
- `fileHandlers.js` - File handling
- `projectFactory.js` - Project creation
- `uri.js` - URI parsing
- `modeHelper.js` - Mode suggestions

**Barrel file:** `src/utils/index.js` (currently minimal)

### src/contexts/

**Purpose:** React context providers

**Naming:** PascalCase with Context suffix, `.jsx`

**Contains:**

- `UserContext.jsx` - User state, settings, current mode

### src/migrations/

**Purpose:** Database schema migrations

**Naming:** `XXXX_name.sql` (migration序号)

**Contains:**

- `0001_add_updated_at.sql`
- `0002_rel_foundation.sql`
- (also in api/\_lib/db/migrations/)

### public/agents/

**Purpose:** Public workflow templates

**Naming:** kebab-case `.json` files

**Contains:**

- `workflows/*.json` - Workflow definitions

### docs/

**Purpose:** Feature documentation

**Contains:**

- Architecture docs (`ARCHITECTURE_BRAIN_WORKER.md`)
- Worker setup guides (`WORKER_SETUP*.md`)
- Test files (`test-*.js`)

### archive/

**Purpose:** Deprecated documentation

**Contains:**

- Old architecture docs
- Previous session logs
- Deprecated features

## Key File Locations

### Entry Points

- `src/main.jsx`: React app initialize, mount to #root
- `src/App.jsx`: Auth gate, data bootstrap, cache init
- `src/TheBrain.jsx`: Main UI container (4038 lines)
- `index.html`: HTML entry with #root div

### Configuration

- `package.json`: Dependencies, scripts (npm run dev/build/test)
- `vite.config.js`: Vite build config
- `babel.config.cjs`: Babel transpilation
- `eslint.config.js`: Linting rules
- `jest.config.cjs`: Testing config

### Frontend API

- `src/api.js`: API client with offline support (1019 lines)
- `src/cache.js`: localStorage cache for offline
- `src/sync.js`: Offline sync monitoring

### Backend API Router

- `api/data.js`: Main router, JWT auth, rate limiting (765 lines)
- `api/projects.js`: Project endpoints
- `api/agent-execute.js`: Agent execution

### Testing

- `src/**/*.test.js`: Unit tests alongside source
- `src/integration/*.test.js`: Integration tests

## Naming Conventions

### Files

- **Components:** PascalCase `.jsx` (e.g., `TheBrain.jsx`, `Editor.jsx`)
- **Hooks:** camelCase `.js`, prefix `use` (e.g., `useTaskOps.js`)
- **Utilities:** camelCase `.js` (e.g., `constants.js`, `sanitize.js`)
- **Backend handlers:** camelCase `.js` (e.g., `tasks.js`, `auth.js`)
- **Test files:** Match source with `.test` suffix (e.g., `tasks.test.js`)

### Directories

- **Plural nouns:** `components`, `hooks`, `utils`, `handlers`
- **PascalCase for special:** `Modals`, `Panels`, `Contexts`
- **kebab-case for public:** `public/agents/workflows/`

### JavaScript/JSX

- **Functions:** camelCase (e.g., `handleTasks()`, `useTaskOps()`)
- **Components:** PascalCase (e.g., `function TheBrain() {}`)
- **Constants:** UPPER_SNAKE_CASE (e.g., `JWT_SECRET`, `BREAKPOINTS`)
- **React hooks:** prefix `use` (e.g., `useState`, `useTaskOps`)

### CSS/Inline Styles

- **CSS classes:** kebab-case (e.g., `modal-overlay`, `file-tree`)
- **Inline:** camelCase JavaScript objects

## Where to Add New Code

### New Feature (Frontend)

**Primary code:** `src/hooks/` - Create new hook for domain logic
**UI component:** `src/components/` - Create in appropriate subdirectory
**Tests:** `src/hooks/featureName.test.js`

Example:

```
src/hooks/
  └── useNewFeature.js      # Domain logic

src/components/
  ├── NewFeaturePanel.jsx   # Main UI
  └── Modals/NewFeatureModal.jsx
```

### New API Endpoint

**Handler:** `api/_lib/handlers/newResource.js`
**Route registration:** Add to HANDLERS map in `api/data.js`

Example:

```
api/_lib/handlers/
  └── newResource.js    # Handler function

# Then in api/data.js:
const HANDLERS = {
  newResource: handleNewResource,
  // ...
};
```

### New Agent Executor

**Implementation:** `api/_lib/executors/`
**Registration:** Add to executor registry in `api/agent-execute.js`

### New Database Resource

**Migration:** Add SQL file to `src/migrations/`
**Handler:** Create/update handler in `api/_lib/handlers/`
**Frontend API:** Add to `src/api.js`
**Hook:** Create hook in `src/hooks/`

### New Workflow Template

**Definition:** `public/agents/workflows/name.json`
**Handler:** May need workflow step handler in `api/_lib/handlers/workflows.js`

## Special Directories

### src/migrations/

**Purpose:** Database schema migrations
**Generated:** No (manual SQL files)
**Committed:** Yes

### api/\_lib/db/migrations/

**Purpose:** Additional database migrations
**Generated:** No
**Committed:** Yes

### public/agents/

**Purpose:** Public workflow templates
**Generated:** No (JSON definitions)
**Committed:** Yes (version controlled workflows)

### public/agents/workflows/

**Purpose:** Workflow step definitions
**Format:** JSON with steps, gates, inputs

### docs/

**Purpose:** Feature documentation, testing guides
**Generated:** No
**Committed:** Yes

### archive/

**Purpose:** Deprecated docs (kept for reference)
**Generated:** N/A
**Committed:** Yes (historical)

---

_Structure analysis: 2026-04-06_
