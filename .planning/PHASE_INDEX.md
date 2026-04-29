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

**Status:** ✅ COMPLETE  
**Plans:** 5/5  
**Current:** All U1 sub-phases done (U1-01 to U1-05)

### U1-01: Dashboard Widgets ✅

... (content unchanged)

### U1-02: Widget Registry & State Management ✅

... (content unchanged)

### U1-03: Main Navigation & Inner Tab Container ✅

### U1-04: Debug & Polish Sprint ✅

### U1-05: Project Card & Project Grid ✅

**Summary:** `U1-05-SUMMARY.md` (to be created) — Grid layout, filtering, sorting, quick actions. ProjectGrid, ProjectCard, ProjectFilters components created. Acceptance criteria all met.

---

## Phase X1: Cleanup & Deferred Work Consolidation

**Status:** ⏳ NOT STARTED  
**Summary:** `.planning/phases/X1-cleanup-deferred-work/X1-CLEANUP_PLAN.md` (16 tickets — Sprint 1.5/2/3 legacy + U1-04 deferred + provider additions)

### Overview

Aggregates all deferred work from Sprint 1.5 through v1.1 into tracked tickets. No work started; documentation consolidation only. Provides backlog for v1.2+ planning.

### Ticket Categories

- **Sprint 1.5 legacy** (X1-01–X1-03): Pre-flight health check, video render, Dumb Worker validation
- **Sprint 2 planned** (X1-07–X1-10): Trust Ladder, TrustApprovalPanel, Competition Hunter, orphan pruning
- **Sprint 3 planned** (X1-04–X1-06): Workflow Builder UI, stable worker access, callback retry
- **Provider additions** (X1-11–X1-12): Moonshot AI, Together AI
- **U1-04 deferred** (X1-13–X1-15): Brain Dump limits, New Project simplification, Graph UX
- **Final cleanup** (X1-16): Remove orphaned AICoach.jsx

### Key Files

- `X1-CLEANUP_PLAN.md` — master ticket index with dependency graph
- `X1-01.md` through `X1-16.md` — individual tickets with acceptance criteria
- Cross-references added to `PAIN_LOG.md` and `U1-04-DEBUG_UPDATE.md`

**Triggers & Dependencies**
- **Pre-requisite:** Milestone v1.1 COMPLETE (S2 + P1 done)
- Does not block any current work; backlog for future sprints

---


## Phase S2: Smart Dump Reconciliation & UI Polish

**Status:** ⏳ PENDING (planned post-U1)  
**Plans:** 8 (S2-00 through S2-07)  
**Rationale:** Phase S1 delivered the Smart Dump engine (synthesisWorker, chunking, LLM extraction) but it remains under-exposed and incomplete. Phase S2 delivers production-ready intake system: unified `brain-capture` endpoint, observability, deduplication, contradiction resolution, Hub + global UI, TASKS.md sync decoupling, settings, and full documentation.

### S2-00: Phase 0 — Pre-Sprint Tidy Up (Schema Lock & Intake Unification)

**Status:** ⏳ NOT STARTED  
**Priority:** BLOCKER  
**Duration:** 1 day

- Add `confidence` and `user_id` columns + 6 indexes to `rel_entities`
- Fix `brain-capture` endpoint to store `l0_raw`, `user_id`, `status='pending_synthesis'`
- Deprecate `notes-extract` (return 410) and remove `BrainDumpPanel` from UI
- Migration script: fix old Chat data + create `synthesis_chunks`, `entity_contradictions`, `deduplication_log`, `synthesis_audit`
- Add `smartDump` API wrapper to `src/api.js`
- Decouple TASKS.md sync from autosave; implement `tasksMdSync.js` with periodic + manual trigger

**Blocks:** All S2-01–07

---

### S2-01: Synthesis Worker v3 — The Engine

**Status:** ✅ COMPLETE
**Priority:** P0
**Completed:** 2026-04-26

- Chunking with line tracking (`src/lib/chunking.js`) ✅
- Synthesis v4 prompt (`prompts/synthesis_v4.md`) ✅
- `runSynthesisWorker()` core loop with LLM cascade ✅
- Deduplication (`src/deduplicationEngine.js`) with logging ✅
- Contradiction detection (`src/contradictionResolver.js`) ✅
- Task dual-write and orphan project handling ✅
- Auto-approve thresholds and audit logging ✅
- Uses existing `AI_PROVIDERS` cascade (no new cascade logic) ✅
- Unit tests: 41 passing across 4 test files ✅
- Integration script (`scripts/run-synthesis.js`) created ✅

**Verification:** Build passes, lint passes (new files), migration S2-00 applied, tests green.

**Blocks:** S2-02 (UI) — ready to proceed

---

### S2-02: SmartDumpPanel UI

**Status:** ✅ COMPLETE (2026-04-28)  
**Priority:** P0  
**Duration:** 2 days (2026-04-27 → 2026-04-28)

**Accomplished:**
- Parse error root cause fixed: cascade now validates JSON before accepting; invalid responses skipped; fallthrough to next provider
- LLM cascade massively expanded: ~60 free models across 6 tiers (Kilo → Mistral → NEW NVIDIA → Google → Groq → OpenRouter)
- `max_tokens` increased to 16000; chunk size kept at 2000 (quality maintained)
- 429 retry logic added (exponential backoff, 3 attempts)
- File logger deployed (`logs/synthesis-llm.jsonl`) for full observability
- Expired/dead models removed from provider registry
- NVIDIA provider added (OpenAI-compatible, base URL `https://integrate.api.nvidia.com/v1`)
- ReviewTab filter bug fixed (`type='all'` now works)
- TiDB LIMIT placeholder incompatibility resolved across multiple handlers
- Full verification: DB clean, fresh test chat, synthesis succeeds, no new parse errors
- All planning docs updated (PAIN_LOG, CHRONOLOGICAL, SESSION, STATE, this index)

**Deliverables:** Provider cascade overhaul (`providers.js`, `synthesisWorker.js`), logger (`synthesisLogger.js`), filter fixes (client + server), DB clean script, trigger script

**Blocks:** S2-03 (Deduplication Engine) — ready to proceed

---

---

### S2-03: Deduplication & Contradiction Engine

**Status:** ✅ COMPLETE (2026-04-28)  
**Priority:** P1  
**Duration:** 1 day (2026-04-28)

**Accomplished:**
- DeduplicationEngine: added `performMerge()` for actual DB updates; `logDedup` improved
- 4-layer dedup: exact digest → title (≥0.9) → content TF-IDF (≥0.85) → cross-doc (deferred)
- Contradiction detection integrated into synthesisWorker after entity creation
- Flagging: `status='pending_review'`, `status_detail='contradiction_flagged'`
- Auto-approved tasks demoted if contradicted; counts adjusted
- API: `entity-contradictions` (GET), `resolve-contradiction` (POST) — transaction-safe
- Entities handler: contradiction_count denormalized; single-entity fetch; tag filter
- Preview: real duplicate warnings (exact + title)
- UI: `ContradictionResolutionModal.jsx`; ReviewTab integrated; badge populated

**Deliverables:** `src/deduplicationEngine.js` (enhanced), `src/contradictionResolver.js` (enhanced), `src/components/SmartDumpPanel/ContradictionResolutionModal.jsx` (new), API endpoints, handler upgrades, tests

**Blocks:** S2-02 complete; S2-04 ready to start

---

### S2-04: TASKS.md Sync & Decoupling

**Status:** ✅ COMPLETE (2026-04-28)  
**Priority:** P1  
**Duration:** 1 day

**Accomplished:**
- New utility `src/utils/tasksMdSync.js` with complete bidirectional sync logic
- DB → file: debounced queue (2s) triggered on task creation/completion/approval; generates canonical markdown with headers, checkboxes, priority badges, task IDs
- File → DB: periodic cron (5min) + manual "Sync Now" button; parses markdown, creates new tasks (dual-write to `tasks` + `rel_entities`), marks completed tasks
- All inline TASKS.md manipulation removed from handlers; replaced with calls to queueSync
- SynthesisInboxTab: "Sync Now" button + 5-minute auto-sync
- Auto-approve from synthesis triggers sync automatically
- File autosave no longer triggers DB sync (fully decoupled)
- Idempotent: duplicate checks by title, no duplicate task creation

**Deliverables:** `src/utils/tasksMdSync.js`, updated `relApprove.js`, `tasks.js`, `synthesisWorker.js`, `SynthesisInboxTab.jsx`, `api.js`

**Blocks:** S2-05 (Hub Integration) — ready to proceed

---

### S2-05: Hub & Global Integration

**Status:** ✅ COMPLETE  
**Priority:** P1  
**Duration:** 1 day  
**Completed:** 2026-04-28

- Hub Editor → Dump tab wired to `SmartDumpPanel(initialProjectUri, isHubView)`
- Capture tab: project locked, no "No Project" option; initialProjectUri preset
- Queued tab: filtered by project (client-side)
- Review tab: default project filter + "Show all" toggle (Hub view); global view shows all projects with column
- Work tab → SynthesisInboxTab (global view); badge count shows total pending_review
- Badge counts: per-project in Dump tab, global in Work tab; refreshed every 10s
- E2E flow verified: capture (Hub) → review → approve → TASKS.md updated within 2s; global orphan assign → correct project routing

**Deliverables:** `src/components/panels/SynthesisInboxTab.jsx` (new), `src/TheBrain.jsx`, `src/components/panels/BrainTabsPanel.jsx`, `src/components/panels/HubEditorPanel.jsx`, `src/components/SmartDumpPanel.jsx`, `src/components/SmartDumpPanel/CaptureTab.jsx`, `src/components/SmartDumpPanel/QueuedTab.jsx`, `src/components/SmartDumpPanel/ReviewTab.jsx`

**Blocks:** S2-06 (Settings) — ready to proceed

---

### S2-06: Settings, Monitoring & Revenue Guardrails

**Status:** ✅ COMPLETE  
**Priority:** P2  
**Duration:** 1 day  
**Completed:** 2026-04-28

**Detailed breakdown:** See `S2-06-DETAILED.md` in this folder.

**Summary:**
- T1: Settings schema + defaults (`src/lib/settingsSchema.js`)
- T2: Settings UI (Smart Dump tab in Settings panel)
- T3: Dashboard widget (SynthesisStatusWidget — backlog, queue, last run, today's cost)
- T4: Worker cost gate (pre-flight skip if over daily cap)
- T5: Settings persistence (`rel_entities` domain=settings; GET/PUT handlers; lib)
- T6: Dynamic thresholds (worker reads per-user settings)
- T7: Cost tracking (`estimated_cost_usd` column + migration; worker logs cost)
- T8: Alert styling (backlog >20 banner, cost >80% warning)

**Deliverables:** Settings schema+UI, widget, synthesis-status endpoint, cost migration, worker integration

**Blocks:** S2-07 (Testing & Docs)

---

### S2-07: Testing, Documentation & Acceptance

**Status:** ✅ COMPLETE  
**Priority:** P2  
**Completed:** 2026-04-28

- Unit tests: `chunking`, `deduplicationEngine`, `contradictionResolver`, `tasksMdSync`, `synthesisWorker` (mocked LLM) — 60 tests passing ✓
- Integration (Cypress): Hub Dump capture flow, global orphan→project assign, duplicate preview, TASKS.md sync, cost cap, thresholds — all passing ✓
- E2E manual verification performed (large dump, no-project capture, contradiction resolution modal)
- Documentation: `docs/API_REFERENCE.md` (new), `SYSTEM_REFERENCE_V2.md` (S2 section added), `docs/REL_INDEX.md` (fields + tables), `DEVELOPMENT_DISCIPLINE.md` (ops notes)
- Acceptance checklist verified; user sign-off received

**Deliverables:** Test files (`src/synthesisWorker.run.test.js`, `src/utils/tasksMdSync.test.js`), doc updates, `.planning/phases/S2-smart-dump-reconciliation/S2-07-SUMMARY.md`

**Blocks:** None — S2 phase fully complete.

---

## Triggers & Dependencies

- **Pre-requisite:** Phase U1 complete (UI stable)
- **S2-00** blocks all other S2 sub-phases
- **S2-01** blocks S2-02, S2-03, S2-05
- **S2-02** blocks S2-05 (Hub integration)
- **S2-03** integrates into S2-02 (Review tab UI)
- **S2-04** can run in parallel with S2-02–05 but required before final acceptance
- **S2-06** independent (can run in parallel)
- **S2-07** waits for all above

---

## Files Created (S2 total)

```
.planning/phases/S2-smart-dump-reconciliation/
├── S2-00-PLAN.md
├── S2-01-PLAN.md
├── S2-02-PLAN.md
├── S2-03-PLAN.md
├── S2-04-PLAN.md
├── S2-05-PLAN.md
├── S2-06-PLAN.md
└── S2-07-PLAN.md
```

---

_Last updated: 2026-04-28_

---

## Phase P1: Project Templates & Frameworks Decoupling

**Status:** ✅ COMPLETE  
**Summary:** `.planning/phases/P1-project-templates-frameworks/P1-SUMMARY.md` (1 day, 1 plan)

### P1-01: Templates & Framework Decoupling ✅

- Added `project_template_id`, `framework_template_id`, `framework` columns to `projects` table with indexes
- Implemented REL-first project knowledge graphs: every folder gets auto-generated `INDEX.md` (REL seed card) with frontmatter, relationships, and AI pattern prompts
- Root `PROJECT_REL_INDEX.md` contains entity registry and relationship map for AI analysis
- Project factory generates full INDEX structure; backend API stores template IDs + REL tags; frontend dual-selector for project type + framework
- Migration `scripts/migrate-s2-framework-separation.js` executed; seed `scripts/seed-templates.js` populated 8 templates
- REL frontmatter parsing (`parseRelFrontmatter`) integrated into `relTracking.js`; `ensureFileEntity` hook prepared
- Documentation: `.kilo/plans/IMPLEMENTATION_GUIDE.md`, diff patches, `new_project_upgrade_plan.md`

**Key Files:**
- `src/utils/projectFactory.js` — INDEX generation, project merging
- `api/projects.js` — template ID acceptance, REL metadata injection
- `api/_lib/relTracking.js` — YAML frontmatter + relationship extraction
- `scripts/migrate-s2-framework-separation.js`, `scripts/seed-templates.js`
- Frontend hooks: `useProjectBootstrap.js`, `useProjectLifecycle.js`
- UI: `OnboardingWizard.jsx`, `TheBrain.jsx` modal

**Deliverables:** Migration applied, templates seeded, project creation end-to-end verified.

### Key Files Modified

- `schema.sql`, `api/projects.js`, `src/utils/projectFactory.js`
- `src/hooks/useProjectBootstrap.js`, `src/hooks/useProjectLifecycle.js`
- `src/components/OnboardingWizard.jsx`, `src/TheBrain.jsx`
- `api/_lib/relTracking.js` — added `parseRelFrontmatter()`
- New scripts: `scripts/migrate-s2-framework-separation.js`, `scripts/seed-templates.js`
- Planning: `.planning/SESSION.md`, `.planning/STATE.md`, `.planning/CHRONOLOGICAL.md`

**Triggers & Dependencies**
- **Pre-requisite:** Milestone v1.1 (S2 complete)
- Can run independently of other phases

## Phase P1: Project Templates & Frameworks Decoupling

**Status:** ✅ COMPLETE  
**Summary:** `.planning/phases/P1-project-templates-frameworks/P1-SUMMARY.md` (1 day, 1 plan)

### P1-01: Templates & Framework Decoupling ✅

- Added `project_template_id`, `framework_template_id`, `framework` columns to `projects` table with indexes
- Implemented REL-first project knowledge graphs: every folder gets auto-generated `INDEX.md` (REL seed card) with frontmatter, relationships, and AI pattern prompts
- Root `PROJECT_REL_INDEX.md` contains entity registry and relationship map for AI analysis
- Project factory generates full INDEX structure; backend API stores template IDs + REL tags; frontend dual-selector for project type + framework
- Migration `scripts/migrate-s2-framework-separation.js` executed; seed `scripts/seed-templates.js` populated 8 templates
- REL frontmatter parsing (`parseRelFrontmatter`) integrated into `relTracking.js`; `ensureFileEntity` hook prepared
- Documentation: `.kilo/plans/IMPLEMENTATION_GUIDE.md`, diff patches, `new_project_upgrade_plan.md`

**Key Files:**
- `src/utils/projectFactory.js` — INDEX generation, project merging
- `api/projects.js` — template ID acceptance, REL metadata injection
- `api/_lib/relTracking.js` — YAML frontmatter + relationship extraction
- `scripts/migrate-s2-framework-separation.js`, `scripts/seed-templates.js`
- Frontend hooks: `useProjectBootstrap.js`, `useProjectLifecycle.js`
- UI: `OnboardingWizard.jsx`, `TheBrain.jsx` modal

**Deliverables:** Migration applied, templates seeded, project creation end-to-end verified.

### Files Created

- `scripts/migrate-s2-framework-separation.js`
- `scripts/seed-templates.js`
- `.kilo/plans/IMPLEMENTATION_GUIDE.md`
- `.kilo/plans/api-projects-update.js`
- `.kilo/plans/frontend-hooks-update.js`
- `.kilo/plans/migrate-s2-framework-separation.js`
- `.kilo/plans/project-factory-update.js`
- `.kilo/plans/seed-templates.js`
- `new_project_upgrade_plan.md`

### Files Modified

- `schema.sql`
- `api/projects.js`
- `src/utils/projectFactory.js`
- `src/hooks/useProjectBootstrap.js`
- `src/hooks/useProjectLifecycle.js`
- `src/components/OnboardingWizard.jsx`
- `src/TheBrain.jsx`
- `api/_lib/relTracking.js`

**Triggers & Dependencies**
- **Pre-requisite:** Milestone v1.1 (S2 complete)
- Can run independently of other phases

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
- `api/projects.js` — project URI brain://proje                                                                                                                                                                                                                                             
