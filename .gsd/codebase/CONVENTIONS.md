# Coding Conventions

**Project:** the-brain v2.0.0
**Last Updated:** 2026-03-28

---

## Language & Module System

- **Language:** JavaScript (ES2022), JSX for React components. No TypeScript.
- **Module system:** ESM (`"type": "module"` in package.json). All `import`/`export`.
- **Exception:** Jest and Babel configs use `.cjs` extension (CommonJS) since the project is ESM.

---

## Formatting (Prettier)

Enforced via `.prettierrc.json` + Husky pre-commit hook (`npm run format:check`).

| Rule            | Value  |
| --------------- | ------ |
| `singleQuote`   | `true` |
| `trailingComma` | `es5`  |
| `tabWidth`      | `2`    |
| `semi`          | `true` |

---

## Linting (ESLint)

Flat config format (`eslint.config.js`), targeting `**/*.{js,jsx}`.

**Plugins:**

- `eslint-plugin-react` (v18 settings)
- `eslint-plugin-react-hooks` (recommended rules)
- `eslint-plugin-jsx-a11y` (recommended rules)

**Notable rule overrides:**

- `react/react-in-jsx-scope: off` — React 17+ JSX transform, no import needed.

---

## File Organization

```
src/
  components/        # React components (PascalCase .jsx)
    UI/              # Shared primitives (SmallComponents.jsx)
    panels/          # Tab panels
    Modals/          # Modal dialogs
    viewers/         # Content viewers
  hooks/             # Custom hooks (camelCase, use* prefix)
  utils/             # Utility modules (camelCase .js)
  contexts/          # React contexts
  config/            # App configuration
  integration/       # Integration tests
  migrations/        # Data migration scripts
api/                 # Vercel serverless functions
  _lib/              # Shared backend modules
    handlers/        # Route handler modules
    db/              # Database utilities
    executors/       # Execution engines
    storage/         # Storage abstractions
packages/            # Monorepo packages (spine-worker)
scripts/             # Build/setup/test scripts
```

---

## Naming Conventions

### Files

| Type             | Convention         | Example             |
| ---------------- | ------------------ | ------------------- |
| React components | PascalCase `.jsx`  | `ErrorBoundary.jsx` |
| Custom hooks     | camelCase `.js`    | `useTaskOps.js`     |
| Utilities        | camelCase `.js`    | `projectFactory.js` |
| Test files       | `*.test.js`/`.jsx` | `workflows.test.js` |
| API functions    | camelCase `.js`    | `auth.js`           |
| API handlers     | camelCase `.js`    | `handlers/tasks.js` |
| Config files     | `.cjs` or `.js`    | `jest.config.cjs`   |

### Variables & Functions

- **Variables/constants:** `camelCase` for variables, `UPPER_SNAKE_CASE` for exported constants (e.g., `MEMORY_CATEGORIES`, `BREAKPOINTS`).
- **Functions:** `camelCase` (e.g., `listMemories`, `startWorkflow`).
- **Private helpers:** Prefixed with underscore `_` (e.g., `_extractResource`, `_getCachedData`, `_cacheResponse`).
- **React components:** `PascalCase` (e.g., `ErrorBoundary`, `AreaPill`, `HealthBar`).
- **Custom hooks:** `use` prefix, camelCase (e.g., `useTaskOps`, `useBreakpoint`, `useUndoRedo`).

---

## Import Conventions

- Relative imports with explicit `.js` extensions: `import { cache } from './cache.js'`
- Named exports preferred over default exports for utilities/services.
- Default exports used for hooks (`export default function useTaskOps`) and some components.
- API module exported as named namespace: `import { tasks, projects } from '../api.js'`

---

## API Layer Pattern (Frontend)

Centralized in `src/api.js` — single module wrapping all backend calls.

```javascript
// Pattern: namespace export with method groups
export const tasks = {
  list: () => req('GET', `/api/data?resource=tasks`),
  myTasks: () => req('GET', `/api/data?resource=tasks&my_tasks=true`),
  create: (data) => req('POST', `/api/data?resource=tasks`, data),
  complete: (id, summary) =>
    req('PUT', `/api/data?resource=tasks&id=${id}&action=complete`, {
      result_summary: summary,
    }),
};
```

- Central `req()` wrapper handles auth headers, offline fallback, caching, and error normalization.
- Token managed via `token.get()`/`token.set()`/`token.clear()` using localStorage.
- Offline-first: falls back to cached data on network failure, queues writes.

---

## API Layer Pattern (Backend — Vercel Functions)

Each file in `api/` is a Vercel serverless function. Shared logic in `api/_lib/handlers/`.

```javascript
// Pattern: action-based routing via query param
export default async function handler(req, res) {
  const action = req.query.action;
  // POST /api/auth?action=login
  if (req.method === 'POST' && action === 'login') { ... }
}
```

- **Auth:** JWT verification via `getAuth(req)` helper using `Authorization: Bearer <token>`.
- **DB:** Direct `mysql2/promise` connections per request (TiDB). Connection factory: `getDb()`.
- **Response helpers:** `ok(res, data, status)` and `err(res, msg, status)`.
- **CORS:** Per-request via `getCorsHeaders(req)`.

---

## Error Handling

### Frontend

- `try/catch` blocks in async functions with `console.error` logging.
- User-facing errors surfaced via `showToast()` callback pattern.
- Graceful degradation: cache fallback on network errors, silent catch for non-critical ops.
- `ErrorBoundary` class component wraps the app — catches render errors, shows reload button.

### Backend

- `try/catch` around DB operations, returns `{ error: message }` with appropriate HTTP status.
- Environment variable validation at module load: `if (!JWT_SECRET) throw new Error('FATAL: ...')`
- Input validation before DB operations (email/password checks, field presence).

---

## Hook Pattern

Hooks receive dependencies as a single `deps` object parameter (dependency injection), enabling testability:

```javascript
export default function useTaskOps(deps) {
  const { tasks, setTasks, setTasksLoading, showToast } = deps;
  // ...
}
```

- No `useContext` in hooks — state lifted to parent and passed via deps.
- Polling uses `useRef` for stable references + `useEffect` with cleanup.
- `useFakeTimers`/`jest.advanceTimersByTime` in tests for timer-dependent logic.

---

## Component Style

- **Inline styles** prevalent throughout the codebase (no Tailwind, no CSS modules, no styled-components).
- Design tokens centralized in `utils/constants.js` — `C` (colors), `S` (style functions), `BREAKPOINTS`.
- Style functions accept parameters: `S.card(highlighted, color)`, `S.btn(variant)`.
- Responsive via `useBreakpoint` hook (mobile/tablet/desktop).
- 44px minimum touch targets enforced for mobile.

---

## URI Scheme

Custom `brain://` URI scheme for internal resource addressing:

```
brain://project/{projectId}
brain://project/{projectId}/file/{path}
brain://task/{taskId}
brain://goal/{goalId}
```

Parsing/generation in `src/uri.js`. Used throughout for cross-resource linking.

---

## Git Conventions

- **Pre-commit hook:** Runs `npm run format:check` via Husky.
- **Module system:** ESM (`"type": "module"`).
- **Node version:** 24.x (specified in `engines`).

---

## Environment & Config

- **Env vars:** Loaded via `dotenv`. Required vars validated at startup.
- **Database:** TiDB (MySQL-compatible), strict mode, no DEFAULT on JSON/TEXT columns.
- **Build:** Vite for frontend, Vercel for serverless deployment.
- **Module aliasing:** `@/` maps to `<rootDir>/src/` in Jest config.
