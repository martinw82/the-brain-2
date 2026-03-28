# Structure — The Brain v2.0

## Directory Layout

```
the-brain-2/
├── api/                          # Vercel Serverless Functions (12 slots)
│   ├── _lib/                     # Shared backend modules (NOT separate functions)
│   │   ├── cors.js               # Per-request CORS header generation
│   │   ├── crypto.js             # API key encryption/decryption
│   │   ├── costGuard.js          # AI spend limiting
│   │   ├── trustLadder.js        # Tiered trust enforcement
│   │   ├── db/
│   │   │   └── migrations/       # SQL migration files (worker tables)
│   │   ├── executors/            # Agent execution adapters
│   │   │   ├── UniversalAgentBridge.js  # Routes packages to workers
│   │   │   ├── ClaudeCodeAdapter.js     # CLI subprocess adapter
│   │   │   ├── OpenClawAdapter.js       # WebSocket adapter
│   │   │   └── MCPAdapter.js            # Model Context Protocol (stub)
│   │   ├── handlers/             # Data router handler modules
│   │   │   ├── admin.js          # export, import, agent-stats, wipe-user
│   │   │   ├── entities.js       # areas, goals, templates, tags, links, search
│   │   │   ├── files.js          # file_metadata, file-summaries, scripts
│   │   │   ├── sessions.js       # sessions, comments, daily-checkins, training-logs
│   │   │   ├── settings.js       # settings, user-ai-settings, outreach-log
│   │   │   ├── staging.js        # staging, ideas
│   │   │   ├── sync.js           # sync-state, drift-check
│   │   │   ├── tasks.js          # tasks, auto-tasks
│   │   │   └── workflows.js      # workflows, workflow-instances
│   │   └── storage/
│   │       └── index.js          # R2/S3 presigned URL generation
│   ├── agent-execute.js          # Agent execution with function calling
│   ├── agents.js                 # Agent configuration and stats
│   ├── ai.js                     # Multi-provider AI proxy
│   ├── auth.js                   # Register, login, profile (JWT)
│   ├── data.js                   # Main data router (dispatches to handlers)
│   ├── integrations.js           # GitHub integration
│   ├── projects.js               # Project CRUD, file operations
│   ├── quick-test.js             # Testing endpoints
│   ├── trust.js                  # Trust gate checks
│   ├── upload.js                 # File upload (presigned URLs)
│   ├── worker.js                 # Desktop worker management
│   └── workflow-job.js           # Job queue for workers
│
├── src/                          # React SPA source
│   ├── main.jsx                  # React root mount point
│   ├── App.jsx                   # Auth gate (AuthScreen ↔ TheBrain)
│   ├── TheBrain.jsx              # Main orchestrator (~4010 lines)
│   ├── AuthScreen.jsx            # Login/register UI
│   ├── api.js                    # API client (970 lines, offline support)
│   ├── cache.js                  # localStorage cache + write queue
│   ├── sync.js                   # Network detection + write queue flush
│   ├── entityGraph.js            # REL — relational entity graph operations
│   ├── uri.js                    # brain:// URI scheme parser/builder
│   ├── modeHelper.js             # Assistance mode matrix (coach/assistant/silent)
│   ├── agents.js                 # Agent definitions
│   ├── agentFunctions.js         # Agent function calling definitions
│   ├── memory.js                 # Memory extraction/retrieval
│   ├── retrieval.js              # Context retrieval for AI
│   ├── summaries.js              # File summary generation
│   ├── workflows.js              # Workflow template seeding
│   ├── workflowLearning.js       # Workflow pattern learning
│   ├── communityWorkflows.js     # Community workflow helpers
│   ├── desktop-sync.js           # Desktop folder sync (File System Access API)
│   ├── integrations.js           # Client-side integration helpers
│   │
│   ├── components/               # UI components
│   │   ├── panels/               # Tab/panel containers
│   │   │   ├── BrainTabsPanel.jsx    # Main tab container
│   │   │   └── HubEditorPanel.jsx    # Project hub editor
│   │   ├── Modals/               # Modal dialogs
│   │   │   ├── AIProviderSettings.jsx
│   │   │   ├── KeyboardShortcutsModal.jsx
│   │   │   ├── MetadataEditor.jsx
│   │   │   └── SearchModal.jsx
│   │   ├── UI/                   # Atomic UI components
│   │   │   ├── SmallComponents.jsx   # AreaPill, TagPill, Modal, Toast, etc.
│   │   │   ├── SmallComponents.test.jsx
│   │   │   └── index.js
│   │   ├── viewers/              # File type renderers
│   │   │   ├── AudioPlayer.jsx
│   │   │   ├── BinaryViewer.jsx
│   │   │   ├── ImageViewer.jsx
│   │   │   └── VideoPlayer.jsx
│   │   ├── AICoach.jsx           # AI coaching interface
│   │   ├── AgentManager.jsx      # Agent management UI
│   │   ├── BootstrapWizard.jsx   # New project wizard
│   │   ├── DailyCheckinModal.jsx # Daily check-in form
│   │   ├── Editor.jsx            # Code/text editor
│   │   ├── ErrorBoundary.jsx     # React error boundary
│   │   ├── FileSystem.jsx        # File system browser
│   │   ├── FileTree.jsx          # File tree component
│   │   ├── FileTreeInline.jsx    # Inline file tree
│   │   ├── FileSummaryViewer.jsx # AI file summary display
│   │   ├── FolderSyncSetup.jsx   # Desktop folder sync config
│   │   ├── GanttChart.jsx        # Gantt chart visualization
│   │   ├── GitHubIntegration.jsx # GitHub integration UI
│   │   ├── HealthCheck.jsx       # Project health display
│   │   ├── MarkdownEditor.jsx    # Markdown editing
│   │   ├── MarkdownPreview.jsx   # Markdown rendering
│   │   ├── MermaidRenderer.jsx   # Mermaid diagram rendering
│   │   ├── OnboardingWizard.jsx  # First-time user wizard
│   │   ├── OutreachLogModal.jsx  # Outreach tracking
│   │   ├── ProgressTrends.jsx    # Progress visualization
│   │   ├── ProjectHub.jsx        # Project dashboard
│   │   ├── ScriptRunner.jsx      # Script execution UI
│   │   ├── SkillsWorkflows.jsx   # Skills/workflows browser
│   │   ├── SyncReviewModal.jsx   # Sync conflict resolution
│   │   ├── TourTooltip.jsx       # Guided tour
│   │   ├── TrainingLogModal.jsx  # Training session log
│   │   ├── TrustApprovalPanel.jsx # Trust gate approval
│   │   ├── URILink.jsx           # brain:// link component
│   │   ├── WeeklyReviewPanel.jsx # Weekly review UI
│   │   ├── WorkerStatusPanel.jsx # Worker status display
│   │   └── WorkflowRunner.jsx    # Workflow execution UI
│   │
│   ├── config/
│   │   └── trustLadder.js        # Trust ladder configuration
│   │
│   ├── contexts/
│   │   └── UserContext.jsx       # React context: user, settings, mode
│   │
│   ├── hooks/                    # Custom React hooks (business logic)
│   │   ├── index.js              # Barrel export
│   │   ├── useAI.js              # AI prompt/response handling
│   │   ├── useBreakpoint.js      # Responsive breakpoint detection
│   │   ├── useDataSync.js        # Data synchronization
│   │   ├── useFileCrud.js        # File CRUD operations
│   │   ├── useMetadata.js        # File metadata operations
│   │   ├── useNotifications.js   # Notification state
│   │   ├── useProjectBootstrap.js # New project scaffolding
│   │   ├── useProjectLifecycle.js # Project lifecycle management
│   │   ├── useSessionOps.js      # Work session tracking
│   │   ├── useStagingOps.js      # Staging area management
│   │   ├── useTagOps.jsx         # Tag management
│   │   ├── useTaskOps.js         # Task CRUD and status
│   │   └── useUndoRedo.js        # Undo/redo stack
│   │
│   ├── migrations/
│   │   ├── 0001_add_updated_at.sql
│   │   └── 0002_rel_foundation.sql
│   │
│   └── utils/
│       ├── constants.js          # Colors, styles, breakpoints, enums
│       ├── fileHandlers.js       # File type detection/handling
│       ├── index.js              # Utility barrel
│       ├── projectFactory.js     # Project creation defaults
│       ├── renderers.js          # Content renderers
│       └── sanitize.js           # Input sanitization
│
├── packages/
│   └── spine-worker/             # Desktop worker (standalone Node.js package)
│       ├── bin/
│       │   └── spine-worker.js   # CLI entry point
│       ├── package.json
│       └── src/
│           ├── index.js          # SpineWorker class
│           ├── capabilities/
│           │   └── detector.js   # Auto-detect local capabilities
│           ├── connector/
│           │   ├── SSEConnector.js    # SSE connection
│           │   └── PollingConnector.js # HTTP polling fallback
│           ├── executors/
│           │   ├── RemotionExecutor.js # Video rendering
│           │   └── ShellExecutor.js    # Shell command execution
│           └── utils/
│               ├── api.js        # API helper
│               └── logger.js     # Colored logger
│
├── remotion/                     # Remotion video proof-of-concept
│   └── poc/
│       ├── FINDINGS.md
│       ├── composition.tsx
│       └── storyboard-mock.json
│
├── scripts/                      # Build and DB scripts
│   ├── backup.js                 # Database backup
│   ├── db-setup.js               # Database initialization
│   ├── migrate.js                # Schema migration runner
│   ├── restore.js                # Database restore
│   ├── run-tests.js              # Test runner
│   ├── test-critical.js          # Critical path tests
│   └── migrations/
│       └── 0003_worker_system.sql
│
├── public/                       # Static assets
│   └── agents/                   # Agent configuration files
│
├── docs/                         # Documentation
│   └── archive/                  # Archived docs
│
├── backups/                      # Database backup storage
│
├── dist/                         # Build output (Vite)
│
├── # Config files
├── .env.example                  # Environment variable template
├── .gitignore
├── babel.config.cjs              # Babel config (Jest)
├── eslint.config.js              # ESLint flat config
├── index.html                    # Vite entry HTML
├── jest.config.cjs               # Jest configuration
├── package.json                  # Dependencies and scripts
├── schema.sql                    # Full database schema (~578 lines)
├── vercel.json                   # Vercel deployment config (rewrites, CSP)
├── vite.config.js                # Vite build config
│
├── # Planning docs
├── AGENTS.md                     # Architecture notes for AI agents
├── brain-status.md               # Current project status
├── CHANGELOG.md                  # Change history
├── README.md                     # Project readme
└── schema-reference.md           # Schema documentation
```

## Key Locations

### Where to find things

| What                 | Where                                                          |
| -------------------- | -------------------------------------------------------------- |
| Authentication logic | `api/auth.js`                                                  |
| API routing          | `api/data.js` (router) → `api/_lib/handlers/`                  |
| Database schema      | `schema.sql` (578 lines, ~30 tables)                           |
| API client           | `src/api.js` (970 lines, all endpoints)                        |
| Main UI component    | `src/TheBrain.jsx` (4010 lines)                                |
| Custom hooks         | `src/hooks/` (13 domain hooks)                                 |
| State management     | `src/TheBrain.jsx` (useState) + `src/contexts/UserContext.jsx` |
| Offline support      | `src/cache.js` + `src/sync.js`                                 |
| Entity graph         | `src/entityGraph.js` (REL layer)                               |
| URI scheme           | `src/uri.js` (brain:// parser)                                 |
| AI proxy             | `api/ai.js` (multi-provider)                                   |
| Agent execution      | `api/agent-execute.js` (function calling)                      |
| Worker system        | `api/worker.js` + `packages/spine-worker/`                     |
| Workflow engine      | `api/_lib/handlers/workflows.js` + `src/workflows.js`          |
| Assistance modes     | `src/modeHelper.js` (coach/assistant/silent matrix)            |
| Constants/styles     | `src/utils/constants.js`                                       |
| Test files           | `*.test.js` / `*.test.jsx` co-located with source              |
| DB migrations        | `scripts/migrations/` + `src/migrations/`                      |
| Build output         | `dist/`                                                        |

## Naming Conventions

### Files

- **React components**: PascalCase `.jsx` — `TheBrain.jsx`, `AuthScreen.jsx`, `SmallComponents.jsx`
- **JavaScript modules**: camelCase `.js` — `api.js`, `cache.js`, `sync.js`, `entityGraph.js`
- **Hooks**: `use` prefix, camelCase — `useFileCrud.js`, `useTaskOps.js`, `useAI.js`
- **Tests**: `.test.js` / `.test.jsx` suffix, co-located — `agents.test.js` next to `agents.js`
- **API endpoints**: lowercase, hyphen-free — `auth.js`, `data.js`, `agent-execute.js`
- **Handler modules**: lowercase, descriptive — `entities.js`, `staging.js`, `tasks.js`
- **SQL migrations**: numbered prefix — `0001_add_updated_at.sql`, `0002_rel_foundation.sql`

### Components

- **Modals**: suffixed with `Modal` — `DailyCheckinModal.jsx`, `SearchModal.jsx`
- **Panels**: suffixed with `Panel` — `BrainTabsPanel.jsx`, `HubEditorPanel.jsx`
- **Viewers**: suffixed with type — `AudioPlayer.jsx`, `ImageViewer.jsx`, `VideoPlayer.jsx`
- **Small components**: grouped in `UI/SmallComponents.jsx` — exported individually (`AreaPill`, `TagPill`, `Modal`, `Toast`)

### API

- **Resource routing**: `?resource=<name>` query parameter on `/api/data`
- **Action routing**: `?action=<name>` query parameter on dedicated endpoints (auth, worker, workflow-job)
- **Auth**: `Authorization: Bearer <token>` header on all endpoints except register/login
- **JWT payload**: `{ userId, email, iat, exp }` — always use `user.userId`, never `user.id`

### Database

- **Primary keys**: UUID strings (`VARCHAR(36)`) for user-facing, auto-increment (`INT`) for internal
- **Timestamps**: `created_at` and `updated_at` on all tables
- **Soft deletes**: `deleted_at` column (project_files)
- **JSON columns**: Used for flexible data (blockers, tags, skills, integrations, step_results)
- **Foreign keys**: Enforced with CASCADE deletes

### Code Style

- **Module system**: ES Modules (`"type": "module"` in package.json)
- **React**: Functional components + hooks (no class components)
- **State**: `useState` in TheBrain.jsx, lifted state pattern (no Redux/Zustand)
- **Styling**: Inline styles via `S` helper from `utils/constants.js` (no CSS modules/Tailwind)
- **Error handling**: try/catch with `ok(res, data)` / `err(res, msg)` helper pattern
- **DB access**: `mysql2/promise` with parameterized queries (no ORM)

## Vercel Function Slot Usage

12 slots max. Currently using 12:

| #   | File               | Purpose                              |
| --- | ------------------ | ------------------------------------ |
| 1   | `auth.js`          | Authentication                       |
| 2   | `data.js`          | Data router (dispatches to handlers) |
| 3   | `projects.js`      | Project/file operations              |
| 4   | `ai.js`            | AI proxy                             |
| 5   | `agent-execute.js` | Agent execution                      |
| 6   | `agents.js`        | Agent management                     |
| 7   | `worker.js`        | Worker management                    |
| 8   | `workflow-job.js`  | Job queue                            |
| 9   | `integrations.js`  | GitHub integration                   |
| 10  | `trust.js`         | Trust gates                          |
| 11  | `upload.js`        | File uploads                         |
| 12  | `quick-test.js`    | Test endpoints                       |

**Critical constraint**: Do NOT create new `api/*.js` files. Route new resources through `data.js` handler modules instead.
