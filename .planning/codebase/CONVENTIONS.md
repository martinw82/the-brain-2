# Coding Conventions

**Analysis Date:** 2026-04-06

## Naming Patterns

**Files:**

- PascalCase for components: `TheBrain.jsx`, `SyncReviewModal.jsx`
- camelCase for utilities: `projectFactory.js`, `sanitize.js`, `fileHandlers.js`
- kebab-case for config files: `vite.config.js`, `jest.config.cjs`
- Test files: `*.test.js` or `*.test.jsx` suffix, co-located with source

**Functions:**

- camelCase: `makeManifest()`, `calcHealth()`, `sanitizeHtml()`
- Action functions prefixed with verb: `extractMemories()`, `startWorkflow()`, `onTaskComplete()`
- Hooks: `useUndoRedo`, `useProjectLifecycle`, `useFileCrud`

**Variables:**

- camelCase: `initialProjects`, `userSettings`, `currentMode`
- Constants (uppercase): `BUIDL_VERSION`, `BREAKPOINTS`, `STATUS_MAP`
- Type-like constants (PascalCase): `MEMORY_CATEGORIES`, `REVIEW_STATUSES`

**Types:**

- No TypeScript - uses JSDoc for type hints if needed
- PropTypes not enforced - React 18 with functional components

## Code Style

**Formatting:**

- Tool: Prettier 3.8.1
- Config: `.prettierrc` (not found, defaults used)
- Commands:
  - `npm run format` - writes formatted files
  - `npm run format:check` - validates without writing

**Linting:**

- Tool: ESLint 10.0.3 with flat config (`eslint.config.js`)
- Plugins: react, react-hooks, jsx-a11y
- ECMAScript: 2022, module type
- Key rules:
  - React 17+ - `react/react-in-jsx-scope` disabled
  - Enforces recommended rules from all plugins
- Commands:
  - `npm run lint` - check src/
  - `npm run lint:fix` - auto-fix

**Indentation:**

- 2 spaces standard (in source files)
- No explicit config found - Prettier default (2 spaces)

## Import Organization

**Order:**

1. React/built-in imports: `import { useState } from 'react'`
2. Package imports: `import DOMPurify from 'dompurify'`
3. Relative imports: `import { C, S } from './utils/constants.js'`
4. Component imports: `import SyncReviewModal from './components/SyncReviewModal.jsx'`

**Path Aliases:**

- `@/*` maps to `src/*` (configured in jest.config.cjs)
- No vite alias configured for source imports

## Error Handling

**Patterns:**

- API errors thrown as exceptions: `await expect(...).rejects.toThrow('Unauthorized')`
- Network failures handled with cache fallback (see `src/integration/api.test.js`)
- Offline writes queued in localStorage

**Logging:**

- Console.log/debug for development
- No structured logging library detected
- Error boundaries not evident in codebase

## Comments

**When to Comment:**

- Section dividers: `// ── CONSTANTS ────────────────────────────────`
- Module headers: `/** * Memory Module Tests */`
- Inline JSDoc: `/** * Verify design tokens and constants */`
- Phase markers: `// Phase 4.1: Added minHeight:44 for mobile touch targets`

**JSDoc/TSDoc:**

- Used in test files for module description
- Not used in source files
- No TypeScript - plain JavaScript/JSX

## Function Design

**Size:**

- Large monolithic files (e.g., `TheBrain.jsx` - 4038 lines)
- Extracted hooks to separate files
- Utility functions in `src/utils/` - relatively small (40-200 lines)

**Parameters:**

- Named parameters via destructuring: `makeManifest({ id, name, phase })`
- Optional parameters with defaults: `initialProjects = []`

**Return Values:**

- Objects for complex returns: `{ success: true, id: 123 }`
- Async/await for API calls

## Module Design

**Exports:**

- Named exports: `export const C = {...}`, `export function makeManifest(...)`
- Default exports for components: `export default function TheBrain({...})`

**Barrel Files:**

- `src/utils/index.js` - exports all utilities
- `src/hooks/index.js` - exports all hooks
- `src/api.js` - central API client

## Git Workflow

**Pre-commit Hook:**

- File: `.husky/pre-commit`
- Runs: `npm run format:check` - validates Prettier formatting
  -husky 9.1.7 configured via `"prepare": "husky"` in package.json

**Commit Message Convention:**

- Sprint-based: `SPRINT_1_5_WORKER_COMPLETION.md` in `sprints/` directory
- No conventional commit enforcement detected

---

_Convention analysis: 2026-04-06_
