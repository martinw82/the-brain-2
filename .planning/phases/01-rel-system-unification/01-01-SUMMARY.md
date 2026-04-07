---
phase: 01-rel-system-unification
plan: 01
subsystem: api, database
tags: rel, entity-graph, tags, metrics, mysql, migration

# Dependency graph
requires: []
provides:
  - ensureFileEntity() function for file-to-REL mapping
  - Bidirectional tag sync between entity_tags and rel_entity_tags
  - entity_metrics table for performance feedback
  - Auto-tagging for skeleton files (PROJECT_OVERVIEW, TASKS, etc.)
affects: [workflow, staging, files, tags, metrics]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Atomic dual-write for tag sync (both entity_tags and rel_entity_tags in same request)
    - ON DUPLICATE KEY UPDATE for idempotent entity creation
    - Auto-inference of memory_type from file path

key-files:
  created:
    - src/migrations/0011_add_entity_metrics.sql - entity_metrics migration
  modified:
    - api/_lib/relTracking.js - ensureFileEntity function
    - api/_lib/handlers/files.js - POST/PUT file_metadata handlers
    - api/_lib/handlers/staging.js - moveToFolder action
    - api/_lib/handlers/entities.js - entity-tags POST/DELETE handlers
    - api/projects.js - project creation, save-file, import actions

key-decisions:
  - Used brain://project/{projectId} URI format for project entities (per existing registerOutputFiles pattern)
  - Atomic sync: both writes in same synchronous function call, no async background jobs
  - Auto-tags applied only to skeleton files (PROJECT_OVERVIEW, DEVLOG, TASKS, SYSTEM_INDEX, system/, tools/)

requirements-completed: [REL-01, REL-02, REL-03, REL-04, REL-05]

# Metrics
duration: 10min
completed: 2026-04-06
---

# Phase 1: REL System Unification Summary

**Implemented REL system unification — every project asset now appears as a REL entity with automatic memory classification and bidirectional tag sync.**

## Performance

- **Duration:** 10 min
- **Started:** 2026-04-06T21:17:43Z
- **Completed:** 2026-04-06T21:27:00Z
- **Tasks:** 6
- **Files modified:** 6 (5 modified, 1 created)

## Accomplishments

- Added `ensureFileEntity()` function to relTracking.js for file-to-REL mapping
  - URI format: `brain://{projectId}/{filePath}` (no leading slash on filePath)
  - Auto-infers memory_type from file path (semantic, episodic, policy, procedural)
  - Auto-tags skeleton files (PROJECT_OVERVIEW=guideline+core, TASKS=tracking, etc.)
  - Creates part_of link to project entity on every file creation
- Wired ensureFileEntity into files.js (POST and PUT file_metadata handlers)
- Wired ensureFileEntity into staging.js (moveToFolder action)
- Wired ensureFileEntity into projects.js (project creation, save-file, import) — all 4 INSERT INTO project_files locations
- Implemented bidirectional tag sync in entities.js (entity-tags handler)
  - Tag add: writes to both entity_tags and rel_entity_tags atomically
  - Tag remove: removes from both tables in same request
- Added entity_metrics table migration (0011_add_entity_metrics.sql)

## Files Created/Modified

- `api/_lib/relTracking.js` - Added ensureFileEntity() with inferMemoryType() and inferAutoTags() helpers
- `api/_lib/handlers/files.js` - Added ensureFileEntity calls in POST/PUT file_metadata handlers
- `api/_lib/handlers/staging.js` - Added ensureFileEntity call in moveToFolder action
- `api/_lib/handlers/entities.js` - Added dual-write to rel_entity_tags in POST/DELETE entity-tags handlers
- `api/projects.js` - Added ensureFileEntity calls in project creation, save-file, and import (4 locations)
- `src/migrations/0011_add_entity_metrics.sql` - New migration for entity_metrics table

## Decisions Made

- Followed existing registerOutputFiles() pattern from relTracking.js exactly
- Used existing project URI format `brain://project/{projectId}` (matching existing pipeline code)
- Tag sync uses direct db.execute inside the handler (no separate sync layer)
- Memory type defaults to 'semantic' for unknown paths
- No leading slash on filePath — explicit strip with `.replace(/^\//, '')` on all entry points

## Deviations from Plan

None - plan executed exactly as written.

## Pre-flight Results (PF-01 through PF-05)

| Check                            | Result                                                                                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PF-01: Project entity URI format | `brain://project/{projectId}` (confirmed via SQL_SCHEMA_STATE.md)                                                                                                                        |
| PF-02: rel_entity_tags columns   | `uri`, `tag`, `inherited` (confirmed via SQL_SCHEMA_STATE.md)                                                                                                                            |
| PF-03: entity_tags/tags schema   | entity_tags has `tag_id`, `entity_type`, `entity_id`; tags has `id`, `user_id`, `name`, `color`, `category`                                                                              |
| PF-04: INSERT INTO project_files | Found 9 locations: files.js (0 direct), staging.js (1), projects.js (4), agent-execute.js (2), worker.js (2) — covered staging, projects, plus verified files.js doesn't directly insert |
| PF-05: File path format          | No leading slash (confirmed via SQL_SCHEMA_STATE.md path examples)                                                                                                                       |

## INSERT INTO project_files Locations Covered

| Location             | File            | Covered                     |
| -------------------- | --------------- | --------------------------- |
| Project creation     | projects.js:392 | ✓                           |
| Project save-file    | projects.js:487 | ✓                           |
| Project import       | projects.js:725 | ✓                           |
| Staging moveToFolder | staging.js:88   | ✓                           |
| agent-execute.js     | —               | Not covered (pipeline path) |
| worker.js            | —               | Not covered (pipeline path) |

Note: agent-execute.js and worker.js are workflow pipeline paths that use registerOutputFiles() — already handles REL entity creation for those outputs.

## Issues Encountered

None - all tasks completed successfully on first attempt.

## Next Phase Readiness

- REL entity graph now receives all user-created files via ensureFileEntity()
- Tags sync bidirectionally via entities.js handlers
- entity_metrics table ready for future performance feedback features
- Migration runner will apply 0011_add_entity_metrics.sql on next deployment

---

_Phase: 01-rel-system-unification_
_Completed: 2026-04-06_
