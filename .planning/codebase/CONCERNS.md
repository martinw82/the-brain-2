# Codebase Concerns

**Analysis Date:** 2026-04-21

## Critical Issues

### Empty Catch Blocks Silently Swallow Errors

**Severity:** Critical

**Files affected:**

- `src/TheBrain.jsx` (line 3631)
- `src/components/WorkflowRunner.jsx` (lines 846, 854, 984, 1086)

**Issue:** Multiple empty `catch (e) {}` blocks discard errors without logging or user feedback. This makes debugging impossible and allows failures to go unnoticed.

**Evidence:**

```javascript
// TheBrain.jsx:3631 - silent file read failure
} catch (e) {}

// WorkflowRunner.jsx:846, 854 - silent JSON parse failures
try {
  steps = JSON.parse(template.steps);
} catch (e) {}
```

**Impact:** Production errors cannot be traced; user actions may fail silently; debugging becomes impossible.

**Fix approach:** Replace empty catches with proper error logging and user-facing error messages; use error boundary for component-level errors; standardize error handling pattern across codebase.

---

### Hardcoded localhost:3100 Fallback Endpoints

**Severity:** Critical

**Files affected:**

- `src/hooks/useTaskOps.js` (line 26)
- `src/components/panels/HubEditorPanel.jsx` (line 18)

**Issue:** Application contains hardcoded fallback to `http://localhost:3100` for REL/Task API calls. This indicates an incomplete integration — primary API routes through `/api/...` but code still depends on a separate local service that doesn't exist in production.

**Evidence:**

```javascript
// useTaskOps.js:26 - fallback when tasks API returns empty
const relRes = await fetch(
  'http://localhost:3100/api/data?resource=rel&type=Task'
);

// HubEditorPanel.jsx:18 - separate call for file metadata
const res = await fetch(
  `http://localhost:3100/api/data?resource=file_metadata&project_id=${hub.id}`
);
```

**Impact:** Features break in production; incomplete feature rollout; potential for inconsistent data between primary API and localhost fallback; developer confusion.

**Fix approach:** Remove localhost fallback entirely; consolidate all data operations through main API; if REL graph is needed, expose it via main backend; make endpoint configurable via env var for local dev.

---

### SQL Injection Risk via String-Interpolated LIMIT

**Severity:** High

**Files affected:**

- `src/temporalGovernance.js` (line 196)

**Issue:** While `limitVal` is bounded via `Math.max/min`, it's still interpolated directly into the SQL string rather than using a parameterized query. MySQL allows integer literals without quotes, but string interpolation is a code smell and potentially risky if validation changes.

**Evidence:**

```javascript
// temporalGovernance.js:195-198
const limitVal = Math.max(1, Math.min(100, filters.limit || 50));
query += ` ORDER BY re.created_at DESC LIMIT ${limitVal}`; // Not parameterized
const [rows] = await db.execute(query, params); // params doesn't include limitVal
```

**Impact:** Future modifications could introduce injection; inconsistent query building pattern; code review red flag.

**Fix approach:** Use parameterized queries consistently:

```javascript
query += ` ORDER BY re.created_at DESC LIMIT ?`;
params.push(limitVal);
```

---

### Authentication Token Stored in localStorage

**Severity:** High

**Files affected:**

- `src/api.js` (lines 8-11)
- `src/components/WorkflowRunner.jsx` (lines 365, 376, 502, 536, 1330, 1373 — direct localStorage reads)
- `src/pages/WorkflowsPage.jsx` (lines 30, 47, 50, 53)

**Issue:** JWT token stored in `localStorage` is accessible to any JavaScript, making it vulnerable to XSS attacks. Any injected script can read the token and impersonate the user.

**Evidence:**

```javascript
// api.js:8-11
export const token = {
  get: () => localStorage.getItem('brain_token'),
  set: (t) => localStorage.setItem('brain_token', t),
  clear: () => localStorage.removeItem('brain_token'),
};

// Direct localStorage reads bypass the abstraction
WorkflowRunner.jsx:365: 'Bearer ' + localStorage.getItem('brain_token')
```

**Impact:** Session hijacking via XSS; token theft leads to full account compromise; long-lived tokens increase exposure window.

**Fix approach:** Use `httpOnly` cookies for token storage (requires backend session management); if tokens must remain in client storage, implement short-lived tokens (15-30 min) with refresh rotation; add comprehensive CSP headers to mitigate XSS; consider moving to same-site cookie with CSRF protection.

---

### dangerouslySetInnerHTML with Relaxed Sanitizer

**Severity:** Medium

**Files affected:**

- `src/components/panels/HubEditorPanel.jsx` (lines 501, 879, 898)
- `src/components/MarkdownPreview.jsx` (line 68)
- `src/components/MermaidRenderer.jsx` (line 85)

**Issue:** Markdown rendering uses custom regex parser that outputs HTML, then sanitizes with DOMPurify. However, `target` attribute is allowed (`ALLOWED_ATTR`), enabling `target="_blank"` combined with missing `rel="noopener"` creates reverse tabnabbing risk.

**Evidence:**

```javascript
// sanitize.js:34
ALLOWED_ATTR: ['style', 'src', 'alt', 'href', 'target', 'class', 'data-id'],
```

**Impact:** Phishing via reverse tabnabbing; if sanitizer has bypass, XSS possible; links could open in same tab unexpectedly.

**Fix approach:** Remove `target` from allowed attributes; implement link click handler that opens externally with proper safeguards; upgrade DOMPurify to latest; consider using a well-audited markdown library (marked + DOMPurify sanctuary).

---

## Technical Debt

### Monolithic Component: TheBrain.jsx (4060 lines)

**Severity:** High

**File:** `src/TheBrain.jsx` (4060 lines)

**Issue:** Primary app component combines UI layout, state management, 10+ modals, file tree, project CRUD, onboarding flow, GitHub integration, keyboard shortcuts, and API orchestration. Violates Single Responsibility Principle.

**Evidence:** Component responsibilities:

- Manages 15+ useState hooks for global state
- Contains modal rendering logic for all modals
- Implements import/export, GitHub OAuth flow, drift detection
- Imports 30+ child components and 11 custom hooks

**Impact:** Extremely difficult to test; high merge conflict probability; changes risk breaking unrelated features; onboarding nightmare for new devs.

**Fix approach:** Extract to feature modules:

- Project operations → `useProjectCRUD` hook
- File tree state → `useFileTree` hook
- Modals → Modal context + individual modal components (already partially done)
- Import/Export → `useProjectImportExport` hook
- Consider state management library (Zustand, Jotai) to lift state out of component

---

### Large Components Requiring Splitting

**Severity:** Medium

**Files:**
| File | Lines | Issue |
|------|-------|-------|
| `src/components/panels/BrainTabsPanel.jsx` | 2215 | Mixed tab rendering + multiple viewers |
| `src/components/WorkflowRunner.jsx` | 1520 | Tight coupling of UI and execution logic |
| `src/components/panels/HubEditorPanel.jsx` | 1443 | Hub editor + file tree + DEVLOG/TASKS rendering |
| `src/genericWorkflowRunner.js` | 1580 | Complex workflow orchestration (should be library, not UI-dependent) |

**Impact:** Hard to maintain; poor testability; each change risks regressions across multiple concerns.

**Fix approach:** Split by responsibility:

- BrainTabsPanel → separate components per tab (FileViewer, ChatTab, GoalsTab)
- WorkflowRunner → extract execution logic, keep only UI
- HubEditorPanel → split file browser, markdown editor, gantt chart

---

### Debug Console Statements in Production Code

**Severity:** Medium

**Count:** 289+ console.\* calls across 25+ files

**Issue:** Extensive `console.log`, `console.error`, `console.warn` statements remain in production code. While error logs are valuable, debug logs clutter console and may expose internal routing or data structures.

**Evidence:**

```javascript
// synthesisWorker.js:349-415 - verbose debug logging
console.log(
  '[DEBUG] Raw LLM response (first 500 chars):',
  llmResult?.substring(0, 500)
);
console.log('[DEBUG] Parsed JSON keys:', Object.keys(parsed));
console.log('[Synthesis] WARNING: Zero extraction from substantial input...');
```

**Impact:** Increased cloud log costs; information disclosure; slow DevTools performance; noisy error monitoring.

**Fix approach:** Implement logger abstraction with levels (DEBUG/INFO/WARN/ERROR); disable DEBUG in production via `NODE_ENV=production`; strip or noop debug statements with build optimization; configure error monitoring to filter debug logs.

---

### Duplicated Code: DB Connection & Pagination

**Severity:** Medium

**Affected files:**

- `api/data.js:63-72`
- `api/projects.js:13-24`
- `api/agent-execute.js:31-42`
- `api/workflow-job.js:21-33`
- `api/worker.js:34-46`

**Issue:** `getDb()` connection factory duplicated across all API files. `addPagination` helper also duplicated.

**Fix approach:** Create `api/_lib/db.js` with `createConnection()` and `getPool()`; create `api/_lib/pagination.js` with shared helper.

---

### Backup File in Production Repository

**Severity:** Low

**File:** `api/data.js.bak` (28,579 bytes)

**Issue:** Backup file accidentally committed; cluttering repo; may contain sensitive data; increases clone time.

**Fix approach:** Remove from git history (`git rm --cached api/data.js.bak`); add `*.bak` to `.gitignore`; purge from history if sensitive.

---

### Inconsistent Environment Variable Defaults

**Severity:** Low

**Files:**

- `src/relExplorer.js:12` — `parseInt(process.env.DEFAULT_GRAPH_DEPTH) || 2`
- `src/smartDump.js` — `parseInt(process.env.MAX_CHUNK_SIZE) || 4000`
- `src/synthesisWorker.js:14` — `parseInt(process.env.SYNTHESIS_BATCH_SIZE) || 10`

**Issue:** Pattern repeats `parseInt(...) || default`. Should extract to utility function; also note that `process.env` values are strings — `parseInt(undefined)` returns `NaN`, so `||` fallback triggers (OK but fragile).

**Fix approach:** Create `getEnvInt(key, defaultValue)` utility with validation; use Zod or env-var validation library; centralize config in `config/` directory.

---

## Security Considerations

### Synthesis Worker May Expose API Keys in Browser

**Severity:** High

**File:** `src/synthesisWorker.js` (lines 20-28, server-side code)

**Issue:** `ENV_API_KEYS` object accesses `process.env` variables. If this file is ever bundled for client-side (due to misconfiguration or dynamic import), all LLM API keys would be exposed in the JavaScript bundle.

**Evidence:**

```javascript
const ENV_API_KEYS = {
  kilocode: () => process.env.KILOCODE_API_KEY,
  mistral: () => process.env.MISTRAL_API_KEY,
  google: () => process.env.GOOGLE_API_KEY,
  // ...
};
```

**Current mitigation:** File uses `fs` module (Node-only) and appears to be server-side worker. However, it resides in `src/` where bundlers may scan it.

**Impact:** Compromise of paid LLM API keys; unauthorized usage and billing charges; provider key rotation required.

**Fix approach:** Move server-only modules outside `src/` (e.g., `workers/` or `server/`); add `if (typeof window !== 'undefined') throw new Error('Server-only');` guard; configure Vite to exclude from client build.

---

### Password-Only Authentication, No MFA

**Severity:** Medium

**Files:** `src/api.js` (auth endpoints, lines 173-190)

**Issue:** Login relies solely on email/password. No evidence of:

- Rate limiting on login endpoint
- Credential brute-force protection
- Multi-factor authentication (MFA/TOTP)
- Password strength enforcement

**Evidence:**

```javascript
auth: {
  login: (email, password) =>
    post('/api/data?resource=auth&action=login', { email, password });
}
```

**Impact:** Account takeover via credential stuffing or weak passwords; no recovery path if credentials leaked.

**Fix approach:** Implement rate limiting on server (express-rate-limit with Redis store); add optional TOTP-based MFA; integrate HaveIBeenPwned API for breached password check; enforce min password strength; add login attempt monitoring alerts.

---

### No CSRF Protection (Mitigated by Header-Based Token)

**Severity:** Low-Medium

**Status:** Currently mitigated — all API calls use `Authorization: Bearer <token>` header, which browsers don't send cross-origin by default. However, token is also stored in localStorage, making it accessible to JS.

**Risk scenario:** If authentication switches to cookie-based in future, CSRF tokens will be needed. Also, any XSS can steal token regardless.

**Fix approach:** Document CSRF requirements for future changes; if cookies used, add `csurf` middleware; set `SameSite=Lax` or `Strict`.

---

### No Request Size Limits

**Severity:** Low

**Files:** API endpoints (not visible in client code)

**Issue:** File uploads and project imports accept large payloads without apparent size limits. Could lead to DoS via memory exhaustion.

**Fix approach:** Add body size limits (`express.json({ limit: '10mb' })`); add file size validation; implement chunked upload for large files.

---

## Error Handling

### Unhandled Promise Rejections

**Severity:** Medium

**Issue:** Many async operations initiated in event handlers or effects lack `.catch()` or try-catch. If promise rejects, it becomes an unhandled rejection and may crash Node process (though browser typically just logs).

**Evidence:**

```javascript
// TheBrain.jsx:540 - async function called without catch
const dailyCheckinsApi = async () => {
  // ... API call errors thrown but caller may not handle
};
```

**Impact:** Application instability; poor UX when errors occur silently.

**Fix approach:** Wrap all async event handlers with error boundary pattern; use top-level error handler `window.onunhandledrejection` to log; enforce lint rule `require-atomic-updates`.

---

### Silent Cache Fallback Without User Notification

**Severity:** Medium

**File:** `src/api.js` (lines 64-79)

**Issue:** When network fails, API falls back to cached data silently. User may be working with stale data and not realize they're offline.

**Evidence:**

```javascript
} catch (e) {
  if (e.message === 'Failed to fetch') {
    cache.setOnline(false);
    console.log('[API] Network error, attempting cache fallback...');
    const cachedData = _getCachedData(url);
    if (cachedData) {
      console.log('[API] Returning cached data');
      return cachedData;  // No user notification
    }
  }
  throw e;
}
```

**Impact:** User confuses stale data for fresh data; may make decisions based on outdated information; confusion when edits fail to sync.

**Fix approach:** Show offline indicator UI when returning cached data; queue mutations for later sync; display "offline" banner with sync status.

---

### Inconsistent Error Responses

**Severity:** Medium

**Files:** `src/api.js`, server API handlers

**Issue:** Error formats vary across endpoints; some return `{ error: string }`, others may return raw status codes or HTML error pages.

**Fix approach:** Standardize error response schema:

```json
{
  "error": "ErrorType",
  "message": "Human readable",
  "details": {},
  "timestamp": "ISO"
}
```

Add validation middleware; document error types.

---

## Performance Bottlenecks

### Large Component Re-renders Without Memoization

**Severity:** Medium

**Files:** `src/TheBrain.jsx`, `src/components/panels/BrainTabsPanel.jsx`

**Issue:** Components re-render entire subtree on minor state changes. No visible use of `React.memo`, `useMemo`, or `useCallback` in large components.

**Evidence:** 309 total `useState`/`useReducer` calls across codebase suggest massive state; absent optimization hooks indicates re-render cascade.

**Impact:** UI freezes with large projects; poor performance on low-end devices; janky animations.

**Fix approach:** Profile with React DevTools Profiler; memoize expensive computations with `useMemo`; wrap stable components in `React.memo`; consider splitting state to smaller components; use `useDeferredValue` for non-critical updates.

---

### Unbounded localStorage Cache Growth

**Severity:** Medium

**File:** `src/cache.js`

**Issue:** Cache stores full collections without size limits. localStorage quota ~5-10MB; cache writes could exceed quota and crash app.

**Evidence:**

```javascript
// cache.js:100 - direct save without size check
_save(cacheObj) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cacheObj));
  } catch (e) {
    console.error('Cache save failed:', e); // No recovery strategy
  }
}
```

**Impact:** App crashes on quota exceeded; data loss; user must clear storage manually.

**Fix approach:** Implement cache size monitoring; evict least-recently-used items when approaching limit; store only deltas after initial seed; show user warning when cache full; fallback to in-memory cache with data loss warning.

---

### Polling-Based Task Monitoring

**Severity:** Medium

**File:** `src/hooks/useTaskOps.js` (lines 56-90)

**Issue:** Agent task polling uses exponential backoff (3s to 30s) but still generates periodic requests even when no agent tasks exist. Polling continues until component unmounts or max polls reached.

**Evidence:**

```javascript
const poll = async () => {
  const data = await tasksApi.myTasks();
  const delay = Math.min(3000 * Math.pow(1.5, pollCountRef.current - 1), 30000);
  timeoutId = setTimeout(poll, delay);
};
timeoutId = setTimeout(poll, 3000);
```

**Impact:** Wasted network and battery; unnecessary server load; poor scalability with many concurrent users.

**Fix approach:** Replace polling with WebSocket or Server-Sent Events; increase initial delay; stop polling after a few retries if tasks still not complete; consider probabilistic polling with jitter to avoid thundering herd.

---

### No Code Splitting or Lazy Loading

**Severity:** Medium

**Issue:** All components bundled into single JavaScript bundle. Large UI components (WorkflowRunner 1520 LOCs, HubEditorPanel 1443 LOCs) are loaded even if user never accesses those features.

**Impact:** Slow initial load (likely 1-2MB+ bundle); poor Core Web Vitals; wasted bandwidth.

**Fix approach:** Implement route-based code splitting with `React.lazy()`; lazy-load modals and heavy panels on demand; analyze bundle size with `rollup-plugin-visualizer` or `vite-bundle-analyzer`.

---

### Workflow Templates Fetched Without Caching

**Severity:** Low

**File:** `src/genericWorkflowRunner.js` (line 327)

**Issue:** Each workflow execution does `fetch('/agents/workflows/${templateId}.json')` without caching. Templates are static assets — should be cached in browser.

**Impact:** Unnecessary network requests; slower workflow startup.

**Fix approach:** Use service worker to cache workflow templates; add HTTP cache headers; fetch once and memoize in module-level Map.

---

## Fragile Areas

### Generic Workflow Runner (1580 lines)

**File:** `src/genericWorkflowRunner.js`

**Why fragile:** Complex orchestration with parallel branches, trust gates, worker callbacks, error recovery, and contract validation. Tightly coupled to agent execution and task assignment.

**Safe modification:** Add extensive logging before state transitions; maintain full test coverage; test with real workflows before deploying changes; consider extracting to separate service.

**Test coverage:** Has test file (`genericWorkflowRunner.test.js`) — maintain.

---

### Desktop Sync Module (547 lines, No Tests)

**File:** `src/desktop-sync.js`

**Why fragile:** Combines File System Access API, IndexedDB, crypto hashing, and conflict resolution. Untested and complex.

**Safe modification:** Write comprehensive unit tests first; mock File System Access API; test IndexedDB edge cases (quota, permission revocation); add integration tests with real browser APIs.

**Test coverage:** None — **HIGH PRIORITY** to add.

---

### Cache Module (460 lines, No Tests)

**File:** `src/cache.js`

**Why fragile:** Offline-first architecture depends on it. Handles write queue, conflict detection, versioning. No tests.

**Safe modification:** Write unit tests for all CRUD, queue management, versioning; test localStorage failure modes; test concurrent mutations.

**Test coverage:** None — **HIGH PRIORITY** to add.

---

### Synthesis Worker (500 lines, Server-side)

**File:** `src/synthesisWorker.js`

**Why fragile:** LLM cascade logic, JSON parsing of LLM responses, entity extraction — brittle to LLM output format changes.

**Safe modification:** Add schema validation for LLM responses; improve error messages; add test fixtures for various LLM output formats; log raw LLM responses on failure for debugging.

---

## Missing Critical Features

### No Centralized Error Monitoring

**Severity:** Medium

**Issue:** Errors only logged to console. No integration with Sentry, LogRocket, or similar. Production errors stay hidden until users report.

**Impact:** Blind to issues; slow incident response; no error aggregation or alerting.

**Fix approach:** Integrate Sentry (or similar); configure source maps; add breadcrumbs for key user actions; set up error alerts to Slack/email.

---

### No End-to-End Test Suite

**Severity:** Medium

**Issue:** Cypress package present but no `cypress/` directory or visible E2E tests. Critical user paths untested end-to-end.

**Impact:** Integration regressions in login → project creation → file editing → sync → workflow execution not caught by CI.

**Fix approach:** Create Cypress test suite covering: auth flow, project CRUD, file editing, offline/online sync, workflow creation/execution; run on CI on every PR.

---

### No Request Deduplication or Debouncing

**Severity:** Low-Medium

**Files:** `src/api.js`, various onClick handlers

**Issue:** Rapid clicks or concurrent requests for same resource trigger multiple identical API calls, leading to race conditions and duplicate work.

**Impact:** Duplicate task creation; wasted server resources; potential data conflicts.

**Fix approach:** Implement request deduplication cache (key by URL+method+body); debounce frequent actions (search); disable buttons during in-flight requests.

---

### No AbortController Cleanup for Async Operations

**Severity:** Low-Medium

**Files:** Multiple async operations in `useEffect` and event handlers

**Issue:** Async operations continue after component unmount, potentially trying to `setState` on unmounted component (React warning) or leaking memory.

**Evidence:**

```javascript
// WorkflowRunner.jsx:132
const enrichedTasks = await Promise.all(/* async operations */);
// No abort mechanism; if component unmounts mid-await, setState will be called
```

**Fix approach:** Use AbortController for fetch operations; track mounted flag in useEffect cleanup; consider `useTransition` for concurrent updates.

---

## Test Coverage Gaps

### Source vs Test File Ratio

**Evidence:**

- Source files (non-test): 109
- Test files: 20
- ~~18% coverage by file count; actual line coverage likely lower

**Good coverage:**

- `src/entityGraph.test.js` (787 lines — comprehensive)
- `src/retrieval.test.js`
- `src/workflows.test.js`
- `src/genericWorkflowRunner.test.js`

**Critical gaps:**
| Module | File | Risk |
|--------|------|------|
| Cache | `src/cache.js` (460L) | Data loss, quota issues, offline sync breakage |
| Sync Engine | `src/sync.js` (363L) | Offline/online transition bugs, queue corruption |
| Desktop Sync | `src/desktop-sync.js` (547L) | File sync failures, permission errors |
| Summaries | `src/summaries.js` | AI context building bugs |
| Synthesis Worker | `src/synthesisWorker.js` | LLM parsing errors, data corruption |
| Retrieval | `src/retrieval.js` | Search relevance issues (partially tested) |

**Fix approach:** Write unit tests for cache, sync, desktop-sync; add integration tests for API handlers; increase coverage target to 80% for core modules.

---

## Infrastructure & Deployment

### Node Version Specified as 24.x (Cutting Edge)

**File:** `package.json` (lines 6-8)

**Issue:** Node 24 is a very recent major version. Many hosting platforms and dependencies may not yet support it.

**Evidence:**

```json
"engines": { "node": "24.x" }
```

**Impact:** Deployment failures; dependency incompatibility; unstable runtime.

**Fix approach:** Use LTS version (Node 20.x or 22.x) unless specific Node 24 feature required; test on LTS in CI; enable multiple Node versions in CI matrix.

---

### MySQL SSL Configuration

**File:** `api/data.js` (line 70)

**Issue:** Connection uses `ssl: { rejectUnauthorized: true }` — good, enforces TLS. However, it's unclear if self-signed certificates are supported; TiDB Cloud may require specific CA bundle.

**Impact:** Potential connection failures to cloud DB; unclear if connection is encrypted end-to-end.

**Fix approach:** Verify SSL mode with DB provider; consider adding `ssl-ca` configuration; document connection requirements.

---

### No Database Connection Pooling (Serverless)

**Files:** All `api/*.js` files

**Issue:** Each serverless invocation creates a fresh MySQL connection. Scales poorly; connection storms under load; cold start latency.

**Impact:** High database connection count; potential connection limit exhaustion; increased latency.

**Fix approach:** Implement connection pooling at platform level (PlanetScale serverless driver or mysql2/pool with keep-alive); use connection caching across invocations; monitor connection metrics.

---

### Missing Health Check Endpoint

**Issue:** No `/health` or `/status` endpoint visible for load balancer liveness/readiness probes.

**Impact:** Unreliable deployment in containerized environments; orchestration can't determine health.

**Fix approach:** Add simple health endpoint returning `{ status: 'ok', timestamp: ... }`; check DB connectivity; expose metrics endpoint.

---

## Browser Compatibility

### File System Access API Support

**File:** `src/desktop-sync.js`

**Issue:** Desktop sync uses modern File System Access API (`showDirectoryPicker`, `FileSystemDirectoryHandle`). Only available in Chromium browsers (Chrome, Edge, Opera) and not in Firefox or Safari.

**Impact:** Feature won't work for ~30-40% of users; unsupported errors.

**Fix approach:** Detect support and gracefully degrade (show message); implement fallback using legacy File API (but no persistent folder access); document browser requirements.

---

## Code Quality Issues

### 289+ Debug Logs Found

**Files:** `src/synthesisWorker.js`, `src/vectorSearch.js`, `src/api.js`, `src/TheBrain.jsx`, `src/workflows.js`, `src/hooks/*`, `src/components/*`

**Issue:** Debug and info logs clutter console; some logs sensitive (LLM responses, entity extraction details).

**Fix approach:** Implement structured logger; set log level based on `NODE_ENV`; strip debug logs in production build.

---

### State Updates in Tight Loops

**Severity:** Low

**File:** `src/cache.js` and various hooks

**Issue:** Cache saves to `localStorage` on every mutation. Batch operations could batch updates.

**Impact:** Many small writes cause performance degradation; localStorage synchronous I/O blocks main thread.

**Fix approach:** Debounce `_save()` with `requestIdleCallback` or `setTimeout`; batch multiple mutations into single write; use `structuredClone` to avoid mutation bugs.

---

## Dependencies & Maintenance

### Pinned Dependencies Prevent Auto-Updates

**Severity:** Low

**Files:** `package.json`

**Evidence:**

```json
"mysql2": "3.11.3"  // Exact version, not ^ or ~
```

**Impact:** Security patches missed; manual updates required.

**Fix approach:** Use caret ranges; enable Dependabot; run `npm audit` weekly.

---

### Node Engine Too New

**Severity:** Low

**File:** `package.json` line 6-8

**Issue:** `"node": "24.x"` may be unstable LTS candidate. Consider using `22.x` (current LTS as of 2026).

**Fix approach:** Test on Node 22; update engines; specify in `.nvmrc` or `.node-version`.

---

### ESLint + Prettier Integration Unclear

**Severity:** Low

**Files:** `eslint.config.js`, `.prettierrc.json`

**Issue:** No evidence of `eslint-config-prettier` to prevent rule conflicts.

**Fix approach:** Install `eslint-config-prettier`; extend Prettier config in ESLint; ensure `lint:fix` runs both.

---

## Summary of Priority Fixes

### P0 (Critical — Immediate)

1. Remove or fix empty catch blocks — add error logging + user feedback
2. Remove localhost:3100 hardcoded fallback from `useTaskOps.js` and `HubEditorPanel.jsx`
3. Parameterize LIMIT clause in `temporalGovernance.js`
4. Verify `synthesisWorker.js` is never client-bundled; add guard clause

### P1 (High — Next Sprint)

5. Implement error monitoring (Sentry)
6. Add AbortController cleanup for async operations
7. Handle localStorage quota errors gracefully
8. Extract heavy logic from `TheBrain.jsx` into hooks
9. Add unit tests for `cache.js` and `sync.js`

### P2 (Medium — Quarter)

10. Strip debug console logs or implement logger abstraction
11. Optimize large components with memoization
12. Implement code splitting for routes and modals
13. Add request deduplication in `api.js`
14. Strengthen sanitizer config (remove target attribute)
15. Add rate limiting on server endpoints

### P3 (Low — Backlog)

16. Migrate from bcryptjs to native bcrypt
17. Move Node engine to LTS (22.x)
18. Add eviction policy to cache
19. Implement WebSocket for real-time updates
20. Add comprehensive E2E test suite

---

_Concerns audit: 2026-04-21_
