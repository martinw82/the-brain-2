# Phase 1: REL System Unification - Research

**Researched:** 2026-04-06
**Domain:** Relational Entity Graph (REL) system integration with existing file/staging handlers
**Confidence:** HIGH

## Summary

Phase 1 implements bidirectional sync between user-created files/tags and the REL entity graph. The existing `entityGraph.js` provides 8 core functions (createNode, realizeNode, linkNodes, queryGraph, getLineage, getDependencies, propagateTags, pruneOrphans). The existing `relTracking.js` provides `registerOutputFiles()` which is called by agent-execute.js and worker.js. The gap is that user files created via `api/_lib/handlers/files.js` and staging items moved to "fixed" via `api/_lib/handlers/staging.js` are NOT registered in REL.

**Primary recommendation:** Create `ensureFileEntity()` function in `relTracking.js` and integrate into file save (POST file_metadata) and staging move (PUT staging?action=moveToFolder) handlers.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Entry points are `api/_lib/handlers/files.js` (file save/upload) and `api/_lib/handlers/staging.js` (staging → "fixed" move)
- **D-02:** URI scheme is folder-based: `brain://{projectId}/{folder}/{subfolder}/filename.ext`
- **D-03:** Entity types: file, media, task, workflow_template, workflow_instance, note, decision, contact, campaign, metric
- **D-04:** Memory types: episodic, semantic, procedural, decision, policy
- **D-05:** Skeleton file defaults (auto-tags): PROJECT_OVERVIEW=guideline+core, DEVLOG=log, TASKS=tracking, SYSTEM_INDEX=system+index
- **D-08:** Bidirectional tag sync: immediate sync on every tag add/change (both entity_tags AND rel_entity_tags)
- **D-09:** Add entity_metrics table schema (future phases need it)

### the agent's Discretion

- D-10: Project templates - AI-assisted tag suggestion (deferred to future phase)

### Deferred Ideas (OUT OF SCOPE)

- Time-travel queries (valid_from/valid_until on links) — Phase 3+
- Confidence scores on relationships — Not needed until more data exists
- Sentence-level entity granularity — Deferred, document-level is enough
- Cross-project asset sharing (scope column) — Phase 2+
- Analytics sync for entity_metrics — Phase 3

## Standard Stack

### Core

| Library | Version | Purpose              | Why Standard                        |
| ------- | ------- | -------------------- | ----------------------------------- |
| mysql2  | ^3.x    | Database connection  | Project uses mysql2 pool throughout |
| uuid    | latest  | Unique ID generation | For entity IDs                      |

### Supporting

| Library                  | Version | Purpose             | When to Use                           |
| ------------------------ | ------- | ------------------- | ------------------------------------- |
| existing: entityGraph.js | —       | Core REL functions  | createNode, realizeNode, queryGraph   |
| existing: relTracking.js | —       | Shared registration | registerOutputFiles pattern to follow |

**No external packages needed** — all functionality uses existing project infrastructure.

## Architecture Patterns

### Recommended Project Structure

```
api/_lib/
├── relTracking.js        # Add ensureFileEntity() here
├── handlers/
│   ├── files.js          # Integrate: call ensureFileEntity() after POST file_metadata
│   └── staging.js        # Integrate: call ensureFileEntity() after moveToFolder
src/
├── entityGraph.js        # Already exists - 8 core functions
├── utils/
│   └── projectFactory.js  # Potential hook for skeleton files
```

### Pattern 1: ensureFileEntity() Function

**What:** Central function to create/update REL entity for any file
**When to use:** File created in project, staging item moved to fixed folder

```
// Pseudo-code pattern from existing registerOutputFiles() in relTracking.js
async function ensureFileEntity(db, { projectId, filePath, type, memoryType, metadata }) {
  const uri = `brain://${projectId}/${filePath}`;

  // Insert or update entity
  await db.execute(
    `INSERT INTO rel_entities (uri, type, status, scope, memory_type, metadata)
     VALUES (?, ?, 'complete', 'project', ?, ?)
     ON DUPLICATE KEY UPDATE status = 'complete', memory_type = COALESCE(?, memory_type), metadata = ?`,
    [uri, type, memoryType, JSON.stringify(metadata), memoryType, JSON.stringify(metadata)]
  );

  // Link to project (part_of)
  await db.execute(
    `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
     VALUES (?, ?, 'part_of', 1.0)
     ON DUPLICATE KEY UPDATE confidence = 1.0`,
    [uri, `brain://${projectId}/project`]
  );

  return uri;
}
```

### Pattern 2: Bidirectional Tag Sync

**What:** When user tags a file in UI, write to BOTH entity_tags AND rel_entity_tags
**When to use:** Tag add/change operations

```
// In file metadata handler - on tag update
async function syncTags(db, fileUri, tags) {
  for (const tag of tags) {
    // Write to legacy system (entity_tags)
    await db.execute(
      `INSERT INTO entity_tags (entity_id, tag) VALUES (?, ?) ON DUPLICATE KEY UPDATE tag = ?`,
      [entityId, tag, tag]
    );
    // Write to REL system
    await db.execute(
      `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE) ON DUPLICATE KEY UPDATE inherited = FALSE`,
      [fileUri, tag]
    );
  }
}
```

### Anti-Patterns to Avoid

- **Creating entities only in workflow outputs** — The existing gap is that only agent-generated files are in REL. Must add entry points for user files.
- **Delaying tag sync** — D-08 specifies immediate sync. Don't batch or debounce tag operations.

## Don't Hand-Roll

| Problem              | Don't Build               | Use Instead                   | Why                                                 |
| -------------------- | ------------------------- | ----------------------------- | --------------------------------------------------- |
| URI validation       | Custom brain:// validator | `src/uri.js:isValidURI()`     | Already exists, validates format                    |
| Unique ID generation | Custom ID function        | Built-in crypto.randomUUID()  | Already available in Node                           |
| Graph queries        | Custom SQL builder        | `entityGraph.js:queryGraph()` | Already filters by type, status, scope, memory_type |

## Common Pitfalls

### Pitfall 1: Dual Tagging System Not Synced

**What goes wrong:** User tags appear in UI but not in REL graph queries, or vice versa
**Why it happens:** Two separate tables (entity_tags, rel_entity_tags) with no sync logic
**How to avoid:** Always write to BOTH tables on any tag operation — sync is immediate, not batched
**Warning signs:** Graph queries return fewer results than UI shows, tag counts differ

### Pitfall 2: Files Exist in project_files But Not in REL

**What goes wrong:** 143 project files exist, only 108 are in REL (and only from workflow outputs)
**Why it happens:** No entry point for user-created files
**How to avoid:** Add ensureFileEntity() call in file save handler AND staging move handler

### Pitfall 3: Metadata JSON Merge Conflicts

**What goes wrong:** New file_metadata overwrites existing rel_entities.metadata
**Why it happens:** Not merging, just replacing metadata JSON
**How to avoid:** Read existing metadata, merge with new, write back (see applyFileMetadata pattern)

## Code Examples

### entityGraph.js: queryGraph() usage

```javascript
// Source: src/entityGraph.js (existing)
const entities = await queryGraph(db, {
  type: 'file',
  scope: 'project',
  memory_type: 'semantic',
  limit: 50,
});
```

### relTracking.js: registerOutputFiles() pattern

```javascript
// Source: api/_lib/relTracking.js
// Pattern to follow for ensureFileEntity()
await db.execute(
  `INSERT INTO rel_entities (uri, type, status, scope, metadata)
   VALUES (?, 'file', 'complete', 'project', ?)
   ON DUPLICATE KEY UPDATE status = 'complete', metadata = VALUES(metadata), updated_at = NOW()`,
  [fileUri, JSON.stringify(metadata)]
);
```

## Phase Requirements

| ID     | Description                                                                  | Research Support                                                          |
| ------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| REL-01 | All project files registered as REL entities on creation                     | ensureFileEntity() integrated into files.js and staging.js handlers       |
| REL-02 | User tags ↔ REL entity tags synchronized bidirectionally                     | syncTags() function writes to both entity_tags and rel_entity_tags        |
| REL-03 | file_metadata updates propagate to rel_entities.metadata                     | applyFileMetadata() pattern handles metadata merge on PUT                 |
| REL-04 | Entity graph queryable for context ("all entities tagged X")                 | queryGraph() already supports tag filtering via memory_type/uriPattern    |
| REL-05 | getLineage(), getDependencies(), queryGraph() work across ALL project assets | Adding user files to REL enables these functions to traverse full project |

## Open Questions

1. **How to detect skeleton files for auto-tags?**
   - What we know: projectFactory.js has makeDefaultFiles() that creates skeleton files
   - What's unclear: When is ensureFileEntity() called relative to makeDefaultFiles()? Need to verify call order
   - Recommendation: Add ensureFileEntity() call after makeDefaultFiles() in projectFactory, pass file path to determine auto-tags from D-05 table

2. **entity_metrics table schema needed now?**
   - What we know: D-09 says add schema (for future phases)
   - What's unclear: Should schema be created now, or just the INSERT statement prepared?
   - Recommendation: Create table schema now — Phase 3 will need it

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
| ---------- | ----------- | --------- | ------- | -------- |
| Node.js    | Runtime     | ✓         | 20.x+   | —        |
| MySQL      | Database    | ✓         | 8.x     | —        |
| mysql2     | DB driver   | ✓         | ^3.x    | —        |

**No missing dependencies.**

## Validation Architecture

### Test Framework

| Property           | Value                                     |
| ------------------ | ----------------------------------------- |
| Framework          | vitest (if exists) or manual verification |
| Config file        | vitest.config.js (check if exists)        |
| Quick run command  | npm test or manual API verification       |
| Full suite command | Full test suite or manual e2e             |

### Phase Requirements → Test Map

| Req ID | Behavior                                     | Test Type   | Automated Command                   | File Exists?      |
| ------ | -------------------------------------------- | ----------- | ----------------------------------- | ----------------- |
| REL-01 | File created → REL entity exists             | Integration | Manual: POST file → query REL       | ❌ Wave 0         |
| REL-02 | Tag added → appears in both tables           | Integration | Manual: add tag → query both tables | ❌ Wave 0         |
| REL-03 | file_metadata updated → REL metadata updated | Integration | Manual: PUT metadata → query REL    | ❌ Wave 0         |
| REL-04 | Graph queries return tagged entities         | Query       | Manual: queryGraph with tag         | ✅ entityGraph.js |
| REL-05 | Lineage/dependencies work for user files     | Query       | Manual: getLineage(userFile)        | ✅ entityGraph.js |

### Sampling Rate

- **Per task commit:** Manual API test (POST file, verify in REL)
- **Per wave merge:** Full manual test of all 5 requirements
- **Phase gate:** All requirements verified manually

### Wave 0 Gaps

- [ ] No existing test framework detected — verification is manual
- [ ] No dedicated REL integration tests

## Security Domain

> Security enforcement enabled (ASVS L1)

### Applicable ASVS Categories

| ASVS Category         | Applies | Standard Control                                       |
| --------------------- | ------- | ------------------------------------------------------ |
| V2 Authentication     | no      | —                                                      |
| V3 Session Management | no      | —                                                      |
| V4 Access Control     | yes     | User ID check in handlers (userId from req)            |
| V5 Input Validation   | yes     | Parameterized queries (db.execute with ? placeholders) |
| V6 Cryptography       | no      | —                                                      |

### Known Threat Patterns

| Pattern       | STRIDE    | Standard Mitigation                        |
| ------------- | --------- | ------------------------------------------ |
| SQL injection | Tampering | Parameterized queries via mysql2 execute() |
| URI injection | Tampering | isValidURI() validates brain:// format     |

## Sources

### Primary (HIGH confidence)

- src/entityGraph.js — Verified: 8 core functions exist, queryGraph supports filters
- api/\_lib/relTracking.js — Verified: registerOutputFiles() pattern exists, applies metadata
- api/\_lib/handlers/files.js — Verified: POST file_metadata handler exists
- api/\_lib/handlers/staging.js — Verified: PUT moveToFolder handler exists

### Secondary (MEDIUM confidence)

- CONTEXT.md decisions — User-specified requirements

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH — All code verified in codebase
- Architecture: HIGH — Patterns verified from existing code
- Pitfalls: HIGH — Based on CLAUDES_FINAL_PLAN.txt gap analysis

**Research date:** 2026-04-06
**Valid until:** 30 days (REL system is stable, patterns are established)
