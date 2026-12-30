// Handler for task-related resources: tasks, auto-tasks, create-from-proposed
// Extracted from api/data.js

import crypto from 'crypto';
import { queueSync } from '../../../src/utils/tasksMdSync.js';

export default async function handleTasks(
  req,
  res,
  { db, userId, ok, err, safeJson }
) {
  const { resource, id: resourceId, action } = req.query;

  // ── TASKS (Phase 5.4) ─────────────────────────────────────────
  if (resource === 'tasks') {
    if (req.method === 'GET') {
      // Get single task by ID
      if (resourceId) {
        const [rows] = await db.execute(
          'SELECT * FROM tasks WHERE id = ? AND user_id = ?',
          [resourceId, userId]
        );
        if (rows.length === 0) {
          return err(res, 'Task not found', 404);
        }
        return ok(res, { task: rows[0] });
      }

      const {
        my_tasks,
        status: taskStatus,
        assignee_type,
        project_id: pid,
        workflow_instance_id: wid,
        workflow_step_id: wsid,
      } = req.query;
      let query = 'SELECT * FROM tasks WHERE user_id = ?';
      const params = [userId];
      if (my_tasks) {
        query += ' AND assignee_type = ? AND assignee_id = ?';
        params.push('human', 'user');
      }
      if (taskStatus) {
        query += ' AND status = ?';
        params.push(taskStatus);
      }
      if (assignee_type) {
        query += ' AND assignee_type = ?';
        params.push(assignee_type);
      }
      if (pid) {
        query += ' AND project_id = ?';
        params.push(pid);
      }
      if (wid) {
        query += ' AND workflow_instance_id = ?';
        params.push(wid);
      }
      if (wsid) {
        query += ' AND workflow_step_id = ?';
        params.push(wsid);
      }
      query += ' ORDER BY created_at DESC';
      const [rows] = await db.execute(query, params);
      return ok(res, { tasks: rows });
    }
    if (req.method === 'POST') {
      const {
        id,
        project_id: pid,
        title,
        description,
        priority,
        assignee_type,
        assignee_id,
        due_date,
        workflow_instance_id,
        workflow_step_id,
        assigned_by,
        assignment_reason,
      } = req.body || {};
      if (!title) return err(res, 'title required');
      const newId = id || crypto.randomUUID();

      // Begin transaction: insert task + REL atomically
      await db.query('BEGIN');
      let relUri;
      try {
        // Insert task row
        await db.execute(
          `INSERT INTO tasks (id, user_id, project_id, title, description, priority, assignee_type, assignee_id, due_date, workflow_instance_id, workflow_step_id, assigned_by, assignment_reason) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            userId,
            pid || null,
            title,
            description || '',
            priority || 'medium',
            assignee_type || 'human',
            assignee_id || 'user',
            due_date || null,
            workflow_instance_id || null,
            workflow_step_id || null,
            assigned_by || 'user',
            assignment_reason || '',
          ]
        );

        // Dual-write to REL: create Task entity in knowledge graph
        relUri = `task:${newId}`;
        const metadata = {
          source_table: 'tasks',
          source_id: newId,
          assignee_type,
          assignee_id,
          priority,
          due_date,
          workflow_instance_id,
          workflow_step_id,
        };
        await db.execute(
          `INSERT INTO rel_entities (uri, type, status, status_detail, metadata, domain, l1_summary)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            relUri,
            'Task',
            'pending',
            'from_ui',
            JSON.stringify(metadata),
            pid || 'general',
            title.substring(0, 200),
          ]
        );

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }

      // SYNC TO TASKS.md FILE (decoupled) — after commit
      try {
        await queueSync(db, userId);
      } catch (syncErr) {
        console.error('TASKS.md sync error:', syncErr.message);
      }

      return ok(res, { success: true, id: newId, rel_uri: relUri }, 201);
    }

    // Reset all tasks to pending (admin action)
    if (req.method === 'PUT' && action === 'reset-all') {
      await db.execute('UPDATE tasks SET status = ? WHERE user_id = ?', [
        'pending',
        userId,
      ]);
      await db.execute(
        `UPDATE rel_entities SET status = 'pending', status_detail = 'reset' WHERE type = 'Task' AND uri LIKE 'task:%'`
      );
      return ok(res, { success: true, message: 'All tasks reset to pending' });
    }
    if (req.method === 'PUT' && resourceId) {
      if (action === 'start') {
        await db.query('BEGIN');
        try {
          await db.execute(
            'UPDATE tasks SET status = ?, started_at = NOW() WHERE id = ? AND user_id = ?',
            ['in_progress', resourceId, userId]
          );
          const relUri = `task:${resourceId}`;
          await db.execute(
            `UPDATE rel_entities SET status = 'in_progress', status_detail = 'started_via_ui', updated_at = NOW()
              WHERE uri = ?`,
            [relUri]
          );
          await db.query('COMMIT');
        } catch (e) {
          await db.query('ROLLBACK');
          throw e;
        }
        // SYNC TO TASKS.md FILE (decoupled)
        try {
          await queueSync(db, userId);
        } catch (syncErr) {
          console.error('TASKS.md sync error:', syncErr.message);
        }
        return ok(res, { success: true });
      }
      if (action === 'complete') {
        const { result_summary, output_uris } = req.body || {};

        // Require completion info
        if (!result_summary || result_summary.trim().length < 10) {
          return err(
            res,
            'result_summary required (min 10 chars) - explain what you did'
          );
        }
        // First get task details for source file update
        const [taskRows] = await db.execute(
          'SELECT title, project_id FROM tasks WHERE id = ? AND user_id = ?',
          [resourceId, userId]
        );
        const task = taskRows[0] || {};

        await db.execute(
          'UPDATE tasks SET status = ?, completed_at = NOW(), result_summary = ?, output_uris = ? WHERE id = ? AND user_id = ?',
          [
            'complete',
            result_summary || '',
            JSON.stringify(output_uris || []),
            resourceId,
            userId,
          ]
        );

        // SYNC TO REL: Update task status in knowledge graph
        const relUri = `task:${resourceId}`;
        await db.execute(
          `UPDATE rel_entities SET status = 'complete', status_detail = 'completed_via_ui', updated_at = NOW() 
           WHERE uri = ? OR (type = 'Task' AND metadata LIKE ?)`,
          [relUri, `%${resourceId}%`]
        );

        // AUTO-SYNC: Update source file with completion
        if (task.title && task.project_id) {
          const today = new Date().toISOString().split('T')[0];
          // Use SQL REPLACE to find and update the TODO line
          await db.execute(
            `UPDATE project_files SET content = REPLACE(content, ?, ?), updated_at = NOW()
              WHERE project_id = ? AND deleted_at IS NULL AND (path LIKE '%DEVLOG%' OR path LIKE '%TASKS%')`,
            [
              `TODO: ${task.title}`,
              `✅ DONE ${today}: ${task.title}`,
              task.project_id,
            ]
          );
        }

        // SYNC TO TASKS.md FILE (decoupled)
        try {
          await queueSync(db, userId);
        } catch (syncErr) {
          console.error('TASKS.md sync error:', syncErr.message);
        }

        return ok(res, { success: true });
      }
      if (action === 'block') {
        const { reason } = req.body || {};
        await db.query('BEGIN');
        try {
          await db.execute(
            'UPDATE tasks SET status = ?, assignment_reason = ? WHERE id = ? AND user_id = ?',
            ['blocked', reason || '', resourceId, userId]
          );
          const relUri = `task:${resourceId}`;
          await db.execute(
            `UPDATE rel_entities SET status = 'blocked', status_detail = 'blocked_via_ui', updated_at = NOW() WHERE uri = ?`,
            [relUri]
          );
          await db.query('COMMIT');
        } catch (e) {
          await db.query('ROLLBACK');
          throw e;
        }
        return ok(res, { success: true });
      }
      if (action === 'assign') {
        const { assignee_type: at, assignee_id: aid, reason } = req.body || {};
        await db.query('BEGIN');
        try {
          await db.execute(
            'UPDATE tasks SET assignee_type = ?, assignee_id = ?, assignment_reason = ? WHERE id = ? AND user_id = ?',
            [at, aid, reason || '', resourceId, userId]
          );
          const relUri = `task:${resourceId}`;
          await db.execute(
            `UPDATE rel_entities SET metadata = JSON_SET(metadata, '$.assignee_type', ?, '$.assignee_id', ?) WHERE uri = ?`,
            [at, aid, relUri]
          );
          await db.query('COMMIT');
        } catch (e) {
          await db.query('ROLLBACK');
          throw e;
        }
        return ok(res, { success: true });
      }
      // Regular update
      const updates = req.body || {};
      const allowed = [
        'title',
        'description',
        'status',
        'priority',
        'due_date',
        'project_id',
        'assignee_type',
        'assignee_id',
      ];
      const fields = [],
        values = [];
      for (const key of allowed) {
        if (updates[key] !== undefined) {
          fields.push(`${key} = ?`);
          values.push(updates[key]);
        }
      }

      const relUri = `task:${resourceId}`;

      // Read existing metadata before transaction
      const relRow = await db.execute(
        'SELECT metadata FROM rel_entities WHERE uri = ?',
        [relUri]
      );

      // Begin transaction for atomic task + REL updates
      await db.query('BEGIN');
      try {
        if (fields.length) {
          values.push(resourceId, userId);
          await db.execute(
            `UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
            values
          );
        }

        // Handle status change if present
        if (updates.status !== undefined) {
          let statusDetail = null;
          if (updates.status === 'complete') {
            statusDetail = 'completed_via_ui';
          } else if (updates.status === 'in_progress') {
            statusDetail = 'started_via_ui';
          } else if (updates.status === 'pending') {
            statusDetail = 'reset_via_ui';
          } else {
            statusDetail = 'updated_via_ui';
          }
          if (statusDetail) {
            await db.execute(
              `UPDATE rel_entities SET status = ?, status_detail = ?, updated_at = NOW() WHERE uri = ?`,
              [updates.status, statusDetail, relUri]
            );
          } else {
            await db.execute(
              `UPDATE rel_entities SET status = ?, updated_at = NOW() WHERE uri = ?`,
              [updates.status, relUri]
            );
          }
        }

        // Sync metadata fields (priority, due_date, project_id, assignee info)
        if (relRow[0].length > 0) {
          // Fix: TiDB returns JSON columns as already-parsed objects. Handle both string and object.
          const rawMeta = relRow[0][0].metadata;
          const metadata =
            rawMeta && typeof rawMeta === 'object'
              ? rawMeta
              : JSON.parse(rawMeta || '{}');
          let changed = false;
          if (updates.priority !== undefined) {
            metadata.priority = updates.priority;
            changed = true;
          }
          if (updates.due_date !== undefined) {
            metadata.due_date = updates.due_date;
            changed = true;
          }
          if (updates.project_id !== undefined) {
            metadata.project_id = updates.project_id;
            changed = true;
            // Update domain for routing
            await db.execute(
              'UPDATE rel_entities SET domain = ?, updated_at = NOW() WHERE uri = ?',
              [updates.project_id || 'general', relUri]
            );
          }
          if (updates.assignee_type !== undefined) {
            metadata.assignee_type = updates.assignee_type;
            changed = true;
          }
          if (updates.assignee_id !== undefined) {
            metadata.assignee_id = updates.assignee_id;
            changed = true;
          }
          if (changed) {
            await db.execute(
              'UPDATE rel_entities SET metadata = ?, updated_at = NOW() WHERE uri = ?',
              [JSON.stringify(metadata), relUri]
            );
          }
        }

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }

      // SYNC TO TASKS.md FILE (decoupled)
      try {
        await queueSync(db, userId);
      } catch (syncErr) {
        console.error('TASKS.md sync error:', syncErr.message);
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      // Delete from tasks table and REL atomically
      await db.query('BEGIN');
      try {
        await db.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [
          resourceId,
          userId,
        ]);
        const relUri = `task:${resourceId}`;
        await db.execute('DELETE FROM rel_entities WHERE uri = ?', [relUri]);
        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }
      // SYNC TO TASKS.md FILE (decoupled)
      try {
        await queueSync(db, userId);
      } catch (syncErr) {
        console.error('TASKS.md sync error:', syncErr.message);
      }
      return ok(res, { success: true });
    }

    // Cleanup orphan tasks (tasks whose workflow instance no longer exists)
    // Also cleanup stale workflow instances stuck in awaiting_approval for old runs
    if (req.method === 'DELETE' && action === 'cleanup-orphans') {
      // First, delete orphan tasks
      const [taskResult] = await db.execute(
        `DELETE t FROM tasks t
         LEFT JOIN workflow_instances wi ON t.workflow_instance_id = wi.id
         WHERE t.workflow_instance_id IS NOT NULL AND wi.id IS NULL AND t.user_id = ?`,
        [userId]
      );

      // Also delete orphan tasks with no workflow_instance_id at all
      const [orphanTaskResult] = await db.execute(
        `DELETE FROM tasks 
         WHERE workflow_instance_id IS NULL 
           AND status != 'complete' 
           AND created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)
           AND user_id = ?`,
        [userId]
      );

      return ok(res, {
        success: true,
        deleted: taskResult.affectedRows + orphanTaskResult.affectedRows,
      });
    }
  }

  // ── AUTO TASKS (Phase 7.3) ───────────────────────────────────
  if (resource === 'auto-tasks') {
    if (req.method === 'GET') {
      // Scan DEVLOG/TODO files for tasks
      const [files] = await db.execute(
        `SELECT pf.project_id, pf.path, pf.content FROM project_files pf
         JOIN projects p ON p.id = pf.project_id
         WHERE p.user_id = ? AND pf.path LIKE '%DEVLOG%' AND pf.deleted_at IS NULL`,
        [userId]
      );
      const proposed = [];
      for (const file of files) {
        const todoMatches = file.content.match(/TODO[:\s]+(.+)/gi) || [];
        for (const match of todoMatches) {
          proposed.push({
            id: `proposed-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            title: match.replace(/TODO[:\s]+/i, '').trim(),
            source_file: file.path,
            project_id: file.project_id,
            confidence: 0.7,
          });
        }
      }
      return ok(res, { proposed: proposed.slice(0, 10) });
    }
  }

  // ── CREATE FROM PROPOSED ─────────────────────────────────────
  if (resource === 'create-from-proposed') {
    if (req.method === 'POST') {
      const { title, project_id, source_file } = req.body || {};
      if (!title) return err(res, 'title required');
      const newId = crypto.randomUUID();
      await db.execute(
        `INSERT INTO tasks (id, user_id, project_id, title, description, assigned_by, assignment_reason) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          newId,
          userId,
          project_id || null,
          title,
          `Extracted from ${source_file || 'DEVLOG'}`,
          'ai',
          'Auto-extracted from DEVLOG',
        ]
      );
      return ok(res, { success: true, id: newId }, 201);
    }
  }

  // ── SYNC FROM TASKS.MD FILE TO REL/TASKS ─────────────────────
  if (resource === 'tasks-sync-file' && req.method === 'POST') {
    try {
      const result = await syncMdToTasks(db, TASKS_PROJECT_ID, userId);
      return ok(res, {
        success: true,
        synced: result.synced,
        completed: result.completed,
        message: result.message,
      });
    } catch (e) {
      console.error('tasks-sync-file error:', e);
      return err(res, 'Sync failed: ' + e.message, 500);
    }
  }

  return null; // Not handled
}
