# W1-04-PLAN.md — Workflow → Task → Metric Handoff

**Phase:** W1: Working Workflows  
**Plan:** 4/4  
**Type:** auto  
**Wave:** 2  
**Dependencies:** [W1-01, W1-02]  
**Files Modified:** []  
**Autonomous:** true  
**Requirements:** [W1-04]

---

## Objective

Create generic infrastructure for any workflow to produce REL entities (Asset, Note, Task, Metric) from its outputs. This is the "handoff" layer that captures workflow results into the REL graph with proper linking.

## Success Criteria

1. Any workflow can emit output entities to REL
2. Output URIs are captured from step results
3. Entities linked correctly: Campaign → Asset/Note/Task → Metric
4. Metric entities track workflow performance (duration, cost, quality)
5. Query interface to find entities by workflow type

## Tasks

### W1-04-T1: Create generic workflow handoff handler

**File:** `api/_lib/handlers/workflowHandoff.js` (NEW)

```javascript
/**
 * Generic workflow output handoff to REL
 * Captures any workflow's outputs as entities with proper linking
 */

export async function handleWorkflowHandoff({
  workflowInstance,
  stepResults,
  db,
}) {
  const {
    id: instanceId,
    template_id,
    project_id,
    status,
    completed_at,
  } = workflowInstance;
  const inputs =
    typeof workflowInstance.inputs === 'string'
      ? JSON.parse(workflowInstance.inputs)
      : workflowInstance.inputs || {};

  const entities = [];
  const links = [];

  // 1. Determine workflow domain from template_id
  const domain = getWorkflowDomain(template_id);

  // 2. Create Campaign (parent entity)
  const campaignUri = `campaign:${domain}-${instanceId}`;
  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Campaign', ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE l1_summary = VALUES(l1_summary), status = VALUES(status)`,
    [
      campaignUri,
      domain,
      `${template_id} completed`,
      status === 'completed' ? 'complete' : 'active',
      JSON.stringify({
        workflow_instance_id: instanceId,
        template_id: template_id,
        inputs: inputs,
        completed_at: completed_at,
      }),
    ]
  );
  entities.push({ uri: campaignUri, type: 'Campaign' });

  // 3. Create entities from step outputs
  for (const [stepId, result] of Object.entries(stepResults)) {
    if (!result.output_uris || !result.output_uris.length) continue;

    const stepStatus = result.status;

    for (const outputUri of result.output_uris) {
      // Determine entity type from file extension or step capability
      const entityType = inferEntityType(outputUri, stepId);
      const entityDomain = inferEntityDomain(outputUri, domain);

      const entityUri = `asset:${stepId}-${instanceId}-${Date.now()}`;

      await db.execute(
        `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          entityUri,
          entityType,
          entityDomain,
          `Output from ${stepId}`,
          stepStatus === 'complete' ? 'complete' : 'pending',
          JSON.stringify({
            workflow_instance_id: instanceId,
            step_id: stepId,
            output_uri: outputUri,
            created_at: new Date().toISOString(),
          }),
        ]
      );

      entities.push({ uri: entityUri, type: entityType });

      // Link to Campaign
      links.push({ from: entityUri, to: campaignUri, type: 'part_of' });
      await db.execute(
        `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
         VALUES (?, ?, 'part_of')`,
        [entityUri, campaignUri]
      );
    }
  }

  // 4. Create Metric entity for workflow performance
  const metricUri = `metric:workflow-${instanceId}`;
  const duration = calculateDuration(workflowInstance);

  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Metric', 'workflow', ?, 'complete', ?)`,
    [
      metricUri,
      `${template_id} workflow metrics`,
      JSON.stringify({
        workflow_instance_id: instanceId,
        template_id: template_id,
        status: status,
        duration_seconds: duration,
        step_count: Object.keys(stepResults).length,
        output_count: entities.length - 1, // exclude Campaign
        completed_at: completed_at,
      }),
    ]
  );
  entities.push({ uri: metricUri, type: 'Metric' });

  // Link Metric to Campaign
  links.push({ from: metricUri, to: campaignUri, type: 'produces' });
  await db.execute(
    `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
     VALUES (?, ?, 'produces')`,
    [metricUri, campaignUri]
  );

  // 5. Link to project if exists
  if (project_id) {
    const projectUri = `project:${project_id}`;
    links.push({ from: campaignUri, to: projectUri, type: 'part_of' });
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'part_of')`,
      [campaignUri, projectUri]
    );
  }

  return { entities, links, campaignUri };
}

function getWorkflowDomain(templateId) {
  if (templateId.includes('youtube') || templateId.includes('video'))
    return 'content';
  if (templateId.includes('competition')) return 'competition';
  if (templateId.includes('content-factory')) return 'content';
  if (templateId.includes('outreach')) return 'outreach';
  return 'workflow';
}

function inferEntityType(outputUri, stepId) {
  const uri = outputUri.toLowerCase();
  if (uri.includes('.mp4') || uri.includes('.webm')) return 'Asset';
  if (uri.includes('.json')) return 'Asset';
  if (uri.includes('.md') && uri.includes('script')) return 'Asset';
  if (uri.includes('.md')) return 'Note';
  if (stepId.includes('task') || stepId.includes('action')) return 'Task';
  return 'Note';
}

function inferEntityDomain(outputUri, defaultDomain) {
  const uri = outputUri.toLowerCase();
  if (uri.includes('video') || uri.includes('render')) return 'video';
  if (uri.includes('script') || uri.includes('content')) return 'script';
  if (uri.includes('research') || uri.includes('analysis')) return 'insight';
  return defaultDomain;
}

function calculateDuration(instance) {
  if (!instance.started_at || !instance.completed_at) return 0;
  const start = new Date(instance.started_at);
  const end = new Date(instance.completed_at);
  return Math.round((end - start) / 1000);
}
```

### W1-04-T2: Register handoff endpoint

**File:** `api/data.js` (extend)

```javascript
// POST: workflow-handoff
// Trigger entity creation from workflow outputs
if (resource === 'workflow-handoff' && req.method === 'POST') {
  const { workflow_instance_id } = req.body;

  // Get workflow instance
  const [instances] = await db.execute(
    'SELECT * FROM workflow_instances WHERE id = ?',
    [workflow_instance_id]
  );

  if (!instances.length) {
    return res.status(404).json({ error: 'Instance not found' });
  }

  const instance = instances[0];
  const stepResults =
    typeof instance.step_results === 'string'
      ? JSON.parse(instance.step_results)
      : instance.step_results || {};

  const result = await handleWorkflowHandoff({
    workflowInstance: instance,
    stepResults,
    db,
  });

  return res.json({ success: true, ...result });
}
```

### W1-04-T3: Query interface for workflow outputs

**File:** `api/_lib/handlers/workflowHandoff.js` (extend)

```javascript
// GET: workflow-entities?workflow_instance_id=X
// Query all entities created by a specific workflow
export async function queryWorkflowEntities({ workflowInstanceId, db }) {
  // Find Campaign by workflow_instance_id
  const [campaigns] = await db.execute(
    `SELECT * FROM rel_entities 
     WHERE type = 'Campaign' AND metadata LIKE ?`,
    [`%workflow_instance_id%${workflowInstanceId}%`]
  );

  if (!campaigns.length) {
    return { campaign: null, entities: [], links: [] };
  }

  const campaignUri = campaigns[0].uri;

  // Get all entities linked to this Campaign
  const [entities] = await db.execute(
    `SELECT re.* FROM rel_entities re
     JOIN rel_entity_links rel ON re.uri = rel.from_uri
     WHERE rel.to_uri = ?`,
    [campaignUri]
  );

  // Get all links from this Campaign
  const [links] = await db.execute(
    `SELECT * FROM rel_entity_links 
     WHERE from_uri = ? OR to_uri = ?`,
    [campaignUri, campaignUri]
  );

  return { campaign: campaigns[0], entities, links };
}
```

### W1-04-T4: Auto-trigger handoff on workflow completion

**File:** `src/workflows.js` (extend)

In `onTaskComplete()` or when workflow reaches final step:

```javascript
// At end of workflow (when nextStepIndex is null):
if (nextStepIndex === null || nextStepIndex >= steps.length) {
  console.log(`[Workflow] Workflow complete, triggering REL handoff`);

  // Update instance status to completed
  await workflowInstances.update(instanceId, {
    status: 'completed',
    completed_at: new Date().toISOString(),
  });

  // Trigger handoff to REL
  try {
    const handoffResult = await api.post(
      '/api/data?resource=workflow-handoff',
      {
        workflow_instance_id: instanceId,
      }
    );

    if (handoffResult.success) {
      console.log(
        `[Workflow] REL handoff complete: ${handoffResult.entities.length} entities created`
      );
    }
  } catch (handoffErr) {
    console.error('[Workflow] Handoff failed:', handoffErr);
  }
}
```

## Files to Create

| File                                   | Purpose                                |
| -------------------------------------- | -------------------------------------- |
| `api/_lib/handlers/workflowHandoff.js` | Generic workflow → REL entity creation |

## Files to Modify

| File               | Changes                                     |
| ------------------ | ------------------------------------------- |
| `api/data.js`      | Register workflow-handoff endpoint          |
| `src/workflows.js` | Auto-trigger handoff on workflow completion |

## Dependencies

- W1-01: YouTube Pipeline — workflow engine
- W1-02: Content Factory — workflow pattern
- W1-03: Competition Hunter — more workflow examples

## Threat Model

| Surface                   | Risk   | Mitigation                         |
| ------------------------- | ------ | ---------------------------------- |
| Duplicate entity creation | MEDIUM | Use ON DUPLICATE KEY UPDATE        |
| Output URI parsing        | LOW    | Validate URI format before storing |
| Link explosion            | MEDIUM | Limit links per entity (max 100)   |

## Verification

- [ ] Any workflow completes → Campaign entity created
- [ ] Step outputs → Asset/Note entities created
- [ ] Entities linked: Campaign → outputs → Metric
- [ ] Query by workflow_instance_id returns all related entities
- [ ] Project linking works (campaign → project)

---

**Objective:** Generic workflow handoff producing REL entities
