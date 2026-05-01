# House Cleaning Session: Documentation & Dependency Mapping System

> **Goal:** Establish a living, maintainable system for understanding "what code does what" and "what depends on what" to eliminate back-and-forth, reduce mistakes, and accelerate development.
>
> **Status:** Planning Phase — awaiting user approval
> **Created:** 2026-05-01
> **Alignment:** BRAIN_ARCHITECTURE_ANCHOR.md: yes — System hygiene enables Brain as boss by making dependencies visible and documented. BRAIN_WORKER_CONTRACT v1.3: yes — Clear module boundaries keep workers subordinate.

---

## Problem Statement

The project has exhaustive architectural documentation (ANCHOR, CONTRACT, SYSTEM_REFERENCE_V2, REL_INDEX, DEVELOPMENT_DISCIPLINE) but lacks:

1. **Code-to-documentation traceability** — can't quickly find which file implements which feature
2. **Module responsibility map** — unclear boundaries between Brain/Worker/UI/Utility layers
3. **Dependency graph visualization** — hard to see what breaks if we change X
4. **Reusable components catalog** — rediscovering patterns, duplicate implementations
5. **Living docs that match reality** — planning docs out of sync with actual code

**Symptoms observed:**
- "Where is the code that handles Y?" → 20 minutes of grep/searching
- "What depends on this function?" → guessing, then breaking things
- "Is this component used anywhere?" → uncertainty, orphaned code accumulates
- Ctxo tools available but underutilized — not part of standard workflow
- Ticket queue drift (PAIN_LOG shows desynchronization) — docs not reflecting reality

---

## Solution: Four-Pillar System

### Pillar 1 — Ctxo-Enabled Development Workflow

**Problem:** Ctxo is installed but not integrated into daily routine.

**Solution:** Mandate Ctxo pre-change and post-change checks, establish baseline index.

**Actions:**
1. Run `ctxo_get_symbol_importance --limit 10` to identify critical symbols
2. Run `ctxo_get_changed_symbols` to see what changed recently (verify drift)
3. For any change, run `ctxo_get_blast_radius --symbolId "file::symbol"` BEFORE modifying
4. After changes, run `ctxo_find_dead_code` to catch orphaned additions
5. Document all Ctxo findings in session summaries

**Deliverables:**
- Update `DEVELOPMENT_RITUAL.md` with explicit Ctxo command checklist
- Add Ctxo verification to Anti-Drift checklist
- Create one-liner wrapper script for common Ctxo queries

---

### Pillar 2 — CODE_ATLAS.md: Living Code Dictionary

**Problem:** No single place to answer "What implements X?" or "Where is Y used?"

**Solution:** Create a canonical CODE_ATLAS.md that maps features → files → symbols → REL types, with Ctxo queries embedded.

**Structure:**

```markdown
# CODE ATLAS — Project Code Dictionary

## 1. Feature → Implementation Map

| Feature                 | Primary Module               | Key Symbols (Ctxo)                                 | Related Files                              | REL Types Affected   |
| ----------------------- | ---------------------------- | -------------------------------------------------- | ------------------------------------------ | -------------------- |
| Task creation modal     | UI: BrainTabsPanel           | `BrainTabsPanel::openTaskModal`                   | TheBrain.jsx, TasksPanel.jsx               | Task                 |
| TASKS.md sync           | Sync: tasksMdSync            | `syncTasksToMd`, `syncMdToTasks`                  | src/utils/tasksMdSync.js                   | Task                 |
| Synthesis worker        | Worker: synthesisWorker      | `runSynthesisWorker`, `chunkChat`                 | src/synthesisWorker.js, src/lib/chunking.js| Chat, Task, Note, Goal|
| Deduplication           | Engine: deduplicationEngine  | `checkDuplicates`, `performMerge`                 | src/deduplicationEngine.js                 | rel_entities         |
| REL graph explorer      | UI: RelExplorerPanel         | `getGraphData`, `getVisualState`                  | src/relExplorer.js, RelExplorerPanel.jsx  | All entity types     |
| Worker polling          | API: worker endpoint         | `poll`, `assignJob`                               | api/worker.js, api/workflow-job.js         | workflow_instances   |

## 2. Module Responsibility Map

### Brain Layer (Decision & Orchestration)
- `src/TheBrain.jsx` — main state container, context provider
- `src/contexts/` — React contexts (UserContext, etc.)
- `src/workflows.js` — workflow definitions (JSON)
- `src/entityGraph.js` — REL graph queries
- `src/memory.js` — persistent memory
- `src/temporalGovernance.js` — time-based logic
- `src/workflowLearning.js` — adaptive workflow updates

**Rule:** Brain only — no file operations, no external API calls. Pure decision + orchestration.

### Worker Layer (Execution)
- `src/synthesisWorker.js` — Smart Dump intake engine
- `src/agentFunctions.js` — agent tool definitions
- `src/lib/chunking.js` — text chunking utility
- Worker scripts: `openclaw-worker.js`, `simple-worker-example.js`

**Rule:** Workers execute; Brain decides. Workers never create permanent REL entities.

### API Layer (Request Handlers)
- `api/data.js` — main data router
- `api/_lib/handlers/*.js` — resource-specific handlers
- `api/projects.js` — project CRUD
- `api/agents.js` — agent execution endpoint
- `api/workflow-job.js` — job queue handler

**Rule:** Thin handlers — validate → service → respond. No business logic in handlers.

### Frontend UI (Presentation)
- `src/components/` — React components
- `src/components/panels/*.jsx` — main panel views
- `src/components/SmartDumpPanel/*.jsx` — synthesis UI
- `src/hooks/*.js` — reusable React hooks

**Rule:** UI renders state; never contains business logic. All logic in hooks/utils/services.

### Utilities & Services
- `src/utils/*.js` — pure functions, sync utilities
- `src/lib/*.js` — library code (chunking, settings schema)
- `src/api.js` — frontend API client
- `src/cache.js` — caching layer

## 3. Reusable Component Catalog

### Hooks (Reusable Logic)
| Hook | Purpose | Used By | Consumers |
|------|---------|---------|-----------|
| `useTaskOps` | Task CRUD + REL sync | TasksPanel, BrainTabsPanel | 3 components |
| `useSessionOps` | Session/chat management | BrainTabsPanel, HubEditor | 2 components |
| `useProjectLifecycle` | Project creation/bootstrap | BrainTabsPanel, BootstrapWizard | 2 components |
| `useStagingOps` | Staging area CRUD | BrainTabsPanel, StagingTab | 2 components |
| `useTagOps` | Tag management (REL-only) | QuickTagRow, MetadataEditor | 4 components |
| `useDataSync` | Background polling sync | SynthesisInboxTab, SmartDumpPanel | 3 components |
| `useAI` | LLM provider abstraction | ProviderTest, SmartDump | 2 components |

### Utility Functions (Cross-Cutting)
| Utility | Description | Consumers |
|---------|-------------|-----------|
| `buildEntityUri(type, id)` | Consistent URI builder | All handlers, utils |
| `tasksMdSync` module | Bidirectional TASKS.md ↔ DB | relApprove handler, synthesisWorker |
| `smartDump` module | Dump parsing + LLM synthesis | SmartDumpPanel, synthesisWorker |
| `deduplicationEngine` | 4-layer dedup + merge | synthesisWorker, ReviewTab |
| `contradictionResolver` | Detect + resolve conflicts | synthesisWorker, ReviewTab |

### UI Components (Reusable Building Blocks)
| Component | Role | Variants | Props |
|-----------|------|----------|-------|
| `EntityApprovalCard` | Single entity review | Task, Note, Goal, Metric | entity, onApprove, onDismiss, onEdit |
| `PendingChatCard` | Queued synthesis item | Chat preview | chat, previewChunks, onProcess |
| `ProjectDropdown` | Project selector | read-only / editable | value, onChange, locked |
| `SynthesisStatusWidget` | Dashboard widget | Synthesis stats | pendingCount, reviewCount, lastRun, cost |

## 4. Dependency Graph (Selected Critical Paths)

### Task Creation → DB → TASKS.md Sync
```
BrainTabsPanel (click "Add Task")
  → useTaskOps.addTask()
    → POST /api/tasks
      → api/_lib/handlers/tasks.js::createTask()
        → INSERT INTO tasks
        → INSERT INTO rel_entities (type=Task)
        → queueSync() → src/utils/tasksMdSync.js::syncTasksToMd()
          → project_files UPSERT (TASKS.md)
```

**Ctxo blast radius:** `BrainTabsPanel`, `useTaskOps`, `tasks handler`, `tasksMdSync` — all must be in sync.

### Synthesis: Capture → Chunk → LLM → Dedup → Contradiction → Entity
```
SmartDumpPanel.CaptureTab (submit)
  → POST /api/data?resource=brain-capture
    → api/_lib/handlers/notes.js::createChat()
      → INSERT Chat (status=pending_synthesis)
        → synthesisWorker.runSynthesisWorker() [polled]
          → chunkChat() (src/lib/chunking.js)
            → cascadeLLMCall() (providers.js)
              → parse → deduplicationEngine.checkDuplicates()
                → deduplicationEngine.performMerge() OR createDerivedEntity()
                  → contradictionResolver.check() (if enabled)
                    → INSERT rel_entities + rel_entity_links
                      → queueSync() → TASKS.md update
```

**Critical dependencies:** chunking → providers → dedup → contradiction → entity creation — all transactionally linked.

### Task Approval → REL → TASKS.md
```
ReviewTab (click Approve)
  → relApprove handler
    → UPDATE rel_entities.status = 'approved'
      → ensure tasks row exists (create if REL-only)
        → queueSync() → tasksMdSync.syncTasksToMd()
          → project_files UPDATE (TASKS.md content)
```

---

## 5. Data Flow Reference

### Frontend → Backend → DB → Worker → Frontend (Synthesis)

```
1. Frontend: SmartDumpPanel.CaptureTab captures text + project
2. API: brain-capture → creates Chat entity (rel_entities, status=pending_synthesis)
3. DB: Chat row + chunks stored in synthesis_chunks (async)
4. Worker: synthesisWorker polls GET /api/worker?action=poll
5. Brain: returns Execution Package with Chat chunks, user settings
6. Worker: chunks → cascadeLLMCall → parse → dedup → contradiction
7. Worker: POST /api/worker-callback with Result Package (entities created)
8. Brain: callback handler inserts rel_entities, links, updates Chat status
9. Frontend: polling GET /api/data?resource=smart-dump-queued refreshes
10. User: ReviewTab approves → relApprove → TASKS.md sync
```

**Key invariant:** Brain creates all permanent REL entities. Worker proposes with temp IDs only.

---

## 6. Brain-Worker Boundary Checklist

Before modifying any file, verify:

| File/Module | Belongs To | Must NOT Contain | Typical Symbols |
|-------------|------------|------------------|-----------------|
| `src/TheBrain.jsx` | Brain | LLM calls, file writes | State, context, orchestration |
| `src/workflows.js` | Brain | External API calls | Workflow definitions |
| `src/synthesisWorker.js` | Worker | Direct DB writes (except temp tables) | chunkChat, runSynthesisWorker, LLM calls |
| `src/agentFunctions.js` | Worker | Workflow logic | Tool definitions (shell, file, web) |
| `api/_lib/handlers/*.js` | Brain (API = Brain proxy) | Business logic spread across | Request validation, DB ops, responses |
| `src/components/*.jsx` | UI (stateless) | State management, business rules | Render functions, event handlers (delegate) |

**Red flags (drift):**
- Worker code creating permanent `rel_entities` directly (violation)
- UI component containing LLM calls (violation)
- API handler making decisions that should be in Brain layer (violation)

---

## 7. Common Reuse Patterns

### Pattern: Dual-write to tasks + rel_entities
```javascript
// ALWAYS use this pattern for Task creation:
1. INSERT INTO tasks (UI-facing table)
2. INSERT INTO rel_entities (graph) WITH type='Task' AND domain='action_item'
3. Link them via entity_link (optional but recommended)

// Found in: tasks handler, synthesisWorker.createDerivedEntity()
// DO NOT create Task by only writing to one table.
```

### Pattern: Status transitions for REL entities
```javascript
// Standard lifecycle:
pending_synthesis → llm_extracted → auto_approved (if confidence ≥ threshold)
                                   → approved (human clicks Approve)
                                   → dismissed (human clicks Dismiss)
                                   → contradiction_flagged (if conflict detected)
                                   → low_confidence (if below threshold)

// State diagram in code: synthesisWorker.js::processChunk()
```

### Pattern: Debounced file sync
```javascript
// Use queueSync() pattern from tasksMdSync.js:
const queueSync = debounce(() => {
  // read file → parse → upsert DB → update file
}, 2000);

// Trigger on: task approval, task completion, periodic cron, manual button
// NEVER trigger on every keystroke or autosave
```

### Pattern: Project-scoped filtering
```javascript
// Whenever displaying entities, filter by project_uri:
const filtered = entities.filter(e =>
  e.project_uri === currentProject || isGlobalView
);

// Exception: Global views (Work → Synthesis tab, Admin panel) show all projects
```

---

## 8. Ctxo Command Cheat Sheet

### Before Changing Anything
```bash
# What symbols will be affected?
ctxo_get_blast_radius --symbolId "src/TheBrain.jsx::openTaskModal"

# Who imports/uses this?
ctxo_find_importers --symbolId "src/utils/tasksMdSync.js::syncTasksToMd"

# What is this symbol's full dependency closure?
ctxo_get_logic_slice --symbolId "src/synthesisWorker.js::runSynthesisWorker" --level 3
```

### After Making Changes
```bash
# Did I break any importers?
ctxo_get_changed_symbols --since HEAD~1

# Did I create dead code?
ctxo_find_dead_code --includeTests false
```

### Understanding a Feature
```bash
# Find relevant symbols by keyword
ctxo_get_ranked_context --query "task sync" --tokenBudget 3000

# Get full context for a symbol including history
ctxo_get_context_for_task --symbolId "src/utils/tasksMdSync.js" --taskType "extend"

# Check change history for stability
ctxo_get_change_intelligence --symbolId "src/TheBrain.jsx"
ctxo_get_why_context --symbolId "src/TheBrain.jsx::openTaskModal" --maxCommits 5
```

### System Health
```bash
# Top 10 most important symbols (high PageRank = heavily depended upon)
ctxo_get_symbol_importance --limit 10

# architectural layer check
ctxo_get_architectural_overlay --layer "Brain"
```

---

## 9. House Cleaning Session Agenda (4 hours)

### Phase 1: Baseline Audit (1 hour)

1. **Run Ctxo baseline snapshot**
   - `ctxo_get_symbol_importance --limit 20` → identify critical symbols
   - `ctxo_get_changed_symbols --since HEAD~10` → recent drift check
   - `ctxo_find_dead_code --includeTests false` → orphaned code inventory
   - Save outputs to `.planning/sessions/2026-05-01-ctxo-baseline/`

2. **Cross-check documentation vs code**
   - Compare CODE_ATLAS (to be created) against actual file structure
   - Identify undocumented modules (files with no entry in ATLAS)
   - Identify over-documented ghosts (docs mention files that don't exist)

3. **Gap analysis**
   - Which critical symbols lack documentation?
   - Which documented features are broken or un-implemented?
   - Which modules have high change churn (from Ctxo change intelligence)?

**Output:** Audit report in `.planning/sessions/2026-05-01-audit/`

---

### Phase 2: CODE_ATLAS.md Construction (1.5 hours)

1. **Create CODE_ATLAS.md** in project root (canonical location)
2. **Populate Feature → Implementation Table** using:
   - Ctxo `get_ranked_context` for each major feature
   - grep search for key terms (task, synthesis, workflow, staging, review)
   - Manual verification of each entry
3. **Module Responsibility Map** — classify every directory:
   - `src/` → Brain / Worker / UI / Utils / Lib / Hooks
   - `api/` → Handler layer, map each handler to resource
   - `components/` → UI component tree (who contains whom)
4. **Reusable Catalog** — enumerate:
   - All React hooks with usage count (grep for `use*`)
   - All utility functions exported from `src/utils/`
   - All UI components with prop types documented
5. **Dependency Graph (selected critical paths)** — document 5-7 key flows:
   - Task lifecycle (create → complete → sync)
   - Synthesis pipeline (capture → review → approve)
   - Workflow execution (start → worker → callback → completion)
   - Staging → Review → Project flow
   - File save → REL entity creation

**Output:** Complete CODE_ATLAS.md with Ctxo query references for each entry

---

### Phase 3: Process Integration (0.5 hour)

1. **Update DEVELOPMENT_RITUAL.md** with Ctxo commands as mandatory steps
2. **Create Ctxo wrapper script** (`.kilo/bin/ctxo-check-before-change`) that runs blast radius + importers automatically for a given symbol
3. **Add CODE_ATLAS.md to canonical documents list** in DEVELOPMENT_DISCIPLINE.md
4. **Update Anti-Drift Checklist** to include: "Ctxo blast radius run? Symbol documented in CODE_ATLAS?"

**Output:** Updated process docs + helper script

---

### Phase 4: Immediate Action Items (1 hour)

1. **Fix any critical violations discovered in audit** (Brain-Worker boundary breaches, missing status transitions, etc.)
2. **Update PAIN_LOG.md** with findings (undocumented code, orphaned files, drift)
3. **Create follow-up tickets** for non-critical issues found (e.g., "U1-04-99: Document synthesisWorker chunking strategies")
4. **Re-index Ctxo** if needed (if tools seemed out of date) — consult Ctxo docs for re-index command
5. **Commit** the CODE_ATLAS.md and process updates as infrastructure work

**Output:** Cleaned codebase, updated docs, actionable follow-up tickets

---

## Expected Outcomes

After this session:

- **Any developer** (human or AI agent) can answer "Where is X?" in <30 seconds using CODE_ATLAS
- **Before any change**, blast radius is known and documented
- **Dead code** is identifiable and removable
- **Reusable patterns** are cataloged and discoverable
- **Ctxo tools** become part of standard pre-flight checklist
- **Documentation drift** caught early via mandatory cross-checks

**Measurables:**
- Time to locate a feature implementation: ↓ from ~20min to <2min
- Breakage from unintended side-effects: ↓ (blast radius checked)
- Duplicate implementations: ↓ (catalog reveals existing patterns)
- Session overhead (Ctxo time): ~2min per change (payoff: fewer bugs)

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| CODE_ATLAS becomes stale | Medium | Update checklist item: "Did you update ATLAS?" on every session; treat ATLAS as code — review in PRs |
| Ctxo index out of sync | High | Run `ctxo_reindex` if any command returns stale data; add to session start ritual |
| Scope creep (try to fix everything) | High | Strict timeboxing; log issues to PAIN_LOG, don't fix mid-session unless critical |
| Resistance ("too much process") | Medium | Show before/after time savings; tools run in seconds, pay off in minutes saved |

---

## Success Criteria

- ✅ CODE_ATLAS.md exists with at least 50 feature entries, all verified with Ctxo
- ✅ All 5 major data flows documented with step-by-step dependency chains
- ✅ Ctxo commands are run and logged for at least 3 sample changes (test run)
- ✅ DEVELOPMENT_RITUAL.md updated with Ctxo pre-flight checklist
- ✅ Dead code audit completed; orphaned files identified (not necessarily removed yet)
- ✅ PAIN_LOG updated with all findings from audit
- ✅ Follow-up tickets created for non-critical issues (e.g., "document obscure utility function")
- ✅ Anti-Drift checklist extended with documentation verification step

---

## Next Steps

1. **Await user approval** — review plan, suggest adjustments
2. **Begin Phase 1** — run Ctxo baseline, collect data
3. **Iterative ATLAS building** — populate as findings emerge
4. **Wrap with process updates** — ensure sustainability
5. **Handoff** — updated docs, ready for accelerated development
