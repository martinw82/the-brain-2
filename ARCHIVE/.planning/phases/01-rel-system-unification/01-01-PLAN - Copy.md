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
    - 'Any file created in project automatically appears as REL entity with metadata'
    - 'User-created tags sync bidirectionally to REL entity tags (change in either system reflects in both)'
    - 'File metadata changes propagate to REL entity metadata automatically'
    - 'Graph queries return ALL entities matching criteria, not just workflow outputs'
    - 'Lineage and dependency queries work across all project asset types'
  artifacts:
    - path: 'api/_lib/relTracking.js'
      provides: 'ensureFileEntity() function for file-to-REL mapping'
      exports: ['ensureFileEntity']
    - path: 'api/_lib/handlers/files.js'
      provides: 'File save handler with REL integration'
      contains: 'ensureFileEntity call on POST file_metadata'
    - path: 'api/_lib/handlers/staging.js'
      provides: 'Staging move handler with REL integration'
      contains: 'ensureFileEntity call on moveToFolder'
  key_links:
    - from: 'handlers/files.js'
      to: 'relTracking.js'
      via: 'ensureFileEntity call'
      pattern: 'POST.*file_metadata.*ensureFileEntity'
    - from: 'handlers/staging.js'
      to: 'relTracking.js'
      via: 'ensureFileEntity call'
      pattern: 'moveToFolder.*ensureFileEntity'
    - from: 'entityGraph.js'
      to: 'rel_entities table'
      via: 'createNode, queryGraph'
      pattern: 'INSERT.*rel_entities|SELECT.*rel_entities'
---

<objective>
Create PLAN.md for Phase 1: REL System Unification - implementing the bridges between user files/staging and the REL entity graph.

**Phase Goal:** All project assets and user tags are discoverable through the REL entity graph

**Requirements:** REL-01, REL-02, REL-03, REL-04, REL-05
</objective>

<context>
@.planning/STATE.md
@.planning/ROADMAP.md
@.planning/REQUIREMENTS.md
@.planning/phases/01-rel-system-unification/01-CONTEXT.md
@.planning/phases/01-rel-system-unification/01-RESEARCH.md

# Key code references:

From src/entityGraph.js (existing 8 core functions):

- createNode(db, uri, type, scope, memoryType, meta)
- realizeNode(db, uri, output, checksum)
- linkNodes(db, sourceUri, targetUri, relationType, confidence)
- queryGraph(db, filters) - supports type, status, scope, memory_type, uriPattern, limit, offset
- getLineage(db, uri, maxDepth) - traverses generated_by edges
- getDependencies(db, uri) - returns entities this entity depends_on

From api/\_lib/relTracking.js (existing registerOutputFiles pattern):

- Uses parameterized queries (mysql2 execute)
- ON DUPLICATE KEY UPDATE pattern
- Creates links: task (generated_by), project (part_of), workflow (output_from)

From api/\_lib/handlers/files.js:

- POST file_metadata handler at line 18-26
- PUT file_metadata handler at line 27-38

From api/\_lib/handlers/staging.js:

- PUT staging with action=moveToFolder at line 54-117
- Creates project_files entry, deletes staging entry

# URI scheme (per D-02):

Format: brain://{projectId}/{folder}/{subfolder}/filename.ext
Examples: brain://my-project/assets/promo.mp4, brain://my-project/finance/budget.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add ensureFileEntity() to relTracking.js</name>
  <files>api/_lib/relTracking.js</files>
  <read_first>api/_lib/relTracking.js</read_first>
  <action>
Add ensureFileEntity() function to api/_lib/relTracking.js following the existing registerOutputFiles() pattern:

1. Function signature: async function ensureFileEntity(db, { projectId, filePath, type = 'file', memoryType, metadata = {} })

2. Build URI: `brain://${projectId}/${filePath}` (format per D-02)

3. Determine memory_type from file path using D-05 skeleton file defaults:
   - PROJECT_OVERVIEW.md → 'semantic'
   - DEVLOG.md → 'episodic'
   - TASKS.md → 'policy'
   - SYSTEM_INDEX.md → 'semantic'
   - system/\* files → 'policy'
   - tools/\* files → 'procedural'
   - Default for other files: 'semantic'

4. Determine auto-tags from D-05 table:
   - PROJECT_OVERVIEW.md → ['guideline', 'core']
   - DEVLOG.md → ['log']
   - TASKS.md → ['tracking']
   - SYSTEM_INDEX.md → ['system', 'index']
   - system/\* → ['config']
   - tools/\* → ['utility']
   - Default: none

5. Insert entity using ON DUPLICATE KEY UPDATE:

   ```javascript
   await db.execute(
     `INSERT INTO rel_entities (uri, type, status, scope, memory_type, metadata)
      VALUES (?, ?, 'complete', 'project', ?, ?)
      ON DUPLICATE KEY UPDATE status = 'complete', memory_type = COALESCE(VALUES(memory_type), memory_type), metadata = VALUES(metadata), updated_at = NOW()`,
     [uri, type, memoryType, JSON.stringify(metadata)]
   );
   ```

6. Create part_of link to project:

   ```javascript
   await db.execute(
     `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
      VALUES (?, ?, 'part_of', 1.0)
      ON DUPLICATE KEY UPDATE confidence = 1.0`,
     [uri, `brain://${projectId}/project`]
   );
   ```

7. Add auto-tags to rel_entity_tags (non-inherited):

   ```javascript
   for (const tag of autoTags) {
     await db.execute(
       `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE) ON DUPLICATE KEY UPDATE inherited = FALSE`,
       [uri, tag]
     );
   }
   ```

8. Export the function.
   </action>
   <verify>grep -l "ensureFileEntity" api/\_lib/relTracking.js</verify>
   <done>ensureFileEntity function exists in relTracking.js, handles auto-tags and memory_type from D-05, creates part_of link to project</done>
   <acceptance_criteria>

- [ ] ensureFileEntity exported from relTracking.js
- [ ] Function accepts projectId, filePath, type, memoryType, metadata params
- [ ] URI format is brain://{projectId}/{filePath}
- [ ] Auto-tags applied from D-05 table based on file path
- [ ] Memory type inferred from D-05 table for skeleton files
- [ ] Creates rel_entities entry with 'complete' status
- [ ] Creates part_of link to project
      </acceptance_criteria>
      </task>

<task type="auto">
  <name>Task 2: Integrate ensureFileEntity into files.js handler</name>
  <files>api/_lib/handlers/files.js</files>
  <read_first>api/_lib/handlers/files.js</read_first>
  <action>
Integrate ensureFileEntity() call into the POST file_metadata handler in api/_lib/handlers/files.js:

1. Import ensureFileEntity at top of file (or use existing import pattern):

   ```javascript
   import { ensureFileEntity } from '../relTracking.js';
   ```

2. In POST file_metadata handler (around line 18-26), after successful INSERT:

   After:

   ```javascript
   await db.execute(
     'INSERT INTO file_metadata (project_id, user_id, file_path, category, status, metadata_json) VALUES (?, ?, ?, ?, ?, ?)',
     [
       pid,
       userId,
       fp,
       category || null,
       status || 'draft',
       metadata_json ? JSON.stringify(metadata_json) : null,
     ]
   );
   ```

   Add:

   ```javascript
   // Also register in REL entity graph
   await ensureFileEntity(db, {
     projectId: pid,
     filePath: fp,
     type: 'file',
     memoryType: null, // Will be inferred in function
     metadata: { category, status, user_id: userId },
   });
   ```

3. In PUT file_metadata handler (around line 27-38), after successful UPDATE:

   After updating, call ensureFileEntity to update metadata:

   ```javascript
   // Sync metadata to REL entity
   await ensureFileEntity(db, {
     projectId: pid,
     filePath: fp,
     type: 'file',
     metadata: { category, status, updated: true },
   });
   ```

   Note: ensureFileEntity with ON DUPLICATE KEY UPDATE will merge metadata.
   </action>
   <verify>grep -A5 "INSERT INTO file_metadata" api/\_lib/handlers/files.js | grep -c "ensureFileEntity"</verify>
   <done>POST and PUT file_metadata handlers call ensureFileEntity after database operations</done>
   <acceptance_criteria>

- [ ] POST file_metadata calls ensureFileEntity after insert
- [ ] PUT file_metadata calls ensureFileEntity after update
- [ ] File builds without errors
      </acceptance_criteria>
      </task>

<task type="auto">
  <name>Task 3: Integrate ensureFileEntity into staging.js handler</name>
  <files>api/_lib/handlers/staging.js</files>
  <read_first>api/_lib/handlers/staging.js</read_first>
  <action>
Integrate ensureFileEntity() call into the moveToFolder action in staging.js:

1. Import ensureFileEntity at top of file:

   ```javascript
   import { ensureFileEntity } from '../relTracking.js';
   ```

2. In the moveToFolder action (around line 54-117), after the file is successfully moved to project_files:

   After:

   ```javascript
   await db.execute(
     'UPDATE staging SET folder_path = ?, filed_at = ? WHERE id = ? AND user_id = ?',
     [finalPath, filedAt, resourceId, userId]
   );
   ```

   Add before the return statement:

   ```javascript
   // Also register in REL entity graph
   await ensureFileEntity(db, {
     projectId: stagingItem.project_id,
     filePath: finalPath,
     type: 'file',
     memoryType: null,
     metadata: {
       staging_id: resourceId,
       filed_at: filedAt,
       original_name: stagingItem.name,
     },
   });
   ```

   The stagingItem variable is already in scope from the query at line 56-62.
   The finalPath variable contains the new file path after the move.
   </action>
   <verify>grep -B2 -A5 "UPDATE staging SET folder_path" api/\_lib/handlers/staging.js | grep -c "ensureFileEntity"</verify>
   <done>moveToFolder action calls ensureFileEntity after moving file to project_files</done>
   <acceptance_criteria>

- [ ] PUT staging?action=moveToFolder calls ensureFileEntity after folder_path update
- [ ] Passes project_id and finalPath correctly
- [ ] File builds without errors
      </acceptance_criteria>
      </task>

<task type="auto">
  <name>Task 4: Add bidirectional tag sync to entity_tags operations</name>
  <files>api/_lib/handlers/files.js</files>
  <read_first>api/_lib/handlers/files.js</read_first>
  <action>
Add bidirectional tag sync following D-08 requirement: "When user tags in UI → writes to both entity_tags AND rel_entity_tags"

1. If there is a tag-related handler in files.js (check for PUT with tags or similar), add sync:

   Add a helper function for tag sync:

   ```javascript
   /**
    * Sync tags to both legacy entity_tags and REL rel_entity_tags
    * Per D-08: immediate sync on every tag add/change
    */
   async function syncFileTags(db, projectId, filePath, tags) {
     const fileUri = `brain://${projectId}/${filePath}`;

     // Get entity_id from project_files if needed for entity_tags
     const [fileRows] = await db.execute(
       'SELECT id FROM project_files WHERE project_id = ? AND path = ?',
       [projectId, filePath]
     );
     const entityId = fileRows.length > 0 ? fileRows[0].id : null;

     for (const tag of tags) {
       // Write to legacy system (entity_tags)
       if (entityId) {
         await db.execute(
           `INSERT INTO entity_tags (entity_id, tag) VALUES (?, ?) ON DUPLICATE KEY UPDATE tag = ?`,
           [entityId, tag, tag]
         );
       }

       // Write to REL system (rel_entity_tags)
       await db.execute(
         `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE) ON DUPLICATE KEY UPDATE inherited = FALSE`,
         [fileUri, tag]
       );
     }
   }
   ```

2. Call this function wherever tags are added/updated (if such handler exists).

   If no tag handler exists in files.js yet, add a PUT handler for tags:

   ```javascript
   // Tag management for files
   if (req.method === 'PUT' && resourceId && req.body.tags) {
     const { tags } = req.body;
     await syncFileTags(db, project_id, file_path, tags);
     return ok(res, { success: true });
   }
   ```

   </action>
   <verify>grep -l "syncFileTags\|rel_entity_tags" api/_lib/handlers/files.js</verify>
   <done>Tags added to files are written to both entity_tags and rel_entity_tags tables</done>
   <acceptance_criteria>

- [ ] Tag operations write to entity_tags table
- [ ] Tag operations write to rel_entity_tags table
- [ ] Both writes happen in same operation (not batched)
      </acceptance_criteria>
      </task>

<task type="auto">
  <name>Task 5: Add entity_metrics table schema (D-09)</name>
  <files>sql/schema.sql</files>
  <read_first>sql/schema.sql</read_first>
  <action>
Add entity_metrics table schema per D-09: "Add entity_metrics table schema - Manual entry: user marks asset as 'performed well' → creates metric event"

1. Create the table if it doesn't exist:

   ```sql
   CREATE TABLE IF NOT EXISTS entity_metrics (
     id VARCHAR(36) PRIMARY KEY,
     entity_uri VARCHAR(255) NOT NULL,
     metric_type ENUM('performance', 'engagement', 'quality', 'feedback') NOT NULL,
     value DECIMAL(5,2) NOT NULL,
     notes TEXT,
     created_by VARCHAR(36) NOT NULL,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     INDEX idx_entity_uri (entity_uri),
     INDEX idx_metric_type (metric_type),
     INDEX idx_created_at (created_at)
   );
   ```

2. Add a handler or API endpoint to record metrics (simple version):
   In an appropriate handler file, add:
   ```javascript
   // POST to record entity performance feedback
   if (resource === 'entity-metrics' && req.method === 'POST') {
     const { entity_uri, metric_type, value, notes } = req.body;
     if (!entity_uri || !metric_type || value === undefined) {
       return err(res, 'entity_uri, metric_type, value required');
     }
     await db.execute(
       'INSERT INTO entity_metrics (id, entity_uri, metric_type, value, notes, created_by) VALUES (UUID(), ?, ?, ?, ?, ?)',
       [entity_uri, metric_type, value, notes || null, userId]
     );
     return ok(res, { success: true }, 201);
   }
   ```
   </action>
   <verify>grep -l "entity_metrics" sql/schema.sql</verify>
   <done>entity_metrics table exists in schema for future phase use</done>
   <acceptance_criteria>

- [ ] entity_metrics table created in schema
- [ ] Columns: id, entity_uri, metric_type, value, notes, created_by, created_at
- [ ] Indexes on entity_uri, metric_type, created_at
      </acceptance_criteria>
      </task>

</tasks>

<threat_model>

## Trust Boundaries

| Boundary                          | Description                                                             |
| --------------------------------- | ----------------------------------------------------------------------- |
| client→API (files.js, staging.js) | Untrusted input (project_id, file_path, tags) crosses here via req.body |
| API→Database                      | Parameterized queries prevent SQL injection                             |

## STRIDE Threat Register

| Threat ID | Category               | Component            | Disposition | Mitigation Plan                                                   |
| --------- | ---------------------- | -------------------- | ----------- | ----------------------------------------------------------------- |
| T-01      | Injection              | files.js, staging.js | mitigate    | Use db.execute() with ? placeholders — never string concatenation |
| T-02      | Tampering              | ensureFileEntity     | mitigate    | Validate projectId/filePath format before building URI            |
| T-03      | Information Disclosure | queryGraph           | accept      | Users only see their own project data (filtered by userId)        |

</threat_model>

<verification>
Manual verification steps:
1. Create a new file in project via API → verify entity appears in rel_entities
2. Add tags to file via API → verify tags appear in both entity_tags and rel_entity_tags
3. Move staging item to folder → verify entity created in rel_entities
4. Update file_metadata → verify rel_entities.metadata is updated
5. Query graph for project files → verify all project files returned (not just workflow outputs)
6. Call getLineage on user file → verify lineage returns correct path
</verification>

<success_criteria>

- [ ] REL-01: Files created via POST file_metadata appear in rel_entities
- [ ] REL-02: Tags sync bidirectionally to rel_entity_tags
- [ ] REL-03: file_metadata updates reflect in rel_entities.metadata
- [ ] REL-04: queryGraph returns all project files, not just workflow outputs
- [ ] REL-05: getLineage/getDependencies work on user-created files
- [ ] D-09: entity_metrics table schema added
      </success_criteria>

<output>
After completion, create `.planning/phases/01-rel-system-unification/01-01-SUMMARY.md`
</output>
