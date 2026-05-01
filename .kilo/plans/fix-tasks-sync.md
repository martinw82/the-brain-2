# Plan: Fix Task Modal & TASKS.md Sync

## Issues Identified

1. **"setTaskAgents is not a function"** — `setTaskAgents` missing from `ctx` passed to `BrainTabsPanel` → `TasksPanel`
2. **TASKS.md not syncing** — New tasks appear in UI but not written to file

---

## Issue 1: Missing `setTaskAgents` in Context

### Root Cause
`TasksPanel.jsx` destructures `setTaskAgents` from `ctx` (line 23), but `TheBrain.jsx` does not include it when constructing the `ctx` object passed to `BrainTabsPanel`.

TheBrain.jsx has `setTaskAgents` state (line 521) and passes it to `useTaskOps`, but it's **not spread into the `ctx`** for `BrainTabsPanel`.

### Fix
Add `taskAgents` and `setTaskAgents` to the `ctx` object in `TheBrain.jsx` at the `BrainTabsPanel` JSX (around line 4507 area, near `setTaskForm`, `setShowTaskModal`).

Expected diff pattern in TheBrain.jsx:
```diff
 ctx={{
   ...
   setTaskForm,
   setShowTaskModal,
+  taskAgents,
+  setTaskAgents,
   createTask,
   loadTasks,
   setTasks,
   ...
 }}
```

---

## Issue 2: TASKS.md Not Syncing

### Hypothesis A — Server not reloaded after sync fix
Earlier I added `INSERT IGNORE INTO projects` to `syncTasksToMd()` to create the TASKS project if missing. The server may still be running old code.

**Action:** Restart the local API server to pick up the latest changes.

### Hypothesis B — `queueSync` uses frontend-only state
`queueSync` relies on module-level `currentBatch` state. In a multi-request backend environment, this is fine (debounce shared). However, if the server hot-reloaded or the module state got reset, pending batches could be lost. Still, sync should happen within 2s of task creation.

**Action:** Check server logs for "TASKS.md sync error:" messages. If present, fix underlying error.

### Hypothesis C — `userId` is null/invalid when called
If the JWT token is missing or malformed, `userId` becomes null. Task creation itself would fail (FK constraint), but user says tasks **do** appear in UI, so `userId` is fine.

### Verification
After applying Fix 1 and restarting server:
1. Create new task via UI
2. Wait 3 seconds
3. Check `TASKS.md` file content — should include the new task under appropriate section
4. Also check server log for `[Summary] Generated for TASKS.md` (comes from file hook, not backend) — but backend should log any `TASKS.md sync error:`

---

## Testing Plan

1. Restart API server: `pkill -f local-server.js && nohup node scripts/local-server.js > /tmp/api-server.log 2>&1 &`
2. Refresh browser, clear console
3. Create a new task (any priority)
4. Verify:
   - Modal closes
   - Task appears in Tasks list
   - After ~2s, TASKS.md file contains the new task
5. For cosmetic fix: Set task priority to "critical" → verify it appears at top of list regardless of sort order

---

## Scope & Exclusions

- **Do NOT** re-implement bidirectional TASKS.md editing (file → DB). That feature is intentionally disabled per user request.
- Only fix: UI task creation → DB → auto-write TASKS.md
- Critical sorting fix already in place; just needs verification

---

## Risks

- If `queueSync` still fails, fallback: call `syncTasksToMd` directly rather than via debounced queue (temporary bypass for reliability)
- Need to ensure `userId` passed to sync is valid and has corresponding user record

---

## Success Criteria

- "New Task" modal opens and creates tasks (already working)
- New tasks appear in TASKS.md within 5 seconds
- Critical tasks always visible at top of list
- No JavaScript errors in console on task creation
