// api/projects.js — Vercel serverless function
// Handles all project CRUD + files + folders

import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';
import { ensureFileEntity } from './_lib/relTracking.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET)
  throw new Error('FATAL: JWT_SECRET environment variable is not set');

function getDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl:
      process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: true },
  });
}

// CORS headers are set per-request via getCorsHeaders(req)

function ok(res, data, status = 200) {
  return res.status(status).json(data);
}
function err(res, msg, status = 400) {
  return res.status(status).json({ error: msg });
}
function getAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), JWT_SECRET);
  } catch {
    return null;
  }
}
function safeJson(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

// ── PAGINATION HELPER (Phase 8.3) ────────────────────────────
function addPagination(query, params, req) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  return {
    query: `${query} LIMIT ${limit} OFFSET ${offset}`,
    params: params,
    pagination: { page, limit, offset },
  };
}

function formatPaginatedResponse(items, count, pagination) {
  return {
    data: items,
    pagination: {
      ...pagination,
      total: count,
      total_pages: Math.ceil(count / pagination.limit),
    },
  };
}

// ── RATE LIMITING (Phase 8.4) ────────────────────────────────
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000;
const RATE_LIMIT_MAX = 100; // Increased from 30 to handle page load spikes

function checkRateLimit(userId) {
  const now = Date.now();
  const key = userId || 'anonymous';
  const record = rateLimitMap.get(key) || { count: 0, windowStart: now };
  if (now - record.windowStart > RATE_LIMIT_WINDOW) {
    record.count = 1;
    record.windowStart = now;
  } else {
    record.count++;
  }
  rateLimitMap.set(key, record);
  return record.count <= RATE_LIMIT_MAX;
}

// ── INPUT SANITIZATION (Phase 8.4) ──────────────────────────
function sanitizeInput(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)/gi,
      ''
    )
    .replace(/(--|#|\/\*|\*\/)/g, '')
    .trim();
}

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') sanitized[key] = sanitizeInput(value);
    else if (Array.isArray(value))
      sanitized[key] = value.map((v) =>
        typeof v === 'string' ? sanitizeInput(v) : v
      );
    else sanitized[key] = value;
  }
  return sanitized;
}

// ── Map MySQL snake_case row → frontend camelCase ────────────
function mapProject(p, customFolders) {
  return {
    id: p.id,
    areaId: p.life_area_id || null,
    name: p.name,
    emoji: p.emoji || '📁',
    phase: p.phase || 'BOOTSTRAP',
    status: p.status || 'active',
    priority: p.priority || 99,
    revenueReady: !!p.revenue_ready,
    incomeTarget: p.income_target || 0,
    momentum: p.momentum || 3,
    lastTouched: p.last_touched || null,
    desc: p.description || '',
    nextAction: p.next_action || '',
    blockers: safeJson(p.blockers, []),
    tags: safeJson(p.tags, []),
    skills: safeJson(p.skills, ['dev', 'strategy']),
    integrations: safeJson(p.integrations, {}),
    activeFile: p.active_file || 'PROJECT_OVERVIEW.md',
    health: p.health || 100,
    created: p.created_at,
    customFolders: customFolders || [],
    // files intentionally omitted from list — loaded on demand via get
  };
}

export default async function handler(req, res) {
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(204).end();

  const auth = getAuth(req);
  if (!auth) return err(res, 'Unauthorised', 401);

  // Rate limiting (Phase 8.4)
  if (!checkRateLimit(auth.userId)) {
    return err(res, 'Rate limit exceeded. Please try again later.', 429);
  }

  // Sanitize request body inputs (Phase 8.4)
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }

  const { action, id: projectId } = req.query;
  let db;

  try {
    db = await getDb();

    // ── GET list (no files — lightweight) ────────────────────
    if (req.method === 'GET' && action === 'list') {
      let projects;
      try {
        [projects] = await db.execute(
          `SELECT p.*,
            (SELECT JSON_ARRAYAGG(JSON_OBJECT(
              'folder_id', cf.folder_id, 'label', cf.label,
              'icon', cf.icon, 'description', cf.description
            )) FROM project_custom_folders cf WHERE cf.project_id = p.id) as custom_folders
           FROM projects p WHERE p.user_id = ? ORDER BY p.priority ASC`,
          [auth.userId]
        );
      } catch (e) {
        // Fallback if life_area_id column is missing
        if (
          e.message.includes("Unknown column 'p.life_area_id'") ||
          e.message.includes("Unknown column 'life_area_id'")
        ) {
          [projects] = await db.execute(
            `SELECT p.id, p.user_id, p.name, p.emoji, p.phase, p.status, p.priority, p.revenue_ready, p.income_target, p.momentum, p.last_touched, p.description, p.next_action, p.blockers, p.tags, p.skills, p.integrations, p.active_file, p.health, p.created_at, p.updated_at,
              (SELECT JSON_ARRAYAGG(JSON_OBJECT(
                'folder_id', cf.folder_id, 'label', cf.label,
                'icon', cf.icon, 'description', cf.description
              )) FROM project_custom_folders cf WHERE cf.project_id = p.id) as custom_folders
             FROM projects p WHERE p.user_id = ? ORDER BY p.priority ASC`,
            [auth.userId]
          );
        } else {
          throw e;
        }
      }

      const parsed = projects.map((p) => {
        const rawFolders = safeJson(p.custom_folders, []);
        const folders = (Array.isArray(rawFolders) ? rawFolders : [])
          .filter((f) => f && f.folder_id)
          .map((f) => ({
            id: f.folder_id,
            label: f.label,
            icon: f.icon,
            desc: f.description,
          }));
        return mapProject(p, folders);
      });

      return ok(res, { projects: parsed });
    }

    // ── GET single with files ────────────────────────────────
    if (req.method === 'GET' && action === 'get' && projectId) {
      let projects;
      try {
        [projects] = await db.execute(
          'SELECT * FROM projects WHERE id = ? AND user_id = ?',
          [projectId, auth.userId]
        );
      } catch (e) {
        if (e.message.includes("Unknown column 'life_area_id'")) {
          [projects] = await db.execute(
            'SELECT id, user_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health, created_at, updated_at FROM projects WHERE id = ? AND user_id = ?',
            [projectId, auth.userId]
          );
        } else {
          throw e;
        }
      }
      if (!projects.length) return err(res, 'Not found', 404);
      const p = projects[0];

      // Use fallback for deleted_at to avoid breaking if migration hasn't run yet
      let files;
      try {
        [files] = await db.execute(
          'SELECT path, content FROM project_files WHERE project_id = ? AND user_id = ? AND deleted_at IS NULL',
          [projectId, auth.userId]
        );
      } catch (e) {
        if (e.message.includes("Unknown column 'deleted_at'")) {
          [files] = await db.execute(
            'SELECT path, content FROM project_files WHERE project_id = ? AND user_id = ?',
            [projectId, auth.userId]
          );
        } else {
          throw e;
        }
      }
      const filesMap = {};
      files.forEach((f) => {
        filesMap[f.path] = f.content || '';
      });

      const [folders] = await db.execute(
        'SELECT folder_id as id, label, icon, description as `desc` FROM project_custom_folders WHERE project_id = ? ORDER BY sort_order',
        [projectId]
      );

      const mapped = mapProject(p, folders);
      mapped.files = filesMap;

      return ok(res, { project: mapped });
    }

    // ── POST create ──────────────────────────────────────────
    if (req.method === 'POST' && action === 'create') {
      const data = req.body || {};
      const {
        id,
        areaId,
        name,
        emoji,
        phase,
        status,
        priority,
        revenueReady,
        incomeTarget,
        momentum,
        lastTouched,
        desc,
        nextAction,
        blockers,
        tags,
        skills,
        integrations,
        files,
        customFolders,
        health,
        activeFile,
        project_template_id,
        framework_template_id,
        framework,
        parent_id,
      } = data;
      if (!id || !name) return err(res, 'id and name required');

      const [existing] = await db.execute(
        'SELECT id FROM projects WHERE id = ? AND user_id = ?',
        [id, auth.userId]
      );
      if (existing.length) return err(res, 'Project ID exists', 409);

      // Support for life_area_id if column exists
      const fields = [
        'id',
        'user_id',
        'life_area_id',
        'name',
        'emoji',
        'phase',
        'status',
        'priority',
        'revenue_ready',
        'income_target',
        'momentum',
        'last_touched',
        'description',
        'next_action',
        'blockers',
        'tags',
        'skills',
        'integrations',
        'active_file',
        'health',
        'project_template_id',
        'framework_template_id',
        'framework',
        'parent_id',
      ];
      const values = [
        id,
        auth.userId,
        areaId || null,
        name,
        emoji || '📁',
        phase || 'BOOTSTRAP',
        status || 'active',
        priority || 99,
        revenueReady ? 1 : 0,
        incomeTarget || 0,
        momentum || 3,
        lastTouched || null,
        desc || '',
        nextAction || '',
        JSON.stringify(blockers || []),
        JSON.stringify(tags || []),
        JSON.stringify(skills || []),
        JSON.stringify(integrations || {}),
        activeFile || 'PROJECT_OVERVIEW.md',
        health || 100,
        data.project_template_id || null,
        data.framework_template_id || null,
        data.framework || null,
        parent_id || null,
      ];

      // ── Begin transaction for atomic project creation ─────────────────────────
      await db.query('BEGIN');
      try {
        // Insert project row (with schema fallback for old DBs)
        try {
          await db.execute(
            `INSERT INTO projects (id, user_id, life_area_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health, project_template_id, framework_template_id, framework)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            values
          );
        } catch (e) {
          if (
            e.message.includes("Unknown column 'life_area_id'") ||
            e.message.includes("Unknown column 'project_template_id'") ||
            e.message.includes("Unknown column 'framework'") ||
            e.message.includes("Unknown column 'framework_template_id'")
          ) {
            // Fallback — omit the 4 new columns
            await db.execute(
              `INSERT INTO projects (id, user_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              values.slice(0, 19)
            );
          } else if (e.message.includes("Unknown column 'last_touched'")) {
            // Older schema — also omit last_touched
            const v = values.slice(0, 19);
            await db.execute(
              `INSERT INTO projects (id, user_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, description, next_action, blockers, tags, skills, integrations, active_file, health)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [...v.slice(0, 10), ...v.slice(11)]
            );
          } else {
            throw e;
          }
        }

        // Ensure project REL entity exists (file entity links depend on it)
        const projectRelUri = `brain://project/${id}`;
        await db.execute(
          `INSERT IGNORE INTO rel_entities (uri, name, type, status, scope) VALUES (?, ?, 'Project', 'active', 'project')`,
          [projectRelUri, name]
        );

        // Insert files if provided
        if (files) {
          for (const [path, content] of Object.entries(files)) {
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content, deleted_at) VALUES (?, ?, ?, ?, NULL) ON DUPLICATE KEY UPDATE content = VALUES(content), deleted_at = NULL, updated_at = CURRENT_TIMESTAMP`,
              [id, auth.userId, path, content || '']
            );
            // Create REL entity for the file
            const filePath = path.replace(/^\//, '');
            await ensureFileEntity(db, {
              projectId: id,
              filePath: filePath,
              type: 'file',
              metadata: { created_via: 'project_creation' },
            });
          }
        }

        // Insert custom folders if provided
        if (customFolders?.length) {
          for (let i = 0; i < customFolders.length; i++) {
            const f = customFolders[i];
            await db.execute(
              `INSERT INTO project_custom_folders (project_id, user_id, folder_id, label, icon, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE label=VALUES(label)`,
              [id, auth.userId, f.id, f.label, f.icon || '📁', f.desc || '', i]
            );
          }
        }

        // Write REL entity with correct status='active' and domain set
        const relUri = `brain://project/${id}`;
        const relMetadata = JSON.stringify({
          phase,
          framework: data.framework || null,
          owner: auth.userId,
          from_ui: true,
          project_template: data.project_template_id || null,
          framework_template: data.framework_template_id || null,
        });
        await db.execute(
          `INSERT INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata)
             VALUES (?, ?, 'Project', 'active', ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE l1_summary = VALUES(l1_summary), status = 'active', domain = VALUES(domain), metadata = VALUES(metadata)`,
          [
            relUri,
            name,
            id, // domain = project id
            desc || '',
            desc?.substring(0, 180) || '',
            relMetadata,
          ]
        );

        // Link project owner (ensure identity entity exists first)
        const identityUri = `identity:${auth.userId}`;
        try {
          await db.execute(
            'INSERT IGNORE INTO rel_entities (uri, type, status, scope) VALUES (?, ? , ?, ?)',
            [identityUri, 'Identity', 'active', 'user']
          );
          await db.execute(
            `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type)
               VALUES (?, ?, 'owns')
               ON DUPLICATE KEY UPDATE relation_type = 'owns'`,
            [identityUri, relUri]
          );
        } catch (linkErr) {
          // Non-fatal: ownership link is ancillary
          console.warn(
            '[PROJECTS] Failed to link project owner:',
            linkErr.message
          );
        }

        // Tag REL entity with framework + project_type tags
        const allRelTags = new Set();
        if (data.framework) allRelTags.add(data.framework.toLowerCase());
        if (tags && Array.isArray(tags))
          tags.forEach((t) => allRelTags.add(t.toLowerCase()));
        for (const tag of allRelTags) {
          await db.execute(
            `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE)
               ON DUPLICATE KEY UPDATE inherited = FALSE`,
            [relUri, tag]
          );
        }

        // Commit transaction
        await db.query('COMMIT');
      } catch (e) {
        // Rollback on any error
        await db.query('ROLLBACK');
        throw e;
      }

      return ok(res, { success: true, id }, 201);
    }

    // ── PUT update ───────────────────────────────────────────
    if (req.method === 'PUT' && action === 'update' && projectId) {
      const data = req.body || {};
      const fields = [];
      const values = [];
      const map = {
        areaId: 'life_area_id',
        name: 'name',
        emoji: 'emoji',
        phase: 'phase',
        status: 'status',
        priority: 'priority',
        momentum: 'momentum',
        lastTouched: 'last_touched',
        desc: 'description',
        nextAction: 'next_action',
        health: 'health',
        incomeTarget: 'income_target',
        activeFile: 'active_file',
        parent_id: 'parent_id',
      };
      for (const [k, col] of Object.entries(map)) {
        if (data[k] !== undefined) {
          fields.push(`${col} = ?`);
          values.push(data[k]);
        }
      }
      for (const [k, col] of Object.entries({
        blockers: 'blockers',
        tags: 'tags',
        skills: 'skills',
        integrations: 'integrations',
      })) {
        if (data[k] !== undefined) {
          fields.push(`${col} = ?`);
          values.push(JSON.stringify(data[k]));
        }
      }
      if (data.revenueReady !== undefined) {
        fields.push('revenue_ready = ?');
        values.push(data.revenueReady ? 1 : 0);
      }

      // Begin transaction for atomic update + REL sync
      await db.query('BEGIN');
      try {
        if (fields.length) {
          values.push(projectId, auth.userId);
          await db.execute(
            `UPDATE projects SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
            values
          );
        }

        // ── Sync rel_entities ───────────────────────────────
        const relUri = `brain://project/${projectId}`;
        const relFields = [];
        const relValues = [];

        if (data.name !== undefined) {
          relFields.push('name = ?');
          relValues.push(data.name);
        }
        if (data.status !== undefined) {
          relFields.push('status = ?');
          relValues.push(data.status);
        }
        if (data.desc !== undefined) {
          relFields.push('l0_raw = ?');
          relValues.push(data.desc || '');
          relFields.push('l1_summary = ?');
          relValues.push((data.desc || '').substring(0, 180));
        }
        if (relFields.length) {
          relValues.push(relUri);
          await db.execute(
            `UPDATE rel_entities SET ${relFields.join(', ')} WHERE uri = ?`,
            relValues
          );
        }

        // Update metadata.phase if changed
        if (data.phase !== undefined) {
          await db.execute(
            `UPDATE rel_entities SET metadata = JSON_SET(metadata, '$.phase', ?) WHERE uri = ?`,
            [data.phase, relUri]
          );
        }

        // Sync tags if provided
        if (data.tags !== undefined) {
          await db.execute(`DELETE FROM rel_entity_tags WHERE uri = ?`, [
            relUri,
          ]);
          const tagsArray = Array.isArray(data.tags) ? data.tags : [];
          for (const tag of tagsArray) {
            await db.execute(
              `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE)
               ON DUPLICATE KEY UPDATE inherited = FALSE`,
              [relUri, tag.toLowerCase()]
            );
          }
        }

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }

      return ok(res, { success: true });
    }

    // ── DELETE project ───────────────────────────────────────
    if (req.method === 'DELETE' && action === 'delete' && projectId) {
      await db.query('BEGIN');
      try {
        // Cascade delete core dependent data
        await db.execute('DELETE FROM file_metadata WHERE project_id = ?', [
          projectId,
        ]);
        await db.execute('DELETE FROM file_summaries WHERE project_id = ?', [
          projectId,
        ]);
        await db.execute(
          'DELETE FROM project_files WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM project_custom_folders WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM tasks WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM staging WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM sync_state WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM comments WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );
        await db.execute(
          'DELETE FROM project_integrations WHERE project_id = ? AND user_id = ?',
          [projectId, userId]
        );

        // Delete project row
        await db.execute('DELETE FROM projects WHERE id = ? AND user_id = ?', [
          projectId,
          userId,
        ]);

        // Clean up REL graph: delete links, tags, entities for this project
        const projPrefix = `brain://project/${projectId}%`;
        // Delete links referencing project or any file under it
        await db.execute(
          'DELETE FROM rel_entity_links WHERE source_uri LIKE ? OR target_uri LIKE ?',
          [projPrefix, projPrefix]
        );
        // Delete tags for those entities
        await db.execute('DELETE FROM rel_entity_tags WHERE uri LIKE ?', [
          projPrefix,
        ]);
        // Delete file REL entities (brain://project/{id}/...), and the project entity itself
        await db.execute('DELETE FROM rel_entities WHERE uri LIKE ?', [
          projPrefix,
        ]);
        // Delete task REL entities linked to this project (domain = projectId)
        await db.execute(
          'DELETE FROM rel_entity_links WHERE source_uri IN (SELECT uri FROM rel_entities WHERE type = ? AND domain = ?) OR target_uri IN (SELECT uri FROM rel_entities WHERE type = ? AND domain = ?)',
          ['Task', projectId, 'Task', projectId]
        );
        await db.execute(
          'DELETE FROM rel_entity_tags WHERE uri IN (SELECT uri FROM rel_entities WHERE type = ? AND domain = ?)',
          ['Task', projectId]
        );
        await db.execute(
          'DELETE FROM rel_entities WHERE type = ? AND domain = ?',
          ['Task', projectId]
        );

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }
      return ok(res, { success: true });
    }

    // ── PUT upsert file ──────────────────────────────────────
    if (req.method === 'PUT' && action === 'save-file' && projectId) {
      const { path, content } = req.body || {};
      if (!path) return err(res, 'path required');

      const filePath = path.replace(/^\//, '');

      await db.query('BEGIN');
      try {
        // Upsert project_files row (handle schema variation for deleted_at)
        try {
          await db.execute(
            `INSERT INTO project_files (project_id, user_id, path, content, deleted_at) VALUES (?, ?, ?, ?, NULL) ON DUPLICATE KEY UPDATE content = VALUES(content), deleted_at = NULL, updated_at = CURRENT_TIMESTAMP`,
            [projectId, auth.userId, path, content || '']
          );
        } catch (e) {
          if (e.message.includes("Unknown column 'deleted_at'")) {
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = CURRENT_TIMESTAMP`,
              [projectId, auth.userId, path, content || '']
            );
          } else {
            throw e;
          }
        }

        // Ensure REL entity for the file (atomic within same transaction)
        await ensureFileEntity(db, {
          projectId: projectId,
          filePath: filePath,
          type: 'file',
          metadata: { created_via: 'save_file' },
        });

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }
      return ok(res, { success: true });
    }

    // ── DELETE file (Soft Delete with fallback) ──────────────
    // TODO: Implement hard-delete cleanup for files older than 30 days
    if (req.method === 'DELETE' && action === 'delete-file' && projectId) {
      const { path } = req.body || {};
      if (!path) return err(res, 'path required');

      const filePath = path.replace(/^\//, '');
      const fileUri = `brain://project/${projectId}/${filePath}`;

      await db.query('BEGIN');
      try {
        // Delete from project_files (soft delete preferred, fallback to hard delete)
        try {
          await db.execute(
            'UPDATE project_files SET deleted_at = CURRENT_TIMESTAMP WHERE project_id = ? AND user_id = ? AND path = ?',
            [projectId, auth.userId, path]
          );
        } catch (e) {
          if (e.message.includes("Unknown column 'deleted_at'")) {
            await db.execute(
              'DELETE FROM project_files WHERE project_id = ? AND user_id = ? AND path = ?',
              [projectId, auth.userId, path]
            );
          } else {
            throw e;
          }
        }

        // Delete associated metadata and summaries
        await db.execute(
          'DELETE FROM file_metadata WHERE project_id = ? AND user_id = ? AND file_path = ?',
          [projectId, auth.userId, filePath]
        );
        await db.execute(
          'DELETE FROM file_summaries WHERE project_id = ? AND user_id = ? AND file_path = ?',
          [projectId, auth.userId, filePath]
        );

        // Clean up REL graph: delete links, tags, and entity
        await db.execute(
          'DELETE FROM rel_entity_links WHERE source_uri = ? OR target_uri = ?',
          [fileUri, fileUri]
        );
        await db.execute('DELETE FROM rel_entity_tags WHERE uri = ?', [
          fileUri,
        ]);
        await db.execute('DELETE FROM rel_entities WHERE uri = ?', [fileUri]);

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        throw e;
      }
      return ok(res, { success: true });
    }

    // ── POST add folder ──────────────────────────────────────
    if (req.method === 'POST' && action === 'add-folder' && projectId) {
      const { id: folderId, label, icon, desc } = req.body || {};
      if (!folderId || !label) return err(res, 'id and label required');
      await db.execute(
        `INSERT INTO project_custom_folders (project_id, user_id, folder_id, label, icon, description) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE label=VALUES(label), icon=VALUES(icon)`,
        [projectId, auth.userId, folderId, label, icon || '📁', desc || '']
      );
      return ok(res, { success: true });
    }

    // ── PUT active file ──────────────────────────────────────
    if (req.method === 'PUT' && action === 'active-file' && projectId) {
      const { path } = req.body || {};
      await db.execute(
        'UPDATE projects SET active_file = ? WHERE id = ? AND user_id = ?',
        [path, projectId, auth.userId]
      );
      return ok(res, { success: true });
    }

    // ── POST import ──────────────────────────────────────────
    if (req.method === 'POST' && action === 'import') {
      const {
        method,
        projectId,
        name,
        data,
        lifeAreaId,
        templateId,
        overwrite,
      } = req.body || {};
      if (!method || !projectId || !name)
        return err(res, 'method, projectId, and name required');

      // Validate projectId format
      if (!/^[a-z0-9-]+$/.test(projectId)) {
        return err(
          res,
          'Invalid projectId: must contain only lowercase letters, numbers, and hyphens'
        );
      }

      let parsedData;
      try {
        if (method === 'buidl') {
          // Parse BUIDL format
          const manifestMatch = data.match(
            /MANIFEST_START\n([\s\S]*?)\nMANIFEST_END/
          );
          const filesMatch = data.match(/FILES_START\n([\s\S]*?)\nFILES_END/);
          if (!manifestMatch || !filesMatch)
            throw new Error('Invalid BUIDL format');
          const manifest = JSON.parse(manifestMatch[1]);
          const files = [];
          const fileBlocks = filesMatch[1]
            .split('\n---FILE---\n')
            .filter(Boolean);
          for (const block of fileBlocks) {
            const lines = block.split('\n');
            if (!lines[0].startsWith('PATH: ')) continue;
            const path = lines[0].substring(6);
            const content = lines.slice(1).join('\n');
            files.push({ path, content });
          }
          parsedData = {
            projectId,
            name,
            files,
            description: manifest.description || '',
          };
        } else if (method === 'json') {
          // Parse JSON import
          if (!data || typeof data !== 'object')
            throw new Error('Invalid JSON data');
          if (!data.projectId || !data.name || !Array.isArray(data.files))
            throw new Error('Missing projectId, name, or files');
          for (let i = 0; i < data.files.length; i++) {
            if (
              !data.files[i].path ||
              typeof data.files[i].content !== 'string'
            ) {
              throw new Error(`files[${i}]: missing path or content`);
            }
          }
          parsedData = {
            projectId: data.projectId,
            name: data.name,
            files: data.files,
            description: data.description || '',
          };
        } else if (method === 'folder') {
          // Folder method — data comes from client-side File System API, already parsed
          if (!data.files || !Array.isArray(data.files))
            throw new Error('Invalid folder data');
          parsedData = {
            projectId,
            name,
            files: data.files,
            description: data.description || '',
          };
        } else {
          throw new Error('Invalid method');
        }
      } catch (e) {
        return err(res, `Parse error: ${e.message}`);
      }

      // Check if project exists
      const [existing] = await db.execute(
        'SELECT id FROM projects WHERE id = ? AND user_id = ?',
        [projectId, auth.userId]
      );
      if (existing.length && !overwrite) {
        return res
          .status(409)
          .json({ error: 'Project exists', code: 'CONFLICT', projectId });
      }

      await db.query('BEGIN');
      try {
        if (overwrite && existing.length) {
          // Update existing project, keep files that exist, add new files
          await db.execute(
            'UPDATE projects SET name = ?, description = ? WHERE id = ? AND user_id = ?',
            [name, parsedData.description, projectId, auth.userId]
          );
        } else {
          // Create new project
          try {
            await db.execute(
              `INSERT INTO projects (id, user_id, life_area_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                projectId,
                auth.userId,
                lifeAreaId || null,
                name,
                '📁',
                'BOOTSTRAP',
                'active',
                99,
                0,
                0,
                3,
                null,
                parsedData.description || '',
                '',
                '[]',
                '[]',
                '[]',
                '{}',
                'PROJECT_OVERVIEW.md',
                100,
              ]
            );
          } catch (e) {
            if (e.message.includes("Unknown column 'life_area_id'")) {
              await db.execute(
                `INSERT INTO projects (id, user_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  projectId,
                  auth.userId,
                  name,
                  '📁',
                  'BOOTSTRAP',
                  'active',
                  99,
                  0,
                  0,
                  3,
                  null,
                  parsedData.description || '',
                  '',
                  '[]',
                  '[]',
                  '[]',
                  '{}',
                  'PROJECT_OVERVIEW.md',
                  100,
                ]
              );
            } else {
              throw e;
            }
          }
        }

        // Ensure REL entity for project (create if missing, update name/desc)
        const relUri = `brain://project/${projectId}`;
        const relMetadata = JSON.stringify({
          phase: 'BOOTSTRAP',
          framework: null,
          owner: auth.userId,
          from_ui: true,
          project_template: null,
          framework_template: null,
        });
        // Insert if not exists
        await db.execute(
          `INSERT INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata)
            SELECT ?, ?, 'Project', 'active', ?, ?, ?, ?
            WHERE NOT EXISTS (SELECT 1 FROM rel_entities WHERE uri = ?)`,
          [
            relUri,
            name,
            projectId,
            parsedData.description || '',
            parsedData.description
              ? parsedData.description.substring(0, 180)
              : '',
            relMetadata,
            relUri,
          ]
        );
        // Update name/desc (preserve metadata)
        await db.execute(
          `UPDATE rel_entities SET name = ?, l0_raw = ?, l1_summary = ? WHERE uri = ?`,
          [
            name,
            parsedData.description || '',
            parsedData.description
              ? parsedData.description.substring(0, 180)
              : '',
            relUri,
          ]
        );
        // Ensure owner link
        await db.execute(
          `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'owns') ON DUPLICATE KEY UPDATE relation_type='owns'`,
          [`identity:${auth.userId}`, relUri]
        );

        // Insert files
        let fileCount = 0;
        for (const file of parsedData.files) {
          await db.execute(
            `INSERT INTO project_files (project_id, user_id, path, content, deleted_at) VALUES (?, ?, ?, ?, NULL) ON DUPLICATE KEY UPDATE content = VALUES(content), deleted_at = NULL, updated_at = CURRENT_TIMESTAMP`,
            [projectId, auth.userId, file.path, file.content || '']
          );
          // Create REL entity for the imported file
          const filePath = file.path.replace(/^\//, '');
          await ensureFileEntity(db, {
            projectId: projectId,
            filePath: filePath,
            type: 'file',
            metadata: { created_via: 'import' },
          });
          fileCount++;
        }

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        console.error('Import error:', e);
        return err(res, `Import failed: ${e.message}`);
      }

      return ok(
        res,
        {
          success: true,
          project: { id: projectId, name },
          filesCreated: fileCount,
          warnings: [],
        },
        201
      );
    }

    return err(res, 'Not found', 404);
  } catch (e) {
    console.error('[PROJECTS]', e.message);
    return err(res, `Server error: ${e.message}`, 500);
  } finally {
    if (db) await db.end();
  }
}
