# Testing Patterns

**Analysis Date:** 2026-04-21

## Test Framework

**Runner:** Jest 30.3.0

- Config: `jest.config.cjs`
- Environment: `jsdom` (browser-like DOM for React component tests)
- Setup file: `<rootDir>/src/setupTests.js` (executed before all test files)

**Transformation:**

- `babel-jest` using `babel.config.cjs` with `@babel/preset-env` (targets current Node) and `@babel/preset-react`
- Transforms both `.js` and `.jsx` files

**Assertion & Testing Libraries:**

- `@testing-library/jest-dom` 6.9.1 — DOM-specific matchers (`.toBeInTheDocument()`, `.toHaveStyle()`)
- `@testing-library/react` 16.3.2 — React component testing utilities (render, fireEvent, screen)

**Run Commands (package.json scripts:9–21):**

```bash
npm test                    # Run Jest (ignores integration/ via --testPathIgnorePatterns)
npm run test:watch          # Jest watch mode (--watch)
npm run test:all            # Custom orchestrator: node scripts/run-tests.js
npm run test:coverage       # Jest --coverage (HTML report in coverage/)
npm run test:critical       # E2E DB validation: node scripts/test-critical.js
npm run cypress:open        # Open Cypress UI (E2E)
npm run cypress:run         # Headless Cypress
```

## Test File Organization

**Location:** Co-located with source (`src/`)

- Utils: `src/utils/constants.test.js` alongside `constants.js`
- Hooks: `src/hooks/useTaskOps.test.js` alongside `useTaskOps.js`
- Services: `src/agents.test.js`, `src/workflows.test.js`, `src/memory.test.js`
- Components: `src/components/UI/SmallComponents.test.jsx` alongside `SmallComponents.jsx`
- Integration tests: separate directory `src/integration/`

**Naming:**

- `*.test.js` for JavaScript modules
- `*.test.jsx` for React components
- Pattern: `{sourceFile}.test.{js,jsx}`

**No `__tests__/` directories** — pattern recognized but not used.

## Test Suite Inventory

**Unit Tests (19 files found):**

| File                                | Scope                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/index.test.js`                 | Test suite index — validates all test modules load; documents coverage                            |
| `src/utils/constants.test.js`       | Design tokens, breakpoints, statuses                                                              |
| `src/utils/projectFactory.test.js`  | Project creation (makeManifest, calcHealth, makeDefaultFiles, makeProject)                        |
| `src/utils/uri.test.js`             | URI parsing, generation, validation, navigation conversion                                        |
| `src/utils/modeHelper.test.js`      | Mode helper utilities                                                                             |
| `src/workflows.test.js`             | Workflow engine (startWorkflow, executeStep, onTaskComplete, getProgress)                         |
| `src/summaries.test.js`             | Summary generation                                                                                |
| `src/retrieval.test.js`             | Retrieval operations                                                                              |
| `src/memory.test.js`                | Memory module (list, create, extract, insights, context)                                          |
| `src/entityGraph.test.js`           | REL operations (createNode, realizeNode, linkNodes, queryGraph, etc.) with mock DB                |
| `src/agentFunctions.test.js`        | Agent function definitions and execution (FUNCTION_DEFINITIONS, invokeFunction)                   |
| `src/agents.test.js`                | Agent registry (getAgents, findByCapability, getAgent, selectAgent, cloneAgent, buildAgentPrompt) |
| `src/genericWorkflowRunner.test.js` | DAG execution engine (loadWorkflowEdges, evaluateCondition)                                       |
| `src/hooks/useTaskOps.test.js`      | Task operations hook (load, create, complete, delete)                                             |
| `src/hooks/useSessionOps.test.js`   | Session logging hook                                                                              |
| `src/hooks/useUndoRedo.test.js`     | Undo/redo state hook                                                                              |
| `src/hooks/useBreakpoint.test.js`   | Responsive breakpoint detection                                                                   |

**Integration Tests (2 files in `src/integration/`):**

- `src/integration/api.test.js` — API client wrapper (auth, projects, tasks; fetch mocks; token handling)
- `src/integration/critical-path.test.js` — Documents critical E2E scenarios; actual tests in `scripts/test-critical.js`

**Estimated Coverage:** 130+ individual tests (per `src/index.test.js:98–102` summary).

## Test Structure

**Classic Jest Pattern:**

```javascript
/**
 * Module Description
 */

import { fn } from '../module.js';

// Optional: jest.mock('./dependency')

describe('Module', () => {
  // Grouped under a logical subgroup
  describe('featureSubgroup', () => {
    it('should do X when Y', () => {
      const result = fn(input);
      expect(result).toEqual(expected);
    });

    it('should throw on invalid input', () => {
      expect(() => fn(badInput)).toThrow('Invalid');
    });
  });
});
```

**Setup/Teardown:**

- Global `beforeEach`/`afterEach` in `src/setupTests.js`:

```javascript
afterEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});
```

- Individual tests use `beforeEach` to reset mocks:

```javascript
beforeEach(() => {
  fetch.mockClear();
  clearAgentCache();
});
```

**Async Tests:** Always `async/await`; no callback style.

## Mocking

**Jest Mock Types:**

1. **Module Mock (static):**

```javascript
jest.mock('../api.js', () => ({
  agents: { getStats: jest.fn(), getAllStats: jest.fn() },
  tasks: { getAgentHistory: jest.fn() },
}));
```

2. **Global API Mocks:**

```javascript
global.fetch = jest.fn();
fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
```

3. **In-Memory DB Mock (entityGraph.test.js):**
   `createMockDb()` returns object with `execute: jest.fn()` that parses SQL string and simulates MySQL with `Map` and arrays:

```javascript
const db = {
  execute: jest.fn(async (sql, params = []) => {
    const sqlNorm = sql.replace(/\s+/g, ' ').trim();
    if (sqlNorm.startsWith('INSERT INTO rel_entities')) { ... }
    // ... more SQL pattern matching
  }),
};
```

4. **Spies:** Rarely used; mostly `jest.fn()` replacements

**Mock Cleanup:**

- `jest.clearAllMocks()` after each test
- `fetch.mockClear()` per suite
- `localStorage.clear()` after each (from setupTests)

## Assertions

**Common Matchers:**

- Strict equality: `expect(val).toBe(expected)`
- Deep equality: `toEqual()`, `toStrictEqual()`
- Truthiness: `toBeTruthy()`, `toBeFalsy()`
- Null/Undefined: `toBeNull()`, `toBeUndefined()`, `toBeDefined()`
- Arrays: `toHaveLength(n)`, `toContain(item)`, `toEqual(expect.arrayContaining([...]))`
- Objects: `toHaveProperty(key, value)`, `toEqual(expect.objectContaining({}))`
- Throws: `expect(fn).toThrow('msg')`; async: `await expect(promise).rejects.toThrow('msg')`
- Calls: `toHaveBeenCalled()`, `toHaveBeenCalledWith(...)`, `toHaveBeenCalledTimes(n)`

**DOM Matchers (jest-dom):**

- `toBeInTheDocument()`
- `toHaveStyle({ ... })`
- `toHaveAttribute(name, value?)`
- `toHaveTextContent()`
- `toBeVisible()` (via jest-dom)

## Fixtures and Factories

**Inline Test Data:**
Arrays and objects declared inside `it` or `beforeEach` blocks.

**Factory Functions Imported from Source:**
`src/utils/projectFactory.test.js` imports real factory functions to test them:

```javascript
import {
  makeManifest,
  calcHealth,
  makeDefaultFiles,
  makeProject,
} from '../../utils/projectFactory.js';
```

This tests actual implementation, not mocks.

**Custom Mock Helpers:**
`createMockDb()` defined ad-hoc in `entityGraph.test.js` (788 lines) — comprehensive mock simulating mysql2.

## Coverage

**Configuration (jest.config.cjs:17–32):**

```javascript
collectCoverageFrom: [
  'src/**/*.js',
  'src/**/*.jsx',
  '!src/main.jsx',          // entry — low logic
  '!src/**/index.js',       // barrels
  '!src/**/*.test.js',
  '!src/**/*.test.jsx',
],
coverageThreshold: {
  global: {
    branches: 50,
    functions: 50,
    lines: 50,
    statements: 50,
  },
},
```

**Enforced at 50%** — CI likely fails below threshold.

**Exclusions:**

- Entry point `main.jsx` — no logic
- Barrel `index.js` files — just re-exports
- Test files themselves

**Generate Report:**

```bash
npm run test:coverage
# Open coverage/index.html in browser
```

## Testing Patterns by Layer

**Unit Tests (Pure Functions):**

- No mocks needed (e.g., `uri.js`, `constants.js`)
- Test edge cases, validation, pure transformations
- Example: `uri.test.js` tests `parseURI`, `generateURI`, `isValidURI`, `contentHash`

**Unit Tests (With Mocks):**

- Mock external dependencies (API, DB) via `jest.mock()` or manual injection
- Example: `projectFactory.test.js` tests pure factory (no mocks); `agents.test.js` mocks `api.js` and `fetch`

**Hook Tests:**

- Render hook via `@testing-library/react` `renderHook` or manual simulation
- `useTaskOps.test.js` provides mock `deps` object and asserts state updates
- `beforeEach` clears caches (`clearAgentCache()`)

**Component Tests:**

- `render(<Component />)` with `@testing-library/react`
- `screen.getByText()`, `fireEvent.click()`, assertions with jest-dom
- No need for `@testing-library/user-event` (not present)
- Example: `SmallComponents.test.jsx` thoroughly tests AreaPill, TagPill, Dots, HealthBar, BadgeStatus, Modal, Toast

**Integration Tests:**

- `src/integration/api.test.js` tests API client with `global.fetch = jest.fn()` and `localStorage`
- Tests token storage, request headers, error propagation, offline fallback logic
- Excluded from `npm test` by Jest config: `testPathIgnorePatterns: ['integration']`
- Run via `npm run test:all` (orchestrated by `scripts/run-tests.js`)

**Critical Path Tests (DB Round-Trip):**

- Documented in `src/integration/critical-path.test.js` but stubbed with descriptions only
- Actual test code in `scripts/test-critical.js`
- Tests real database:
  - File save/load round-trip and soft-delete restore
  - Comment persistence and threading
  - Session logging with duration aggregation
  - Data integrity (orphaned records, schema migrations)
- Run: `npm run test:critical`

**Mock DB Pattern (entityGraph.test.js):**

- Single `createMockDb()` factory produces mock with `execute` jest.fn
- SQL string parsed via normalization (`sql.replace(/\s+/g, ' ').trim()`) and `startsWith`/`includes` checks
- In-memory `Map` stores entities; array stores links
- Simulates INSERT, SELECT, UPDATE for all REL functions
- Enables testing complex graph operations without MySQL

## E2E Tests

**Cypress** present (`cypress@^15.12.0`) but no `cypress.config.js` or `cypress/` directory found in scan.

- Scripts available: `npm run cypress:open`, `npm run cypress:run`
- E2E suite may be present but not in scanned paths or minimal

## Test Configuration

**Jest Config (`jest.config.cjs`):**

```javascript
testEnvironment: 'jsdom',
setupFilesAfterEnv: ['<rootDir>/src/setupTests.js'],
moduleNameMapper: {
  '\\.(css|less|scss|sass)$': 'identity-obj-proxy',  // CSS modules mocked
  '^@/(.*)$': '<rootDir>/src/$1',                     // path alias
},
transform: { '^.+\\.(js|jsx)$': 'babel-jest' },
testMatch: [ ... ]  // see above
coverageThreshold: { global: { branches: 50, functions: 50, lines: 50, statements: 50 } },
verbose: true,
testTimeout: 10000,
maxWorkers: '50%',
```

**Important Notes:**

- `identity-obj-proxy` mocks CSS imports in Jest
- 10-second timeout allows for slow async (network mocks with delays)
- Workers limited to 50% to avoid CI resource contention

**Global Test Setup (`src/setupTests.js`):**

- Imports `@testing-library/jest-dom`
- Mocks `localStorage` (all methods jest.fn)
- Mocks `matchMedia` (returns `{ matches: false, ... }` with event listener stubs)
- Sets `global.fetch = jest.fn()` if not already defined
- `afterEach` clears all mocks + localStorage

## Dependency Mocking Strategy

**API Layer (`api.js`):**

- Tests mock `global.fetch` directly
- No module mock needed — `api.js` calls `fetch` globally
- Use `fetch.mockResolvedValueOnce(...)` or `mockRejectedValueOnce(...)`

**Internal Modules (e.g., `agents.js`, `workflows.js`):**

- `jest.mock('./module.js')` replaces entire module with jest.fn() stubs
- Useful for isolating unit under test from complex dependencies

**Database (`entityGraph.js`):**

- Injects mock `db` object directly (functions accept `db` param)
- No global/static DB singleton — testable by design

**Cache & Sync:**

- Tests provide mock dependencies via `deps` objects to hooks
- `cache` module is an object — methods can be jest.spyOn()'d if needed

## Best Practices Observed

**Arrange-Act-Assert:** Clear test structure with setup, action, expectation blocks.

**Single Responsibility:** Each test verifies one behavior.

**Descriptive Names:** `it('should load all system agents')`, `it('should throw on invalid input')`.

**Avoid Test Pollution:**

- `beforeEach` resets mocks and global state
- `localStorage.clear()` after each
- `jest.clearAllMocks()` after each

**Realistic Test Data:**

- Factory functions from actual code used (`makeProject`, `makeManifest`)
- Agent YAML fixtures close to real format

**Test Both Success and Failure:**
Every module tests error paths: invalid input validation, API errors, network failures.

**Integration Tests on Demand:**
Critical path tests not in regular CI (likely manual or scheduled) to avoid DB dependency in fast PR checks.

---

_Testing patterns documented: 2026-04-21_
