# Coding Conventions

**Analysis Date:** 2026-04-21

## Naming Patterns

**Files:**

- React components: `PascalCase.jsx` (e.g., `TheBrain.jsx`, `WorkflowRunner.jsx`, `SmallComponents.jsx`)
- JavaScript modules: `camelCase.js` (e.g., `entityGraph.js`, `cache.js`, `api.js`, `sync.js`)
- Test files: `camelCase.test.js` or `PascalCase.test.jsx` co-located with source (same directory)
- Utility barrel files: `index.js` (e.g., `src/utils/index.js`, `src/hooks/index.js`)
- Configuration: lowercase with dots (e.g., `.prettierrc.json`, `eslint.config.js`, `vite.config.js`)
- Special directories: `__tests__` (not commonly used — tests are co-located), `integration/` for integration tests

**Functions & Variables:**

- Functions: `camelCase` (e.g., `createNode`, `getDependencies`, `loadTasks`, `propagateTags`)
- React components: `PascalCase` (e.g., `AreaPill`, `TagPill`, `Modal`, `Toast`, `BadgeStatus`)
- React hooks: `useCamelCase` (e.g., `useTaskOps`, `useUndoRedo`, `useBreakpoint`, `useProjectBootstrap`)
- Class components: None detected — all functional
- Variables: `camelCase` (e.g., `projectId`, `filePath`, `taskId`, `hasExecutingTasks`)
- Private/internal variables: `_` prefix used sparingly, mostly for internal methods (e.g., `_createEmpty`, `_extractResource`)

**Constants:**

- Primitive constant exports: `UPPER_SNAKE_CASE` (e.g., `BUIDL_VERSION`, `BREAKPOINTS`, `URI_SCHEME`, `NETWORK_CHECK_INTERVAL`)
- Constant objects: `PascalCase` for styled/theme objects (e.g., `STANDARD_FOLDERS`, `STATUS_MAP`, `MEMORY_CATEGORIES`, `C`, `S`)
- Constant arrays: `UPPER_SNAKE_CASE` (e.g., `ENTITY_TYPES`, `ENTITY_STATUSES`, `RELATION_TYPES`, `ITEM_TAGS`)
- Set constants: `UPPER_SNAKE_CASE` (e.g., `STANDARD_FOLDER_IDS`)

**Types:**

- No TypeScript — JSDoc annotations used in comments
- Object shape documented inline or via JSDoc `@param {object}`

## Code Style

**Formatting Tool:** Prettier 3.8.1 (`.prettierrc.json`)

- `singleQuote: true` — single quotes everywhere
- `trailingComma: "es5"` — trailing commas in multi-line constructs
- `tabWidth: 2` — 2 spaces for indentation
- `semi: true` — semicolons required

**Linting:** ESLint 10.x (`eslint.config.js` — flat config)

- Base: `@eslint/js` recommended
- Plugins:
  - `eslint-plugin-react` (React 18) — recommended rules
  - `eslint-plugin-react-hooks` — exhaustive-deps enforced
  - `eslint-plugin-jsx-a11y` — accessibility rules
- ECMAScript: 2022, `sourceType: module`
- JSX: enabled
- Key rule override: `react/react-in-jsx-scope` → `off` (React 17+)
- Globals: `window`, `document`, `console`, `process` as readonly

**Language:** ES Modules (`type: "module"` in `package.json`)

- Explicit `.js` extensions in imports (required for Vite/Jest: `import x from './file.js'`)
- No extension needed for `.jsx` in some cases due to Vite, but `.jsx` explicit in tests

**Node Version:** 24.x (declared in `package.json` engines)

## Import Organization

**Order:**

1. React built-ins: `import { useState, useEffect } from 'react';`
2. Third-party libraries: `import { cache } from './cache.js';`
3. Local modules (relative): `import { createNode } from './entityGraph.js';`
4. Barrel re-exports from same directory (in barrel files)

**Path Aliases:**

- `@/` → `<rootDir>/src/` configured in Jest (`jest.config.cjs:6`)
- Used minimally in codebase (prefers relative paths)

**Barrel Files:**

- `src/hooks/index.js` — re-exports all hooks as named exports
- `src/utils/index.js` — minimal barrel (line 1–2)
- `src/components/UI/index.js` — likely exports UI components (file exists)
- Pattern: `export { default as useName } from './useName.js';`

**Dynamic Import:**
Used for lazy loading optional dependencies:

```javascript
let JSONPath = null;
async function getJSONPath() {
  if (!JSONPath) {
    try {
      JSONPath = (await import('jsonpath-plus')).JSONPath;
    } catch (e) {
      console.warn('[WorkflowRunner] JSONPath not available...');
    }
  }
  return JSONPath;
}
```

## Error Handling

**Patterns:**

- Throw `Error` objects with descriptive, human-readable messages
- `try-catch` around async operations (network, DB, file IO)
- Errors logged via `console.error()` with `[MODULE]` prefix for traceability
- `finally` blocks for cleanup (e.g., `setTasksLoading(false)`)
- Some functions return `{ success: false, error: '...' }` for graceful degradation
- Re-throw only when necessary to bubble to caller

**Guard Clauses:**
Used extensively for parameter validation:

```javascript
if (!uri || !isValidURI(uri)) {
  throw new Error(`Invalid URI: ${uri}`);
}
if (!ENTITY_TYPES.includes(type)) {
  throw new Error(
    `Invalid entity type: ${type}. Must be one of: ${ENTITY_TYPES.join(', ')}`
  );
}
```

**HTTP Error Handling (api.js):**

- `!res.ok` → error path
- 401 → throws "Unauthorized" (no cache fallback)
- 409 → returns `{ _conflict: true, ...data }` for offline conflict resolution
- Other → throws `data.error || HTTP ${status}`
- NetworkFailure (Failed to fetch) → logs, falls back to cache if available

**Custom Error Classes:**

- `CycleDetectedError` in `genericWorkflowRunner.js` — extends Error with `name` and `code` properties

## Logging

**Framework:** Native `console` (no external logging library)

**Tag Prefix Convention (consistent across codebase):**

```
[API]           — API client operations, cache fallback
[Workflow]      — Workflow engine execution, step routing
[TaskOps]       — Task operations (load, create, complete)
[Sync]          — Sync queue and network sync
[Synthesis]     — LLM synthesis/entity extraction
[REL]           — Relational Entity Layer operations
[TaskOps]       — Task polling and CRUD
[DEBUG]         — Development debug statements (often commented)
```

**Levels:**

- `console.error()` — failures, exceptions, API errors
- `console.warn()` — recoverable issues, fallbacks, deprecations
- `console.log()` — informational: operations, state changes, timing, success markers

**Examples:**

```javascript
console.error('[TaskOps] Poll error:', e.message);
console.warn('[TaskOps] Max poll count reached, stopping');
console.log('[API] Network error, attempting cache fallback...');
console.log(
  `[Synthesis] ✓ ${provider}/${model} succeeded (${Date.now() - start}ms)`
);
```

## Comments

**File Headers:**

- Module purpose (1–3 lines)
- Optional version/phase tags: `// Phase 5.6: Poll executing agent tasks`
- Architecture references: `// Alignment to BRAIN_ARCHITECTURE_ANCHOR.md: yes`
- Author/copyright not present

**JSDoc:**
Used on public functions and APIs:

```javascript
/**
 * Get all upstream dependencies of an entity.
 * Returns entities that this entity depends_on.
 *
 * @param {object} db - mysql2 pool or connection
 * @param {string} uri - Entity URI
 * @returns {Promise<object[]>} - Array of dependency entities
 */
export async function getDependencies(db, uri) {}
```

**Inline Comments:**

- Explain non-obvious logic
- Algorithm steps (e.g., in `retrieval.js`)
- Phase markers: `// Phase 7.1: Recursive Directory Retrieval`
- Temporary todos: `// TODO: Add test for emoji, special chars`

## Function Design

**Size:** Generally kept small; complex modules (e.g., `entityGraph.js` 688 lines, `genericWorkflowRunner.js` 1580 lines) contain many related functions, not monolithic.

**Parameters:**

- Required parameters first, optional with defaults: `function fn(db, uri, scope = null, memType = null, meta = null)`
- Options object pattern for many optional params: `useTaskOps(deps)`, where `deps` is `{ tasks, setTasks, ... }`
- Destructuring in signature for clarity

**Return Values:**

- Promises for async: `export async function ...` returning `Promise<...>`
- Direct data return from success: `return { uri, type, status: 'pending', ... }`
- Error-throwing for invalid input or unrecoverable failure
- Void/undefined for fire-and-forget or state-update-only functions

**Consistency:**

- DB functions always accept `db` (mysql2 pool/connection) as first arg
- URI functions use `projectId`, `taskId`, `filePath` consistently
- API functions match backend resource/action pattern: `/api/data?resource=X&action=Y`

## React Component Patterns

**Structure:**

- Functional components exclusively (no class components)
- Default export: `export default function Component() {}` or `const Comp = () => {}; export default Comp;`
- Inline `style` objects using design tokens from `utils/constants.js` (`C` for colors, `S` for style functions)
- Presentational components (stateless UI) mixed with logical components (hooks)

**Styling:**

```javascript
import { C, S } from '../utils/constants.js';

const btnStyle = {
  ...S.btn('primary'),
  background: active ? area.color : C.surface,
};
```

Style factories: `S.btn(variant)`, `S.card(highlighted, color)`, `S.input()`, `S.tab(active)`, `S.badge(color)`, `S.label(color)`

**Hooks Integration:**
Custom hooks in `src/hooks/` used throughout:

- `useTaskOps` — task CRUD and polling
- `useSessionOps` — session logging
- `useProjectBootstrap` / `useProjectLifecycle` — project management
- `useUndoRedo` — undo/redo stack
- `useBreakpoint` — responsive detection
- `useAI` — AI/Cline integration
- `useDataSync` — real-time sync

Components consume hooks or receive deps via props for testability.

**Component Composition:**

- Small reusable primitives in `src/components/UI/` (e.g., `AreaPill`, `TagPill`, `Dots`, `HealthBar`, `BadgeStatus`, `Modal`, `Toast`)
- Larger domain components in `src/components/` (e.g., `WorkflowBuilder`, `ProjectHub`, `FileSystem`)
- Viewer components in `src/components/viewers/` (e.g., `VideoPlayer`, `ImageViewer`, `AudioPlayer`)

## Data Layer Conventions

**REL (Relational Entity Layer):**

- All entities identified by `brain://` URI (handled by `uri.js`)
- Core operations: `createNode`, `realizeNode`, `linkNodes`, `getDependencies`, `getDependents`, `propagateTags`, `getLineage`, `pruneOrphans`, `queryGraph`
- Entity `status`: pending → active → complete/failed/orphaned
- Entity `scope`: global, project, user, session
- Memory types: policy, preference, fact, episodic, trace
- Relation types: depends_on, generated_by, part_of, succeeded_by, version_of, input_to, output_from, blocks, relates_to, awaits_reply_by, responds_to

**SQL:**

- Raw mysql2 queries with prepared statement placeholders `?`
- snake_case for table and column names (see `entityGraph.js` SQL)
- INSERT/UPDATE/SELECT patterns consistently wrapped in db.execute

**Cache & Offline:**

- `cache` module provides localStorage abstraction
- Collections stored per resource: `projects`, `staging`, `ideas`, `areas`, `goals`, `templates`, `tags`, `entityTags`
- Write queue for offline mutations
- Conflict tracking (`conflictLog`)
- Network detection via `sync.isOnline()` with hybrid `navigator.onLine` + API ping

**URI Scheme:**
Standardized patterns:

- `brain://project/{id}` or `brain://project/{id}/file/{path}` or `/task/{taskId}`
- `brain://goal/{id}`
- `brain://staging/{id}`
- `brain://idea/{id}`
- `brain://agent/{agentId}`
- `brain://workflow/{id}` or `/step/{stepNum}`
- `brain://user/{userId}/settings`
- `brain://context/{type}/{id}`

Generated via helper functions: `projectURI()`, `fileURI()`, `taskURI()`, `goalURI()`, etc.

## Module Structure

**Directory Layout:**

```
src/
├── api.js                    # API client with offline support
├── cache.js                  # localStorage + write queue
├── sync.js                   # network monitoring + sync engine
├── entityGraph.js            # REL (8 core functions)
├── uri.js                    # URI parsing/generation utilities
├── memory.js                 # Memory self-iteration module
├── retrieval.js              # Recursive directory retrieval (Open Viking)
├── smartDump.js              # Utility for dumping data
├── workflows.js              # Workflow engine (start, execute, complete)
├── agents.js                 # Agent registry and selection
├── agentFunctions.js         # Function calling definitions + handlers
├── genericWorkflowRunner.js  # DAG execution engine
├── synthesisWorker.js        # LLM synthesis pipeline
├── TheBrain.jsx              # Main application component
├── App.jsx                   # Auth gate + bootstrap
├── main.jsx                  # React entry point
├── setupTests.js             # Jest global setup
├── components/
│   ├── UI/                   # Shared primitives (SmallComponents.jsx)
│   ├── viewers/              # Media/file viewers
│   ├── Modals/               # Modal dialogs
│   ├── panels/               # Panel components
│   └── [various domain]      # Domain components
├── hooks/                    # Custom React hooks (barrel index.js)
│   ├── useTaskOps.js
│   ├── useSessionOps.js
│   ├── useProjectBootstrap.js
│   ├── useProjectLifecycle.js
│   └── [others]
├── contexts/                 # React contexts (UserContext.jsx)
├── config/                   # Configuration (trustLadder.js)
├── utils/                    # Pure utilities (constants.js, projectFactory.js, uri.test.js)
├── integration/              # Integration tests (api.test.js, critical-path.test.js)
└── migrations/               # Database migrations
```

**Barrel Files:**

- `src/hooks/index.js` — exports all hooks as named exports
- `src/utils/index.js` — minimal barrel (placeholder)
- `src/components/UI/index.js` — likely exports primitives

**Key Principles:**

- Separation: API (`api.js`) from cache (`cache.js`) from sync (`sync.js`)
- Pure functions in utils (e.g., `uri.js`, `constants.js`)
- Side effects isolated (e.g., `cache.init()`, `sync.startMonitoring()`)
- Hooks separate domain logic from presentation

---

_Conventions documented: 2026-04-21_
