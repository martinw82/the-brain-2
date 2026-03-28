# Testing Patterns

**Project:** the-brain v2.0.0
**Last Updated:** 2026-03-28

---

## Test Framework Stack

| Layer         | Tool                                                 |
| ------------- | ---------------------------------------------------- |
| Unit tests    | Jest 30.x                                            |
| React testing | @testing-library/react 16.x                          |
| DOM matchers  | @testing-library/jest-dom 6.x                        |
| E2E           | Cypress 15.x                                         |
| Transforms    | babel-jest + @babel/preset-env + @babel/preset-react |
| CSS mocking   | identity-obj-proxy                                   |

---

## Jest Configuration

File: `jest.config.cjs`

| Setting                | Value                                                            |
| ---------------------- | ---------------------------------------------------------------- |
| `testEnvironment`      | `jsdom`                                                          |
| `setupFilesAfterSetup` | `src/setupTests.js`                                              |
| `transform`            | `babel-jest` for `.js`/`.jsx`                                    |
| `testMatch`            | `**/*.test.js`, `**/*.test.jsx`, `**/*.spec.js`, `**/*.spec.jsx` |
| `maxWorkers`           | `50%`                                                            |
| `testTimeout`          | `10000`ms                                                        |
| `verbose`              | `true`                                                           |

**Module name mapping:**

- CSS/SCSS files → `identity-obj-proxy`
- `@/` → `<rootDir>/src/`

**Coverage thresholds:** 50% global (branches, functions, lines, statements).

**Test commands:**

- `npm test` — runs unit tests, ignores `integration/` directory
- `npm run test:watch` — watch mode
- `npm run test:all` — full suite via `scripts/run-tests.js`
- `npm run test:coverage` — with coverage report
- `npm run test:critical` — database integration tests via `scripts/test-critical.js`

---

## Global Setup (`setupTests.js`)

Mocks applied globally before every test:

```javascript
import '@testing-library/jest-dom';

// localStorage mock
const localStorageMock = {
  getItem: jest.fn(), setItem: jest.fn(),
  removeItem: jest.fn(), clear: jest.fn(),
};

// matchMedia mock (for responsive hooks)
window.matchMedia = jest.fn().mockImplementation(...);

// fetch mock fallback
global.fetch = global.fetch || jest.fn();

// Auto-cleanup after each test
afterEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});
```

---

## Test File Locations

Tests are co-located with source files:

```
src/
  workflows.test.js          # Unit tests for src/workflows.js
  memory.test.js             # Unit tests for src/memory.js
  agents.test.js             # Unit tests for src/agents.js
  agentFunctions.test.js     # Unit tests for src/agentFunctions.js
  retrieval.test.js          # Unit tests for src/retrieval.js
  summaries.test.js          # Unit tests for src/summaries.js
  entityGraph.test.js        # Unit tests for src/entityGraph.js
  hooks/
    useTaskOps.test.js       # Hook tests
    useSessionOps.test.js
    useBreakpoint.test.js
    useUndoRedo.test.js
  utils/
    uri.test.js              # Utility tests
    modeHelper.test.js
    projectFactory.test.js
    constants.test.js
  components/
    UI/
      SmallComponents.test.jsx  # Component tests
  integration/
    api.test.js              # API client integration tests
    critical-path.test.js    # DB integration test specs
  index.test.js              # Test suite loader verification
```

---

## Testing Patterns by Category

### 1. Module Unit Tests (Services)

Pattern: mock dependencies at module level, test exported functions.

```javascript
// Mock API module
jest.mock('../api.js', () => ({
  workflowInstances: {
    start: jest.fn(),
    get: jest.fn(),
    completeStep: jest.fn(),
  },
  tasks: {
    create: jest.fn(),
    get: jest.fn(),
  },
}));

// Also mock fetch for direct API calls
global.fetch = jest.fn();

describe('Workflow Engine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should create instance and execute first step', async () => {
    workflowInstances.start.mockResolvedValueOnce({
      success: true,
      instance: mockInstance,
    });

    const result = await startWorkflow('template-1', 'proj-1');
    expect(result.success).toBe(true);
  });
});
```

**Key conventions:**

- `jest.mock()` at module level for dependencies
- `global.fetch = jest.fn()` for modules using fetch directly
- `mockResolvedValueOnce()` for single-use async mocks
- `beforeEach(() => jest.clearAllMocks())` for clean state
- `expect.objectContaining()` for partial argument matching
- Test both success and error paths

### 2. React Hook Tests

Pattern: `renderHook` + `act` from `@testing-library/react`.

```javascript
import { renderHook, act, waitFor } from '@testing-library/react';

describe('useTaskOps', () => {
  const mockDeps = {
    tasks: [],
    setTasks: jest.fn(),
    setTasksLoading: jest.fn(),
    showToast: jest.fn(),
    // ... all deps the hook expects
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should load tasks and update state', async () => {
    tasksApi.myTasks.mockResolvedValueOnce({ tasks: mockTasks });

    const { result } = renderHook(() => useTaskOps(mockDeps));

    await act(async () => {
      await result.current.loadTasks();
    });

    expect(mockDeps.setTasks).toHaveBeenCalledWith(mockTasks);
  });
});
```

**Key conventions:**

- Deps object passed to hook mirrors production wiring
- `act()` wraps state-changing calls
- `jest.useFakeTimers()` for polling/interval tests
- `jest.advanceTimersByTime()` to simulate time passage
- `jest.useRealTimers()` in cleanup

### 3. React Component Tests

Pattern: `render` + `screen` + `fireEvent` from `@testing-library/react`.

```javascript
import { render, screen, fireEvent } from '@testing-library/react';

describe('AreaPill', () => {
  it('should render area name and icon', () => {
    render(<AreaPill area={mockArea} />);
    expect(screen.getByText('Business')).toBeInTheDocument();
  });

  it('should call onClick when clicked', () => {
    const onClick = jest.fn();
    render(<AreaPill area={mockArea} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });
});
```

**Key conventions:**

- `screen.getByText`, `screen.getByRole`, `screen.queryByText` for queries
- `toBeInTheDocument()` matcher from jest-dom
- `fireEvent.click()` for user interactions
- `jest.fn()` for callback props
- `container.querySelectorAll()` for style/DOM structure assertions
- `jest.useFakeTimers()` for animation/timeout tests (Toast)

### 4. Utility Tests

Pattern: Pure function testing, no mocking needed.

```javascript
describe('parseURI', () => {
  it('should parse project URI', () => {
    const result = parseURI('brain://project/my-app');
    expect(result).toEqual({
      type: 'project',
      projectId: 'my-app',
      path: null,
      id: null,
    });
  });

  it('should return null for invalid URIs', () => {
    expect(parseURI('not-a-uri')).toBeNull();
    expect(parseURI('')).toBeNull();
  });
});
```

**Key conventions:**

- No mocks — test pure input/output
- `toEqual()` for deep object comparison
- `toBe()` for primitives and reference equality
- Edge cases: empty strings, null, invalid input
- Boundary testing (e.g., breakpoint boundary at 768px/1024px)

### 5. Database Mock Pattern (entityGraph)

Pattern: In-memory mock simulating mysql2 `execute()` responses.

```javascript
function createMockDb() {
  const entities = new Map();
  const links = [];

  return {
    execute: jest.fn(async (sql, params = []) => {
      if (sql.startsWith('INSERT INTO rel_entities')) {
        entities.set(params[0], { uri: params[0], ... });
        return [{ affectedRows: 1 }];
      }
      // ... pattern-match on SQL string
      return [[]];
    }),
    _entities: entities,  // Expose for test assertions
    _links: links,
  };
}
```

**Key conventions:**

- In-memory Maps/arrays simulate DB state
- SQL string parsing to route to correct mock behavior
- Exposed internals (`_entities`, `_links`) for test assertions
- Fixture setup function (`setupFixtureGraph`) creates reusable test data
- Tests verify both API behavior and internal state mutations

### 6. Integration Tests

Pattern: Full API client testing with mocked fetch.

```javascript
describe('API Client', () => {
  beforeEach(() => {
    fetch.mockClear();
    localStorage.clear();
  });

  it('should include auth token in requests', async () => {
    localStorage.setItem('brain_token', 'test-token');
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ projects: [] }),
    });

    await projects.list();

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
        }),
      })
    );
  });
});
```

**Key conventions:**

- Full request/response cycle testing
- Auth token injection verification
- Error status code handling (401, 409, network errors)
- Offline fallback and write queue testing
- localStorage interaction verification

---

## Mock Patterns Summary

| What to mock      | How                                                |
| ----------------- | -------------------------------------------------- |
| API modules       | `jest.mock('../api.js', () => ({...}))`            |
| fetch             | `global.fetch = jest.fn()`                         |
| localStorage      | Global mock in `setupTests.js`                     |
| matchMedia        | Global mock in `setupTests.js`                     |
| window.innerWidth | `Object.defineProperty(window, 'innerWidth', ...)` |
| Timers            | `jest.useFakeTimers()` + `advanceTimersByTime()`   |
| React state deps  | Deps object with `jest.fn()` setters               |
| Database          | In-memory mock with SQL string routing             |

---

## Test Naming Conventions

- Top-level `describe`: Module name (e.g., `'Workflow Engine'`, `'URI Utilities'`)
- Nested `describe`: Function or feature group (e.g., `'startWorkflow'`, `'parseURI'`)
- `it` blocks: Start with `'should ...'` describing expected behavior
- Descriptive, behavior-focused: `'should handle start failure'`, `'should return null for invalid URIs'`

---

## Coverage

**Global threshold:** 50% (branches, functions, lines, statements)

**Coverage exclusions:**

- `src/main.jsx` (entry point)
- `src/**/index.js` (barrel files)
- `src/**/*.test.js`, `src/**/*.test.jsx` (test files)

**Coverage collection:** `jest --coverage` via `npm run test:coverage`

---

## Cypress E2E

- Commands: `npm run cypress:open` (interactive), `npm run cypress:run` (headless)
- Config: Not in repo root (likely `cypress.config.js` or inline)
- Used for full user flow testing beyond unit/integration scope

---

## Critical Path Tests

File: `scripts/test-critical.js` (run via `npm run test:critical`)

Tests against real database — not Jest-based. Covers:

- File save/load round-trip integrity
- Comment persistence
- Session logging with duration accuracy
- Data integrity checks (orphaned records, critical tables)

Separate from unit test suite. Integration test placeholders in `src/integration/critical-path.test.js` document the scenarios.
