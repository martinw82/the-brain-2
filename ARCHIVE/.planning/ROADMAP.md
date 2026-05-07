# Roadmap: The Brain 2.0

**Created:** 2026-04-06  
**Granularity:** fine (8-12 phases)  
**Coverage:** 24/24 v1 requirements mapped ✓

## Phases

- [x] **Phase 1: REL System Unification** — Bridge user tags and project assets to REL graph ✅ (completed 2026-04-06)
- [x] **Phase 2: Workflow State Persistence** — Database-backed workflow state with checkpointing ✅ (completed 2026-04-07)
- [x] **Phase 3: Workflow Retry & Timeout** — Retry logic, dead letters, timeout handling ✅ (completed 2026-04-07)
- [x] **Phase 4: DAG Execution Engine** — Conditional edges and parallel branch support ✅ (completed 2026-04-07)
- [x] **Phase 5: Workflow Builder UI** — Visual drag-drop workflow definition interface ✅ (completed 2026-04-08)
- [x] **Phase 6: AI Provider Stability** — Retry, health checks, cost guardrails ✅ (completed 2026-04-08)
- [x] **Phase 7: Entity Context Injection** — REL graph queries injected into AI steps ✅ (completed 2026-04-08)
- [x] **Phase 8: Provider Diagnostics UI** — Expanded diagnostics and monitoring ✅ (completed 2026-04-08)

---

### 🔧 v1.1 Tuning & Bug Fixes

_Next: Fine-tune and debug known issues before production-ready phases_

---

## Phase Details

### Phase 1: REL System Unification

**Goal:** All project assets and user tags are discoverable through the REL entity graph  
**Depends on:** Nothing  
**Requirements:** REL-01, REL-02, REL-03, REL-04, REL-05  
**Status:** ✅ COMPLETE (2026-04-06)
**Success Criteria** (what must be TRUE):

1. Any file created in project automatically appears as REL entity with metadata
2. User-created tags sync bidirectionally to REL entity tags (change in either system reflects in both)
3. File metadata changes propagate to REL entity metadata automatically
4. Graph queries return ALL entities matching criteria, not just workflow outputs
5. Lineage and dependency queries work across all project asset types
   **Plans:** 1 plan (01-01-PLAN.md)

Plans:

- [x] 01-01-PLAN.md — REL System Unification: Bridge user files, staging items, and tags to REL entity graph

**UI hint:** no

### Phase 2: Workflow State Persistence

**Goal:** Workflow instances survive cold starts and Worker restarts  
**Depends on:** Phase 1  
**Requirements:** WF-01  
**Status:** ✅ COMPLETE (2026-04-07)
**Success Criteria** (what must be TRUE):

1. Running workflow resumes from exact step on cold start
2. Step outputs persist to database after each completion
3. Workflow metadata (name, status, created_at, updated_at) stored in DB
4. Can query all workflow instances and their current state
   **Plans:** 4 plans (02-01, 02-02, 02-03, 02-04)
   **UI hint:** no

Plans:

- [x] 02-01-PLAN.md — Step output persistence with last_activity_at tracking
- [x] 02-02-PLAN.md — Workflow state query interface
- [x] 02-03-PLAN.md — Manual pause/resume and orphan detection
- [x] 02-04-PLAN.md — Workflow instance state queries and cold-start resume

### Phase 3: Workflow Retry & Timeout

**Goal:** Failed workflow steps are handled gracefully with configurable retry and timeout  
**Depends on:** Phase 2  
**Requirements:** WF-02, WF-03, WF-04  
**Success Criteria** (what must be TRUE):

1. Failed steps retry automatically with exponential backoff (configurable)
2. Permanently failed steps move to dead letter queue after max retries
3. Long-running steps timeout after configured duration with clear error
4. Retry count and last error visible in workflow state
   **Plans:** 3/3 plans complete
   **UI hint:** no

Plans:

- [x] 03-01-PLAN.md — Retry logic with exponential backoff
- [x] 03-02-PLAN.md — Dead letter queue for permanently failed steps
- [x] 03-03-PLAN.md — Timeout handling and two-tier pause system

### Phase 4: DAG Execution Engine

**Goal:** Workflows support conditional branching and parallel execution  
**Depends on:** Phase 3  
**Requirements:** WF-05  
**Success Criteria** (what must be TRUE):

1. Workflows define edges with conditions (if X then Y else Z)
2. Parallel branches execute concurrently and merge on completion
3. Cycle detection prevents infinite loops
4. Execution path logged for debugging
   **Plans:** 2 plans (04-01, 04-02)  
   **UI hint:** no

Plans:

- [x] 04-01-PLAN.md — DAG schema and API handlers (complete)
- [x] 04-02-PLAN.md — DAG execution engine in workflow runner (complete)

### Phase 5: Workflow Builder UI

**Goal:** Non-technical users can create and modify workflows visually with full DAG support, inputs, outputs, capabilities, and version history  
**Depends on:** Phase 4  
**Requirements:** WFU-01, WFU-02, WFU-03, WFU-04, WFU-05, WF-01, WF-05  
**Status:** ✅ COMPLETE (2026-04-08)
**Success Criteria** (what must be TRUE):

1. User can drag-drop workflow steps onto canvas
2. User can reorder steps by dragging
3. Step properties editable in side panel (name, description, execution_location, capability, outputs)
4. **NEW:** Visual edge editor for DAG workflow (conditional, parallel branches)
5. **NEW:** Workflow input parameters (text, select, checkbox, date) with conditional flow
6. **NEW:** Step output definitions (file, format, path)
7. **NEW:** Capability dropdown from existing list + add new capability
8. **NEW:** Version history with rollback
9. Workflows save to database and load from UI
10. User can import/export workflow JSON for sharing
    **Plans:** 2 plans (05-01, 05-02)
    **UI hint:** yes

**Known Limitations (Future Sprint):**

- Visual DAG canvas (drawing edge lines between nodes) - deferred to future phase
- Branch step assignment UI - steps can be created but assigning to specific branches needs enhancement

Plans:

- [x] 05-01-PLAN.md — Base workflow builder with drag-drop, step properties, import/export
- [x] 05-02-PLAN.md — Expanded features: execution_location, step outputs, workflow inputs, capabilities, edge editor, version history

### Phase 6: AI Provider Stability

**Goal:** Reliable AI execution with retry logic, health checks, cost visibility, and granular provider tracking  
**Depends on:** Phase 4  
**Requirements:** AI-01, AI-02, AI-03, AI-05  
**Status:** ✅ COMPLETE (2026-04-08)
**Success Criteria** (what must be TRUE):

1. API failures trigger automatic retry (3 attempts with backoff)
2. Pre-flight check verifies provider availability before workflow starts
3. **Estimated cost displayed** for each AI step before execution (using token cost formula)
4. **Actual cost tracked** per step execution (logged for analytics)
5. Cost guardrails prevent runaway spending (max per workflow configurable)
6. Provider cascade automatically falls back if primary fails
7. **Brain steps** can select preferred_provider (default or specific model)
8. **Worker responses** include provider_used field for accountability
9. **DAG branch enhancement:** Steps can be assigned to specific branch paths
10. **Trust Gate integration:** Branch selection can be routed through trust gate for human choice
    **Plans:** 3/3 plans complete ✅
    **UI hint:** yes

**Plans:**

- [x] 06-01-PLAN.md — Cost estimation UI, provider dropdown for brain steps, branch path selector
- [x] 06-02-PLAN.md — Trustgate edge type, provider_used tracking, branch failure handling
- [x] 06-03-PLAN.md — Pre-flight health checks, cost guardrails, provider cascade fallback

### Phase 7: Entity Context Injection

**Goal:** AI steps receive relevant context from REL graph for smarter decisions  
**Depends on:** Phase 6  
**Requirements:** ECI-01, ECI-02, ECI-03, ECI-04  
**Status:** ✅ COMPLETE (2026-04-08)
**Success Criteria** (what must be TRUE):

1. AI step input automatically includes relevant entities from graph query
2. "What worked before" context available to AI for informed recommendations
3. Provenance trail shown for how AI reached conclusion (which entities influenced decision)
4. Query paths exposed for "best assets for X", "why this recommendation"
   **Plans:** 1/1 plan complete ✅
   **UI hint:** no

**Plans:**

- [x] 07-01-PLAN.md — Entity Context Injection: REL graph queries injected into AI steps

### Phase 8: Provider Diagnostics UI

**Goal:** Users can monitor AI provider health and diagnose issues  
**Depends on:** Phase 6  
**Requirements:** AI-04  
**Success Criteria** (what must be TRUE):

1. Dashboard shows all configured providers and their current status
2. Per-model test cards with live API validation
3. Historical usage stats (calls, costs, failures) visible per provider
4. Quick actions: test, disable, reorder cascade
   **Plans:** 1/1 plans complete
   **UI hint:** yes

Plans:

- [x] 08-01-PLAN.md — Provider Diagnostics UI dashboard with Overview, Test, History tabs

---

## Phase 9: REL Hardening & Memory Architecture

**Goal:** Hardened REL system with smart data ingestion, synthesis workers, temporal governance, and visualization
**Depends on:** Phase 8
**Requirements:** NEW (REL-06, REL-07, REL-08, REL-09, REL-10, REL-11, REL-12)
**Status:** 📋 PENDING
**Success Criteria** (what must be TRUE):

1. **L0/L1/L2 Foundation:** Entity metadata stores hierarchical summaries (l0_summary, l1_operational, l2_full); Fast Capture API (POST /api/rel/capture) creates pending entities
2. **Dual-Mode Smart Dump:** Structural processor maps directories to part_of links; Distiller processor does sliding window synthesis; Pre-flight cost estimation before LLM calls
3. **Synthesis Worker:** Background worker generates L0/L1 proposals for pending_synthesis items; UI shows 3-action review (Approve, Edit, Discard)
4. **Temporal Governance:** valid_from/valid_until on entity links; stale status based on age/trust; conflict detection for contradictions
5. **Optional Vector Depth:** Embedding generation for l0_summary (default OFF); graceful fallback to SQL/keyword search
6. **Smoke Tests:** Raw source → L2 → L1 → L0 trace; manual edit survival; valid_until hiding
7. **REL Explorer:** Force-graph visualization with depth limits, hide stale/low-importance toggles
   **Plans:** 7 plans (09-01 through 09-07)
   **UI hint:** yes

**Plans:**

- [ ] 09-01-PLAN.md — L0/L1/L2 Foundation & Fast Capture API
- [ ] 09-02-PLAN.md — Dual-Mode Smart Dump (Structural + Distiller) with Pre-flight Cost Estimate
- [ ] 09-03-PLAN.md — Synthesis Worker & "Needs Your Brain" Review UI
- [ ] 09-04-PLAN.md — Temporal Governance & Conflict Detection
- [ ] 09-05-PLAN.md — Optional Vector Depth (Background Only)
- [ ] 09-06-PLAN.md — Verification & Seed Data Ingestion
- [ ] 09-07-PLAN.md — REL Explorer Visualization

---

### Phase 10: Tag System Unification

**Goal:** Migrate all tag operations to REL-only, retire legacy `entity_tags` table and handlers
**Depends on:** Phase 1 (REL foundation), Phase 9 (REL Explorer UI)
**Status:** 📋 PENDING
**Success Criteria** (what must be TRUE):

1. All UI tag operations use URI-based `rel_entity_tags` exclusively
2. `entity_tags` table data migrated to `rel_entity_tags` and dropped
3. Legacy tag handlers and `entity_tags` API routes removed
4. QuickTagRow component replaced with REL-based tagging component
5. Ideas, Projects, Staging, Tasks, Goals, Areas all tag via REL
   **Plans:** 2 plans (10-01, 10-02)
   **UI hint:** yes

**Plans:**

- [ ] 10-01-PLAN.md — Data migration and deprecation of entity_tags
- [ ] 10-02-PLAN.md — UI tag component refactor (REL-based)

---

### Phase U1: UI Overhaul

**Goal:** Redesign UI with layered complexity, modular widgets, and improved navigation - addressing "ugly" and "can't see projects" issues  
**Depends on:** Nothing (new phase)  
**Requirements:** UI-01, UI-02, UI-03, UI-04, UI-05, UI-06, UI-07, UI-08, UI-09  
**Status:** 📋 PENDING
**Success Criteria** (what must be TRUE):

1. **Dashboard Redesign (UI-01, UI-02):** Main dashboard shows layered widgets with collapse/expand - notifications, todos, quick actions visible by default
2. **Widget System (UI-03, UI-04):** Modular widget components that can be rearranged, persisted layout
3. **Navigation Restructure (UI-05, UI-06):** Fewer main tabs (6), inner tab detail - "hybrid dashboard + project management workspace"
4. **BrainDump Integration (UI-07):** Enhanced BrainDumpPanel accessible from main nav, smart routing after extraction
5. **Projects View (UI-08, UI-09):** Card-based project grid with filtering, sorting, health scores - addresses "can't see projects clearly"
   **Plans:** 5 plans (U1-01 through U1-05)
   **UI hint:** yes

**Plans:**

- [ ] U1-01-PLAN.md — Dashboard Redesign with layered complexity
- [ ] U1-02-PLAN.md — Modular Widget System with drag-drop
- [ ] U1-03-PLAN.md — Navigation Restructure with inner tabs
- [ ] U1-04-PLAN.md — BrainDumpPanel Integration
- [ ] U1-05-PLAN.md — Projects View Upgrade

---

## Progress Table

| Phase                       | Plans Complete | Status   | Completed  |
| --------------------------- | -------------- | -------- | ---------- |
| 1. REL System Unification   | 1/1            | Complete | 2026-04-06 |
| 2. Workflow State Persist   | 4/4            | Complete | 2026-04-07 |
| 3. Workflow Retry & Timeout | 3/3            | Complete | 2026-04-07 |
| 4. DAG Execution Engine     | 2/2            | Complete | 2026-04-07 |
| 5. Workflow Builder UI      | 2/2            | Complete | 2026-04-08 |
| 6. AI Provider Stability    | 3/3            | Complete | 2026-04-08 |
| 7. Entity Context Injection | 1/1            | Complete | 2026-04-08 |
| 8. Provider Diagnostics UI  | 1/1            | Complete | 2026-04-08 |
| 9. REL Hardening & Memory   | 0/7            | Pending  | -          |
| U1. UI Overhaul             | 0/5            | Pending  | -          |

---

## Coverage Map

| Requirement | Phase    | Status   |
| ----------- | -------- | -------- |
| REL-01      | Phase 1  | Complete |
| REL-02      | Phase 1  | Complete |
| REL-03      | Phase 1  | Complete |
| REL-04      | Phase 1  | Complete |
| REL-05      | Phase 1  | Complete |
| WF-01       | Phase 2  | Complete |
| WF-02       | Phase 3  | Complete |
| WF-03       | Phase 3  | Complete |
| WF-04       | Phase 3  | Complete |
| WF-05       | Phase 4  | Complete |
| WFU-01      | Phase 5  | Complete |
| WFU-02      | Phase 5  | Complete |
| WFU-03      | Phase 5  | Complete |
| WFU-04      | Phase 5  | Complete |
| WFU-05      | Phase 5  | Complete |
| AI-01       | Phase 6  | Complete |
| AI-02       | Phase 6  | Complete |
| AI-03       | Phase 6  | Complete |
| AI-04       | Phase 8  | Complete |
| AI-05       | Phase 6  | Complete |
| ECI-01      | Phase 7  | Complete |
| ECI-02      | Phase 7  | Complete |
| ECI-03      | Phase 7  | Complete |
| ECI-04      | Phase 7  | Complete |
| REL-06      | Phase 9  | Pending  |
| REL-07      | Phase 9  | Pending  |
| REL-08      | Phase 9  | Pending  |
| REL-09      | Phase 9  | Pending  |
| REL-10      | Phase 9  | Pending  |
| REL-11      | Phase 9  | Pending  |
| REL-12      | Phase 9  | Pending  |
| UI-01       | Phase U1 | Pending  |
| UI-02       | Phase U1 | Pending  |
| UI-03       | Phase U1 | Pending  |
| UI-04       | Phase U1 | Pending  |
| UI-05       | Phase U1 | Pending  |
| UI-06       | Phase U1 | Pending  |
| UI-07       | Phase U1 | Pending  |
| UI-08       | Phase U1 | Pending  |
| UI-09       | Phase U1 | Pending  |

---

_Last updated: 2026-04-22_
