// Handler for rel-approve — approve or dismiss an entity (with optional edits)

import { queueSync } from '../../../src/utils/tasksMdSync.js';

export default async function handleRelApprove(req, res, { db, userId, ok, err }) {
  const { action, uri, ...edits } = req.body || {};

  if (!action || !uri) return err(res, 'action and uri required');

  if (action !== 'approve' && action !== 'dismiss') {
    return err(res, "action must be 'approve' or 'dismiss'", 400);
  }

  // Fetch entity to inspect type and metadata pre-update
  const [entityRows] = await db.execute(
    'SELECT type, metadata, domain, name, l1_summary FROM rel_entities WHERE uri = ?',
    [uri]
  );
  if (entityRows.length === 0) {
    return err(res, 'Entity not found', 404);
  }
  const entity = entityRows[0];
  const meta = typeof entity.metadata === 'string' ? JSON.parse(entity.metadata) : entity.metadata;

  // Build update set for rel_entities
  const updates = [];
  const values = [];

  if (action === 'approve') {
    updates.push('status = ?');
    values.push('approved');
    // Apply edits if any
    if (edits.project_uri) {
      updates.push('metadata = JSON_SET(COALESCE(metadata, \'{}\'), \'$.project_uri\', ?)');
      values.push(edits.project_uri);
    }
    if (edits.name !== undefined) {
      updates.push('name = ?');
      values.push(edits.name);
    }
    if (edits.l2_insight !== undefined) {
      updates.push('l2_insight = ?');
      values.push(edits.l2_insight);
    }
  } else if (action === 'dismiss') {
    updates.push('status = ?');
    values.push('dismissed');
  }

  if (updates.length === 0) return err(res, 'No fields to update', 400);

  values.push(uri);

  try {
    const [result] = await db.execute(
      `UPDATE rel_entities SET ${updates.join(', ')} WHERE uri = ?`,
      values
    );

    if (result.affectedRows === 0) {
      return err(res, 'Entity not found or already processed', 404);
    }

    // For Task entities on approval: ensure tasks table row exists and mark complete
    if (entity.type === 'Task' && action === 'approve') {
      const sourceId = meta?.source_id;
      if (!sourceId) {
        // No tasks row yet — create one as already COMPLETE (since approved)
        const taskId = crypto.randomUUID();
        const priorityMap = { P0: 'high', P1: 'medium', P2: 'low', P3: 'lowest' };
        const priority = priorityMap[(meta?.priority || 'P2').toUpperCase()] || 'medium';
        const projectId = entity.domain || null;
        const title = entity.name || entity.l1_summary || '';
        await db.execute(
          `INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, 'complete', 'human', 'user', NOW(), NOW())`,
          [taskId, userId, projectId, title, '', priority]
        );
        // Link back to rel_entity
        const newMeta = { ...meta, source_table: 'tasks', source_id: taskId };
        await db.execute(
          `UPDATE rel_entities SET metadata = ? WHERE uri = ?`,
          [JSON.stringify(newMeta), uri]
        );
      } else {
        // Existing task: mark complete
        await db.execute(
          `UPDATE tasks SET status = 'complete', completed_at = NOW() WHERE id = ?`,
          [sourceId]
        );
      }
    }

    // Trigger debounced sync of tasks to TASKS.md
    try {
      await queueSync(db, userId);
    } catch (syncErr) {
      console.error('TASKS.md sync after approval failed:', syncErr);
    }

    return ok(res, { success: true, uri, action });
  } catch (e) {
    throw e;
  }

    // For Task entities on approval: ensure a row in tasks table (if missing), then sync TASKS.md
    if (entity.type === 'Task' && action === 'approve') {
      const sourceId = meta?.source_id;
      if (!sourceId) {
        // Create a new task entry linked to this rel_entity (starts as pending)
        const taskId = crypto.randomUUID();
        const priorityMap = { P0: 'high', P1: 'medium', P2: 'low', P3: 'lowest' };
        const priority = priorityMap[(meta?.priority || 'P2').toUpperCase()] || 'medium';
        const projectId = entity.domain || null;
        const title = entity.name || entity.l1_summary || '';
        await db.execute(
          `INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', 'human', 'user', NOW())`,
          [taskId, userId, projectId, title, '', priority]
        );
        // Link back to rel_entity
        const newMeta = { ...meta, source_table: 'tasks', source_id: taskId };
        await db.execute(
          `UPDATE rel_entities SET metadata = ? WHERE uri = ?`,
          [JSON.stringify(newMeta), uri]
        );
      }
      // If task already exists, its status remains as-is (pending → stays pending until separately completed)
    }

    // Trigger debounced sync of tasks to TASKS.md
    try {
      await queueSync(db, userId);
    } catch (syncErr) {
      console.error('TASKS.md sync after approval failed:', syncErr);
    }

    return ok(res, { success: true, uri, action });
  } catch (e) {
    throw e;
  }
}