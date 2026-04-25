# PHASE INDEX - Consolidated from All Summary Files

> This index extracts key information from ALL phase summary files (18 total).
> Used to cross-reference with system files and ensure nothing is missed.

---

## Phase 01: REL System Unification

**Status:** ✅ DONE  
**Summary:** `01-01-SUMMARY.md` (10 min, 6 tasks)

### Key Files Created/Modified

- `src/migrations/0011_add_entity_metrics.sql` - NEW
- `api/_lib/relTracking.js` - Added ensureFileEntity()
- `api/_lib/handlers/files.js` - POST/PUT handlers
- `api/_lib/handlers/staging.js` - moveToFolder action
- `api/_lib/handlers/entities.js` - bidirectional tag sync
- `api/projects.js` - 4 locations (create, save-file, import)

### Key Functions

- `ensureFileEntity()` - maps file to REL entity
- `inferMemoryType()` - auto-classify semantic/episodic/policy/procedural
- `inferAutoTags()` - auto-tag skeleton files
- Atomic dual-write for tag sync

### Requirements: [REL-01, REL-02, REL-03, REL-04, REL-05]

---

## Phase 02: Workflow State Persistence

**Status:** ✅ DONE  
**Summary:** 4 sub-plans (02-01 to 02-04)

### 02-01: Step Output Persistence

- Added `last_activity_at` tracking
- Modified: workflow_templates, workflow_runs, workflow_steps tables

### 02-02: Workflow State Query Interface

- New DB queries for workflow state
- Modified: api/workflow-job.js

### 02-03: Manual Pause/Resume + Orphan Detection

- Added pause/resume handlers
- Orphan detection logic

### 02-04: Cold-Start Resume

- Resume from exact step on restart

### Key Files Modified

- `api/workflow-job.js` - state handling
- Database schema updates for workflow tables

---

## Phase 03: Workflow Retry & Timeout

**Status:** ✅ DONE  
**Summary:** 3 sub-plans (03-01 to 03-03)

### 03-01: Retry Logic

- Exponential backoff implementation
- Configurable retry count

### 03-02: Dead Letter Queue

- Failed steps moved to DLQ after max retries
- New tracking in workflow_steps

### 03-03: Timeout Handling

- Two-tier pause system
- Timeout error handling

### Key Files Modified

- `api/workflow-job.js`
- `src/workflows.js`

---

## Phase 04: DAG Execution Engine

**Status:** ✅ DONE  
**Summary:** 2 sub-plans (04-01, 04-02)

### 04-01: DAG Schema + API

- Conditional edges support
- Parallel branch support

### 04-02: DAG Execution Engine

- Conditional edge evaluation
- Parallel branch execution
- Cycle detection

### Key Files Modified

- `src/workflows.js` - DAG execution logic
- `api/_lib/handlers/workflows.js`

---

## Phase 05: Workflow Builder UI

**Status:** ✅ DONE  
**Summary:** 2 sub-plans (05-01, 05-02)

### 05-01: Base Workflow Builder

- Drag-drop UI
- Step properties editing
- Import/export JSON

### 05-02: Expanded Features

- Execution location dropdown
- Step output definitions
- Workflow input parameters
- Capability dropdown
- Version history
- Visual edge editor (basic)

### Key Files Modified

- `src/components/WorkflowBuilder.jsx` (or similar)
- `src/workflows.js`
- `api/_lib/handlers/workflows.js`

### Known Limitations (Future)

- Visual DAG canvas (drawing edge lines) - deferred

---

## Phase 06: AI Provider Stability

**Status:** ✅ DONE (9/9 verified)  
**Summary:** 3 sub-plans (06-01 to 06-03)

### 06-01: Cost Estimation + Provider Dropdown

- Estimated cost displayed before execution
- Provider selection per Brain step
- Branch path selector

### 06-02: Trust Gate + Provider Tracking

- Trustgate edge type
- provider_used tracking in responses
- Branch failure handling

### 06-03: Health Checks + Cost Guardrails

- Pre-flight health checks
- Provider cascade fallback
- Cost guardrails

### Key Files Modified

- `src/components/ProviderDiagnostics.jsx` or similar
- `api/ai.js`
- `api/_lib/handlers/trust.js`

---

## Phase 07: Entity Context Injection

**Status:** ✅ DONE (4/4 verified)  
**Summary:** 1 sub-plan (07-01)

### 07-01: REL Graph Query Injection

- AI step input includes relevant entities
- "What worked before" context
- Provenance trail for decisions

### Key Files Modified

- `api/ai.js` - context injection
- `src/entityGraph.js` - query functions

---

## Phase 08: Provider Diagnostics UI

**Status:** ✅ DONE  
**Summary:** 1 sub-plan (08-01)

### 08-01: Diagnostics Dashboard

- Provider status dashboard
- Per-model test cards with live API validation
- Historical usage stats (calls, costs, failures)
- Quick actions: test, disable, reorder

### Key Files Modified

- `src/components/ProviderDiagnostics.jsx`
- Tabs: Overview, Test, History, Synthesis

---

## Phase 09: REL Hardening & Memory Architecture

**Status:** ✅ DONE (all 7 sub-plans)  
**Summary:** 7 sub-plans (09-01 to 09-07)

### 09-01: Fast Capture API

- POST /api/rel/capture - creates pending entities
- L0/L1/L2 hierarchical summaries

### 09-02: Smart Dump

- Structural processor (directories → part_of)
- Distiller processor (sliding window synthesis)
- Pre-flight cost estimation

### 09-03: Synthesis Worker ✅ FIXED 2026-04-13

- Background worker generates L1 proposals
- UI: 3-action review (Approve, Edit, Discard)
- Now uses LLM (not fallback)

### 09-04: Temporal Governance

- valid_from/valid_until on entity links
- Stale status based on age/trust
- Conflict detection

### 09-05: Vector Search

- Embedding generation for L0 (default OFF)
- Fallback to SQL/keyword search

### 09-06: Verification ✅ FIXED 2026-04-13

- Raw source → L2 → L1 → L0 trace
- Manual edit survival
- valid_until hiding

### 09-07: REL Explorer

- Force-graph visualization
- Depth limits, hide stale toggles

### Key Files Modified

- `src/synthesisWorker.js` - LLM integration
- `src/relExplorer.js` - visualization
- `src/temporalGovernance.js` - temporal features
- `src/vectorSearch.js` - vector (disabled)
- `api/_lib/handlers/entities.js` - capture endpoint

---

## Quick Reference: All New/Modified Files

### Created (Migrations)

- `src/migrations/0011_add_entity_metrics.sql`

### Modified (Core)

- `api/_lib/relTracking.js`
- `api/_lib/handlers/files.js`
- `api/_lib/handlers/staging.js`
- `api/_lib/handlers/entities.js`
- `api/projects.js`
- `api/workflow-job.js`
- `api/_lib/handlers/workflows.js`
- `api/ai.js`
- `api/_lib/handlers/trust.js`

### Frontend

- Workflow Builder UI components
- Provider Diagnostics UI components
- REL Explorer components

---

## Patterns Applied Across Phases

1. **Atomic dual-write** - Phase 1 (tag sync)
2. **ON DUPLICATE KEY UPDATE** - Phase 1 (idempotent entities)
3. **Exponential backoff** - Phase 3 (retry)
4. **DAG conditional edges** - Phase 4
5. **Provider cascade fallback** - Phase 6
6. **Cost guardrails** - Phase 6
7. **Temporal validity windows** - Phase 9
8. **L0/L1/L2 summarization** - Phase 9

---

## Phase T1: Task System Overhaul (v2.0 from PROJECT_INTERVIEW)

**Status:** ✅ COMPLETE (2026-04-21)  
**Plans:** 4/4 (T1-01 to T1-04)

### T1-01: TASKS.md ↔ REL Bidirectional Sync

- UI → REL → TASKS.md (full bidirectional sync)
- New endpoint `tasks-sync-file` for file→REL sync
- UI button "↻ File" triggers reverse sync

### T1-02: Task Scheduler

- Due date field added to task form
- Due date display in task list (📅 with color coding)
- Overdue tasks shown in red

### T1-03: Multi-source Task Aggregation

- Already working (UI + REL + synthesis sources)
- useTaskOps handles fallback loading

### T1-04: Task → Workflow Auto-link

- Auto-links tasks to workflows based on project domain
- Displays workflow in TASKS.md

### Key Files Modified

- `src/TheBrain.jsx` - due_date field
- `src/hooks/useTaskOps.js` - due_date mapping
- `src/components/panels/BrainTabsPanel.jsx` - due date display, sync button
- `api/_lib/handlers/tasks.js` - sync logic, auto-link
- `api/data.js` - new resource registration

---

## Phase T2: Tasks Tab

**Status:** ✅ COMPLETE  
**Plans:** 5/5 (T2-01 to T2-05)

### T2-01: Tasks Tab Foundation

- Created TasksPanel with basic list view, filters, and task creation modal
- Integrated with BrainTabsPanel for top-level tab

### T2-02: Merge UI & REL Tasks + Tag Support

- Unified task list merging `tasks` table with REL `Task` entities in useTaskOps
- Added `updateTask` with dual-write to `tasks` and `rel_entities`
- Enabled full tagging on tasks via QuickTagRow (URI-based)
- Implemented task editing modal with proper id handling

### T2-03: Task Metadata Enhancements

- Database migration adds `on_hold` and `blocked_by` columns to `tasks`
- Backend handler accepts these fields on create/update, stored in `rel_entities.metadata`
- Task modal extended with On Hold checkbox and Blocked By text input
- End-to-end persistence verified

### T2-04: 3-Way Assignee Model

- Extended `assignee_type` ENUM to include `'brain'`
- Modal presents 🧠 Brain assignee button; sets `assignee_id='brain'`
- Brain-assigned tasks render with 🧠 icon

### T2-05: Final Integration, Search & Polish

- Tag filtering: global `selectedTagId` filters task list in real-time
- Search expansion: matches task title, description, and project name
- Metadata visibility: shows ⏸️ On Hold badge and "Blocked: ..." text
- UI polish: consistent badge styling, overdue indicator retention, responsive filter bar
- Full manual QA passed; no regressions

---

## Phase S1: Intelligent Sorting (v2.0)

**Status:** ✅ COMPLETE (2026-04-23) — All 4 plans executed  
**Plans:** 4/4 (S1-01 to S1-04)  
**Plan files:** `.planning/phases/S1-intelligent-sorting/S1-*.md`

### S1-01: Hybrid Dump Parser ✅

- Parse large chat dumps → Note entities (domain: chat_dump)
- LLM extraction for task/action detection
- Smart Dump processor (structural + distiller)
- BrainDumpPanel UI component created
- **Delivered:** `src/components/BrainDumpPanel.jsx`, `src/smartDump.js`, handler integration, 13 tests passing

### S1-02: Project Suggestion Engine ✅

- Query existing Projects → suggest matches
- Note → project auto-linking with approval UI
- **Delivered:** Project suggestion logic, NoteDetailPanel with link suggestions, integration tests

### S1-03: Auto-categorize ✅

- Staging → Note with domain mapping on moveToFolder
- Domain classifier integrated
- **Delivered:** Auto-categorization in staging handler, synthesis trigger

### S1-04: Content → REL Entity Linking ✅

- Create links to suggested project
- Link suggestion UI with approve/edit/discard actions
- **Delivered:** Auto-link engine, note-suggest-links GET, notes-link-approve POST, integration tests

> **Note:** Smart Dump features are implemented but not yet surfaced in the main UI. A dedicated "Smart Dump Reconciliation" phase will expose and enhance this capability with additional details and workflow integration.

---

## Phase W1: Working Workflows (v2.0)

**Status:** ✅ COMPLETE  
**Plans:** 4/4 (W1-01 to W1-04)

### W1-01: Fix/solidify YouTube pipeline E2E

### W1-02: Content Factory

### W1-03: Competition Hunter

### W1-04: Workflow → Task → Metric handoff

-

---

## Phase U1: UI Overhaul

**Status:** ⏳ IN PROGRESS  
**Plans:** 5 (U1-01 to U1-05)  
**Current:** U1-01 Dashboard Widgets ✅ COMPLETE

### U1-01: Dashboard Widgets ✅

**Summary:** `U1-01-SUMMARY.md` (widgets, handlers, integration, bug fixes)

#### Deliverables

- **WidgetContainer** — collapsible wrapper with localStorage persistence
- **NotificationWidget** — unread count badge, dropdown list, mark all read bulk action
- **TodoSummaryWidget** — incomplete task count, overdue warning, quick complete checkbox
- **QuickActionsWidget** — 5 actions per plan: New Task (modal), Quick Dump (BrainDumpPanel), Run Workflow (tab), New Idea (modal), New Project (modal)
- **Dashboard** — responsive grid layout (3 widgets + Smart Dump placeholder)
- **BrainTabsPanel** — replaced 'command' tab content with Dashboard
- **API** — added `PUT /api/data?resource=notifications&action=mark-all-read` handler

#### Bug Fixes (10 critical issues)

1. Duplicate Dashboard import line → removed
2. WidgetContainer constants path (`../../` → `../`)
3. Widgets constants path (`../` → `../../`)
4. Widgets api.js path (`../` → `../../`)
5. QuickActionsWidget missing WidgetContainer import → added
6. QuickTagRow missing `inputVal` state → added `useState('')`
7. NotificationWidget API call signature → `list(false, 20)`
8. TodoSummaryWidget invalid status `'active'` → fetch all, filter client-side
9. QuickTagRow S import inadvertently removed → restored
10. QuickActionsWidget unused S import → removed

#### Integration

- TheBrain.jsx: imported BrainDumpPanel, added `modal === 'brain-dump'` rendering

#### Key Files Created/Modified

- New: WidgetContainer.jsx, Dashboard.jsx, 4 widget files
- Modified: BrainTabsPanel.jsx (command tab), TheBrain.jsx (BrainDumpPanel modal), api/\_lib/handlers/notifications.js (bulk action)

#### Verification

- Build: npm run build ✓
- Dev server: clean start, no errors
- All quick actions verified: task modal, BrainDumpPanel modal, workflows tab, idea modal, project modal

---

### U1-02: Widget Registry & State Management ✅

**Summary:** `U1-02-SUMMARY.md` (registry, drag-drop, settings)

#### Deliverables

- **useWidgetState hook** — localStorage persistence, widgetOrder, widgetStates, reorder/toggle/visibility methods
- **WidgetRegistry** — central registration with metadata, lazy-load ready
- **WidgetDragHandle** — HTML5 drag-and-drop handle component
- **WidgetContainer** — extended with drag-drop target support, visual feedback on drag-over
- **Dashboard** — dynamic rendering, drag-drop reordering, settings panel (visibility toggles + reset), integrates WidgetRegistry

#### Integration

- Widgets rendered via registry lookup, not hardcoded
- Settings panel with live widget state updates
- Layout persists across browser sessions

#### Verification

- Build: npm run build ✓
- Manual QA: drag-drop, collapse/expand, visibility toggles, reset all working

---

### U1-03: Main Navigation & Inner Tab Container

### U1-04: Enhanced Brain Dump Panel

### U1-05: Project Card & Project Grid

---

## 📌 Phase S2: Smart Dump Reconciliation & UI Polish

**Status:** ⏳ PENDING (planned post-U1)  
**Plans:** 1 (S2-01)  
**Rationale:** Phase S1 delivered the Smart Dump engine (BrainDumpPanel, auto-categorize, auto-linking) but it remains under-exposed in the UI. This phase will:

- Integrate BrainDumpPanel into main workflow (e.g., Hub → Dump tab)
- Add "Parse Dump" button with progress UI
- Display extracted tasks/notes/staging items with reviewBeforeCreate option
- Surface domain suggestions and project matching Confidence scores
- Add bulk actions (approve all, edit, discard)
- Wire synthesis worker for pending_synthesis items
- Test with real chat/email dumps; refine extraction heuristics

**Triggers:** After Phase U1 dashboard stabilizes; user requests full dump→REL pipeline testing.

---

## Phase 10: Tag System Unification (v2.0)

**Status:** ✅ COMPLETE  
**Plans:** 3/3 completed (10-01, 10-02, 10-03)  
**Plan files:** `.planning/phases/10-tag-unification/10-0*-PLAN.md`

### 10-01: Data Migration and Deprecation of entity_tags ✅

- Migrate all entity_tags data to rel_entity_tags.
- Ensure parent rel_entities exist for all taggable types (areas/goals created on-the-fly).
- Standardize URIs to `brain://` scheme.
- **Tasks:** Migration script, refactor useTagOps to URI-based, update BrainTabsPanel context, add listRelEntityTags API, update TheBrain bootstrap.
- **Delivered:** `scripts/migrate-entity-tags.js` rewritten with proper URI handling and parent entity creation.

### 10-02: API and Hook Migration to URI-based tagging ✅

- Remove all references to `entity_type`+`entity_id` in tag APIs.
- Update handlers to accept `entity_uri` (rel_entity_tags).
- Remove deprecated `attachByName` and `listEntityTags` from frontend API layer.
- **Delivered:** All tag operations now use `tagsApi.attachByUri()` and `tagsApi.detachByUri()`. Legacy APIs removed from `src/api.js`. Handler for `rel-entity-tags` fully operational.

### 10-03: Complete Removal of Legacy Infrastructure ✅

- Drop `entity_tags` table via migration (v43 already defined in migrate.js).
- Remove `entity-tags` API handlers and routes.
- Clean up cache keys and any remaining references.
- **Delivered:** `api/data.js` route `'entity-tags'` removed. Handler block removed from `entities.js`. Cache default collection renamed to `relEntityTags`. Build passes, tests passing (76).

### Canonical URI Scheme (Phase 10 Standard)

All core UI entities now use `brain://` scheme for taggability and consistency:

| Entity  | URI Pattern                               |
| ------- | ----------------------------------------- |
| Project | `brain://project/{id}`                    |
| Staging | `brain://staging/{id}`                    |
| Idea    | `brain://idea/{id}`                       |
| Area    | `brain://area/{id}`                       |
| Goal    | `brain://goal/{id}`                       |
| File    | `brain://project/{projectId}/file/{path}` |
| Task    | `task:{id}` (legacy)                      |

Base REL types (Note, Person, Organisation, Asset, Campaign, Revenue_Event, Review, Metric) continue to use colon-delimited URIs (e.g., `note:domain:id`).

### Key Files Modified

- `src/hooks/useTagOps.jsx` — buildEntityUri now returns brain:// URIs
- `src/api.js` — removed legacy tag methods; kept only attachByUri, detachByUri, listRelEntityTags
- `api/_lib/handlers/entities.js` — rel-entity-tags handler; removed entity-tags block; added rel_entity creation for Area/Goal
- `api/data.js` — removed 'entity-tags' route mapping
- `scripts/migrate-entity-tags.js` — comprehensive rewrite
- `scripts/migrate.js` — v43 already planned to drop entity_tags
- `src/App.jsx` — loads relEntityTags
- `src/TheBrain.jsx` — duplicate fix; reloadEntityTags added; tagsApi import
- `src/cache.js` — default collection renamed
- `api/projects.js` — project URI brain://project/${id}
- `api/_lib/handlers/staging.js` — staging URI and project link both brain://
- Documentation: `docs/REL_INDEX.md`, `SYSTEM_REFERENCE_V2.md`, `.planning/codebase/ARCHITECTURE.md`, `src/uri.js`

---

_Last updated: 2026-04-25_
