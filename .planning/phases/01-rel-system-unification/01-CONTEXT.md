# Phase 1: REL System Unification - Context

**Gathered:** 2026-04-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Bridge user-created files and tags to REL entity graph. All project assets become discoverable through the REL graph with bidirectional tag sync.

**Goal from ROADMAP.md:**

- Any file created in project automatically appears as REL entity with metadata
- User-created tags sync bidirectionally to REL entity tags (change in either system reflects in both)
- File metadata changes propagate to REL entity metadata automatically
- Graph queries return ALL entities matching criteria, not just workflow outputs
- Lineage and dependency queries work across all project asset types

</domain>

<decisions>
## Implementation Decisions

### D-01: Entry Points for File Entity Creation

- **Decision:** Call `ensureFileEntity()` from two handlers:
  - `api/_lib/handlers/files.js` — when any file is saved/uploaded
  - `api/_lib/handlers/staging.js` — when staging items moved to "fixed"
- **Future-proof:** Entry point pattern works for any new sources (conversations, notes, etc.)
- **Reference:** CLAUDES_FINAL_PLAN.txt §4

### D-02: URI Scheme

- **Decision:** Folder-based URIs mirroring actual project structure
- Format: `brain://{projectId}/{folder}/{subfolder}/filename.ext`
- Examples: `brain://my-project/assets/promo.mp4`, `brain://my-project/finance/budget.md`
- Global: `brain://workflow/{templateId}` for shared templates
- **Reference:** WHAT.txt vision

### D-03: Entity Types (Technical Classification)

- One type per entity (system-set, not user-selectable)
- Approved types: `file`, `media`, `task`, `workflow_template`, `workflow_instance`, `note`, `decision`, `contact`, `campaign`, `metric`
- **Reviewable:** Can add more types later if needed

### D-04: Memory Types (Knowledge Classification)

- Semantic classification for AI reasoning
- Applied automatically based on file purpose
- Approved memory types:
  - `episodic` — Specific events/logs
  - `semantic` — General facts/guidelines
  - `procedural` — Learned patterns
  - `decision` — Recorded choices
  - `policy` — Rules that govern decisions

### D-05: Skeleton File Defaults

| File                | Type | Memory Type | Auto Tags       |
| ------------------- | ---- | ----------- | --------------- |
| PROJECT_OVERVIEW.md | file | semantic    | guideline, core |
| DEVLOG.md           | file | episodic    | log             |
| TASKS.md            | file | policy      | tracking        |
| SYSTEM_INDEX.md     | file | semantic    | system, index   |
| system/\*           | file | policy      | config          |
| tools/\*            | file | procedural  | utility         |

### D-06: Tags (Semantic Meaning)

- Multiple tags per entity (user + system)
- All semantic meaning goes in tags, NOT in type
- Auto-tags applied to skeleton files (as above)
- User can add/remove tags later

### D-07: Media Entity Special Fields

- **type:** `media` (separate from `file`)
- **created_by:** Optional link to workflow_instance (provenance)
- **external_url:** For third-party hosted media (Dropbox, Google Drive, etc.)
- **publish_platform:** Where published (YouTube, etc.)
- **publish_date:** When published

### D-08: Bidirectional Tag Sync

- **Decision:** Immediate sync on every tag add/change
- When user tags in UI → writes to both `entity_tags` AND `rel_entity_tags`
- When workflow adds REL tag → writes to both systems
- **Rationale:** Real-time sync prevents confusion

### D-09: Feedback Loop - Phase 1 Scope

- Add `entity_metrics` table schema
- Manual entry: user marks asset as "performed well" → creates metric event
- Enables future phases (structured analytics, learned queries)
- Reference: CLAUDES_FINAL_PLAN.txt §3 Q7

### D-10: Project Templates (Deferred)

- Future phase will handle custom project templates
- Same entry points (`ensureFileEntity()`) work for template files
- Tag assignment: AI-assisted (Option C from discussion)
- No changes needed now — system already extensible

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Core Design Docs

- `.planning/DISCUSSIONS+DECISIONS/REL_SYSTEM/CLAUDES_FINAL_PLAN.txt` — Implementation plan with bridges
- `.planning/DISCUSSIONS+DECISIONS/REL_SYSTEM/WHAT.txt` — Vision for REL system
- `.planning/DISCUSSIONS+DECISIONS/REL_SYSTEM/CURRENT_state_of_system_060426.txt` — Current state audit
- `.planning/DISCUSSIONS+DECISIONS/REL_SYSTEM/CURRENT_REL_PLAN_basic.txt` — Bridge plan details

### Requirements & Roadmap

- `.planning/REQUIREMENTS.md` — REL-01 through REL-05 requirements
- `.planning/ROADMAP.md` — Phase 1 goals and success criteria

### Codebase References

- `src/entityGraph.js` — Core REL functions (createNode, realizeNode, linkNodes)
- `api/_lib/relTracking.js` — Where ensureFileEntity() will be added
- `src/utils/projectFactory.js` — Where skeleton files are defined (makeDefaultFiles)

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `src/entityGraph.js` — 8 core functions: createNode, realizeNode, linkNodes, queryGraph, getLineage, getDependencies, resolveEntityUri, validateGraph
- `api/_lib/relTracking.js` — registerOutputFiles() already exists, good pattern to follow
- `src/utils/projectFactory.js` — makeDefaultFiles() creates skeleton files — hook point for REL initialization

### Established Patterns

- Entity creation: createNode(db, uri, type, scope, memory_type, metadata)
- Linking: linkNodes(db, sourceUri, targetUri, relation_type, metadata)
- URI validation: isValidURI() from uri.js

### Integration Points

- files.js → ensureFileEntity() after file save
- staging.js → ensureFileEntity() when moved to fixed
- projectFactory.js → could call ensureEntity() after makeDefaultFiles()

</code_context>

<specifics>
## Specific Ideas

- Skeleton files get auto-tags: PROJECT_OVERVIEW = guideline+core, TASKS = tracking, etc.
- Media entities can link back to workflow_instance via created_by field
- External media (Dropbox, etc.) uses external_url field — appears in folder like local files
- Future: AI-assisted tag suggestion for project templates

</specifics>

<deferred>
## Deferred Ideas

- Time-travel queries (valid_from/valid_until on links) — Phase 3+
- Confidence scores on relationships — Not needed until more data exists
- Sentence-level entity granularity — Deferred, document-level is enough
- Cross-project asset sharing (scope column) — Phase 2+
- Analytics sync for entity_metrics — Phase 3
- Decision as first-class entity promotion — Phase 3
- Smart Layer (context assembly queries) — Phase 3+

</deferred>

---

<clarification>
## Tag System Clarification (2026-04-24)

**Observed gap:** Phase 1 plan specified "User-created tags sync bidirectionally to rel_entity_tags", implying a single unified system. In practice, two parallel tag systems persisted:

- **System A (UI):** `tags` + `entity_tags` — used by `QuickTagRow` for projects, staging, tasks, goals, areas.
- **System B (REL):** `rel_entity_tags` — used by graph and capture pipeline.
- **Ideas:** Used isolated `ideas.tags` JSON column, not connected to either.

No automatic sync existed between A and B. The REL integration for ideas was missing entirely.

**Resolution (2026-04-24):**

- Adopt **REL-only** as the canonical tag store.
- `entity_tags` table and legacy tag handlers are now **deprecated**.
- Phase 10 planned: Full tag system unification (migrate existing entity_tags data to rel_entity_tags, refactor all UI to use URI-based tagging, remove legacy code).
- Ideas now sync tags directly to `rel_entity_tags` on create/update/delete, closing the gap.
- Temporary UI for idea tags uses `TagPill` rendering from `idea.tags` until REL tag UI is available.

**Impact on Phase 1 status:** Phase 1 is conceptually incomplete; tag unification was deferred to Phase 10. This clarifies why entity_tags still has 0 rows in production — it was never the source of truth.

</clarification>

---

_Phase: 01-rel-system-unification_
_Context gathered: 2026-04-06_
