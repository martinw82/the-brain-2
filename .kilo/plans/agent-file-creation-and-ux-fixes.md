# Plan: Agent File Creation + UX Fixes

## Context

The workflow pipeline runs successfully (steps 1-2 complete with iterations), but agents create zero files because:

1. The fallback provider uses a 3B free model that can't use tools
2. The agent loop breaks unconditionally when no tool calls are returned
3. No validation forces file creation before task completion

Additionally: agent-stats 500 spam, no human approval UI, and execution log display issues.

## Fix 1: Force Agent File Creation

### 1a. Prevent loop from breaking when expected outputs exist

**File:** `api/agent-execute.js` ~line 902

- When `toolCalls.length === 0` AND `createdFileUris.length === 0` AND workflow has expected outputs:
  - Push a user message: "You MUST use write_file to create the expected output files. This is mandatory."
  - `continue` the loop instead of `break`
- Only `break` when files exist OR max iterations reached

### 1b. Strengthen system prompt

**File:** `api/agent-execute.js` in `buildAgentPrompt` function calling rules

- Change rule 6 to always mandate file creation: "YOU MUST use write_file to create at least one output file. This is mandatory. Do not call mark_complete without creating files."

### 1c. Add model quality check in fallback

**File:** `api/agent-execute.js` ~line 666 (fallback selection)

- Skip models that are clearly too small for tool calling: check for '3b', '1b', 'tiny', ':free' suffixes when tools are needed
- Log a warning but still allow if it's the only option

## Fix 2: Fix agent-stats + execution_log table

### 2a. Add execution_log to setup-db

**File:** `api/_lib/handlers/admin.js` (tables array)

- Add `execution_log` CREATE TABLE IF NOT EXISTS with columns matching schema.sql

### 2b. Fix agent-stats query

**File:** `api/_lib/handlers/admin.js` (agent-stats handler)

- Remove `AND user_id = ?` from queries since execution_log has no user_id column
- Use `workflow_id = ?` only (agent_id maps to workflow_id)

## Fix 3: Human Approval UI

### 3a. Add approve/reject buttons in workflow detail view

**File:** `src/components/WorkflowRunner.jsx` (WorkflowInstanceDetail component)

- When a step has `assignee_type: 'human'` and is the current step, show:
  - A prominent "Review Required" section
  - "Approve" button → calls `tasks.update(taskId, { status: 'complete' })` then `onTaskComplete(taskId)`
  - "Reject" button → calls `tasks.update(taskId, { status: 'blocked' })`
- Load the task for the current step to check its status

### 3b. Wire approval to workflow continuation

- After approve, call `onTaskComplete(taskId)` from workflows.js to advance to next step
- Refresh the instance data to show updated state

## Fix 4: Polish

### 4a. Show output files in step detail

- In WorkflowInstanceDetail, parse step_results and show output_uris for completed steps
- Show file names with links to the project hub

### 4b. Better execution log

- Show step-by-step status with icons (✓ complete, ⏳ in progress, ⏸ waiting)
- Show agent provider used, iterations count, files created for each step

## Files to change

1. `api/agent-execute.js` — Fix 1a, 1b, 1c
2. `api/_lib/handlers/admin.js` — Fix 2a, 2b
3. `src/components/WorkflowRunner.jsx` — Fix 3a, 3b, 4a, 4b

## After implementation

- npm run format
- npx vite build
- git commit + push
- User runs setup-db (adds execution_log table)
- User tests workflow end-to-end
