# THE BRAIN — Comprehensive Status & Roadmap

> **Last Updated:** 2026-04-25 (U1-03 UI Overhaul complete; Phase 10 Tag Unification in progress)

---

## ✅ Completed Phases

### Phase 0 — Database Hardening
- `rel_entities` extended with `name`, `parent_uri` + indexes
- `projects` gains `parent_id`, `framework`, `current_phase`
- Core schema ready for graph traversal

### Phase 1 — Synthesis Lockdown
- `relRegistry.js` defines 17 entity types, relation types, frameworks
- SynthesisWorker upgraded: multi-entity extraction, max_tokens 1500, dry-run preview
- Cost guards and provider fallbacks operational

### Phase 2 — Root Anchors
- Core identity & area entities created (identity:martin, areas: health/business/relationships/creative/admin)
- Project: the-brain-2026 linked to identity

### Phase 3 — Memory Loop
- `brain-context` endpoint (GET) returns session briefing
- `brain-capture` endpoint (POST) creates pending entities
- Daily checkins, training logs, outreach logs, sessions all bridge to REL

### Phase 4 — Feature Bridge
- Daily check-in → REL entity
- Training log → REL entity  
- Outreach log → REL entity
- Ideas → REL entity (via staging or direct)
- Session capture → REL entity

### Phase 5 — Framework Unlock
- Framework registry (`frameworkRegistry.js`) with BUIDL, Life, Content, Admin, Learning
- Dynamic phase dropdown per framework
- Project bootstrap wizard uses registry steps

### Phase 6 — Staging → REL Integration
- Staging items create shadows in `rel_entities` (type: Staging, domain: intake)
- `moveToFolder` updates metadata + synthesis flag

### Phase 7 — Entity Context Injection (LLM enrichment)
- Notes/Entities enriched with L0/L1/L2 summaries
- Smart dump pipeline (notes-extract) creates Note entities with suggestions

### Phase 8 — DAG Execution Engine (Workflows)
- Workflow engine: steps, workers, handoffs
- WorkflowRunner, WorkflowBuilder UIs
- Job queue, callbacks, retry logic
- Worker management and status tracking

### Phase 9 — REL Hardening & Memory Architecture
- URI standardization to `brain://` namespace
- Migration scripts for entity-tags and legacy URIs
- Synthesis lockdown enhancements

### Phase 10 — Tag System Unification (IN PROGRESS)
- Migrated tag ops to REL-only (`useTagOps.jsx`)
- Standardized entity URIs across handlers
- `notes-extract` and `notes-link-project` endpoints exist
- **Pain log entry:** 2026-04-25 crash recovery (duplicate keys, URI inconsistencies fixed)

---

## Recent Changes — U1-03 UI Overhaul (2026-04-25)

**Completed today:**

- Created `MainNavigation.jsx` — new top-level 6-tab bar with icons, mobile scroll, badge support
- Created `InnerTabContainer.jsx` — nested tab container component
- Restructured `TheBrain.jsx`: replaced 18+ flat tabs with 6 main sections
- Restructured `BrainTabsPanel.jsx`: all sections now use nested inner tabs
- Added inner-tab state: `workInnerTab`, `automateInnerTab`, `ideasInnerTab`, `brainInnerTab`, `settingsInnerTab`
- Updated Dashboard `onQuickAction` navigation to set both `mainTab` and appropriate inner tab (e.g., Run Workflow → Automate → Workflows)
- Fixed AI Coach conditional visibility (`getBehavior('ai_coach_tab', currentMode)`)
- Updated onboarding tour step 4 target to use `brainTabRef`
- Build passes

**New layout:**

| Main Tab | Inner Tabs |
|----------|------------|
| Command  | (none — dashboard only) |
| Work     | Projects, Tasks, Staging, Weekly Review |
| Automate | Workflows, Instances, Builder, Approvals |
| Ideas    | Ideas, Tags |
| Brain    | AI Coach, Skills |
| Settings | Integrations, Diagnostics, Provider Test, Export |

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        THE BRAIN v2.1                          │
├─────────────────────────────────────────────────────────────────┤
│  UI Layer: TheBrain.jsx, BrainTabsPanel, MainNavigation       │
├─────────────────────────────────────────────────────────────────┤
│  API Layer: /api/data, /api/projects, /api/ai, workflows      │
├─────────────────────────────────────────────────────────────────┤
│  Handlers: entities, sessions, staging, projects, brain, notes │
├─────────────────────────────────────────────────────────────────┤
│  Core: synthesisWorker.js, relRegistry.js, providers.js       │
├─────────────────────────────────────────────────────────────────┤
│  Storage: TiDB — rel_entities, rel_entity_links, projects, etc │
└─────────────────────────────────────────────────────────────────┘
```

---

## Entity Registry (relRegistry.js) — 17 Types

**Structural:** Project, SubProject, Framework, Person, Goal, LifeArea, File  
**Episodic:** Session, Chat, DailyCheckin, TrainingLog, OutreachLog  
**Extracted:** Note, Decision, Action, Task, Insight, Idea, Blocker

Key relations: `part_of`, `owns`, `depends_on`, `generated_by`, `belongs_to`

---

## Framework Options

| Framework | Phases |
|-----------|--------|
| BUIDL | BOOTSTRAP → UNLEASH → INNOVATE → DECENTRALIZE → LEARN → SHIP |
| Life | RESEARCH → PLANNING → EXECUTION → SETTLING |
| Content | CONCEPT → PRODUCTION → REVIEW → PUBLISHED |
| Admin | TODO → IN-PROGRESS → BLOCKED → DONE |
| Learning | RESEARCH → PRACTICE → MASTER → TEACH |

---

## What Works Well ✅

- **REL graph storage** — solid foundation, all core entities now using `brain://` URIs
- **Synthesis pipeline** — LLM extraction, summaries, tagging, relationship inference functional
- **Workflow engine** — end-to-end runs with worker handoff, retry, callbacks; 12-step YouTube pipeline proven
- **U1-03 navigation** — simplified 6-tab UI, nested inner tabs, mobile-responsive
- **Session capture** — timer + brain-capture creates REL entities automatically
- **Bootstrap wizard** — phase-aware, framework-driven project creation
- **Onboarding wizard** — first-time user setup (use cases → goals → templates)
- **Weekly Review** — aggregates sessions, training, outreach, checkins, staging completions
- **Approvals flow** — trust ladder, pending count badge, TrustApprovalPanel
- **Agent Management** — Skills inner tab loads lazy AgentManager with custom agent save
- **GitHub Integration** — connect repos, link to projects
- **Diagnostics & Provider Test** — provider health, token usage, timeout handling, CORS fixes

---

## Known Issues / Orphaned Features ⚠️

| Issue | Description | Status |
|-------|-------------|--------|
| **Brain Dump Panel styling** | Uses Tailwind classes instead of inline `S.*` styles → appears unstyled/broken. Backend (`notes-extract`) works; API integration present but UI needs conversion to app's styling system. | Orphaned/Fragmented |
| **AICoach.jsx** | File missing; AI Coach functionality now inline in BrainTabsPanel (brainInnerTab='ai'). Legacy component not needed. | Orphaned (should delete if exists) |
| **OnboardingWizard.jsx exists but not fully integrated in all flows** | It is rendered conditionally via `showOnboarding`; ensure all new-user paths trigger it. | Partial |
| **Smart Dump (smartDump.js) not directly exposed** | The BrainDumpPanel uses `extractDump` API; `smartDump.js` utility is a lower-level processor but not wired to any UI. Might be superseded. | Fragmented |
| **File viewers (AudioPlayer, BinaryViewer, ImageViewer, VideoPlayer)** | Imported by HubEditorPanel but rarely used; verify they actually handle their MIME types and are registered in `fileHandlers.js`. | Needs audit |
| **Weekly Review Staging completion metric** | Uses `updated_at` as proxy because `staging.filed_at` column missing from DB schema. Migration incomplete. | Partial |
| **BootstrapWizard framework inference** | Hardcoded to 'buidl'; TODO comment indicates need to infer from selected template. | Incomplete |
| **Several unused imports** | TheBrain.jsx has many unused constants (`BREAKPOINTS`, `BUIDL_VERSION`, etc.) and vars (`syncStatus`, `showSyncReview`). | Lint warnings (non-critical) |
| **Orphaned test files** | Many `*.test.js` files exist but test runner not integrated; tests may be outdated. | Unmaintained |

---

## Not Yet Implemented / Missing Features ❌

| Feature | Description | Priority |
|---------|-------------|----------|
| **Full Smart Dump UI** | BrainDumpPanel needs full styling conversion to app's design system; suggestions UI to show project matches with confidence scores and linking actions. | Medium |
| REL Explorer visualization | No interactive graph view of entity connections (relExplorer.js exists but not integrated). | Low |
| Advanced tag management UI | Tag creation/editing/deletion not in UI (only cloud view). | Medium |
| Bulk entity operations | Select multiple entities for tag/link operations. | Low |
| Real-time collaboration | None; single-user only. | Future |
| Mobile app / PWA | Not a priority; responsive web works. | Low |
| Offline mode | Partial offline indicators exist but no offline editing/queuing. | Medium |

---

## API Reference (selected)

| Resource | Methods | Description |
|----------|---------|-------------|
| `rel` | GET, POST | Entity CRUD |
| `entity-tags` | GET, POST, DELETE | Tag management (legacy; migrating to REL tags) |
| `rel-relationships` | GET, POST, DELETE | Link entities |
| `notes-extract` | POST | Extract Note entities from text dump |
| `notes-link-project` | POST | Link extracted note to project |
| `notes-auto-link` | GET | Suggest project matches for a note |
| `brain-context` | GET | Session briefing (active projects, tasks, health, steering) |
| `brain-capture` | POST | Create pending synthesis entity (session, checkin, etc.) |
| `workflow-entity` | POST | Create workflow run with linked steps |
| `projects` | GET, POST, PUT | Project management |

---

## Development Notes

- Build: `npm run build` (Vite)
- DB migrations: `npm run migrate` (sequelize-cli)
- Lint: `npm run lint` (ESLint) — many pre-existing warnings; focus on new code
- UI styling: All components should use inline styles with constants from `S` (avoid Tailwind/CSS classes)

---

## Migration Status (Phase 10 — Tags)

- ✅ URI standardization: all core entities now use `brain://` namespace
- ✅ `useTagOps.jsx` uses REL-only operations (`attachByUri`, `detachByUri`)
- ✅ Backend handlers (`staging.js`, `projects.js`, `entities.js`) create correct `rel_entities` on creation
- ⏳ Migration script `scripts/migrate-entity-tags.js` — ready to run after backup
- ⏳ Deprecated `entity-tags` handler and `tagsApi.attachByName` to be removed post-validation

---

## Getting Started (Development)

```bash
git clone <repo>
cp .env.example .env   # configure DB + AI keys
npm install
npm run dev            # http://localhost:5173
```

---

## Support

- Project repo: internal
- Pain log: `.planning/PAIN_LOG.md`
- Roadmap: this file
- User guide: `USER_GUIDE.md`
- Architecture: `docs/ARCHITECTURE_BRAIN_WORKER.md`

---

_Last updated: 2026-04-25 — U1-03 complete, entering Phase 10.5 (Tag Migration Validation)_

```
┌─────────────────────────────────────────────────────────────────┐
│                        THE BRAIN v2.0                          │
├─────────────────────────────────────────────────────────────────┤
│  UI Layer: TheBrain.jsx, BrainTabsPanel, ProviderDiagnostics   │
├─────────────────────────────────────────────────────────────────┤
│  API Layer: /api/data, /api/projects, /api/ai, /api/provider-diagnostics │
├─────────────────────────────────────────────────────────────────┤
│  Handlers: Entities, Sessions, Staging, Projects, Brain (new) │
├─────────────────────────────────────────────────────────────────┤
│  Core: synthesisWorker.js, relRegistry.js, providers.js       │
├─────────────────────────────────────────────────────────────────┤
│  Storage: TiDB - rel_entities, rel_entity_links, projects, etc │
└─────────────────────────────────────────────────────────────────┘
```

---

## The Memory Loop

```
1. CONTEXT (Start)  → GET /api/data?resource=brain-context
                     → Returns: prime_directive, projects, health, steering

2. WORK            → User operates The Brain

3. CAPTURE (End)   → POST /api/data?resource=brain-capture
                     → Body: { content, source, tags, project_uri }
                     → Creates rel_entity (pending_synthesis)

4. SYNTHESIZE      → Background worker processes pending
                     → Extracts l1_summary, l2_insight, tags, entities
```

---

## Entity Registry (relRegistry.js)

17 locked entity types:
- **Structural**: Project, SubProject, Framework, Person, Goal, LifeArea, File
- **Episodic**: Session, Chat, DailyCheckin, TrainingLog, OutreachLog
- **Extracted**: Note, Decision, Action, Task, Insight, Idea, Blocker

Key relations: part_of, owns, depends_on, generated_by, belongs_to

---

## Framework Options

| Framework | Phases |
|-----------|--------|
| BUIDL | BOOTSTRAP → UNLEASH → INNOVATE → DECENTRALIZE → LEARN → SHIP |
| Life | RESEARCH → PLANNING → EXECUTION → SETTLING |
| Content | CONCEPT → PRODUCTION → REVIEW → PUBLISHED |
| Admin | TODO → IN-PROGRESS → BLOCKED → DONE |
| Learning | RESEARCH → PRACTICE → MASTER → TEACH |

---

## Key Files

| File | Purpose |
|------|---------|
| `src/utils/relRegistry.js` | Entity types, relations, frameworks |
| `src/synthesisWorker.js` | LLM cascade + extraction |
| `api/data.js` | Main router + brain endpoints |
| `api/_lib/handlers/sessions.js` | Check-ins, training + REL bridge |
| `api/_lib/handlers/staging.js` | Ideas + REL bridge |
| `src/TheBrain.jsx` | UI + framework selector |

---

## Status Values

| status | status_detail | Meaning |
|--------|---------------|---------|
| pending | pending_synthesis | Awaiting LLM |
| complete | llm_synthesis | Synthesized OK |
| complete | llm_fallback | Fallback provider used |
| complete | auto_captured | Short text auto-captured |
| orphaned | - | No longer relevant |

---

## What NOT To Do

- ❌ Build OpenClaw plugin now (no stable loop yet)
- ❌ Symlink OpenClaw memory (format drift)
- ❌ Push Brain outputs to OpenClaw (duplication)
- ❌ Add more than 17 entity types
- ❌ Skip dry-run testing

---

*Last updated: 2026-04-18*