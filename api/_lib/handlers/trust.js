// Handler for trust gate resources: trust, trust-events
// Merged from api/trust.js into data.js handler pattern

import { recordGateDecision } from '../trustLadder.js';

/**
 * Resume a workflow after trust gate approval.
 * Clears the pending gate and sets status back to running.
 * @param {object} db - Database connection
 * @param {string} instanceId - Workflow instance ID
 * @returns {Promise<object>} - Result of resumption
 */
async function resumeWorkflow(db, instanceId) {
  try {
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

    // Record trust event for audit trail
    try {
      await db.execute(
        `INSERT INTO trust_events (workflow_id, run_id, gate_name, decision, decided_by, notes)
         VALUES (?, ?, ?, 'resumed', 'system', 'Workflow resumed after approval')`,
        [instance.workflow_template_id, instanceId, instance.pending_gate ? (typeof instance.pending_gate === 'string' ? JSON.parse(instance.pending_gate) : instance.pending_gate).step_id : null]
      );
    } catch (eventErr) {
      console.warn('[resumeWorkflow] Failed to record trust event:', eventErr.message);
      // Don't fail if just the audit log fails
    }

    return { success: true, status: 'resumed' };
  } catch (err) {
    console.error('[resumeWorkflow] Error:', err.message);
    return { error: err.message };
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
        console.log(`[TrustHandler] Debug: Found ${debugRows.length} instances for user ${userId}:`, 
          debugRows.map(r => ({ id: r.id, status: r.status, has_gate: !!r.pending_gate })));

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
      const { workflow_id, run_id, gate_name, decision, notes, instance_id } = req.body || {};

      if (!workflow_id || !gate_name || !decision) {
        return err(res, 'workflow_id, gate_name, and decision are required');
      }

      if (!['approved', 'rejected', 'modified'].includes(decision)) {
        return err(res, 'decision must be approved, rejected, or modified');
      }

      // Get user email for audit trail
      const [users] = await db.execute('SELECT email FROM users WHERE id = ?', [userId]);
      const email = users[0]?.email || 'unknown';

      const result = await recordGateDecision(db, workflow_id, run_id, gate_name, decision, email, notes);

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
