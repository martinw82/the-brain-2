// api/_lib/handlers/workflows.js — Workflow templates and instances handler

import { initWorkflowTrust } from '../trustLadder.js';
import {
  AI_PROVIDERS,
  checkProviderHealth,
  getFreeTierProviders,
} from '../providers.js';
import { checkBudget } from '../costGuard.js';

// 04-01: DAG Cycle Detection Functions (D-04: validate at save time)
/**
 * Detect cycles in a graph using DFS with recursion stack
 * @param {Array} nodes - Array of step indices
 * @param {Array} edges - Array of {from_step_index, to_step_index} objects
 * @returns {boolean} true if cycle detected
 */
function detectCycle(nodes, edges) {
  // Build adjacency list
  const adjacency = {};
  nodes.forEach((node) => {
    adjacency[node] = [];
  });
  edges.forEach((edge) => {
    if (adjacency[edge.from_step_index] !== undefined) {
      adjacency[edge.from_step_index].push(edge.to_step_index);
    }
  });

  const visited = new Set();
  const recursionStack = new Set();

  function dfs(node) {
    visited.add(node);
    recursionStack.add(node);

    const neighbors = adjacency[node] || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (dfs(neighbor)) return true;
      } else if (recursionStack.has(neighbor)) {
        return true;
      }
    }

    recursionStack.delete(node);
    return false;
  }

  for (const node of nodes) {
    if (!visited.has(node)) {
      if (dfs(node)) return true;
    }
  }
  return false;
}

/**
 * Validate DAG structure before saving workflow
 * @param {Object} workflowDefinition - { steps, edges }
 * @returns {Object} { valid: boolean, error?: string }
 */
function validateDAG(workflowDefinition) {
  const { steps, edges } = workflowDefinition;

  if (!steps || !Array.isArray(steps) || steps.length === 0) {
    return { valid: false, error: 'Workflow must have steps array' };
  }

  // If no edges provided, skip validation (backward compatibility)
  if (!edges || !Array.isArray(edges) || edges.length === 0) {
    return { valid: true };
  }

  // Build node list from step indices
  const nodes = steps.map((_, index) => index);

  // Validate edge references
  for (const edge of edges) {
    if (
      edge.from_step_index === undefined ||
      edge.to_step_index === undefined
    ) {
      return {
        valid: false,
        error: 'Edges must have from_step_index and to_step_index',
      };
    }
    if (edge.from_step_index < 0 || edge.from_step_index >= steps.length) {
      return {
        valid: false,
        error: `Invalid from_step_index: ${edge.from_step_index}`,
      };
    }
    if (edge.to_step_index < 0 || edge.to_step_index >= steps.length) {
      return {
        valid: false,
        error: `Invalid to_step_index: ${edge.to_step_index}`,
      };
    }
    // Validate edge_type if provided
    if (edge.edge_type) {
      const validTypes = [
        'sequential',
        'conditional',
        'parallel_branch',
        'parallel_merge',
      ];
      if (!validTypes.includes(edge.edge_type)) {
        return { valid: false, error: `Invalid edge_type: ${edge.edge_type}` };
      }
    }
  }

  // Check for cycles (D-04: validate at save time)
  if (detectCycle(nodes, edges)) {
    console.warn('[WorkflowAPI] Cycle detected in workflow edges');
    return {
      valid: false,
      error: 'Cycle detected in workflow edges - DAG must be acyclic',
    };
  }

  return { valid: true };
}

export default async function handleWorkflows(
  req,
  res,
  { db, userId, ok, err, safeJson }
) {
  const { resource, id, instance_id, action } = req.query;

  // ═══════════════════════════════════════════════════════════════
  // WORKFLOW TEMPLATES
  // ═══════════════════════════════════════════════════════════════

  if (resource === 'workflows') {
    // GET /api/data?resource=workflows — list templates
    if (req.method === 'GET') {
      const [templates] = await db.execute(
        `SELECT id, name, description, icon, steps, inputs, triggers, is_system, created_at
         FROM workflow_templates
         WHERE user_id = ? OR is_system = 1
         ORDER BY is_system DESC, name ASC`,
        [userId]
      );

      const parsedTemplates = await Promise.all(
        templates.map(async (t) => {
          let inputs = safeJson(t.inputs, []);
          if (t.is_system === 1 && (!inputs || inputs.length === 0)) {
            try {
              const response = await fetch(
                '/agents/workflows/' + t.id + '.json'
              );
              if (response.ok) {
                const data = await response.json();
                const wf = data.workflows?.[0];
                if (wf?.inputs) {
                  inputs = wf.inputs;
                  await db.execute(
                    'UPDATE workflow_templates SET inputs = ? WHERE id = ? AND is_system = 1',
                    [JSON.stringify(inputs), t.id]
                  );
                }
              }
            } catch (reloadErr) {
              console.warn(
                '[WorkflowAPI] Failed to reload inputs:',
                reloadErr.message
              );
            }
          }
          return {
            ...t,
            steps: safeJson(t.steps, []),
            inputs,
            triggers: safeJson(t.triggers, ['manual']),
          };
        })
      );

       // 04-01: Load edges for all templates in one batch (D-03: batch fetch)
       try {
         const templateIds = parsedTemplates.map(t => t.id);
         const [allEdges] = await db.execute(
           `SELECT * FROM workflow_edges WHERE workflow_template_id IN (?)`,
           [templateIds]
         );
         // Group edges by template_id
         const edgesByTemplate = allEdges.reduce((acc, e) => {
           (acc[e.workflow_template_id] = acc[e.workflow_template_id] || []).push(e);
           return acc;
         }, {});
         // Attach to each template
         for (const template of parsedTemplates) {
           const edges = edgesByTemplate[template.id] || [];
           if (edges.length > 0) {
             template.edges = edges.map((e) => ({
               from_step_index: e.from_step_index,
               to_step_index: e.to_step_index,
               condition: safeJson(e.condition, null),
               edge_type: e.edge_type,
             }));
           }
         }
       } catch (edgeErr) {
         // workflow_edges table might not exist yet - skip edges
         console.warn('[WorkflowAPI] Could not load edges:', edgeErr.message);
       }
      console.log(
        `[WorkflowAPI] Returning ${parsedTemplates.length} templates, first has inputs:`,
        JSON.stringify(parsedTemplates[0]?.inputs)?.substring(0, 100)
      );
      return ok(res, {
        templates: parsedTemplates,
      });
    }

    // POST /api/data?resource=workflows — create template
    if (req.method === 'POST') {
      const {
        id: wfId,
        name,
        description,
        icon,
        steps,
        inputs,
        triggers,
        is_system,
        edges,
      } = req.body;

      // 04-01: Validate DAG before saving (D-04: cycle detection at save time)
      if (edges && Array.isArray(edges)) {
        const dagValidation = validateDAG({ steps, edges });
        if (!dagValidation.valid) {
          return err(res, dagValidation.error, 400);
        }
      }

      await db.execute(
        `INSERT INTO workflow_templates 
         (id, user_id, name, description, icon, steps, inputs, triggers, is_system, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         description = VALUES(description),
         icon = VALUES(icon),
         steps = VALUES(steps),
         inputs = VALUES(inputs),
         triggers = VALUES(triggers),
         is_system = VALUES(is_system)`,
        [
          wfId,
          userId,
          name,
          description || '',
          icon || '📋',
          JSON.stringify(steps || []),
          JSON.stringify(inputs || []),
          JSON.stringify(triggers || ['manual']),
          is_system ? 1 : 0,
        ]
      );

      console.log(
        '[WorkflowAPI] Inserted/updated',
        wfId,
        'with',
        inputs?.length || 0,
        'inputs'
      );

       // 04-01: Insert workflow edges in batch (D-03: batch insert)
       if (edges && Array.isArray(edges) && edges.length > 0) {
         // Clear existing edges for this template (upsert behavior)
         await db.execute(
           'DELETE FROM workflow_edges WHERE workflow_template_id = ?',
           [wfId]
         );

         // Batch insert all edges in one query
         const values = edges.flatMap((edge) => [
           wfId,
           edge.from_step_index,
           edge.to_step_index,
           edge.condition ? JSON.stringify(edge.condition) : null,
           edge.edge_type || 'sequential',
         ]);
         const placeholders = edges.map(() => '(?, ?, ?, ?, ?)').join(',');
         await db.execute(
           `INSERT INTO workflow_edges 
            (workflow_template_id, from_step_index, to_step_index, condition, edge_type)
            VALUES ${placeholders}`,
           values
         );
       }

      // 05-02: Create version record on save
      try {
        const [current] = await db.execute(
          'SELECT version FROM workflow_templates WHERE id = ?',
          [wfId]
        );
        const newVersion = (current[0]?.version || 1) + 1;

        await db.execute(
          `INSERT INTO workflow_versions 
           (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            `${wfId}-v${newVersion}`,
            wfId,
            newVersion,
            name,
            description || '',
            icon || '📋',
            JSON.stringify(steps || []),
            JSON.stringify(inputs || []),
            JSON.stringify(edges || []),
            'Saved via Workflow Builder',
          ]
        );
      } catch (vErr) {
        console.warn('[WorkflowAPI] Could not create version:', vErr.message);
      }

      return ok(res, { success: true, id: wfId });
    }

    // 05-02: GET /api/data?resource=workflows&action=versions&template_id=xxx — list versions
    if (req.method === 'GET' && action === 'versions') {
      const template_id = req.query.template_id;
      if (!template_id) {
        return err(res, 'template_id required');
      }

      try {
        const [versions] = await db.execute(
          `SELECT id, workflow_template_id, version, name, description, icon, 
                  change_summary, created_at
           FROM workflow_versions 
           WHERE workflow_template_id = ?
           ORDER BY version DESC`,
          [template_id]
        );

        return ok(res, { versions });
      } catch (vErr) {
        console.warn('[WorkflowAPI] Could not load versions:', vErr.message);
        return ok(res, { versions: [] });
      }
    }

    // 05-02: POST /api/data?resource=workflows&action=rollback&template_id=xxx — rollback to version
    if (req.method === 'POST' && action === 'rollback') {
      const template_id = req.query.template_id;
      const { version_id } = req.body;

      if (!template_id || !version_id) {
        return err(res, 'template_id and version_id required');
      }

      try {
        // Get the version to rollback to
        const [versions] = await db.execute(
          'SELECT * FROM workflow_versions WHERE id = ? AND workflow_template_id = ?',
          [version_id, template_id]
        );

        if (versions.length === 0) {
          return err(res, 'Version not found', 404);
        }

        const version = versions[0];

        // Get current version number
        const [current] = await db.execute(
          'SELECT version FROM workflow_templates WHERE id = ?',
          [template_id]
        );
        const newVersion = (current[0]?.version || 1) + 1;

        // Update template with version data
        await db.execute(
          `UPDATE workflow_templates 
           SET name = ?, description = ?, icon = ?, steps = ?, inputs = ?, edges = ?, version = ?, updated_at = NOW()
           WHERE id = ?`,
          [
            version.name,
            version.description,
            version.icon,
            version.steps,
            version.inputs,
            version.edges,
            newVersion,
            template_id,
          ]
        );

        return ok(res, {
          success: true,
          message: `Rolled back to version ${version.version}`,
        });
      } catch (vErr) {
        console.error('[WorkflowAPI] Rollback failed:', vErr.message);
        return err(res, 'Rollback failed: ' + vErr.message);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // WORKFLOW INSTANCES
  // ═══════════════════════════════════════════════════════════════

  if (resource === 'workflow-instances') {
    // GET /api/data?resource=workflow-instances — list instances
    if (req.method === 'GET') {
      if (instance_id) {
        // Get specific instance
        const [instances] = await db.execute(
          `SELECT wi.*, wt.name as template_name, wt.icon as template_icon, wt.steps as template_steps, wt.inputs as template_inputs
             FROM workflow_instances wi
             JOIN workflow_templates wt ON wi.workflow_template_id = wt.id
             WHERE wi.id = ? AND wi.user_id = ?`,
          [instance_id, userId]
        );

        if (instances.length === 0) {
          return err(res, 'Instance not found', 404);
        }

        return ok(res, {
          instance: {
            ...instances[0],
            template_steps: safeJson(instances[0].template_steps, []),
            step_results: safeJson(instances[0].step_results, {}),
            execution_log: instances[0].execution_log || '',
            inputs: safeJson(instances[0].inputs, {}),
            last_activity_at: instances[0].last_activity_at,
          },
        });
      }

      // List instances
      let query = `SELECT wi.*, wt.name as template_name, wt.icon as template_icon, wt.steps as template_steps
                   FROM workflow_instances wi
                   JOIN workflow_templates wt ON wi.workflow_template_id = wt.id
                   WHERE wi.user_id = ?`;
      const params = [userId];

      if (req.query.project_id) {
        query += ' AND wi.project_id = ?';
        params.push(req.query.project_id);
      }

      if (req.query.status) {
        query += ' AND wi.status = ?';
        params.push(req.query.status);
      }

      // Stale detection: find orphaned workflows (status='running' with no recent activity)
      if (req.query.stale === 'true') {
        // Check if last_activity_at column exists
        try {
          query += ` AND wi.status = 'running' 
                     AND (wi.last_activity_at IS NULL 
                          OR wi.last_activity_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE))`;
        } catch (colCheckErr) {
          // If column doesn't exist, return empty array
          return ok(res, { instances: [] });
        }
      }

      query += ' ORDER BY wi.started_at DESC';

      const [instances] = await db.execute(query, params);

      return ok(res, {
        instances: instances.map((i) => ({
          ...i,
          template_steps: safeJson(i.template_steps, []),
          step_results: safeJson(i.step_results, {}),
          inputs: safeJson(i.inputs, {}),
          last_activity_at: i.last_activity_at,
        })),
      });
    }

    // POST /api/data?resource=workflow-instances — start instance
    if (req.method === 'POST') {
      const { template_id, project_id, inputs } = req.body;

      if (!template_id || !project_id) {
        return err(res, 'template_id and project_id required');
      }

      // Get template
      const [templates] = await db.execute(
        'SELECT * FROM workflow_templates WHERE id = ?',
        [template_id]
      );

      if (templates.length === 0) {
        return err(res, 'Template not found', 404);
      }

      const template = templates[0];

      // 06-03: Pre-flight health check - verify at least one provider is available
      const freeProviders = getFreeTierProviders();
      const availableProviders = [];

      for (const p of freeProviders) {
        const health = await checkProviderHealth(p.key, {});
        // Defensive: health check may fail if no API key configured
        if (health && health.available) {
          availableProviders.push({
            key: p.key,
            name: p.name,
            latency: health.latency,
          });
        }
      }

      // Also check user-configured providers if they exist
      try {
        const [userSettings] = await db.execute(
          `SELECT value FROM user_settings WHERE user_id = ? AND setting_name = 'ai_settings'`,
          [userId]
        );
        if (userSettings.length > 0) {
          const aiSettings = safeJson(userSettings[0].value, {});
          if (aiSettings.provider) {
            const health = await checkProviderHealth(aiSettings.provider, {
              apiKey: aiSettings.apiKey,
            });
            // Defensive: health check may fail if no API key configured
            if (
              health &&
              health.available &&
              !availableProviders.find((p) => p.key === aiSettings.provider)
            ) {
              const providerInfo = AI_PROVIDERS[aiSettings.provider];
              availableProviders.push({
                key: aiSettings.provider,
                name: providerInfo?.name || aiSettings.provider,
                latency: health.latency,
              });
            }
          }
        }
      } catch (settingsErr) {
        // Ignore settings errors - user may not have AI settings configured
      }

      // If no providers available, return error with guidance
      if (availableProviders.length === 0) {
        return err(
          res,
          'No AI providers available. Please check configuration in AI Settings.',
          503
        );
      }

      console.log(
        `[WorkflowAPI] Pre-flight check: ${availableProviders.length} providers available:`,
        availableProviders.map((p) => p.name).join(', ')
      );

      // 06-03: Check budget before starting workflow
      const budgetStatus = await checkBudget(db);
      if (!budgetStatus.allowed) {
        console.warn(
          `[WorkflowAPI] Budget exceeded: ${budgetStatus.spend_gbp} GBP / ${budgetStatus.budget_gbp} GBP`
        );
        // Allow but warn - budget enforcement happens at execution time
      }

      const instanceId = `wi-${Date.now()}`;
      const inputsJson = JSON.stringify(inputs || {});

      await db.execute(
        `INSERT INTO workflow_instances
         (id, user_id, project_id, workflow_template_id, status, current_step_index,
          step_results, execution_log, trust_tier, pending_gate, inputs, started_at)
         VALUES (?, ?, ?, ?, 'pending', 0, ?, ?, 1, NULL, ?, NOW())`,
        [
          instanceId,
          userId,
          project_id,
          template_id,
          JSON.stringify({}),
          `Started at ${new Date().toISOString()}\n`,
          inputsJson,
        ]
      );

      // Initialize workflow trust aggregation (Tier 1 on first run)
      await initWorkflowTrust(db, template_id, project_id);

      return ok(res, {
        success: true,
        instance: {
          id: instanceId,
          template_id,
          project_id,
          status: 'pending',
        },
      });
    }

    // PUT /api/data?resource=workflow-instances&id=xxx — update instance
    if (req.method === 'PUT' && id) {
      const { action: updateAction, step_result } = req.body;

      // Get current instance
      const [instances] = await db.execute(
        'SELECT * FROM workflow_instances WHERE id = ? AND user_id = ?',
        [id, userId]
      );

      if (instances.length === 0) {
        return err(res, 'Instance not found', 404);
      }

      const instance = instances[0];

      if (updateAction === 'complete-step') {
        const stepResults = safeJson(instance.step_results, {});
        // Use step_id directly (not step_${step_id}) for consistency with frontend
        stepResults[step_result.step_id] = step_result;

        const newStepIndex = (instance.current_step_index || 0) + 1;

        // Track failure timestamp for partial outputs
        const hasFailedStatus =
          step_result.status === 'failed' ||
          step_result.status === 'failed_with_output';
        if (hasFailedStatus && step_result.output) {
          step_result.failed_at = new Date().toISOString();
        }

        await db.execute(
          `UPDATE workflow_instances
           SET current_step_index = ?,
               step_results = ?,
               execution_log = CONCAT(execution_log, ?),
               last_activity_at = NOW(),
               updated_at = NOW()
           WHERE id = ?`,
          [
            newStepIndex,
            JSON.stringify(stepResults),
            `Step ${step_result.step_id}: ${step_result.status}\n`,
            id,
          ]
        );

        return ok(res, { success: true });
      }

      if (updateAction === 'pause') {
        // 1. Verify user owns the workflow
        if (instance.user_id !== userId) {
          return err(res, 'Unauthorized - you do not own this workflow', 403);
        }
        // 2. Only allow pause if current status is 'running'
        if (instance.status !== 'running') {
          return err(
            res,
            "Can only pause workflows with status 'running'",
            400
          );
        }
        // 3. Set status='paused', update last_activity_at and updated_at
        // Do NOT clear step_results or current_step_index - these are the resumption anchors
        try {
          await db.execute(
            `UPDATE workflow_instances 
             SET status = 'paused', last_activity_at = NOW(), updated_at = NOW() 
             WHERE id = ?`,
            [id]
          );
        } catch (colErr) {
          // last_activity_at column might not exist yet - fall back to basic update
          if (colErr.message.includes('last_activity_at')) {
            await db.execute(
              `UPDATE workflow_instances SET status = 'paused', updated_at = NOW() WHERE id = ?`,
              [id]
            );
          } else {
            throw colErr;
          }
        }
        // 4. Return the updated instance so caller knows the state
        const [updated] = await db.execute(
          'SELECT * FROM workflow_instances WHERE id = ?',
          [id]
        );
        return ok(res, {
          success: true,
          instance: {
            ...updated[0],
            step_results: safeJson(updated[0].step_results, {}),
          },
        });
      }

      if (updateAction === 'resume') {
        // 1. Verify user owns the workflow
        if (instance.user_id !== userId) {
          return err(res, 'Unauthorized - you do not own this workflow', 403);
        }
        // 2. Only allow resume if current status is 'paused'
        if (instance.status !== 'paused') {
          return err(
            res,
            "Can only resume workflows with status 'paused'",
            400
          );
        }
        // 3. Set status='running', update timestamps
        // Do NOT reset current_step_index - the executor reads it from DB to resume from correct step
        try {
          await db.execute(
            `UPDATE workflow_instances 
             SET status = 'running', last_activity_at = NOW(), updated_at = NOW() 
             WHERE id = ?`,
            [id]
          );
        } catch (colErr) {
          // last_activity_at column might not exist yet - fall back to basic update
          if (colErr.message.includes('last_activity_at')) {
            await db.execute(
              `UPDATE workflow_instances SET status = 'running', updated_at = NOW() WHERE id = ?`,
              [id]
            );
          } else {
            throw colErr;
          }
        }
        // 4. Return the updated instance so caller knows which step it will resume from
        const [updated] = await db.execute(
          'SELECT * FROM workflow_instances WHERE id = ?',
          [id]
        );
        return ok(res, {
          success: true,
          instance: {
            ...updated[0],
            step_results: safeJson(updated[0].step_results, {}),
          },
        });
      }

      if (updateAction === 'abort') {
        await db.execute(
          "UPDATE workflow_instances SET status = 'aborted', updated_at = NOW() WHERE id = ?",
          [id]
        );
        return ok(res, { success: true });
      }

      if (updateAction === 'update') {
        const { updates } = req.body;
        console.log(
          `[WorkflowAPI] Update action received for instance ${id}:`,
          JSON.stringify(updates)
        );
        if (!updates || typeof updates !== 'object') {
          return err(res, 'updates object required');
        }

        // Build dynamic update query
        const allowedFields = [
          'status',
          'pending_gate',
          'step_results',
          'current_step_index',
          'execution_log',
        ];
        const setClauses = [];
        const values = [];

        for (const [key, value] of Object.entries(updates)) {
          if (allowedFields.includes(key)) {
            setClauses.push(`${key} = ?`);
            values.push(
              typeof value === 'object' ? JSON.stringify(value) : value
            );
          }
        }

        if (setClauses.length === 0) {
          return err(res, 'No valid fields to update');
        }

        setClauses.push('updated_at = NOW()');
        values.push(id);

        await db.execute(
          `UPDATE workflow_instances SET ${setClauses.join(', ')} WHERE id = ?`,
          values
        );

        return ok(res, { success: true });
      }

      console.error(
        `[WorkflowAPI] Unknown action received: ${updateAction}`,
        req.body
      );
      return err(res, `Unknown action: ${updateAction}`);
    }

    // DELETE /api/data?resource=workflow-instances&id=xxx
    if (req.method === 'DELETE' && id) {
      // Cascade delete: remove tasks associated with this instance first
      await db.execute(
        'DELETE FROM tasks WHERE workflow_instance_id = ? AND user_id = ?',
        [id, userId]
      );
      // Delete associated job queue entries (pending jobs for this workflow)
      await db.execute(
        'DELETE FROM job_queue WHERE workflow_id = ? AND user_id = ?',
        [id, userId]
      );
      // Then delete the instance
      await db.execute(
        'DELETE FROM workflow_instances WHERE id = ? AND user_id = ?',
        [id, userId]
      );
      return ok(res, { success: true, deleted: id });
    }

    // DELETE /api/data?resource=workflow-instances&action=cleanup-stale
    // Cleanup stale/orphaned workflow instances:
    // 1. Stuck in awaiting_approval with a newer instance (orphaned approvals)
    // 2. Stale running instances with no recent activity
    if (req.method === 'DELETE' && action === 'cleanup-stale') {
      let deletedCount = 0;

      // 1. Find orphaned approvals (awaiting_approval that have a newer instance)
      const [staleApprovals] = await db.execute(
        `SELECT wi.id 
         FROM workflow_instances wi
         INNER JOIN workflow_instances newer ON 
           newer.workflow_template_id = wi.workflow_template_id 
           AND newer.project_id = wi.project_id
           AND newer.started_at > wi.started_at
           AND newer.user_id = wi.user_id
         WHERE wi.status = 'awaiting_approval'
           AND wi.user_id = ?
           AND wi.started_at < DATE_SUB(NOW(), INTERVAL 1 HOUR)`,
        [userId]
      );

      for (const { id: staleId } of staleApprovals) {
        // Cascade delete associated tasks first
        await db.execute(
          'DELETE FROM tasks WHERE workflow_instance_id = ? AND user_id = ?',
          [staleId, userId]
        );
        // Cascade delete associated job queue entries
        await db.execute(
          'DELETE FROM job_queue WHERE workflow_id = ? AND user_id = ?',
          [staleId, userId]
        );
        // Delete the stale instance
        const [result] = await db.execute(
          'DELETE FROM workflow_instances WHERE id = ? AND user_id = ?',
          [staleId, userId]
        );
        if (result.affectedRows > 0) {
          deletedCount++;
        }
      }

      // 2. Find stale running instances (no activity for 5+ minutes)
      const [staleRunning] = await db.execute(
        `SELECT id FROM workflow_instances 
          WHERE user_id = ? 
            AND status = 'running' 
            AND (last_activity_at IS NULL OR last_activity_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE))`,
        [userId]
      );

      for (const { id: staleId } of staleRunning) {
        await db.execute(
          'DELETE FROM tasks WHERE workflow_instance_id = ? AND user_id = ?',
          [staleId, userId]
        );
        await db.execute(
          'DELETE FROM job_queue WHERE workflow_id = ? AND user_id = ?',
          [staleId, userId]
        );
        const [result] = await db.execute(
          'DELETE FROM workflow_instances WHERE id = ? AND user_id = ?',
          [staleId, userId]
        );
        if (result.affectedRows > 0) {
          deletedCount++;
        }
      }

      // 3. Find stale waiting_for_worker instances (no activity for 5+ minutes)
      const [staleWaiting] = await db.execute(
        `SELECT id FROM workflow_instances 
          WHERE user_id = ? 
            AND status = 'waiting_for_worker' 
            AND (last_activity_at IS NULL OR last_activity_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE))`,
        [userId]
      );

      for (const { id: staleId } of staleWaiting) {
        await db.execute(
          'DELETE FROM tasks WHERE workflow_instance_id = ? AND user_id = ?',
          [staleId, userId]
        );
        await db.execute(
          'DELETE FROM job_queue WHERE workflow_id = ? AND user_id = ?',
          [staleId, userId]
        );
        const [result] = await db.execute(
          'DELETE FROM workflow_instances WHERE id = ? AND user_id = ?',
          [staleId, userId]
        );
        if (result.affectedRows > 0) {
          deletedCount++;
        }
      }

      // 4. Also clean up orphaned job_queue entries (workflow_id no longer exists)
      // This catches any job_queue rows left over from manual deletions before cascade was added
      console.log(
        `[Cleanup-stale] Starting orphan sweep for user ${userId}...`
      );
      const [orphanResult] = await db.execute(
        `DELETE FROM job_queue 
          WHERE user_id = ? 
            AND workflow_id IS NOT NULL 
            AND workflow_id NOT IN (SELECT id FROM workflow_instances WHERE user_id = ?)`,
        [userId, userId]
      );
      const orphanDeleted = orphanResult.affectedRows || 0;
      console.log(
        `[Cleanup-stale] Orphan sweep deleted ${orphanDeleted} job_queue rows`
      );
      deletedCount += orphanDeleted;

      return ok(res, { success: true, deleted: deletedCount });
    }
  }

  // Additional cleanup: brute-force clear all pending jobs for user
  if (req.method === 'DELETE' && action === 'clear-pending-jobs') {
    const [result] = await db.execute(
      `DELETE FROM job_queue WHERE user_id = ? AND status = 'pending'`,
      [userId]
    );
    const deletedCount = result.affectedRows || 0;
    return ok(res, { success: true, deleted: deletedCount });
  }

  // ═══════════════════════════════════════════════════════════════
  // DEAD LETTER QUEUE (D-04, D-05, D-06)
  // ═══════════════════════════════════════════════════════════════

  if (resource === 'dead-letter-list') {
    // GET /api/data?resource=dead-letter-list&instance_id=xxx — List dead letter items for a workflow
    if (req.method === 'GET') {
      if (!instance_id) {
        return err(res, 'instance_id required for dead letter list');
      }

      const [items] = await db.execute(
        `SELECT id, workflow_instance_id, step_index, step_id, step_data, 
                error_details, failure_timestamp, attempt_count, status, 
                retry_action, created_at, updated_at
         FROM workflow_dead_letter
         WHERE workflow_instance_id = ?
         ORDER BY failure_timestamp DESC`,
        [instance_id]
      );

      return ok(res, {
        items: items.map((item) => ({
          ...item,
          step_data: safeJson(item.step_data, null),
        })),
      });
    }
  }

  if (resource === 'dead-letter') {
    // GET /api/data?resource=dead-letter&id=xxx — Get single item details (D-06: inspect)
    if (req.method === 'GET' && id) {
      const [items] = await db.execute(
        `SELECT * FROM workflow_dead_letter WHERE id = ?`,
        [id]
      );

      if (items.length === 0) {
        return err(res, 'Dead letter item not found', 404);
      }

      const item = items[0];
      return ok(res, {
        item: {
          ...item,
          step_data: safeJson(item.step_data, null),
        },
      });
    }

    // POST /api/data?resource=dead-letter&id=xxx&action=retry — Re-queue for retry (D-06)
    if (req.method === 'POST' && id && action === 'retry') {
      // Verify ownership via workflow instance
      const [items] = await db.execute(
        `SELECT dl.*, wi.user_id 
         FROM workflow_dead_letter dl
         JOIN workflow_instances wi ON dl.workflow_instance_id = wi.id
         WHERE dl.id = ?`,
        [id]
      );

      if (items.length === 0) {
        return err(res, 'Dead letter item not found', 404);
      }

      if (items[0].user_id !== userId) {
        return err(res, 'Unauthorized', 403);
      }

      // Update status to requeued
      await db.execute(
        `UPDATE workflow_dead_letter 
         SET status = 'requeued', retry_action = 'retry', updated_at = NOW() 
         WHERE id = ?`,
        [id]
      );

      return ok(res, { success: true, message: 'Item requeued for retry' });
    }

    // POST /api/data?resource=dead-letter&id=xxx&action=resubmit — Modify and resubmit (D-06)
    if (req.method === 'POST' && id && action === 'resubmit') {
      const { modified_step_data } = req.body;

      if (!modified_step_data) {
        return err(res, 'modified_step_data required for resubmit');
      }

      // Verify ownership via workflow instance
      const [items] = await db.execute(
        `SELECT dl.*, wi.user_id 
         FROM workflow_dead_letter dl
         JOIN workflow_instances wi ON dl.workflow_instance_id = wi.id
         WHERE dl.id = ?`,
        [id]
      );

      if (items.length === 0) {
        return err(res, 'Dead letter item not found', 404);
      }

      if (items[0].user_id !== userId) {
        return err(res, 'Unauthorized', 403);
      }

      // Validate step_data is valid JSON (T-03-03: validate modified data)
      const parsedData = safeJson(modified_step_data, null);
      if (!parsedData) {
        return err(res, 'modified_step_data must be valid JSON');
      }

      // Update dead letter with modified data and mark as resubmitted
      await db.execute(
        `UPDATE workflow_dead_letter 
         SET step_data = ?, retry_action = 'resubmit', status = 'requeued', updated_at = NOW() 
         WHERE id = ?`,
        [JSON.stringify(modified_step_data), id]
      );

      return ok(res, {
        success: true,
        message: 'Item resubmitted with modified data',
      });
    }

    // DELETE /api/data?resource=dead-letter&id=xxx — Remove resolved items
    if (req.method === 'DELETE' && id) {
      // Verify ownership via workflow instance
      const [items] = await db.execute(
        `SELECT dl.*, wi.user_id 
         FROM workflow_dead_letter dl
         JOIN workflow_instances wi ON dl.workflow_instance_id = wi.id
         WHERE dl.id = ?`,
        [id]
      );

      if (items.length === 0) {
        return err(res, 'Dead letter item not found', 404);
      }

      if (items[0].user_id !== userId) {
        return err(res, 'Unauthorized', 403);
      }

      // Only allow deletion if status is 'resolved'
      if (items[0].status !== 'resolved') {
        return err(res, 'Can only delete resolved items', 400);
      }

      await db.execute('DELETE FROM workflow_dead_letter WHERE id = ?', [id]);

      return ok(res, { success: true, deleted: id });
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // MANUAL OVERRIDE ENDPOINTS (D-11)
  // ═══════════════════════════════════════════════════════════════

  if (resource === 'workflow-instances' && id) {
    // D-11: POST /api/data?resource=workflow-instances&id=xxx&action=reset-step&step_index=xxx
    // Reset single step - clear pause_type, reset retry_count, clear last_error
    if (req.method === 'POST' && action === 'reset-step') {
      const { step_index } = req.query;

      // Verify user owns the workflow
      const [instances] = await db.execute(
        'SELECT * FROM workflow_instances WHERE id = ? AND user_id = ?',
        [id, userId]
      );

      if (instances.length === 0) {
        return err(res, 'Instance not found', 404);
      }

      if (!step_index && step_index !== 0) {
        return err(res, 'step_index required for reset-step');
      }

      // Reset the step: clear pause_type, reset retry_count, clear last_error
      // For workflow_steps table
      try {
        await db.execute(
          `UPDATE workflow_steps 
           SET retry_count = 0, last_error = NULL, retry_status = NULL 
           WHERE workflow_instance_id = ? AND step_index = ?`,
          [id, parseInt(step_index, 10)]
        );
      } catch (stepErr) {
        console.warn(
          '[WorkflowAPI] workflow_steps table update skipped:',
          stepErr.message
        );
      }

      // For workflow_instances: clear pause_type for this workflow
      try {
        await db.execute(
          `UPDATE workflow_instances 
           SET pause_type = NULL, pause_reason = NULL, status = 'ready', updated_at = NOW() 
           WHERE id = ?`,
          [id]
        );
      } catch (pauseErr) {
        // Columns might not exist - try basic update
        await db.execute(
          `UPDATE workflow_instances SET status = 'ready', updated_at = NOW() WHERE id = ?`,
          [id]
        );
      }

      return ok(res, {
        success: true,
        message: `Step ${step_index} reset successfully`,
      });
    }

    // D-11: POST /api/data?resource=workflow-instances&id=xxx&action=reset
    // Reset entire workflow - clear all pause_type, reset all retry counts, set status to 'ready'
    if (req.method === 'POST' && action === 'reset') {
      // Verify user owns the workflow
      const [instances] = await db.execute(
        'SELECT * FROM workflow_instances WHERE id = ? AND user_id = ?',
        [id, userId]
      );

      if (instances.length === 0) {
        return err(res, 'Instance not found', 404);
      }

      // Reset all steps: clear retry counts and errors
      try {
        await db.execute(
          `UPDATE workflow_steps 
           SET retry_count = 0, last_error = NULL, retry_status = NULL 
           WHERE workflow_instance_id = ?`,
          [id]
        );
      } catch (stepErr) {
        console.warn(
          '[WorkflowAPI] workflow_steps table update skipped:',
          stepErr.message
        );
      }

      // Reset workflow instance: clear pause_type, reset status
      try {
        await db.execute(
          `UPDATE workflow_instances 
           SET pause_type = NULL, pause_reason = NULL, status = 'ready', 
               current_step_index = 0, updated_at = NOW() 
           WHERE id = ?`,
          [id]
        );
      } catch (pauseErr) {
        // Columns might not exist - try basic update
        await db.execute(
          `UPDATE workflow_instances SET status = 'ready', current_step_index = 0, updated_at = NOW() WHERE id = ?`,
          [id]
        );
      }

      return ok(res, { success: true, message: 'Workflow reset successfully' });
    }

    // ECI-03: GET /api/data?resource=workflow-instances&id=xxx&action=provenance&step_index=xxx
    // Get provenance data for a specific step
    if (req.method === 'GET' && action === 'provenance') {
      const { step_index } = req.query;

      // Verify user owns the workflow
      const [instances] = await db.execute(
        'SELECT * FROM workflow_instances WHERE id = ? AND user_id = ?',
        [id, userId]
      );

      if (instances.length === 0) {
        return err(res, 'Instance not found', 404);
      }

      const instance = instances[0];
      let stepOutputs = instance.step_outputs;

      if (typeof stepOutputs === 'string') {
        try {
          stepOutputs = JSON.parse(stepOutputs);
        } catch {
          stepOutputs = {};
        }
      }

      // Find the step by index or get all
      let provenanceData = {};

      if (step_index !== undefined) {
        const idx = parseInt(step_index, 10);
        const stepKey = Object.keys(stepOutputs).find((_, i) => i === idx);
        if (stepKey && stepOutputs[stepKey]?.rel_context) {
          provenanceData = {
            step_index: idx,
            rel_context: stepOutputs[stepKey].rel_context,
          };
        }
      } else {
        // Return all steps with rel_context
        for (const [key, value] of Object.entries(stepOutputs)) {
          if (value?.rel_context) {
            provenanceData[key] = value.rel_context;
          }
        }
      }

      return ok(res, { provenance: provenanceData });
    }
  }

  // W1-01: Verify workflow template from file system
  if (resource === 'verify-template' && req.method === 'GET') {
    const { id } = req.query;

    try {
      const template = await import(
        '../../public/agents/workflows/' + id + '.json'
      ).catch(() => null);

      if (!template) return err(res, 'Template not found', 404);

      return ok(res, {
        template: template,
        validation: { valid: true },
        in_database: false,
      });
    } catch (e) {
      return err(res, e.message);
    }
  }

  // W1-01: Create Asset entity on workflow complete
  if (resource === 'workflow-complete' && req.method === 'POST') {
    const { workflow_instance_id, template_id } = req.body || {};

    if (!workflow_instance_id) return err(res, 'workflow_instance_id required');

    const [instanceRows] = await db.execute(
      'SELECT * FROM workflow_instances WHERE id = ?',
      [workflow_instance_id]
    );

    if (!instanceRows.length) return err(res, 'Instance not found', 404);
    const instance = instanceRows[0];

    const stepOutputs = instance.step_outputs
      ? JSON.parse(instance.step_outputs)
      : {};
    const outputUris = [];
    for (const [, result] of Object.entries(stepOutputs)) {
      if (result?.output_uris) outputUris.push(...result.output_uris);
    }

    const assetDomain = template_id?.includes('competition')
      ? 'script'
      : 'video';
    const assetUri = `asset:${instance.id}-${Date.now()}`;

    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Asset', ?, ?, 'complete', ?)`,
      [
        assetUri,
        assetDomain,
        `${template_id} workflow output`,
        JSON.stringify({
          workflow_instance_id: instance.id,
          output_uris: outputUris,
        }),
      ]
    );

    return ok(res, { created: assetUri, outputs: outputUris });
  }

  return err(res, 'Unknown resource');
}
