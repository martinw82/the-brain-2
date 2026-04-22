// Generic workflow output handoff to REL
// Creates Asset/Note/Task/Metric entities from workflow outputs

import crypto from 'crypto';

export async function handleWorkflowHandoff({
  workflowInstance,
  stepResults = {},
  db,
}) {
  const {
    id: instanceId,
    template_id,
    project_id,
    status,
    inputs,
  } = workflowInstance;

  const inputData =
    typeof inputs === 'string' ? JSON.parse(inputs) : inputs || {};

  const entities = [];
  const links = [];

  // Determine workflow domain from template_id
  let domain = 'content';
  if (template_id?.includes('video') || template_id?.includes('youtube')) {
    domain = 'video';
  } else if (template_id?.includes('competition')) {
    domain = 'competition';
  } else if (template_id?.includes('content')) {
    domain = 'content';
  }

  // Collect output URIs from step results
  const outputUris = [];
  for (const [stepId, result] of Object.entries(stepResults)) {
    if (result?.output_uris && Array.isArray(result.output_uris)) {
      outputUris.push(...result.output_uris);
    }
  }

  // Create Asset entity if outputs exist
  if (outputUris.length > 0) {
    const assetUri = `asset:${instanceId}`;
    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Asset', ?, ?, 'complete', ?)`,
      [
        assetUri,
        domain,
        `${template_id} workflow output`,
        JSON.stringify({
          workflow_instance_id: instanceId,
          output_uris: outputUris,
          created_at: new Date().toISOString(),
        }),
      ]
    );
    entities.push({ uri: assetUri, type: 'Asset' });
  }

  // Create Task for workflow tracking
  const taskUri = `task:workflow-${instanceId}`;
  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Task', 'workflow_step', ?, ?, ?)`,
    [
      taskUri,
      `${template_id} workflow`,
      status === 'complete' ? 'complete' : 'in_progress',
      JSON.stringify({
        workflow_instance_id: instanceId,
        template_id,
        input_topic: inputData.topic,
      }),
    ]
  );
  entities.push({ uri: taskUri, type: 'Task' });

  // Create Metric for workflow performance
  const metricUri = `metric:${instanceId}`;
  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Metric', 'workflow', ?, ?, ?)`,
    [
      metricUri,
      `${template_id} workflow`,
      'complete',
      JSON.stringify({
        workflow_instance_id: instanceId,
        steps_completed: Object.keys(stepResults).length,
        outputs_created: outputUris.length,
      }),
    ]
  );
  entities.push({ uri: metricUri, type: 'Metric' });

  // Create links: Asset → Task → Metric
  if (entities.length >= 2) {
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'tracks')`,
      [taskUri, metricUri]
    );
  }

  return {
    entities_created: entities.length,
    entities,
    links: entities.length >= 2 ? 1 : 0,
  };
}
