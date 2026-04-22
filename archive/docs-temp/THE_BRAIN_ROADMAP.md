# THE BRAIN - Updated Roadmap (2026-04-19)

> ⚠️ **Phase 0-6 Implementation Complete**

---

## Recent Changes (2026-04-19)

### Framework Registry (Phase 6) ⭐ NEW
- Created `src/utils/frameworkRegistry.js` - extensible framework config
- Frameworks: buidl (6 phases), life (4 phases), content (4 phases)
- Dynamic wizard steps from registry - no more hardcoded UI
- Template → Framework → Phase mapping wired

### Staging → REL Integration ⭐ NEW
- Shadow copy on staging CREATE → writes to rel_entities
- Type: Staging, Domain: intake
- On moveToFolder → updates metadata.folder_path + triggers synthesis flag
-brain-context endpoint now returns staging_area stats

### Bug Fixes
- Fixed `parsed is not defined` in synthesisWorker.js (line 357-399 scope)
- ProviderDiagnostics module loading errors - rebuilt UI

### Database Hardening (Phase 0)
- `rel_entities`: Added `name`, `parent_uri` columns + indexes
- `projects`: Added `parent_id`, `framework`, `current_phase` columns

### Synthesis Lockdown (Phase 1)
- Created `src/utils/relRegistry.js` - system "constitution"
- Upgraded synthesis prompt to extract multiple entities
- Bumped max_tokens: 500 → 1500
- Enhanced dry-run output with preview

### Root Anchors (Phase 2)
- Created: identity:martin, project:the-brain-2026
- Created: area:health, area:business, area:relationships, area:creative, area:admin
- Created links between identity and project

### Memory Loop (Phase 3)
- Added `POST /api/data?resource=brain-capture` - session end
- Added `GET /api/data?resource=brain-context` - session start

### Feature Bridge (Phase 4)
- Daily check-ins now also write to REL
- Training logs now also write to REL
- Ideas now also write to REL

### Framework Unlock (Phase 5)
- New projects can select: BUIDL, Life, Content, Admin, Learning
- Phase dropdown updates dynamically based on framework

---

## System Architecture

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