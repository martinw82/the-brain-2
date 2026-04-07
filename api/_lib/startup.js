// api/_lib/startup.js — On-startup orphan detection and auto-resume
// Handles detection of stale/orphaned workflows and resumes them on cold start

import { resumeWorkflow } from './handlers/trust.js';

/**
 * Run orphan recovery on startup.
 * Queries for workflows stuck in 'running' status with no recent activity,
 * then calls resumeWorkflow to recover and continue them.
 * @param {object} db - Database connection
 * @returns {Promise<object>} - Summary of recovered workflows
 */
export async function runOrphanRecovery(db) {
  const thresholdMinutes = parseInt(
    process.env.STALE_WORKFLOW_THRESHOLD_MINUTES || '30'
  );

  console.log(
    `[startup] Running orphan detection with threshold: ${thresholdMinutes} minutes`
  );

  try {
    // Check if last_activity_at column exists
    try {
      await db.execute(
        'SELECT last_activity_at FROM workflow_instances LIMIT 1'
      );
    } catch (colCheckErr) {
      // Column doesn't exist yet - skip orphan recovery
      console.log(
        '[startup] Skipping orphan recovery: last_activity_at column not found (migration needed)'
      );
      return {
        total_found: 0,
        resumed: 0,
        failed: 0,
        skipped: 'column_missing',
        threshold_minutes: thresholdMinutes,
        timestamp: new Date().toISOString(),
      };
    }

    // Query stale workflows: status='running' with stale last_activity_at
    const [staleInstances] = await db.execute(
      `SELECT id, user_id, current_step_index, last_activity_at 
       FROM workflow_instances 
       WHERE status = 'running' 
       AND (
         last_activity_at IS NULL 
         OR last_activity_at < DATE_SUB(NOW(), INTERVAL ? MINUTE)
       )
       ORDER BY last_activity_at ASC`,
      [thresholdMinutes]
    );

    console.log(`[startup] Found ${staleInstances.length} stale workflow(s)`);

    let resumed = 0;
    let failed = 0;
    const errors = [];

    // Resume each stale workflow
    for (const instance of staleInstances) {
      try {
        const result = await resumeWorkflow(db, instance.id, 'orphan_recovery');
        if (result.success) {
          console.log(
            `[startup] Orphan recovered: ${instance.id} (user: ${instance.user_id}, step: ${result.resumed_from_step})`
          );
          resumed++;
        } else {
          console.warn(
            `[startup] Failed to recover orphan ${instance.id}: ${result.error}`
          );
          errors.push({ id: instance.id, error: result.error });
          failed++;
        }
      } catch (resumeErr) {
        // Wrap each call in try/catch - one failure must NOT block the others
        console.error(
          `[startup] Exception recovering ${instance.id}: ${resumeErr.message}`
        );
        errors.push({ id: instance.id, error: resumeErr.message });
        failed++;
      }
    }

    const summary = {
      total_found: staleInstances.length,
      resumed: resumed,
      failed: failed,
      threshold_minutes: thresholdMinutes,
      timestamp: new Date().toISOString(),
    };

    console.log(
      `[startup] orphan recovery: ${resumed} resumed, ${failed} failed`
    );

    return summary;
  } catch (err) {
    console.error('[startup] Orphan recovery error:', err.message);
    return {
      total_found: 0,
      resumed: 0,
      failed: 0,
      error: err.message,
      threshold_minutes: thresholdMinutes,
    };
  }
}

/**
 * Initialize startup routines.
 * Call this from the main server entry point after DB connection is confirmed ready.
 * Does NOT block server startup - uses .catch() for error handling.
 * @param {object} db - Database connection
 */
export function initStartup(db) {
  console.log('[startup] Initializing startup routines...');

  // Run orphan recovery but don't block server startup
  runOrphanRecovery(db)
    .then((result) => {
      console.log('[startup] Orphan recovery completed:', result);
    })
    .catch((err) => {
      console.error('[startup] Orphan recovery failed:', err.message);
    });
}
