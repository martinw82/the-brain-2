-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

# Session Summary — 2026-03-30/31

## Session Focus
Workflow pipeline end-to-end: agent execution → file creation → human approval → workflow advancement.

## What We Built

### 1. Agent Context Passing (`src/workflows.js`)
- `executeStep()` now passes SOP instructions, expected output filenames, and step metadata to agent execution
- `startWorkflow()` accepts a `brief` parameter from the UI inputs
- Agent receives a structured message with topic, instructions, and expected output files

### 2. Provider Fallback System (`api/agent-execute.js`)
- `getUserAISettings()` fixed to read from `users.settings` JSON column
- Default provider changed from `anthropic` to `openrouter`
- Fallback chain: user's provider → openrouter → groq → google → moonshot
- Retries on 401, 403, 404, 429 errors
- Weak model detection: skips 3B/tiny/free models for tool calling unless last option

### 3. Dynamic Workflow Inputs
- Each workflow template declares an `inputs` array
- Start modal is 2-step: select workflow → fill specific inputs
- YouTube pipeline: topic (required), niche, audience

### 4. Database Setup
- `POST /api/data?resource=setup-db` creates all missing tables + ALTER TABLE for existing ones
- Handles: workflow_templates, workflow_instances, tasks, rel_entities, rel_entity_links, rel_entity_tags, worker_connections, job_queue, notifications, file_metadata, execution_log

### 5. File Creation Pipeline
- `write_file` tool: fixed missing `user_id` in INSERT
- Fallback file creation: creates file directly from LLM text when tool calls fail
- REL provenance tracking for created files

### 6. Human Approval UI
- Dedicated "Pending Approvals" amber panel at top of Workflows tab
- Approve/Reject buttons, Refresh, Clean Orphans
- Inline approval in workflow instance detail view

### 7. Deployment Fixes
- SyntaxError from orphaned old write_file code
- Build script: `node --check` syntax validation
- migrate.js connectTimeout to prevent build hangs

### 8. Bug Fixes
- `user.id` → `user.userId` (8 SQL queries)
- `workflow_instances.updated_at` column missing
- `seedSystemWorkflows` always re-seeds
- `settings` handler null userId guard
- Notifications LIMIT + read reserved word
- `tasks.get()` method missing
- Instance status set to 'running'
- Response field `execResult.success` instead of `.status`

## Current State

### Working
- Form with topic/niche/audience inputs
- Instance creates and runs
- Agent steps execute (5 iterations)
- Workflow advances through steps
- Human trust gate creates task and pauses
- Trust Gates UI with Approve/Reject

### Not Working
- Files NOT being created in project_files table
- Agent creates 0 files via tool calls (free models can't use tools)
- Fallback file creation needs Vercel log verification

## Next Session
→ See WORKFLOW-to-WORKER-debug.md for detailed analysis and architecture discussion
