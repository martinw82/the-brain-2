# W1-01-PLAN.md — Fix/Solidify YouTube Pipeline E2E

**Phase:** W1: Working Workflows  
**Plan:** 1/4  
**Type:** auto  
**Wave:** 1  
**Dependencies:** []  
**Files Modified:** []  
**Autonomous:** true  
**Requirements:** [W1-01]

---

## Objective

Fix and solidify the YouTube pipeline end-to-end. The workflow template exists in `public/agents/workflows/video-auto-pipeline.json` but needs E2E testing and fixes to produce working `Asset` entities in REL.

## Success Criteria

1. Start workflow with topic → executes through research → script → storyboard → keywords
2. Each agent step creates output files in `pipeline-youtube/` directory
3. Final output includes Asset entity creation (type=Asset, domain=video)
4. Trust gates pause workflow correctly for human review
5. Workflow instance state persists correctly across steps

## Tasks

### W1-01-T1: Verify workflow template loads in database

**File:** `api/_lib/handlers/workflows.js` (extend)

```javascript
// GET: verify-template?id=video-auto-pipeline
if (resource === 'verify-template' && req.method === 'GET') {
  const { id } = req.query;

  // Load from file system
  const workflowFile = await fetch(
    `/agents/workflows/video-auto-pipeline.json`
  );
  const data = await workflowFile.json();
  const template = data.workflows?.find((w) => w.id === id);

  if (!template) return err(res, 'Template not found', 404);

  // Verify template is valid
  const validation = validateWorkflowTemplate(template);

  // Check if already in DB
  const [existing] = await db.execute(
    'SELECT * FROM workflow_templates WHERE id = ?',
    [id]
  );

  return ok(res, {
    template: template,
    validation: validation,
    in_database: existing.length > 0,
  });
}
```

### W1-01-T2: Fix agent execution to pass correct context

**File:** `src/workflows.js` (fix)

The workflow engine (lines 448-556) passes context to agent execution. Ensure:

- Agent receives full workflow SOP
- Agent receives previous step outputs (output_uris)
- Agent knows expected output file paths

```javascript
// In executeStep(), ensure context is complete:
const execResult = await agentExecution.execute({
  task_id: taskResult.id,
  project_id: instance.project_id,
  agent_id: assigneeId,
  message: fullMessage,
  context: {
    workflow: {
      step_id: step.id,
      step_label: step.label,
      topic: workflowInputs?.topic || 'untitled',
      sop: step.sop || '',
      expected_outputs: resolvedOutputs,
      workflow_instance_id: instance.id,
      agent: step.agent || assigneeId,
      previous_outputs: previousOutputs,
    },
  },
});
```

### W1-01-T3: Add Asset entity creation on workflow complete

**File:** `api/_lib/handlers/workflows.js` (extend)

When workflow completes (final step done), create Asset entity:

```javascript
// POST: workflow-complete (called when workflow reaches last step)
if (resource === 'workflow-complete' && req.method === 'POST') {
  const { workflow_instance_id } = req.body;

  const [instanceRows] = await db.execute(
    'SELECT * FROM workflow_instances WHERE id = ?',
    [workflow_instance_id]
  );

  if (!instanceRows.length) return err(res, 'Instance not found', 404);
  const instance = instanceRows[0];

  // Parse step results to find outputs
  const stepResults = JSON.parse(instance.step_results || '{}');
  const outputUris = [];

  for (const [stepId, result] of Object.entries(stepResults)) {
    if (result.output_uris) {
      outputUris.push(...result.output_uris);
    }
  }

  // Determine domain from workflow type
  const templateId = instance.template_id;
  let assetDomain = 'video'; // default for YouTube
  if (templateId.includes('competition')) assetDomain = 'script';

  // Create Asset entity
  const assetUri = `asset:${instance.id}-${Date.now()}`;
  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Asset', ?, ?, 'complete', ?)`,
    [
      assetUri,
      assetDomain,
      `${templateId} workflow output`,
      JSON.stringify({
        workflow_instance_id: instance.id,
        output_uris: outputUris,
        created_at: new Date().toISOString(),
      }),
    ]
  );

  // Link to parent Campaign if exists
  if (instance.campaign_id) {
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'part_of')`,
      [assetUri, instance.campaign_id]
    );
  }

  return ok(res, { created: assetUri, outputs: outputUris });
}
```

### W1-01-T4: E2E test with manual trigger

**Verification:** Run workflow manually:

```bash
# 1. Verify template loads
curl "http://localhost:3000/api/data?resource=verify-template&id=video-auto-pipeline"

# 2. Start workflow with test topic
curl -X POST "http://localhost:3000/api/data?resource=workflow-instances" \
  -H "Content-Type: application/json" \
  -d '{"template_id":"video-auto-pipeline","project_id":"default","inputs":{"topic":"AI productivity 2026"}}'

# 3. Poll instance status until complete or at trust gate
curl "http://localhost:3000/api/data?resource=workflow-instances&id={instance_id}"
```

## Files to Create

| File                               | Purpose                                    |
| ---------------------------------- | ------------------------------------------ |
| `api/_lib/handlers/workflowRel.js` | Asset entity creation on workflow complete |

## Files to Modify

| File          | Changes                                                   |
| ------------- | --------------------------------------------------------- |
| `api/data.js` | Register `verify-template`, `workflow-complete` resources |
| `src/api.js`  | Add `verifyWorkflowTemplate()`, `completeWorkflowAsset()` |

## Dependencies

- Phase S1: Intelligent Sorting (COMPLETE ✓) — workflow engine exists
- `src/workflows.js` — already handles execution
- `public/agents/workflows/video-auto-pipeline.json` — template exists

## Threat Model

| Surface                  | Risk   | Mitigation                                 |
| ------------------------ | ------ | ------------------------------------------ |
| Agent output parsing     | MEDIUM | Validate file paths before storing URIs    |
| Asset duplicate creation | LOW    | Check existing Asset links before creating |
| Trust gate state         | MEDIUM | Atomic update with pending_gate JSON       |

## Verification

- [ ] Workflow template loads without errors
- [ ] Start workflow → first agent runs (research)
- [ ] Agent creates output file → output_uris captured
- [ ] Trust gate pauses workflow → creates approval task
- [ ] Workflow complete → Asset entity created in rel_entities

---

**Objective:** Working YouTube pipeline producing Asset entities
