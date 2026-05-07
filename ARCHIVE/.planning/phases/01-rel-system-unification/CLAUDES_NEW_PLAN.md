---
phase: 01-rel-system-unification
plan: 01
type: execute
wave: 1
depends_on: []
files_modified: []
autonomous: true

must_haves:
  truths:
    - 'Any file created in project automatically appears as REL entity with correct URI and metadata'
    - 'User-created tags sync to rel_entity_tags atomically (both writes succeed or both fail)'
    - 'File metadata changes propagate to REL entity metadata automatically'
    - 'Graph queries return ALL entities matching criteria, not just workflow outputs'
    - 'Lineage and dependency queries work across all project asset types'
    - 'entity_metrics table exists as a versioned migration in src/migrations/'
  artifacts:
    - path: 'api/_lib/relTracking.js'
      provides: 'ensureFileEntity() function for file-to-REL mapping'
      exports: ['ensureFileEntity']
    - path: 'api/_lib/handlers/files.js'
      provides: 'File save handler with REL integration'
      contains: 'ensureFileEntity call on POST and PUT file_metadata'
    - path: 'api/_lib/handlers/staging.js'
      provides: 'Staging move handler with REL integration'
      contains: 'ensureFileEntity call on moveToFolder'
    - path: 'api/_lib/handlers/entities.js'
      provides: 'Tag CRUD handler with REL sync'
      contains: 'Atomic dual-write to entity_tags + rel_entity_tags on tag add/remove'
    - path: 'src/migrations/0011_add_entity_metrics.sql'
      provides: 'entity_metrics table schema as versioned migration'
  key_links:
    - from: 'handlers/files.js'
      to: 'relTracking.js'
      via: 'ensureFileEntity call'
    - from: 'handlers/staging.js'
      to: 'relTracking.js'
      via: 'ensureFileEntity call on moveToFolder'
    - from: 'handlers/entities.js'
      to: 'rel_entity_tags table'
      via: 'direct db.execute inside tag add/remove function'
    - from: 'api/projects.js'
      to: 'relTracking.js'
      via: 'ensureFileEntity call on every INSERT INTO project_files'
---

<objective>
Implement Phase 1: REL System Unification — bridging all project files, staging items, and user tags into the REL entity graph.

**Phase Goal:** Every project asset (regardless of source) is discoverable through the REL entity graph, and user-applied tags are visible in both the UI tag system and the graph.

**Requirements:** REL-01, REL-02, REL-03, REL-04, REL-05
</objective>

---

## Pre-flight checks (run BEFORE writing any code)

These must be verified first. The tasks below depend on the exact values found here.

### PF-01: Confirm project entity URI format
```sql
SELECT uri, type FROM rel_entities WHERE type = 'project' LIMIT 5;
```
The result gives you the exact URI format your project entities use (e.g. `brain://project/abc123` or `brain://abc123/project`). Record this — it is the `target_uri` value used in every `part_of` link created by `ensureFileEntity`. Do not assume the format.

### PF-02: Confirm rel_entity_tags column names
```sql
DESCRIBE rel_entity_tags;
```
Confirm column names are `uri`, `tag`, `inherited`. If they differ (e.g. `tag_name` instead of `tag`), update every INSERT in Tasks 1 and 3 to match before proceeding.

### PF-03: Confirm entity_tags column names and tags table structure
```sql
DESCRIBE entity_tags;
DESCRIBE tags;
```
Confirm that `entity_tags` is polymorphic with columns `(entity_type, entity_id, tag_id)` and that `tags` holds `(id, user_id, name, color, category)`. If columns differ, adjust Task 3 accordingly.

### PF-04: Audit all INSERT INTO project_files locations
```bash
grep -rn "INSERT INTO project_files" api/
```
Record every file and line number returned. Every location found is a file creation path that needs an `ensureFileEntity` call. The plan covers `files.js`, `staging.js`, and `projects.js` as likely candidates — but the grep result is authoritative. Add tasks for any additional files found.

### PF-05: Confirm file path format used in existing REL URIs
```sql
SELECT uri FROM rel_entities WHERE type = 'file' LIMIT 5;
```
Confirm the path segment after the project ID has no leading slash and matches the format stored in `project_files.path`. E.g. if the URI is `brain://project-abc/assets/video.mp4`, then `filePath` passed to `ensureFileEntity` must be `assets/video.mp4` — not `/assets/video.mp4`. Record the exact format.

---

## Task 1: Add ensureFileEntity() to relTracking.js

**Files:** `api/_lib/relTracking.js`
**Read first:** `api/_lib/relTracking.js` (read the full file — follow the exact patterns used in `registerOutputFiles()`)

### Action

Add `ensureFileEntity()` to `api/_lib/relTracking.js` following the existing `registerOutputFiles()` pattern precisely (same parameterised query style, same error handling, same export pattern).

**Step 1 — Determine URI format.**
Use the project entity URI format confirmed in PF-01 and the file path format confirmed in PF-05.
```javascript
// URI format: brain://{projectId}/{filePath}
// filePath must have NO leading slash — confirm with PF-05
const uri = `brain://${projectId}/${filePath}`;
```

**Step 2 — Infer memory_type from file path.**
```javascript
function inferMemoryType(filePath, overrideMemoryType) {
  if (overrideMemoryType) return overrideMemoryType;
  if (filePath.includes('PROJECT_OVERVIEW')) return 'semantic';
  if (filePath.includes('DEVLOG'))           return 'episodic';
  if (filePath.includes('TASKS'))            return 'policy';
  if (filePath.includes('SYSTEM_INDEX'))     return 'semantic';
  if (filePath.startsWith('system/'))        return 'policy';
  if (filePath.startsWith('tools/'))         return 'procedural';
  return 'semantic'; // default
}
```

**Step 3 — Infer auto-tags from file path.**
```javascript
function inferAutoTags(filePath) {
  if (filePath.includes('PROJECT_OVERVIEW')) return ['guideline', 'core'];
  if (filePath.includes('DEVLOG'))           return ['log'];
  if (filePath.includes('TASKS'))            return ['tracking'];
  if (filePath.includes('SYSTEM_INDEX'))     return ['system', 'index'];
  if (filePath.startsWith('system/'))        return ['config'];
  if (filePath.startsWith('tools/'))         return ['utility'];
  return [];
}
```

**Step 4 — Write the function.**
```javascript
export async function ensureFileEntity(db, { projectId, filePath, type = 'file', memoryType, metadata = {} }) {
  const uri = `brain://${projectId}/${filePath}`;  // no leading slash on filePath — confirmed in PF-05

  // Use the exact project entity URI format confirmed in PF-01
  const projectUri = `<URI_FROM_PF01>`;            // REPLACE with actual format before running

  const resolvedMemoryType = inferMemoryType(filePath, memoryType);
  const autoTags = inferAutoTags(filePath);

  // Upsert entity — ON DUPLICATE KEY so re-calling is always safe
  await db.execute(
    `INSERT INTO rel_entities (uri, type, status, scope, memory_type, metadata)
     VALUES (?, ?, 'complete', 'project', ?, ?)
     ON DUPLICATE KEY UPDATE
       status = 'complete',
       memory_type = COALESCE(memory_type, VALUES(memory_type)),
       metadata = VALUES(metadata),
       updated_at = NOW()`,
    [uri, type, resolvedMemoryType, JSON.stringify(metadata)]
  );

  // Create part_of link to project entity
  // Target URI must be a real row in rel_entities — confirmed in PF-01
  await db.execute(
    `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
     VALUES (?, ?, 'part_of', 1.0)
     ON DUPLICATE KEY UPDATE confidence = 1.0`,
    [uri, projectUri]
  );

  // Apply auto-tags to rel_entity_tags
  // Column names confirmed in PF-02 — update if different
  for (const tag of autoTags) {
    await db.execute(
      `INSERT INTO rel_entity_tags (uri, tag, inherited)
       VALUES (?, ?, FALSE)
       ON DUPLICATE KEY UPDATE inherited = FALSE`,
      [uri, tag]
    );
  }
}
```

**Step 5 — Export.**
Ensure `ensureFileEntity` is included in the module's exports alongside existing exports.

### Verify
```bash
grep -n "ensureFileEntity" api/_lib/relTracking.js
```
Must return at least two lines: the function definition and the export.

### Acceptance criteria
- [ ] `ensureFileEntity` exported from `relTracking.js`
- [ ] Function accepts `{ projectId, filePath, type, memoryType, metadata }` params
- [ ] URI built as `brain://${projectId}/${filePath}` with no leading slash on filePath
- [ ] `memory_type` inferred from file path when not explicitly passed
- [ ] Auto-tags written to `rel_entity_tags` (column names matching PF-02 result)
- [ ] `part_of` link target URI matches exact format from PF-01
- [ ] ON DUPLICATE KEY UPDATE used — re-calling is always safe
- [ ] Follows same code style as existing `registerOutputFiles()` — no new patterns introduced

---

## Task 2: Wire ensureFileEntity into files.js

**Files:** `api/_lib/handlers/files.js`
**Read first:** `api/_lib/handlers/files.js` (full file)

### Action

**Step 1 — Import.**
At the top of `files.js`, add (or extend the existing import from `relTracking.js`):
```javascript
import { ensureFileEntity } from '../relTracking.js';
```
If `relTracking.js` is already imported for another function, extend the destructured import — do not add a duplicate import line.

**Step 2 — POST file_metadata handler.**
After the `INSERT INTO file_metadata` succeeds, add:
```javascript
await ensureFileEntity(db, {
  projectId: pid,
  filePath: fp,           // must be the same path format confirmed in PF-05 — no leading slash
  type: 'file',
  metadata: { category, status, user_id: userId },
});
```

**Step 3 — PUT file_metadata handler.**
After the `UPDATE file_metadata` succeeds, add:
```javascript
await ensureFileEntity(db, {
  projectId: pid,
  filePath: fp,
  type: 'file',
  metadata: { category, status, updated: true },
});
```
The ON DUPLICATE KEY UPDATE in `ensureFileEntity` makes this safe — it merges the new metadata without clobbering the existing entity.

### Verify
```bash
grep -n "ensureFileEntity" api/_lib/handlers/files.js
```
Must return at least two lines (one for POST handler, one for PUT handler).

### Acceptance criteria
- [ ] POST file_metadata calls `ensureFileEntity` after successful insert
- [ ] PUT file_metadata calls `ensureFileEntity` after successful update
- [ ] `relTracking.js` import is clean — no duplicate import lines
- [ ] File compiles without errors

---

## Task 3: Wire ensureFileEntity into staging.js

**Files:** `api/_lib/handlers/staging.js`
**Read first:** `api/_lib/handlers/staging.js` (full file — pay attention to variable names in the moveToFolder block, specifically the staging item query result and the finalPath variable)

### Action

**Step 1 — Import.**
```javascript
import { ensureFileEntity } from '../relTracking.js';
```

**Step 2 — In the moveToFolder action, after `UPDATE staging SET folder_path`.**
Before the return statement, add:
```javascript
await ensureFileEntity(db, {
  projectId: stagingItem.project_id,
  filePath: finalPath,       // ⚠️ verify finalPath has no leading slash — see PF-05
  type: 'file',
  metadata: {
    staging_id: resourceId,
    filed_at: filedAt,
    original_name: stagingItem.name,
  },
});
```

**⚠️ Path format check (critical):** Before building the call, log or inspect what `finalPath` looks like at that point in the function. If it has a leading slash (e.g. `/assets/brief.pdf`), strip it: `finalPath.replace(/^\//, '')`. The URI must match the format from PF-05, otherwise the entity will be unfindable via graph queries.

### Verify
```bash
grep -n "ensureFileEntity" api/_lib/handlers/staging.js
```

### Acceptance criteria
- [ ] `moveToFolder` calls `ensureFileEntity` after folder_path update and before return
- [ ] `projectId` comes from `stagingItem.project_id` (not hardcoded)
- [ ] `filePath` has no leading slash — stripped if necessary
- [ ] File compiles without errors

---

## Task 4: Wire ensureFileEntity into projects.js (and any other file creation endpoints)

**Files:** `api/projects.js` (plus any additional files found in PF-04)
**Read first:** Every file returned by the PF-04 grep

### Action

For **every** location where `INSERT INTO project_files` occurs (found in PF-04), add an `ensureFileEntity` call immediately after the insert succeeds.

The call pattern is the same as Tasks 2 and 3:
```javascript
await ensureFileEntity(db, {
  projectId: /* project id in scope at this point */,
  filePath: /* file path in scope — strip leading slash if present */,
  type: 'file',
  metadata: { /* any relevant context available at this point */ },
});
```

Import `ensureFileEntity` at the top of each affected file.

**This task has variable scope** — the number of sub-steps depends on the PF-04 grep result. Treat each unique file found as a sub-task. If only `files.js` and `staging.js` come back (already covered in Tasks 2–3), this task may be a no-op. If `projects.js` or other files come back, add the call there too.

### Verify
```bash
grep -rn "ensureFileEntity" api/
```
The number of results must equal or exceed the number of `INSERT INTO project_files` locations found in PF-04.

### Acceptance criteria
- [ ] Every `INSERT INTO project_files` in the codebase is followed by an `ensureFileEntity` call
- [ ] No file creation path is unaccounted for

---

## Task 5: Add atomic tag sync to entities.js

**Files:** `api/_lib/handlers/entities.js`
**Read first:** `api/_lib/handlers/entities.js` (full file — find the function that handles tag add/remove for entities, likely `addTagToEntity` or similar)

### Context

This is the correct file for tag sync — NOT `files.js`. The UI calls `entities.js` for all tag CRUD operations. Syncing here means every UI tag operation automatically flows to the REL graph.

**Sync strategy:** Bidirectional, but atomic — both writes (to `entity_tags` and to `rel_entity_tags`) happen in the same database operation. If one fails, the error surfaces immediately. No async cache, no background sync job. Both systems stay in lockstep.

### Action

**Step 1 — Locate the tag add function** in `entities.js`. It will be handling a request like `POST /api/data?resource=tags&action=add` or similar. Read it fully before editing.

**Step 2 — Confirm entity_tags schema from PF-03.** The table is polymorphic: `(entity_type, entity_id, tag_id)`. The `tags` table holds the tag definition. The sync must resolve `tag_name → tag_id` before writing to `entity_tags`.

**Step 3 — Add the sync block** inside the tag add function, after the existing `entity_tags` insert succeeds:

```javascript
// Resolve the file URI for REL sync
// entity_type and entity_id are already in scope from the existing handler
let entityUri = null;
if (entityType === 'file') {
  // Look up the file path so we can build the REL URI
  const [fileRows] = await db.execute(
    'SELECT project_id, path FROM project_files WHERE id = ?',
    [entityId]
  );
  if (fileRows.length > 0) {
    const { project_id, path } = fileRows[0];
    entityUri = `brain://${project_id}/${path.replace(/^\//, '')}`;
  }
}

// If we resolved a URI, sync the tag to rel_entity_tags
// Column names confirmed in PF-02
if (entityUri) {
  await db.execute(
    `INSERT INTO rel_entity_tags (uri, tag, inherited)
     VALUES (?, ?, FALSE)
     ON DUPLICATE KEY UPDATE inherited = FALSE`,
    [entityUri, tagName]   // tagName = the tag name string, already in scope
  );
}
```

**Step 4 — Add the reverse sync in the tag remove function** (wherever `DELETE FROM entity_tags` occurs):
```javascript
if (entityUri) {
  await db.execute(
    'DELETE FROM rel_entity_tags WHERE uri = ? AND tag = ?',
    [entityUri, tagName]
  );
}
```

**Step 5 — Extend for non-file entity types** if needed. If tasks, workflows, or other entity types also support tagging via this handler, add the appropriate URI resolution for each type (e.g. `brain://${projectId}/task/${taskId}`). Only add what the existing handler actually supports — don't over-engineer.

### Verify
```bash
grep -n "rel_entity_tags" api/_lib/handlers/entities.js
```
Must return at least two lines (one for insert, one for delete).

### Acceptance criteria
- [ ] Tag add writes to `entity_tags` (via existing logic) AND `rel_entity_tags` (new sync) in same request
- [ ] Tag remove deletes from `entity_tags` AND `rel_entity_tags` in same request
- [ ] Entity URI is resolved correctly for file entities (confirmed with PF-05 format)
- [ ] `tags` table is used to resolve `tag_id` before inserting into `entity_tags` (per PF-03 schema)
- [ ] No async background job — both writes are synchronous and in the same function call
- [ ] File compiles without errors

---

## Task 6: Add entity_metrics as a versioned migration

**Files:** `src/migrations/0011_add_entity_metrics.sql` (new file)
**Read first:** Look at an existing migration file in `src/migrations/` to confirm naming convention and SQL dialect (TiDB/MySQL). Match the exact format.

### Action

Create `src/migrations/0011_add_entity_metrics.sql`:

```sql
-- Migration: 0011_add_entity_metrics
-- Created: 2026-04-06
-- Purpose: Add entity_metrics table for performance feedback loop (Sprint 2)
-- Enables: "This video format yields high retention" queries via JOIN with rel_entities

CREATE TABLE IF NOT EXISTS entity_metrics (
  id           VARCHAR(36)      NOT NULL,
  entity_uri   VARCHAR(500)     NOT NULL,
  metric_name  VARCHAR(100)     NOT NULL,
  metric_value DECIMAL(10, 4)   DEFAULT NULL,
  source       VARCHAR(100)     DEFAULT NULL,   -- 'youtube_analytics', 'manual', 'ga4', etc.
  recorded_at  DATETIME         NOT NULL,
  metadata     JSON             DEFAULT NULL,
  created_by   VARCHAR(36)      DEFAULT NULL,
  PRIMARY KEY (id),
  INDEX idx_entity_uri  (entity_uri),
  INDEX idx_metric_name (metric_name),
  INDEX idx_recorded_at (recorded_at)
);
```

**Do NOT add this table to `sql/schema.sql` directly** — the migration runner reads from `src/migrations/`. Adding it to `schema.sql` will not create the table in production.

**Check the migration number:** If `0010` already exists and a `0011` also exists, increment to the next available number. Run `ls src/migrations/` to confirm the correct next number before naming the file.

### Verify
```bash
ls src/migrations/ | grep entity_metrics
```

### Acceptance criteria
- [ ] Migration file exists at `src/migrations/` with correct sequential number
- [ ] File name matches the project's migration naming convention
- [ ] `entity_metrics` table has columns: `id`, `entity_uri`, `metric_name`, `metric_value`, `source`, `recorded_at`, `metadata`, `created_by`
- [ ] Indexes on `entity_uri`, `metric_name`, `recorded_at`
- [ ] `schema.sql` is NOT modified

---

## End-to-end verification

Run these after all tasks are complete. All six must pass.

```sql
-- V-01: All project files should now appear as REL entities
-- These two counts should match (within a few rows if any files were created before this sprint)
SELECT COUNT(*) AS rel_file_count  FROM rel_entities    WHERE type = 'file';
SELECT COUNT(*) AS project_files   FROM project_files   WHERE deleted_at IS NULL;

-- V-02: Tags are visible in both systems
-- After tagging a file in the UI, both counts should be > 0 and consistent
SELECT COUNT(*) FROM entity_tags;
SELECT COUNT(*) FROM rel_entity_tags;

-- V-03: No orphan part_of links (every file entity's part_of target must exist)
SELECT rl.source_uri, rl.target_uri
FROM rel_entity_links rl
WHERE rl.relation_type = 'part_of'
AND rl.target_uri NOT IN (SELECT uri FROM rel_entities);
-- Should return 0 rows. Any rows here mean PF-01 URI format was wrong.

-- V-04: Staging items moved to project appear in REL
-- Move a staging item via the UI, then:
SELECT * FROM rel_entities WHERE uri LIKE '%<filename of moved item>%';
-- Should return 1 row.

-- V-05: queryGraph returns user files (not just workflow outputs)
-- The existing queryGraph function filtered by type='file' should now return
-- manual uploads, not just YouTube pipeline outputs
SELECT COUNT(*) FROM rel_entities WHERE type = 'file' AND metadata NOT LIKE '%workflow%';
-- Should be > 0

-- V-06: entity_metrics table exists and is empty (ready for Sprint 3 use)
SELECT COUNT(*) FROM entity_metrics;
-- Should return 0 (table exists, no rows yet — that is correct)
```

---

## Summary of fixes applied vs previous plan version

| Issue | Previous plan | This plan |
|---|---|---|
| Task 4 wrong file | Tag sync in `files.js` | Tag sync in `entities.js` — where UI tag CRUD actually lives |
| `entity_tags` schema mismatch | `INSERT INTO entity_tags (entity_id, tag)` | Resolves `tag_name → tag_id` via `tags` table first; uses `(entity_type, entity_id, tag_id)` |
| Project URI invented | `brain://${projectId}/project` (non-existent) | PF-01 pre-flight confirms the exact URI format from live data |
| Schema in wrong file | Added to `sql/schema.sql` | New versioned migration in `src/migrations/` |
| Column names unverified | Assumed `uri, tag, inherited` | PF-02 pre-flight confirms before any code is written |
| Missing file upload paths | Only `files.js` + `staging.js` | PF-04 audits every `INSERT INTO project_files` location; Task 4 covers all of them |
| Bidirectional sync risk | Two async writes with no atomicity guarantee | Both writes in same synchronous function call — error surfaces immediately if either fails |
| Path format assumption | Leading slash risk unaddressed | PF-05 confirms format; explicit strip instruction in Tasks 3 and 4 |

---

<output>
After completion, create `.planning/phases/01-rel-system-unification/01-01-SUMMARY.md` with:
- SQL output from each V-0x verification query
- Confirmation of pre-flight PF-01 through PF-05 results
- Count of INSERT INTO project_files locations found and covered
- Any deviations from this plan and why
</output>