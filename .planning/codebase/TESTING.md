# Testing Patterns

**Analysis Date:** 2026-04-06

## Test Framework

**Runner:**

- Jest 30.3.0
- Config: `jest.config.cjs`

**Assertion Library:**

- Jest built-in expect

**DOM Environment:**

- jest-environment-jsdom 30.3.0
- React Testing Library 16.3.2

**Run Commands:**

```bash
npm test                  # Run unit tests (excludes integration)
npm run test:watch        # Watch mode
npm run test:all          # All tests via scripts/run-tests.js
npm run test:coverage     # With coverage report
npm run test:critical     # Critical path tests via scripts/test-critical.js
npm run cypress:open      # Open Cypress UI
npm run cypress:run       # Run Cypress tests
```

## Test File Organization

**Location:**

- Co-located with source: `src/utils/constants.test.js` alongside `src/utils/constants.js`
- Integration tests: `src/integration/`

**Naming:**

- `*.test.js` or `*.test.jsx` suffix
- Pattern: `moduleName.test.js`

**Structure:**

```
src/
├── *.test.js              # Unit tests (co-located)
├── integration/
│   ├── api.test.js        # API client integration tests
│   └── critical-path.test.js
├── hooks/
│   └── *.test.js          # Hook tests
└── utils/
    └── *.test.js          # Utility tests
```

## Test Structure

**Suite Organization:**

```javascript
describe('Module Name', () => {
  describe('Subgroup', () => {
    it('should do something', () => {
      // test implementation
    });
  });
});
```

**Setup Pattern:**

```javascript
// In src/setupTests.js
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});
```

**Teardown:**

- Global afterEach in setupTests.js clears mocks and localStorage
- No manual teardown in individual tests

## Mocking

**Framework:** Jest mocks

**Patterns:**

```javascript
// Mock entire module
jest.mock('../api.js', () => ({
  workflowInstances: {
    start: jest.fn(),
    get: jest.fn(),
  },
}));

// Mock global APIs
global.fetch = jest.fn();
fetch.mockResolvedValueOnce({ json: async () => ({ data: [] }) });

// Mock localStorage (via setupTests.js)
```

**What to Mock:**

- External APIs: `fetch`, `localStorage`
- Internal modules: `api.js`, `agents.js`
- Browser APIs: `matchMedia`

**What NOT to Mock:**

- Unit under test
- Pure utility functions

## Fixtures and Factories

**Test Data:**

- Inline in tests (see `src/utils/projectFactory.test.js`)
- Factory functions: `makeProject()`, `makeManifest()`, `makeDefaultFiles()`
- No separate fixture files

**Location:**

- Inline with tests
- Factory functions imported from source

## Coverage

**Requirements:**

- Threshold: 50% for branches, functions, lines, statements
- Config in `jest.config.cjs`:

```javascript
coverageThreshold: {
  global: {
    branches: 50,
    functions: 50,
    lines: 50,
    statements: 50,
  },
}
```

**View Coverage:**

```bash
npm run test:coverage
```

**Collected From:**

```javascript
collectCoverageFrom: [
  'src/**/*.js',
  'src/**/*.jsx',
  '!src/main.jsx',
  '!src/**/index.js',
  '!src/**/*.test.js',
];
```

## Test Types

**Unit Tests:**

- Pure function tests: `src/utils/constants.test.js`
- Hook tests: `src/hooks/useUndoRedo.test.js`
- Factory tests: `src/utils/projectFactory.test.js`
- Mock dependencies, test in isolation

**Integration Tests:**

- Located in `src/integration/`
- Excluded from standard `npm test` (uses `--testPathIgnorePatterns=integration`)
- Run via `npm run test:all`

**E2E Tests:**

- Cypress 15.12.0 configured
- No test files found in `cypress/` directory
- Available but not actively used

## Common Patterns

**Async Testing:**

```javascript
it('should fetch data', async () => {
  fetch.mockResolvedValueOnce({
    json: async () => ({ memories: [] }),
  });
  const result = await listMemories();
  expect(result.memories).toHaveLength(0);
});
```

**Error Testing:**

```javascript
it('should throw on error', async () => {
  fetch.mockResolvedValueOnce({
    ok: false,
    status: 401,
    json: async () => ({ error: 'Unauthorized' }),
  });
  await expect(projects.list()).rejects.toThrow('Unauthorized');
});
```

**Mock Cleanup:**

```javascript
beforeEach(() => {
  fetch.mockClear();
});
```

**Module Mocking:**

```javascript
jest.mock('../api.js', () => ({
  workflowInstances: { start: jest.fn() },
}));
```

---

_Testing analysis: 2026-04-06_
