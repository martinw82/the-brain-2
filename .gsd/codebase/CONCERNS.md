# Codebase Concerns — Technical Debt & Risk Areas

**Generated:** 2026-03-28
**Scope:** Full codebase analysis of `the-brain-2`

---

## 1. CRITICAL — Security

### 1.1 `new Function()` Code Execution (RCE Vector)

**File:** `api/_lib/handlers/files.js:95`

```js
const fn = new Function('sandbox', `with(sandbox) { ${script} }`);
```

User-supplied scripts are executed via `new Function()`. While the sandbox is intentionally limited, `with()` is a known escape vector. The comment even says "in production, use vm2 or similar." This is a sandbox escape waiting to happen — any user with access to this endpoint can potentially execute arbitrary code on the server.

**Severity:** Critical
**Recommendation:** Replace with `vm2`, `isolated-vm`, or a WASM-based sandbox.

### 1.2 `sh -c` Command Injection

**File:** `api/_lib/executors/ClaudeCodeAdapter.js:79`

```js
const proc = spawn('sh', ['-c', command], { ... });
```

Worker execution packages contain `main_command` and `pre_flight` arrays passed directly to shell. If any source of these commands (workflow steps, agent-generated commands) is user-controllable, this is a direct command injection vector.

**Severity:** Critical
**Recommendation:** Use `spawn()` with argument arrays (not shell), or validate commands against an allowlist.

### 1.3 CORS Configuration — Wildcard on `agents.js`

**File:** `api/agents.js:18`

```js
'Access-Control-Allow-Origin': '*',
```

While the rest of the API uses `cors.js` with origin allowlisting, `agents.js` has hardcoded `*`. This allows any origin to make authenticated requests to the agents endpoint, bypassing same-origin protections.

**Severity:** High
**Recommendation:** Use `getCorsHeaders(req)` from `api/_lib/cors.js` like all other endpoints.

### 1.4 No Rate Limiting on Auth Endpoints

**Files:** `api/auth.js`, all endpoints

Only `api/data.js` has an in-memory rate limiter (lines 79-98). Auth endpoints (register, login) have zero rate limiting. Brute-force attacks against login are trivially feasible since Vercel functions use ephemeral memory — the in-memory limiter in `data.js` doesn't persist across invocations anyway.

**Severity:** High
**Recommendation:** Implement rate limiting via Redis/Upstash, or use Vercel's edge middleware.

### 1.5 Weak SQL Injection Sanitization

**Files:** `api/data.js:101-106`, `api/projects.js:92-98`, `api/ai.js:564`

```js
return str
  .replace(
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)/gi,
    ''
  )
  .replace(/(--|#|\/\*|\*\/)/g, '');
```

This approach strips SQL keywords from input strings. It's fragile — bypasses include: `SELSELECTECT`, mixed case with unicode, hex encoding, or string concatenation. All queries use parameterized statements (`?` placeholders), which is the real protection. The sanitization is security theater that may give false confidence.

**Severity:** Medium (mitigated by parameterized queries)
**Recommendation:** Remove the keyword-stripping. Rely on parameterized queries exclusively. Add input validation (email format, string length) instead.

---

## 2. HIGH — Architecture

### 2.1 Connection-Per-Request Pattern (No Pooling)

**Files:** Every `api/*.js` handler

Each API handler creates a new `mysql.createConnection()`, uses it, then calls `db.end()` in `finally`. This means:

- Every request opens and closes a TCP connection to TiDB
- No connection reuse = latency overhead on every request
- Under load, connection churn can exhaust TiDB connection limits
- If an error occurs before `finally`, the connection may leak (some handlers only call `db.end()` in `finally` — if `db` was never assigned, it's fine, but if it was assigned but an error happens mid-flow, there could be a window)

**Severity:** High
**Recommendation:** Use `mysql.createPool()` shared across invocations. Vercel serverless functions may reuse the module scope between cold starts.

### 2.2 `TheBrain.jsx` — God Component

**File:** `src/TheBrain.jsx` — **4,010 lines**

This single component handles: project lifecycle, file management, session tracking, UI state for multiple panels, check-in logic, workflow seeding, agent management, AI coaching, onboarding, goal tracking, drift detection, sync operations, and more. It's the single point of failure for the entire frontend.

**Severity:** High
**Recommendation:** Incrementally extract domain logic into dedicated hooks and components. Target: <500 lines per file.

### 2.3 Swallowed Errors — Silent Failures

**Files:** Multiple

Empty catch blocks silently discard errors:

| File                                | Line | Context                                         |
| ----------------------------------- | ---- | ----------------------------------------------- |
| `src/components/WorkflowRunner.jsx` | 427  | `catch (e) {}`                                  |
| `src/components/WorkflowRunner.jsx` | 513  | `catch (e) {}`                                  |
| `src/TheBrain.jsx`                  | 3581 | `catch (e) {}`                                  |
| `api/_lib/handlers/settings.js`     | 12   | `try { parsed = JSON.parse(...) } catch (_) {}` |

Additionally, 23+ instances of `.catch((e) => console.error('[sync]', e.message))` in frontend code silently swallow sync failures — the user sees no error notification, data may silently diverge.

**Severity:** High
**Recommendation:** At minimum, log to an error tracking service. Surface critical errors to users via toast/notification.

### 2.4 `user.id` vs `user.userId` Mismatch

**File:** `api/agent-execute.js:716,735,755,830,866`

```js
const userSettings = await getUserAISettings(db, user.id);
```

JWT payload uses `userId` (confirmed in `auth.js:84`), but `agent-execute.js` uses `user.id` throughout. Per AGENTS.md, `user.id` is `undefined`. This means the agent execution endpoint likely fails silently or queries with `undefined` as user_id.

**Severity:** High — Feature is broken
**Recommendation:** Replace all `user.id` with `user.userId` in `agent-execute.js` (lines 716, 735, 755, 830, 866).

---

## 3. MEDIUM — Tech Debt

### 3.1 Duplicated `sanitizeInput` / `sanitizeObject`

**Files:** `api/data.js:101-121`, `api/projects.js:92-114`, `api/ai.js:564-571`

Three copies of essentially the same sanitization logic. Each has slight variations. This is a maintenance burden — a fix in one copy won't propagate to others.

**Recommendation:** Extract to `api/_lib/sanitize.js` and import everywhere.

### 3.2 Duplicated DB Connection Boilerplate

Every `api/*.js` handler has its own `getDb()` function with identical configuration:

```js
function getDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
  });
}
```

Present in: `auth.js`, `data.js`, `ai.js`, `agents.js`, `agent-execute.js`, `projects.js`, `trust.js`, `worker.js`, `workflow-job.js`, `quick-test.js`, `integrations.js`

**Recommendation:** Extract to `api/_lib/db.js` with a shared pool.

### 3.3 `SELECT *` Usage Everywhere

Over 80 instances of `SELECT *` across handlers. This fetches all columns including potentially large fields (JSON, BLOB) when only specific columns are needed. Increases latency and memory usage.

**Recommendation:** Use explicit column lists in queries.

### 3.4 OpenClawAdapter is a Full Stub

**File:** `api/_lib/executors/OpenClawAdapter.js:58-71`

The WebSocket adapter always returns `{ success: false, error: 'OpenClaw adapter is a Phase 1 stub.' }`. Any workflow or agent that requires browser automation will silently fail.

**Recommendation:** Either implement or remove from the executor registry to avoid silent failures.

### 3.5 Missing Artifact Checksums

**File:** `api/_lib/executors/ClaudeCodeAdapter.js:61`

```js
checksum: null, // TODO: compute sha256 of output file
```

Worker output artifacts have no integrity verification. A corrupted file transfer or tampered output won't be detected.

**Recommendation:** Compute `crypto.createHash('sha256').update(output).digest('hex')` before returning.

### 3.6 30-Day JWT Expiry with No Refresh

**File:** `api/auth.js:67,84`

```js
jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '30d' });
```

Tokens expire in 30 days with no refresh token mechanism. A stolen token is valid for a month. There's no way to revoke tokens without changing `JWT_SECRET` (which invalidates all sessions).

**Recommendation:** Implement refresh token rotation with shorter-lived access tokens (1-24 hours).

---

## 4. MEDIUM — Performance

### 4.1 Polling Intervals Without Cleanup Guards

**Files:** `src/components/WorkerStatusPanel.jsx:22`, `src/TheBrain.jsx:396,592`

```js
const interval = setInterval(loadWorkerStatus, 10000);
```

Multiple `setInterval` timers across components. If components remount (React StrictMode does this in dev), intervals accumulate. Cleanup exists in `useEffect` return but depends on correct dependency arrays.

**Recommendation:** Audit all interval/timeout usage. Use a centralized timer management hook.

### 4.2 No Database Query Pagination in Handlers

**Files:** `api/_lib/handlers/entities.js`, `api/_lib/handlers/sessions.js`, `api/_lib/handlers/tasks.js`

Many list endpoints fetch all records for a user with no `LIMIT` or pagination:

```js
const [rows] = await db.execute('SELECT * FROM tasks WHERE user_id = ?', [
  userId,
]);
```

As data grows, these queries will degrade.

**Recommendation:** Add cursor-based pagination to all list endpoints.

### 4.3 In-Memory Rate Limiter Won't Work on Vercel

**File:** `api/data.js:79-98`

```js
const record = rateLimitMap.get(key) || { count: 0, ts: now };
```

Serverless functions have ephemeral memory. Each invocation may run in a different container, so the in-memory map provides no actual rate limiting protection.

**Recommendation:** Use Upstash Redis or Vercel KV for distributed rate limiting.

---

## 5. LOW — Code Quality

### 5.1 Massive `console.log/error` Usage

362+ instances of `console.log`, `console.error`, `console.warn` across the codebase. In production on Vercel, these go to function logs but are not structured, not searchable, and create noise.

**Recommendation:** Use a structured logger (e.g., `pino`) with log levels. Filter noise in production.

### 5.2 Sync Errors Logged but Not Surfaced

**Files:** `src/TheBrain.jsx`, `src/hooks/useProjectLifecycle.js`, `src/hooks/useFileCrud.js`, and 20+ others

```js
.catch((e) => console.error('[sync]', e.message))
```

This pattern appears 23 times. Users have no visibility into sync failures — data may silently diverge from the server.

**Recommendation:** Surface sync errors via a toast system or error banner.

### 5.3 Missing Input Validation on Auth

**File:** `api/auth.js:56`

```js
if (password.length < 8)
  return err(res, 'Password must be at least 8 characters');
```

Only length check. No complexity requirements, no email format validation, no name length limits. The `PUT /api/auth?action=me` endpoint accepts any values for `name`, `goal`, etc. with no validation.

**Recommendation:** Add Zod/Joi schemas for all user-facing inputs.

### 5.4 Test Coverage Gaps

**File:** `src/integration/critical-path.test.js:20,24,38`

Tests contain explicit TODOs for missing coverage:

- `// TODO: Add test for emoji, special chars, multibyte`
- `// TODO: Add test for files > 1MB`
- `// TODO: Add test for threaded replies if implemented`

**Recommendation:** Fill these gaps, especially the multibyte and large-file tests which relate to data integrity.

---

## 6. Dependency & Infrastructure Concerns

### 6.1 No Health Check / Monitoring

No `/health` or `/ready` endpoint exists. Uptime monitoring depends on catching 5xx errors from Vercel, not proactive health checks of DB connectivity.

**Recommendation:** Add a `/api/health` endpoint that verifies DB connectivity and returns service status.

### 6.2 Backup/Restore Scripts Not Tested in CI

**Files:** `scripts/backup.js`, `scripts/restore.js`

Full database backup and restore scripts exist but there's no evidence of automated testing. A broken backup script means silent data loss.

**Recommendation:** Add integration tests that backup → destroy → restore → verify.

---

## Summary

| Severity | Count | Key Items                                                                         |
| -------- | ----- | --------------------------------------------------------------------------------- |
| Critical | 2     | `new Function()` RCE, shell command injection                                     |
| High     | 5     | CORS wildcard, no auth rate limiting, `user.id` bug, god component, silent errors |
| Medium   | 6     | Duplicated code, no pooling, stubs, JWT hygiene                                   |
| Low      | 4     | Console logging, validation gaps, test gaps                                       |

**Immediate actions:**

1. Fix `user.id` → `user.userId` in `agent-execute.js` (broken feature)
2. Replace `new Function()` in `files.js` with proper sandbox
3. Fix CORS `*` in `agents.js`
4. Extract shared DB connection logic to `api/_lib/db.js`
