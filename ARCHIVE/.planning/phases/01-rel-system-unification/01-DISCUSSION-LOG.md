# Phase 1: REL System Unification - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-06
**Phase:** 1-rel-system-unification
**Areas discussed:** Entry points, URI scheme, Entity types vs Tags, Memory types, Feedback loop, Tag sync timing

---

## Area 1: Entry Points for File Entity Creation

| Option                 | Description                                          | Selected |
| ---------------------- | ---------------------------------------------------- | -------- |
| files.js + staging.js  | Call ensureFileEntity() from these two handlers      | ✓        |
| Add more entry points  | Include upload endpoints, conversation handler, etc. |          |
| Minimal (staging only) | Only when items moved to fixed                       |          |

**User's choice:** files.js + staging.js, but noted need to consider future entry points (conversations, notes) — system must be extensible
**Notes:** Discussed backfill — decision: not needed, existing files will be deleted when REL done. New projects need skeleton file REL entries pre-loaded.

---

## Area 2: URI Scheme

| Option       | Description                                                   | Selected |
| ------------ | ------------------------------------------------------------- | -------- |
| Folder-based | brain://{projectId}/folder/file.md — mirrors actual structure | ✓        |
| Type-based   | Separate paths for file/media/task/etc.                       |          |
| Hybrid       | Mix of folder + type distinction                              |          |

**User's choice:** Folder-based — makes more sense because folders are how users organize projects
**Notes:** Clarified workflow_template (global) vs workflow_instance (project-scoped). Confirmed two-level approach. Media entities can have external_url for third-party hosted files.

---

## Area 3: Entity Types vs Tags

| Option                             | Description                                | Selected |
| ---------------------------------- | ------------------------------------------ | -------- |
| Types = technical, Tags = semantic | One type per entity, multiple tags allowed | ✓        |
| Guideline as type                  | guideline as separate type from file       |          |

**User's choice:** Types = 1 per entity (technical only), all semantic meaning in tags
**Notes:** User questioned my inconsistency — good catch. Corrected: guideline is a TAG not a TYPE. Type is system-set (file, media, task, etc.), tags are semantic (user + system).

---

## Area 4: Memory Types

| File                | Type | Memory Type | Auto Tags       |
| ------------------- | ---- | ----------- | --------------- |
| PROJECT_OVERVIEW.md | file | semantic    | guideline, core |
| DEVLOG.md           | file | episodic    | log             |
| TASKS.md            | file | policy      | tracking        |
| SYSTEM_INDEX.md     | file | semantic    | system, index   |
| system/\*           | file | policy      | config          |
| tools/\*            | file | procedural  | utility         |

**User's choice:** Confirmed the table as presented
**Notes:** User asked to confirm understanding — explained type vs memory_type vs tags clearly. Example: PROJECT_OVERVIEW has type=file, memory_type=semantic, tags=[guideline, core].

---

## Area 5: Feedback Loop Scope

| Option | Description                                        | Selected |
| ------ | -------------------------------------------------- | -------- |
| A      | Add entity_metrics table + manual entry in Phase 1 | ✓        |
| B      | Defer to Phase 6                                   |          |
| C      | Full analytics sync now                            |          |

**User's choice:** A — add table schema + manual entry now
**Notes:** Enables foundation for future phases. Three levels: Manual (Phase 1), Structured (Phase 3), Learned (Phase 4).

---

## Area 6: Bidirectional Tag Sync Timing

| Option | Description                            | Selected |
| ------ | -------------------------------------- | -------- |
| A      | Immediate sync on every tag add/change | ✓        |
| B      | Batch sync on save/complete            |          |

**User's choice:** A — immediate sync
**Notes:** Real-time sync prevents confusion. Both systems must always match.

---

## Deferred Ideas (Noted During Discussion)

- Future: Custom project templates with AI-assisted tag suggestion (Option C)
- Future: More entity types as system grows (reviewable)
- Future: Time-travel queries, confidence scores, cross-project sharing

---

## User Requests

1. **Documentation:** Keep tight log of all decisions, clear documentation for future reference
2. **Extensibility:** Whatever we decide, must be expandable — we won't know everything yet

---

_End of discussion log_
