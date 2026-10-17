// Handler for trust gate resources: trust, trust-events
// Merged from api/trust.js into data.js handler pattern

import { recordGateDecision } from '../trustLadder.js';
import { computeNextIndex } from '../executor/stepExecutor.js';

/** Parse a JSON column that mysql2 may hand back as object or string. */
function parseJson(value) {
  if (value == null) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/**
 * Resume a workflow after trust gate approval, manual resume, or orphan recovery.
 * Handles three resume paths:
 * - 'awaiting_approval': trust gate approval path (existing)
 * - 'paused': manual resume path (new)
 * - 'running': orphan recovery path (cold-start recovery)
 * @param {object} db - Database connection
 * @param {string} instanceId - Workflow instance ID
 * @param {string} [resumeType] - Override resume type: 'trust_approval', 'manual_resume', 'orphan_recovery'
 * @returns {Promise<object>} - Result of resumption with resumed_from_step and resumed_via
 */
export async function resumeWorkflow(db, instanceId, resumeType) {
  try {
    // Get current instance
    const [instances] = await db.execute(
      'SELECT * FROM workflow_instances WHERE id = ?',
      [instanceId]
    );
    if (instances.length === 0)
      return { error: 'Instance not found', success: false };

    const instance = instances[0];
    const validStatuses = ['awaiting_approval', 'paused', 'running'];
    const currentStatus = instance.status;

    if (!validStatuses.includes(currentStatus)) {
      return {
        error: `Cannot resume instance with status '${currentStatus}'`,
        success: false,
      };
    }

    // Determine resume path based on current status (or override)
    let resumed_via = resumeType;
    let statusUpdate = "status = 'running'";
    let stepResultsUpdate = null; // JSON string, or null to leave untouched
    let nextIndex = null; // integer, or null to leave current_step_index alone

    if (currentStatus === 'awaiting_approval') {
      // Trust gate approval path - clear the pending gate
      if (!resumed_via) resumed_via = 'trust_approval';
      statusUpdate = "status = 'running', pending_gate = NULL";

      // A5/A1 fix: mirror the browser path (src/workflows.js
      // resumeWorkflowAfterApproval) — mark the gate step complete AND advance
      // past it. Without this the executor re-evaluates the same gate forever:
      // approval never takes effect and a new notification fires each cycle.
      try {
        const pendingGate = parseJson(instance.pending_gate);
        const stepResults = parseJson(instance.step_results) || {};

        // template_steps lives on workflow_templates, not workflow_instances
        let steps = parseJson(instance.template_steps) || [];
        if (steps.length === 0 && instance.workflow_template_id) {
          const [tpl] = await db.execute(
            'SELECT steps FROM workflow_templates WHERE id = ?',
            [instance.workflow_template_id]
          );
          steps = parseJson(tpl[0]?.steps) || [];
        }

        if (pendingGate?.step_id) {
          stepResults[pendingGate.step_id] = {
            step_id: pendingGate.step_id,
            status: 'complete',
            approved: true,
            completed_at: new Date().toISOString(),
            output_uris: pendingGate.output_uris || [],
          };
          stepResultsUpdate = JSON.stringify(stepResults);

          // Close the approval task this gate created (the Brain UI does the
          // same after its own decision POST) so no stale "Approve:" task lingers.
          try {
            await db.execute(
              `UPDATE tasks SET status = 'complete', completed_at = NOW()
                WHERE workflow_instance_id = ? AND workflow_step_id = ?
                  AND status = 'pending'`,
              [instanceId, pendingGate.step_id]
            );
          } catch (taskErr) {
            console.warn(
              '[resumeWorkflow] failed to close approval task:',
              taskErr.message
            );
          }
        }

        nextIndex = steps.length
          ? computeNextIndex(steps, stepResults)
          : (instance.current_step_index || 0) + 1;
      } catch (gateErr) {
        console.warn(
          '[resumeWorkflow] gate advance failed (falling back to +1):',
          gateErr.message
        );
        nextIndex = (instance.current_step_index || 0) + 1;
      }
    } else if (currentStatus === 'paused') {
      // Manual resume path - preserve state, just flip status
      if (!resumed_via) resumed_via = 'manual_resume';
    } else if (currentStatus === 'running') {
      // Orphan/cold-start recovery - already running but need to update activity timestamp
      if (!resumed_via) resumed_via = 'orphan_recovery';
    }

    // Update status and activity timestamp for ALL resume paths
    const sets = [statusUpdate, 'last_activity_at = NOW()'];
    const params = [];
    if (stepResultsUpdate) {
      sets.push('step_results = ?');
      params.push(stepResultsUpdate);
    }
    if (nextIndex !== null) {
      sets.push('current_step_index = ?');
      params.push(nextIndex);
    }
    params.push(instanceId);
    await db.execute(
      `UPDATE workflow_instances SET ${sets.join(', ')} WHERE id = ?`,
      params
    );

    // Record to execution_log for audit trail
    const logMessage = `Resumed via: ${resumed_via} at step ${instance.current_step_index}\n`;
    await db.execute(
      'UPDATE workflow_instances SET execution_log = CONCAT(execution_log, ?) WHERE id = ?',
      [logMessage, instanceId]
    );

    // Record trust event for audit trail (only for trust_approval path)
    if (currentStatus === 'awaiting_approval') {
      try {
        await db.execute(
          `INSERT INTO trust_events (workflow_id, run_id, gate_name, decision, decided_by, notes)
           VALUES (?, ?, ?, 'resumed', 'system', 'Workflow resumed after approval')`,
          [
            instance.workflow_template_id,
            instanceId,
            instance.pending_gate
              ? (typeof instance.pending_gate === 'string'
                  ? JSON.parse(instance.pending_gate)
                  : instance.pending_gate
                ).step_id
              : null,
          ]
        );
      } catch (eventErr) {
        console.warn(
          '[resumeWorkflow] Failed to record trust event:',
          eventErr.message
        );
        // Don't fail if just the audit log fails
      }
    }

    return {
      success: true,
      status: 'resumed',
      resumed_from_step: instance.current_step_index,
      resumed_via: resumed_via,
    };
  } catch (err) {
    console.error('[resumeWorkflow] Error:', err.message);
    return { error: err.message, success: false };
  }
}

export default async function handleTrust(req, res, { db, userId, ok, err }) {
  const { resource, project_id } = req.query;

  // ── TRUST GATES ──────────────────────────────────────────
  if (resource === 'trust') {
    // GET — list pending trust gates
    if (req.method === 'GET') {
      try {
        // Debug: check all workflow instances for this user
        const [debugRows] = await db.execute(
          'SELECT id, status, pending_gate FROM workflow_instances WHERE user_id = ?',
          [userId]
        );
        console.log(
          `[TrustHandler] Debug: Found ${debugRows.length} instances for user ${userId}:`,
          debugRows.map((r) => ({
            id: r.id,
            status: r.status,
            has_gate: !!r.pending_gate,
          }))
        );

        // Query workflow_instances directly for awaiting_approval status
        let query = `
          SELECT 
            wi.id as instance_id,
            wi.workflow_template_id as workflow_id,
            wi.project_id,
            wi.pending_gate,
            wi.status,
            wi.current_step_index,
            wi.step_results,
            wi.started_at,
            wt.current_tier,
            wt.run_count,
            wt.approval_count
          FROM workflow_instances wi
          LEFT JOIN workflow_trust wt ON wt.workflow_id = wi.workflow_template_id
          WHERE wi.status = 'awaiting_approval'
            AND wi.pending_gate IS NOT NULL
            AND wi.user_id = ?
        `;
        const params = [userId];

        if (project_id) {
          query += ' AND wi.project_id = ?';
          params.push(project_id);
        }

        query += ' ORDER BY wi.started_at DESC';

        const [rows] = await db.execute(query, params);
        console.log(`[TrustHandler] Found ${rows.length} pending gates`);
        return ok(res, { pending: rows });
      } catch (dbErr) {
        console.error('[TrustHandler] GET error:', dbErr.message);
        return err(res, `Database error: ${dbErr.message}`, 500);
      }
    }

    // POST — record a trust gate decision
    if (req.method === 'POST') {
      const {
        workflow_id,
        run_id = null, // optional — must default to null (mysql2 rejects undefined)
        gate_name,
        decision,
        notes = null,
        instance_id,
      } = req.body || {};

      if (!workflow_id || !gate_name || !decision) {
        return err(res, 'workflow_id, gate_name, and decision are required');
      }

      if (!['approved', 'rejected', 'modified'].includes(decision)) {
        return err(res, 'decision must be approved, rejected, or modified');
      }

      // Get user email for audit trail
      const [users] = await db.execute('SELECT email FROM users WHERE id = ?', [
        userId,
      ]);
      const email = users[0]?.email || 'unknown';

      const result = await recordGateDecision(
        db,
        workflow_id,
        run_id,
        gate_name,
        decision,
        email,
        notes
      );

      // Handle workflow resumption for approval/rejection
      let resumeResult = null;

      if (decision === 'approved') {
        // Resume the workflow if instance_id is provided
        if (instance_id) {
          resumeResult = await resumeWorkflow(db, instance_id);
        } else if (run_id) {
          // Try to find instance by run_id
          const [instances] = await db.execute(
            'SELECT id FROM workflow_instances WHERE id = ? OR workflow_template_id = ?',
            [run_id, workflow_id]
          );
          if (instances.length > 0) {
            resumeResult = await resumeWorkflow(db, instances[0].id);
          }
        }
      } else if (decision === 'rejected') {
        // Set workflow to revision_needed state
        const targetId = instance_id || run_id;
        if (targetId) {
          await db.execute(
            `UPDATE workflow_instances SET status = 'revision_needed' WHERE id = ?`,
            [targetId]
          );
          resumeResult = { status: 'revision_needed' };
        }
      }

      return ok(res, { success: true, trust: result, workflow: resumeResult });
    }

    return err(res, 'Method not allowed', 405);
  }

  return err(res, 'Unknown trust resource', 400);
}
