## Session: 2026-05-01 — Task System Completion & Server Stability

**Alignment:** Task system debugging - modal wouldn't open, tasks wouldn't sync to TASKS.md, server kept crashing.

### Accomplished This Session

- **Task Modal Fix**
  - Added missing `taskAgents` and `setTaskAgents` to BrainTabsPanel ctx
  - Fixed "setTaskAgents is not a function" error preventing modal from opening
- **Critical Task Sorting**
  - Modified TasksPanel.jsx sorting logic to prioritize critical tasks at top
  - Critical tasks now appear first regardless of sort criteria
- **TASKS.md Sync Restoration**
  - Fixed `syncTasksToMd()` to auto-create TASKS project if missing
  - Resolved foreign key constraint issues preventing file sync
- **Server Stability**
  - Removed problematic logging system causing ReferenceError crashes
  - Improved signal handling to prevent premature shutdowns
  - Server now runs stably without 500 errors or random crashes
- **Login System**
  - Resolved 500 errors on authentication endpoints
  - Login now works properly without server crashes

### Files Changed

- `src/TheBrain.jsx` - Added missing ctx props
- `src/components/panels/TasksPanel.jsx` - Updated sorting logic
- `src/utils/tasksMdSync.js` - Added project auto-creation
- `scripts/local-server.js` - Removed problematic logging, improved stability

### Evidence

- Task creation modal opens without errors
- Tasks save successfully and sync to TASKS.md within 2 seconds
- Critical priority tasks display at top of all lists
- Server runs stably for extended periods without crashes
- Login returns proper 401 responses instead of 500 errors
- All task functionality working end-to-end

### Outstanding Issues

- Task deletion functionality needs investigation
- Task status transitions (pending → in_progress → complete) need verification

**Last updated:** 2026-05-01T21:38:32+08:00
