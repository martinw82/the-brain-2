// Handler for task-related resources: tasks, auto-tasks, create-from-proposed
// Extracted from api/data.js

import crypto from 'crypto';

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
      const relUri = `task:${newId}`;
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

      // AUTO-LINK TO WORKFLOW based on project domain
      let autoLinkedWorkflow = null;
      if (!workflow_instance_id && pid) {
        const [wfRows] = await db.execute(
          `SELECT id FROM workflow_templates WHERE is_system = 1 AND (project_id = ? OR project_id IS NULL OR project_id = '') ORDER BY created_at DESC LIMIT 1`,
          [pid]
        );
        if (wfRows.length > 0) {
          autoLinkedWorkflow = wfRows[0].id;
        }
      }

      // SYNC TO TASKS.md FILE
      try {
        const [fileRows] = await db.execute(
          `SELECT content FROM project_files WHERE project_id = 'the-brain-2026' AND path = 'TASKS.md' AND deleted_at IS NULL`
        );
        let tasksMd =
          fileRows[0]?.content ||
          `# TASKS - The Brain 2026

> Auto-generated from REL - Do not edit manually

## Active Tasks

`;
        const taskLine = `- [ ] **${title}** (${pid || 'general'})
  - URI: ${relUri}
  - Priority: ${priority || 'medium'}
  - Workflow: ${autoLinkedWorkflow || 'none'}
  - Assignee: ${assignee_type || 'human'}:${assignee_id || 'user'}
${due_date ? `  - Due: ${due_date}\n` : '\n'}`;
        // Insert after "## Active Tasks" line
        const activeSection = tasksMd.indexOf('## Active Tasks');
        if (activeSection > -1) {
          const insertAfter = tasksMd.indexOf('\n', activeSection + 16);
          if (insertAfter > -1) {
            tasksMd =
              tasksMd.slice(0, insertAfter + 1) +
              taskLine +
              tasksMd.slice(insertAfter + 1);
          }
        }
        await db.execute(
          `INSERT INTO project_files (project_id, user_id, path, content) VALUES ('the-brain-2026', ?, 'TASKS.md', ?)
           ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = CURRENT_TIMESTAMP`,
          [userId, tasksMd]
        );
      } catch (fileErr) {
        console.error('TASKS.md sync error:', fileErr.message);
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
        await db.execute(
          'UPDATE tasks SET status = ?, started_at = NOW() WHERE id = ? AND user_id = ?',
          ['in_progress', resourceId, userId]
        );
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
            `UPDATE project_files SET content = REPLACE(content, ?,?), updated_at = NOW()
             WHERE project_id = ? AND deleted_at IS NULL AND (path LIKE '%DEVLOG%' OR path LIKE '%TASKS%')`,
            [
              `TODO: ${task.title}`,
              `✅ DONE ${today}: ${task.title}`,
              task.project_id,
            ]
          );
        }

        // SYNC TO TASKS.md: Move task from Active to Completed
        try {
          const [fileRows] = await db.execute(
            `SELECT content FROM project_files WHERE project_id = 'the-brain-2026' AND path = 'TASKS.md' AND deleted_at IS NULL`
          );
          if (fileRows[0]?.content) {
            let tasksMd = fileRows[0].content;
            const activeTaskPattern = new RegExp(
              `- \\[ \\] \\*\\*${task.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\*\\*.*?(?=\n- \\[|$)`,
              's'
            );
            const completedTaskLine = `- [x] **${task.title}** (${task.project_id || 'general'})`;
            tasksMd = tasksMd.replace(activeTaskPattern, completedTaskLine);
            // Move to completed section if not already there
            if (!tasksMd.includes(completedTaskLine)) {
              tasksMd = tasksMd.replace(
                '## Completed Tasks\n',
                `## Completed Tasks\n\n${completedTaskLine}\n`
              );
            }
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content) VALUES ('the-brain-2026', ?, 'TASKS.md', ?)
               ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = CURRENT_TIMESTAMP`,
              [userId, tasksMd]
            );
          }
        } catch (fileErr) {
          console.error('TASKS.md completion sync error:', fileErr.message);
        }

        return ok(res, { success: true });
      }
      if (action === 'block') {
        const { reason } = req.body || {};
        await db.execute(
          'UPDATE tasks SET status = ?, assignment_reason = ? WHERE id = ? AND user_id = ?',
          ['blocked', reason || '', resourceId, userId]
        );
        return ok(res, { success: true });
      }
      if (action === 'assign') {
        const { assignee_type: at, assignee_id: aid, reason } = req.body || {};
        await db.execute(
          'UPDATE tasks SET assignee_type = ?, assignee_id = ?, assignment_reason = ? WHERE id = ? AND user_id = ?',
          [at, aid, reason || '', resourceId, userId]
        );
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
      ];
      const fields = [],
        values = [];
      for (const key of allowed) {
        if (updates[key] !== undefined) {
          fields.push(`${key} = ?`);
          values.push(updates[key]);
        }
      }
      if (fields.length) {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );
      }
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);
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

  // ── SYNC FROM TASKS.MD FILE TO REL ─────────────────────
  if (resource === 'tasks-sync-file' && req.method === 'POST') {
    try {
      const [fileRows] = await db.execute(
        `SELECT content FROM project_files WHERE project_id = 'the-brain-2026' AND path = 'TASKS.md' AND deleted_at IS NULL`
      );
      const content = fileRows[0]?.content || '';
      if (!content) {
        return ok(res, {
          success: true,
          message: 'No TASKS.md found',
          synced: 0,
        });
      }

      // Parse Active Tasks section
      let syncedCount = 0;
      const activeRegex = /- \[ \] \*\*([^*]+)\*\* \(([^)]+)\)/g;
      let match;

      // Extract active tasks
      const activeMatch = content.match(
        /## Active Tasks\n([\s\S]*?)(?:## |---)/
      );
      const activeSection = activeMatch ? activeMatch[1] : '';

      while ((match = activeRegex.exec(activeSection))) {
        const title = match[1].trim();
        const domain = match[2].trim();

        // Check if already exists
        const [existing] = await db.execute(
          `SELECT uri FROM rel_entities WHERE type = 'Task' AND l1_summary = ?`,
          [title]
        );
        if (existing.length === 0) {
          const uri = `task:${crypto.randomUUID().slice(0, 8)}`;
          await db.execute(
            `INSERT INTO rel_entities (uri, type, status, status_detail, domain, l1_summary, metadata)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              uri,
              'Task',
              'pending',
              'from_file',
              domain,
              title,
              JSON.stringify({
                source: 'file',
                synced_at: new Date().toISOString(),
              }),
            ]
          );
          syncedCount++;
        }
      }

      // Mark completed tasks in REL
      const completedMatch = content.match(/## Completed Tasks\n([\s\S]*)$/);
      if (completedMatch) {
        const doneRegex = /- \[x\] \*\*([^*]+)\*\* \(([^)]+)\)/g;
        while ((match = doneRegex.exec(completedMatch[1]))) {
          const title = match[1].trim();
          await db.execute(
            `UPDATE rel_entities SET status = 'complete', status_detail = 'completed_via_file', updated_at = NOW()
             WHERE type = 'Task' AND l1_summary = ? AND status != 'complete'`,
            [title]
          );
        }
      }

      return ok(res, {
        success: true,
        synced: syncedCount,
        message: `Synced ${syncedCount} tasks from TASKS.md`,
      });
    } catch (e) {
      return err(res, 'Sync failed: ' + e.message);
    }
  }

  return null; // Not handled
}
