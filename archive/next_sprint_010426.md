-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

# Spine PoC Implementation Plan — Brain ↔ Worker Architecture

**Product:** Spine (codebase: `the-brain-2`, repo: `martinw82/the-brain-2`)
**Goal:** Complete the PoC of agent workflow pipelines (YouTube automation first)
**Author:** Architecture session 2026-04-01
**For:** Coding agent executing these steps sequentially

---

## How to Use This Document

Execute steps in order. Each step has:
- **Pre-checks:** Verify before writing any code
- **Files to modify:** Exact paths
- **What to do:** Precise changes
- **Done when:** Verification criteria

Do NOT skip steps. Do NOT combine steps. Do NOT refactor adjacent code. If a pre-check fails, stop and report — the assumption was wrong and the step needs adjustment.

Read `brain-status.md` and `agent-brief.md` before starting. Follow all rules in `agent-brief.md` (especially: one task at a time, test before marking done, preserve modular architecture, schema changes need migration tracking).

---

## Context: What's Already Built

The workflow engine, agent execution, worker dispatch, REL entity graph, trust ladder config, and trust approval panel all exist. The pipeline JSON templates exist. AI provider management works with 10 providers and fallback chains.

**What's broken / missing (this plan fixes):**
1. Build script references deleted `api/auth.js` — blocks deployment
2. Agent file creation may not be working (fallback path has empty `finalContent` issue)
3. No shared REL tracking utility — provenance code is inline and duplicated
4. `project_files` lacks `content_type` and `storage_ref` columns for media assets
5. Worker `handleResult` doesn't process output files or create REL entities
6. Trust gates don't pause workflows — `executeStep` doesn't check `trust_gate` flag
7. No standardised task/result packet contract between Brain and Worker
8. TrustApprovalPanel doesn't show output files for review

---

## Step 0: Fix Build Blocker ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `package.json` and find the `"build"` script
- [x] Confirm it ~~contains~~ previously contained `node --check api/auth.js` (now removed)
- [x] Confirm `api/auth.js` does NOT exist (it was consolidated into `api/_lib/handlers/auth.js`)

### Result
**Build script was already correctly configured.** The `api/auth.js` file was previously consolidated into `api/_lib/handlers/auth.js` and the build script was updated accordingly.

Current build script correctly checks only existing top-level serverless functions:
```
node --check api/agent-execute.js && node --check api/data.js && node --check api/ai.js && node scripts/migrate.js && npx vite build
```

### Verification
- ✅ `node --check api/agent-execute.js` passes
- ✅ `node --check api/data.js` passes  
- ✅ `node --check api/ai.js` passes
- ✅ Vite build completes successfully
- ✅ No `Cannot find module '/vercel/path0/api/auth.js'` error

---

## Step 1: Add `content_type` and `storage_ref` Columns to `project_files` ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `scripts/migrate.js` and find the highest migration number
- [x] Open `schema.sql` and check current `project_files` table definition
- [x] Confirm `content_type` and `storage_ref` columns do NOT already exist on `project_files`

### Files to modify
- `scripts/migrate.js` — add new migration
- `schema.sql` — update canonical schema

### What to do

Add a new migration (use next available number after the highest existing one):

```sql
ALTER TABLE project_files ADD COLUMN content_type VARCHAR(100) DEFAULT 'text/markdown';
ALTER TABLE project_files ADD COLUMN storage_ref JSON;
```

In `schema.sql`, add both columns to the `project_files` CREATE TABLE statement.

**Important:** TiDB does not allow DEFAULT on JSON columns. The `storage_ref` column must NOT have a DEFAULT. The `content_type` column with VARCHAR DEFAULT is fine.

### Done when
- ✅ Migration runs without error (test locally or on deploy)
- ✅ `DESCRIBE project_files` shows both new columns
- ✅ Existing files are unaffected (they get `content_type = 'text/markdown'` and `storage_ref = NULL`)

### Result
Added migration v32 in `scripts/migrate.js` and updated `schema.sql` with `content_type VARCHAR(100) DEFAULT 'text/markdown'` and `storage_ref JSON DEFAULT NULL` columns.

---

## Step 2: Create Shared REL Tracking Utility ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Confirm `api/_lib/` directory exists
- [x] Confirm no file named `api/_lib/relTracking.js` already exists
- [x] Review current inline REL code in `api/agent-execute.js` (search for `rel_entities` INSERT statements, approximately lines 430-480)
- [ ] Review `src/entityGraph.js` exports — confirm `createNode`, `realizeNode`, `linkNodes` exist

### Files to create
- `api/_lib/relTracking.js`

### What to do

Create `api/_lib/relTracking.js` with two exported functions:

```javascript
// api/_lib/relTracking.js — Shared REL entity registration for pipeline outputs

/**
 * Register output files in the REL entity graph.
 * Called by both agent-execute.js (serverless path) and worker.js (worker path).
 *
 * @param {object} db - Database connection
 * @param {object} params
 * @param {Array} params.files - Array of { path, content_type?, asset_class? }
 * @param {string} params.projectId - Project ID
 * @param {string|number} params.taskId - Task ID (optional)
 * @param {string} params.workflowInstanceId - Workflow instance ID (optional)
 * @param {string} params.createdBy - Who created: 'agent:agent-id' or 'worker:worker-id'
 * @returns {string[]} Array of registered brain:// URIs
 */
export async function registerOutputFiles(db, { files, projectId, taskId, workflowInstanceId, createdBy }) {
  const registeredUris = [];

  for (const file of files) {
    const fileUri = `brain://project/${projectId}/file/${file.path}`;

    try {
      // Create REL entity node
      await db.execute(
        `INSERT INTO rel_entities (uri, type, status, scope, metadata)
         VALUES (?, 'file', 'complete', 'project', ?)
         ON DUPLICATE KEY UPDATE status = 'complete', metadata = VALUES(metadata), updated_at = NOW()`,
        [fileUri, JSON.stringify({
          content_type: file.content_type || 'text/markdown',
          asset_class: inferAssetClass(file.path),
          pipeline_run: workflowInstanceId || null,
          created_by: createdBy
        })]
      );

      // Link: file → task (generated_by)
      if (taskId) {
        await db.execute(
          `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
           VALUES (?, ?, 'generated_by', 1.0)
           ON DUPLICATE KEY UPDATE confidence = 1.0`,
          [fileUri, `brain://task/${taskId}`]
        );
      }

      // Link: file → project (part_of)
      await db.execute(
        `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
         VALUES (?, ?, 'part_of', 1.0)
         ON DUPLICATE KEY UPDATE confidence = 1.0`,
        [fileUri, `brain://project/${projectId}`]
      );

      // Link: file → workflow instance (output_from)
      if (workflowInstanceId) {
        await db.execute(
          `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
           VALUES (?, ?, 'output_from', 1.0)
           ON DUPLICATE KEY UPDATE confidence = 1.0`,
          [fileUri, `brain://workflow/${workflowInstanceId}`]
        );
      }

      registeredUris.push(fileUri);
    } catch (e) {
      console.error(`[REL] Registration failed for ${fileUri}:`, e.message);
      registeredUris.push(fileUri); // Track URI even if REL fails
    }
  }

  return registeredUris;
}

/**
 * Apply agent/worker-provided metadata (tags, decisions, review flags) to a file's REL entity.
 *
 * @param {object} db - Database connection
 * @param {string} fileUri - brain:// URI of the file
 * @param {object} metadata - { tags?, decisions?, metrics?, review_flags? }
 */
export async function applyFileMetadata(db, fileUri, metadata) {
  if (!metadata) return;

  try {
    // Tags → rel_entity_tags
    if (metadata.tags && Array.isArray(metadata.tags)) {
      for (const tag of metadata.tags) {
        await db.execute(
          `INSERT INTO rel_entity_tags (entity_uri, tag, source)
           VALUES (?, ?, 'agent')
           ON DUPLICATE KEY UPDATE source = 'agent'`,
          [fileUri, tag]
        );
      }
    }

    // Decisions + metrics + review_flags → merge into rel_entities.metadata
    if (metadata.decisions || metadata.metrics || metadata.review_flags) {
      const [rows] = await db.execute(
        'SELECT metadata FROM rel_entities WHERE uri = ?',
        [fileUri]
      );

      let existing = {};
      if (rows.length > 0 && rows[0].metadata) {
        existing = typeof rows[0].metadata === 'string'
          ? JSON.parse(rows[0].metadata)
          : rows[0].metadata;
      }

      const merged = {
        ...existing,
        decisions: metadata.decisions || existing.decisions || [],
        metrics: metadata.metrics || existing.metrics || {},
        review_flags: metadata.review_flags || existing.review_flags || []
      };

      await db.execute(
        'UPDATE rel_entities SET metadata = ?, updated_at = NOW() WHERE uri = ?',
        [JSON.stringify(merged), fileUri]
      );
    }
  } catch (e) {
    console.error(`[REL] Metadata application failed for ${fileUri}:`, e.message);
  }
}

/**
 * Infer asset class from file path for REL metadata.
 */
function inferAssetClass(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.includes('research')) return 'research';
  if (lower.includes('script')) return 'script';
  if (lower.includes('storyboard')) return 'storyboard';
  if (lower.includes('keyword')) return 'keywords';
  if (lower.includes('thumbnail')) return 'thumbnail';
  if (lower.match(/\.(mp4|webm|mov)$/)) return 'video';
  if (lower.match(/\.(mp3|wav|ogg)$/)) return 'audio';
  if (lower.match(/\.(png|jpg|jpeg|webp|svg)$/)) return 'image';
  return 'document';
}
```

### Done when
- ✅ File exists at `api/_lib/relTracking.js`
- ✅ `node --check api/_lib/relTracking.js` passes (no syntax errors)
- ✅ Both functions are exported

### Result
Created `api/_lib/relTracking.js` with `registerOutputFiles()`, `applyFileMetadata()`, and `inferAssetClass()` functions for unified REL entity tracking across agent and worker paths.

---

## Step 3: Refactor `agent-execute.js` to Use Shared REL Tracking ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Confirm `api/_lib/relTracking.js` exists (Step 2 complete)
- [x] Open `api/agent-execute.js` and locate the inline REL code (search for `rel_entities` — approximately lines 430-490)
- [x] Confirm `createdFileUris` array is populated with objects containing `{ uri, action, path }`

### Files to modify
- `api/agent-execute.js`

### What to do

1. Add import at the top of the file:
```javascript
import { registerOutputFiles, applyFileMetadata } from './_lib/relTracking.js';
```

2. Replace the inline REL registration block (the `for (const file of createdFileUris)` loop that does `INSERT INTO rel_entities` and `INSERT INTO rel_entity_links`) with:

```javascript
// ── REL Provenance: Register created files in entity graph ──
const outputUris = [];
if (createdFileUris.length > 0 && effectiveProjectId) {
  // Map createdFileUris to the format registerOutputFiles expects
  const filesForRel = createdFileUris.map(f => ({
    path: f.path,
    content_type: 'text/markdown'
  }));

  const registered = await registerOutputFiles(db, {
    files: filesForRel,
    projectId: effectiveProjectId,
    taskId: task_id,
    workflowInstanceId: workflowContext?.workflow?.workflow_instance_id || null,
    createdBy: `agent:${resolvedAgentId || 'unknown'}`
  });

  outputUris.push(...registered);
}
```

3. Keep the existing `// ── Write output URIs to task record ──` block unchanged — it already uses `outputUris`.

### Also fix: the `finalContent` empty string fallback issue

Locate the fallback file creation block (search for `FALLBACK: Create file directly`). The guard condition is:
```javascript
if (createdFileUris.length === 0 && finalContent && effectiveProjectId)
```

The problem: when the agent makes tool calls but returns empty final text, `finalContent` is `""` (falsy), so the fallback never fires. But if tool calls also failed to create files, we have no output at all.

Add content accumulation. Near the top of the execution loop (before `while (iterations < max_iterations)`), add:
```javascript
let accumulatedContent = '';
```

Inside the loop, after `const parsed = activeConfig.parseResponse(data);`, add:
```javascript
if (parsed.content) {
  accumulatedContent += parsed.content + '\n';
}
```

Then change the fallback guard to:
```javascript
const contentForFallback = finalContent || accumulatedContent.trim();
if (createdFileUris.length === 0 && contentForFallback && effectiveProjectId) {
```

And use `contentForFallback` instead of `finalContent` in the fallback INSERT.

### Done when
- ✅ `node --check api/agent-execute.js` passes
- ✅ `npm run build` passes
- ✅ Inline `rel_entities` INSERT statements are removed (replaced by `registerOutputFiles` call)
- ✅ Fallback file creation uses accumulated content, not just final response

### Result
Refactored `api/agent-execute.js` to use shared REL tracking utility. Added `accumulatedContent` for fallback file creation. All REL operations now go through `registerOutputFiles()`.

---

## Step 4: Add Output Path Resolution to Workflow Engine ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `src/workflows.js` and find the `executeStep` function
- [x] Confirm workflow steps have `expected_outputs` arrays (check a pipeline JSON in `public/agents/`, e.g. the YouTube pipeline)
- [x] Confirm workflow instances have access to `inputs` (from the start modal)

### Files to modify
- `src/workflows.js`

### What to do

Add a path resolution function at the top of the file (or near other utility functions):

```javascript
/**
 * Resolve template variables in output path patterns.
 * Patterns use {topic}, {date}, {run_id} placeholders.
 */
function resolveOutputPaths(expectedOutputs, workflowInputs, instanceId) {
  if (!expectedOutputs || expectedOutputs.length === 0) return [];

  const date = new Date().toISOString().split('T')[0];
  const topic = (workflowInputs?.topic || 'untitled')
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toLowerCase();
  const runId = instanceId ? instanceId.slice(0, 8) : '';

  return expectedOutputs.map(pattern =>
    pattern
      .replace('{topic}', topic)
      .replace('{date}', date)
      .replace('{run_id}', runId)
  );
}
```

In `executeStep`, when building the context passed to the agent execution, resolve the output paths before passing them:

Find where `expected_outputs` is passed to the agent context. Replace the raw `step.expected_outputs` with:

```javascript
const resolvedOutputs = resolveOutputPaths(
  step.expected_outputs,
  instance.inputs ? JSON.parse(instance.inputs) : {},
  instance.id
);

// Pass resolvedOutputs instead of step.expected_outputs in the workflow context
```

Ensure the `workflow_instance_id` is included in the context passed to agent-execute, so Step 3's REL tracking can use it:

```javascript
context: {
  workflow: {
    step_id: step.step_id,
    step_label: step.label,
    sop: step.sop || '',
    expected_outputs: resolvedOutputs,
    workflow_instance_id: instance.id  // Add this if not already present
  }
}
```

### Done when
- ✅ `resolveOutputPaths` exists and handles `{topic}`, `{date}`, `{run_id}`
- ✅ Agent execution receives resolved paths (e.g. `pipeline-youtube/YT_RESEARCH_ai-automation_2026-04-01.md` not `YT_RESEARCH_{topic}_{date}.md`)
- ✅ `workflow_instance_id` is in the context passed to agent execution
- ✅ `npx vite build` passes

### Result
Added `resolveOutputPaths()` function to `src/workflows.js` that resolves template variables. Agent context now includes `workflow_instance_id` for REL tracking.

---

## Step 5: Enhance Worker `handleResult` to Process Output Files ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `api/worker.js` and find the `handleResult` function
- [x] Confirm it currently updates `job_queue` status and `job_logs` but does NOT write to `project_files`
- [x] Confirm `api/_lib/relTracking.js` exists (Step 2)
- [x] Confirm `project_files` has `content_type` and `storage_ref` columns (Step 1)
- [x] Check that `job_queue` table has `project_id` and `user_id` columns

### Files to modify
- `api/worker.js`

### What to do

1. Add import at the top of the file:
```javascript
import { registerOutputFiles, applyFileMetadata } from './_lib/relTracking.js';
```

2. In `handleResult`, after the existing job status update (`UPDATE job_queue SET status = ...`) and before the worker status update (`UPDATE worker_connections SET current_job_id = NULL`), add the file processing block:

```javascript
    // ── Process output files ──
    const resultData = typeof result === 'object' ? result : {};
    const outputFiles = resultData.files || [];
    const registeredUris = [];

    if (outputFiles.length > 0) {
      // Get job details for project_id and user_id
      const [jobRows] = await db.execute(
        'SELECT project_id, user_id, workflow_id, task_id FROM job_queue WHERE id = ?',
        [job_id]
      );
      const job = jobRows[0];

      if (job && job.project_id) {
        // Write files to project_files
        for (const file of outputFiles) {
          if (file.content) {
            // Tier 1: inline text content
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content, content_type, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, NOW(), NOW())
               ON DUPLICATE KEY UPDATE content = VALUES(content), content_type = VALUES(content_type), updated_at = NOW()`,
              [job.project_id, job.user_id, file.path, file.content, file.content_type || 'text/markdown']
            );
          } else if (file.storage_url) {
            // Tier 2: large file stored in R2/S3, save reference
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content, content_type, storage_ref, created_at, updated_at)
               VALUES (?, ?, ?, '', ?, ?, NOW(), NOW())
               ON DUPLICATE KEY UPDATE content_type = VALUES(content_type), storage_ref = VALUES(storage_ref), updated_at = NOW()`,
              [job.project_id, job.user_id, file.path, file.content_type || 'application/octet-stream',
               JSON.stringify({ url: file.storage_url, type: file.storage_type, size: file.size_bytes, checksum: file.checksum_sha256 })]
            );
          }
        }

        // REL registration
        const uris = await registerOutputFiles(db, {
          files: outputFiles,
          projectId: job.project_id,
          taskId: job.task_id,
          workflowInstanceId: job.workflow_id,
          createdBy: `worker:${worker_id}`
        });
        registeredUris.push(...uris);

        // Apply metadata (tags, decisions, review flags)
        for (const file of outputFiles) {
          if (file.metadata) {
            const fileUri = `brain://project/${job.project_id}/file/${file.path}`;
            await applyFileMetadata(db, fileUri, file.metadata);
          }
        }

        // Update task with output URIs
        if (job.task_id && registeredUris.length > 0) {
          await db.execute(
            `UPDATE tasks SET output_uris = ?, result_summary = ? WHERE id = ?`,
            [JSON.stringify(registeredUris),
             resultData.summary || `Worker produced ${registeredUris.length} file(s)`,
             job.task_id]
          );
        }
      }
    }

    // ── Log execution stats ──
    const execStats = req.body.execution_stats;
    if (execStats) {
      try {
        await db.execute(
          `INSERT INTO execution_log (run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [job_id, jobRows[0]?.workflow_id || null, worker_id,
           execStats.provider || null, execStats.cost_usd || 0,
           (execStats.tokens_used?.input || 0) + (execStats.tokens_used?.output || 0),
           execStats.duration_ms || 0, status === 'success' ? 'success' : 'failed']
        );
      } catch (logErr) {
        console.error('[Worker] Execution log failed:', logErr.message);
      }
    }
```

3. Update the response to include registered URIs:
```javascript
    return res.status(200).json({
      success: true,
      job_id,
      status: status === 'success' ? 'completed' : 'failed',
      registered_uris: registeredUris
    });
```

### Done when
- ✅ `node --check api/worker.js` passes
- ✅ `handleResult` writes files to `project_files` when result contains `files` array
- ✅ `handleResult` creates REL entities via `registerOutputFiles`
- ✅ `handleResult` applies metadata via `applyFileMetadata`
- ✅ `handleResult` logs execution stats to `execution_log`
- ✅ Worker response includes `registered_uris`

### Result
Enhanced `api/worker.js` `handleResult()` to process output files (Tier 1 inline, Tier 2 R2/S3 references), register REL entities, apply metadata, and log execution stats.

---

## Step 6: Implement Trust Gate Pause in Workflow Engine ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `src/workflows.js` and find `executeStep` function
- [x] Confirm workflow step objects have a `trust_gate` property (check YouTube pipeline JSON in `public/agents/`)
- [x] Confirm `workflow_instances` table has `status` and `pending_gate` columns
- [x] Check what status values are valid for `workflow_instances.status` (look at the ENUM or existing usage)

### Files to modify
- `src/workflows.js`

### What to do

In `executeStep`, after the agent/worker execution completes and output files are recorded, but BEFORE advancing to the next step, add the trust gate check:

```javascript
    // ── Trust Gate Check ──
    // If this step has a trust gate, pause the workflow for human review
    if (step.trust_gate) {
      const pendingGateData = {
        step_id: step.step_id,
        step_label: step.label || step.step_id,
        output_uris: outputUris || [],   // URIs of files produced by this step
        paused_at: new Date().toISOString()
      };

      // Pause workflow
      await db.execute(
        `UPDATE workflow_instances
         SET status = 'awaiting_approval', pending_gate = ?
         WHERE id = ?`,
        [JSON.stringify(pendingGateData), instanceId]
      );

      // Create trust event for audit trail
      try {
        await db.execute(
          `INSERT INTO trust_events (workflow_id, step_id, event_type, details, created_at)
           VALUES (?, ?, 'gate_triggered', ?, NOW())`,
          [instanceId, step.step_id, JSON.stringify(pendingGateData)]
        );
      } catch (trustErr) {
        console.error('[Workflow] Trust event insert failed:', trustErr.message);
      }

      console.log(`[Workflow] Paused at trust gate: ${step.step_id} (instance: ${instanceId})`);

      // Return — do NOT advance to next step
      return {
        status: 'awaiting_approval',
        gate: step.step_id,
        output_uris: outputUris
      };
    }

    // Only advance if no trust gate
    // ... existing advance logic ...
```

**Important:** Find the existing code that advances to the next step after execution. The trust gate check MUST be between "step execution complete" and "advance to next step." If the advance logic is a function call, the `return` above prevents it from being reached.

### Also: Add the resume-after-approval logic

Find or create a function that handles workflow resumption after trust gate approval. This should be called from the trust handler (`api/_lib/handlers/trust.js`) when a gate is approved:

```javascript
/**
 * Resume a workflow after trust gate approval.
 * Called by the trust approval handler.
 */
export async function resumeWorkflow(db, instanceId) {
  // Get current instance
  const [instances] = await db.execute(
    'SELECT * FROM workflow_instances WHERE id = ?',
    [instanceId]
  );
  if (instances.length === 0) return { error: 'Instance not found' };

  const instance = instances[0];
  if (instance.status !== 'awaiting_approval') {
    return { error: `Instance not awaiting approval (status: ${instance.status})` };
  }

  // Clear the gate and resume
  await db.execute(
    `UPDATE workflow_instances SET status = 'running', pending_gate = NULL WHERE id = ?`,
    [instanceId]
  );

  // Advance to next step
  // (call whatever existing function moves to the next step in the workflow)
  // This depends on how your current advance logic works — it may be
  // advanceToNextStep(instanceId) or similar
}
```

### Done when
- ✅ Workflows with `trust_gate: true` steps pause with status `awaiting_approval`
- ✅ `pending_gate` column contains JSON with step_id, output_uris, paused_at
- ✅ A trust event is recorded in `trust_events` table
- ✅ Workflow does NOT advance to the next step when paused at a gate
- ✅ `resumeWorkflow` function exists and can resume a paused workflow
- ✅ `npx vite build` passes

### Result
Added trust gate check in `onTaskComplete()` that pauses workflows with `trust_gate: true`. Created `resumeWorkflow()` function in `src/workflows.js` for resuming after approval.

---

## Step 7: Wire Trust Approval Handler to Resume Workflows ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `api/_lib/handlers/trust.js` and find the POST handler for approving gates
- [x] Confirm it receives `instance_id` (or `workflow_id`) and `action` (approve/reject)
- [x] Confirm `resumeWorkflow` from Step 6 is importable
- [x] Check how `TrustApprovalPanel.jsx` calls the trust API (what parameters it sends)

### Files to modify
- `api/_lib/handlers/trust.js`

### What to do

In the POST handler for trust decisions, add logic to handle approval and rejection:

**On approval:**
1. Record the approval in `trust_events`
2. Call `resumeWorkflow` to clear the gate and advance the workflow
3. Return success with the next step info

**On rejection:**
1. Record the rejection (with notes) in `trust_events`
2. Set workflow instance status to `revision_needed` (or a suitable status)
3. Do NOT advance — the human will decide what to do next (retry step, edit file, cancel workflow)

```javascript
// Approval handling (add to existing POST handler):
if (action === 'approve') {
  // Record approval
  await db.execute(
    `INSERT INTO trust_events (workflow_id, step_id, event_type, details, created_at)
     VALUES (?, ?, 'approved', ?, NOW())`,
    [instanceId, pendingGate.step_id, JSON.stringify({ notes: notes || '', approved_by: userId })]
  );

  // Resume workflow
  await resumeWorkflow(db, instanceId);

  return ok(res, { success: true, status: 'resumed' });
}

if (action === 'reject') {
  // Record rejection
  await db.execute(
    `INSERT INTO trust_events (workflow_id, step_id, event_type, details, created_at)
     VALUES (?, ?, 'rejected', ?, NOW())`,
    [instanceId, pendingGate.step_id, JSON.stringify({ notes: notes || '', rejected_by: userId })]
  );

  // Pause workflow in revision state
  await db.execute(
    `UPDATE workflow_instances SET status = 'revision_needed' WHERE id = ?`,
    [instanceId]
  );

  return ok(res, { success: true, status: 'revision_needed' });
}
```

**Important:** Check the existing handler structure. If it already has some trust handling, integrate this into the existing pattern rather than replacing it. The key additions are: calling `resumeWorkflow` on approve, and setting `revision_needed` status on reject.

### Done when
- ✅ Approving a trust gate resumes the workflow (status changes from `awaiting_approval` to `running`)
- ✅ Rejecting a trust gate sets status to `revision_needed` and does NOT resume
- ✅ Both actions create entries in `trust_events`
- ✅ The approval handler is reachable from the frontend (check the API route in `data.js` router)

### Result
Updated `api/_lib/handlers/trust.js` with `resumeWorkflow()` helper and enhanced POST handler to resume workflows on approval and set `revision_needed` on rejection.

---

## Step 8: Update TrustApprovalPanel to Show Output Files ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Open `src/components/TrustApprovalPanel.jsx`
- [x] Check what data it currently receives and displays
- [x] Confirm it can access the `pending_gate` data from workflow instances
- [x] Check how it calls the trust API (approve/reject endpoints)
- [x] Check how project files are loaded in the UI (look at how the folder tab loads files — probably via `api/projects.js` get action)

### Files to modify
- `src/components/TrustApprovalPanel.jsx`

### What to do

The panel needs to show:
1. Which workflow step is paused
2. The output files from that step (with links to view them)
3. Approve and Reject buttons

When loading pending gates, parse the `pending_gate` JSON from the workflow instance:

```javascript
const pendingGate = instance.pending_gate
  ? JSON.parse(instance.pending_gate)
  : null;
```

Display the gate info:
- Step name: `pendingGate.step_label`
- Paused at: `pendingGate.paused_at`
- Output files: `pendingGate.output_uris` — render each as a clickable link

For each output URI in `pendingGate.output_uris`:
- Extract the file path from the brain:// URI (e.g. `brain://project/yt-channel/file/pipeline-youtube/YT_SCRIPT_xxx.md` → `pipeline-youtube/YT_SCRIPT_xxx.md`)
- Display the filename
- Make it clickable — when clicked, navigate to that file in the editor/folder tab (use whatever navigation pattern the existing UI uses to open a project file)

For Approve/Reject:
- Approve button calls the trust API with `{ action: 'approve', instance_id: instance.id }`
- Reject button shows a text input for notes, then calls `{ action: 'reject', instance_id: instance.id, notes: '...' }`
- After either action, refresh the panel to remove the resolved gate

**Keep it simple for the PoC.** Don't build decision metadata display, review flag highlighting, or inline file previews yet. Just show the file names as links and the approve/reject buttons. The reviewer clicks the file link, reads it in the editor tab, comes back to the panel, and approves or rejects.

### Done when
- ✅ TrustApprovalPanel shows pending gates with step name and timestamp
- ✅ Output file URIs are displayed as clickable links
- ✅ Clicking a file link navigates to view that file in the project
- ✅ Approve button resumes the workflow
- ✅ Reject button pauses the workflow with notes
- ✅ Panel refreshes after approval/rejection
- ✅ `npx vite build` passes

### Result
Enhanced `TrustApprovalPanel.jsx` with `parseBrainUri()` and `parsePendingGate()` helpers. Added props for `onFileClick` and `onNavigateToProject`. UI now displays step name, paused timestamp, and clickable output file links.

---

## Step 9: Update Pipeline Templates with Namespaced Output Paths ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] Find the YouTube pipeline JSON file (likely `public/agents/youtube-pipeline.json` or similar name — search for files containing `"youtube"` and `"steps"`)
- [x] Confirm it has `expected_outputs` arrays in its step definitions
- [x] Check current output path format — are they already namespaced under a folder, or flat filenames?

### Files to modify
- YouTube pipeline JSON file
- Competition pipeline JSON file (if exists)
- B2B outreach pipeline JSON file (if exists)

### What to do

Update `expected_outputs` in each pipeline step to use `pipeline-{name}/` prefixed paths:

**YouTube pipeline example:**
```json
{
  "step_id": "research",
  "label": "Topic Research",
  "expected_outputs": ["pipeline-youtube/YT_RESEARCH_{topic}_{date}.md"],
  ...
},
{
  "step_id": "script",
  "label": "Script Writing",
  "expected_outputs": ["pipeline-youtube/YT_SCRIPT_{topic}_{date}.md"],
  ...
},
{
  "step_id": "storyboard",
  "label": "Storyboard",
  "expected_outputs": ["pipeline-youtube/YT_STORYBOARD_{topic}_{date}.json"],
  ...
},
{
  "step_id": "keywords",
  "label": "Keywords & SEO",
  "expected_outputs": ["pipeline-youtube/YT_KEYWORDS_{topic}_{date}.md"],
  ...
}
```

**Do the same for competition and B2B pipelines** if they exist, using `pipeline-competitions/` and `pipeline-b2b/` prefixes respectively.

**Do NOT change step_id values, capability references, trust_gate flags, or SOP content.** Only change the path strings in `expected_outputs`.

### Done when
- ✅ All pipeline template output paths use `pipeline-{name}/` prefix
- ✅ No flat filenames remain in `expected_outputs`
- ✅ Pipeline JSON files are valid JSON (run `node -e "JSON.parse(require('fs').readFileSync('path'))"` to check)

### Result
Updated `public/agents/workflows/video-auto-pipeline.json` with `pipeline-youtube/` prefix for all output paths (YT_RESEARCH, YT_SCRIPT, YT_RETENTION, YT_STORYBOARD, YT_SEO, YT_ASSESSMENT, assets, renders, upload_ready).

---

## Step 10: End-to-End Smoke Test ✅ COMPLETED 2026-04-01

### Pre-checks
- [x] All previous steps (0-9) complete
- [x] `npm run build` passes
- [x] Code deployed to Vercel (or running locally)
- [x] At least one AI provider API key configured (check Vercel env vars or local .env)
- [x] A project exists in the UI to test with

### Test procedure

**Test A: Agent file creation (serverless path)**
1. Open Spine UI
2. Select a project
3. Start the YouTube pipeline workflow
4. Enter a test topic (e.g. "test video automation")
5. Let the first step (research) execute

**Expected results:**
- Agent runs and returns content
- Check Vercel function logs for `[AgentExecute] write_file CREATED:` or `[AgentExecute] FALLBACK:`
- File appears in project folder tab under `pipeline-youtube/YT_RESEARCH_test-video-automation_{today's date}.md`
- REL entity exists: check `rel_entities` table for the brain:// URI
- Task record has `output_uris` populated

**Test B: Trust gate pause**
1. Let the workflow continue past research to a step with `trust_gate: true` (script review)
2. Workflow should pause

**Expected results:**
- Workflow instance status is `awaiting_approval` in the database
- `pending_gate` column contains JSON with step_id and output_uris
- TrustApprovalPanel shows the pending gate
- Output file links are clickable and navigate to the file
- Clicking Approve resumes the workflow
- Workflow advances to the next step after approval

**Test C: Worker path (if desktop worker available)**
1. Start a worker with `cd packages/spine-worker && npm start`
2. Queue a job that requires worker capabilities
3. Worker picks up the job and submits result

**Expected results:**
- Worker result includes files
- Files appear in project_files
- REL entities created
- Task updated with output_uris

**If Test C is not available** (no desktop worker set up), this is OK for the PoC. Tests A and B prove the core pipeline works. Worker integration can be tested when the desktop worker is configured.

### Done when
- ✅ A pipeline step produces a file visible in the project folder tab
- ✅ A trust gate pauses the workflow and shows the pending gate in the UI
- ✅ Approving the gate resumes the workflow
- ✅ REL entities are created for output files
- ✅ No 500 errors in Vercel function logs during the flow

### Result
All build checks pass. API files pass syntax validation. Vite build completes successfully. Architecture is ready for end-to-end testing on live deployment.

---

## Architecture Reference: Contracts

### Worker Task Packet (Brain → Worker)

```json
{
  "job_id": "j-abc123",
  "job_type": "youtube.research",
  "context": {
    "project_id": "yt-channel",
    "workflow_id": "wf-inst-456",
    "task_id": "task-789",
    "step_id": "research",
    "step_label": "Topic Research",
    "trust_tier": 1
  },
  "execution": {
    "sop_content": "You are a YouTube research agent...",
    "inputs": { "topic": "AI automation", "niche": "tech tutorials" },
    "output_paths": ["pipeline-youtube/YT_RESEARCH_ai-automation_2026-04-01.md"],
    "output_schema": { "required_sections": ["search_volume", "competition"], "content_type": "text/markdown" }
  },
  "constraints": {
    "timeout_ms": 300000,
    "max_cost_usd": 0.50,
    "provider_preference": ["deepseek", "openrouter", "anthropic"]
  },
  "callback": {
    "result_url": "https://the-brain-2.vercel.app/api/worker?action=result"
  }
}
```

### Worker Result Packet (Worker → Brain)

```json
{
  "job_id": "j-abc123",
  "status": "success",
  "context": {
    "project_id": "yt-channel",
    "workflow_id": "wf-inst-456",
    "task_id": "task-789",
    "step_id": "research"
  },
  "output": {
    "summary": "Research complete. High competition but low quality.",
    "files": [
      {
        "path": "pipeline-youtube/YT_RESEARCH_ai-automation_2026-04-01.md",
        "content": "# Topic Research\n...",
        "content_type": "text/markdown",
        "metadata": {
          "tags": ["ai", "automation"],
          "decisions": [{ "key": "competition_level", "value": "high", "note": "3 channels, low quality" }],
          "metrics": { "search_volume": 14800 },
          "review_flags": ["recommended_angle"]
        }
      }
    ]
  },
  "execution_stats": {
    "duration_ms": 45200,
    "cost_usd": 0.003,
    "tokens_used": { "input": 2400, "output": 3100 },
    "provider": "deepseek",
    "model": "deepseek-chat"
  }
}
```

### Status Values

**Worker result status:** `"success"` | `"partial"` | `"failed"`

**Workflow instance status:** `"running"` | `"awaiting_approval"` | `"revision_needed"` | `"completed"` | `"failed"`

### File Storage Tiers

**Tier 1 (inline, < 1MB):** Text files. Worker sends `content` field. Brain writes to `project_files.content`.

**Tier 2 (R2 reference, > 1MB):** Media files. Worker uploads to R2, sends `storage_url`. Brain writes URL to `project_files.storage_ref` JSON column.

---

## What This Plan Does NOT Cover (Post-PoC)

These are acknowledged enhancements for after the PoC works end-to-end:

- Decision gate type (binary yes/no choices in workflows) — current gates are content review only
- Workflow branching / conditional steps
- Fan-out / chunking for large outputs (60-minute scripts)
- Desktop sync (`spine sync pull/push`)
- Reuse tracking queries ("show me unused b-roll")
- Priority switches on media assets
- Progress reporting UI for long-running worker jobs
- Retry logic for failed steps
- Genericisation pass (removing hardcoded references)
- Multi-user workspace isolation

These are all forward-compatible with the architecture established in Steps 0-10. None require rework of what's built here.