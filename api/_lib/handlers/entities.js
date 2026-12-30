// Handler for entity resources: areas, goals, templates, contributions, tags, links, search, rel-entity-tags
// Extracted from api/data.js

import crypto from 'crypto';

export default async function handleEntities(
  req,
  res,
  { db, userId, ok, err, safeJson, addPagination, formatPaginatedResponse }
) {
  const { resource, id: resourceId, q, project_id, goal_id } = req.query;

  // ── AREAS ─────────────────────────────────────────────────
  if (resource === 'areas') {
    if (req.method === 'GET') {
      try {
        const [rows] = await db.execute(
          'SELECT * FROM life_areas WHERE user_id = ? ORDER BY sort_order ASC',
          [userId]
        );

        return ok(res, { areas: rows });
      } catch (e) {
        if (
          e.message.includes('Table') &&
          e.message.includes("doesn't exist")
        ) {
          return ok(res, { areas: [] });
        }
        throw e;
      }
    }
    if (req.method === 'POST') {
      const {
        id,
        name,
        color,
        icon,
        description,
        target_hours_weekly,
        sort_order,
      } = req.body || {};
      if (!name) return err(res, 'name required');

      // Check for duplicate name for this user
      const [existing] = await db.execute(
        'SELECT id FROM life_areas WHERE user_id = ? AND name = ?',
        [userId, name]
      );
      if (existing.length > 0) {
        return ok(res, { success: true, id: existing[0].id, duplicate: true });
      }

      const newId = id || crypto.randomUUID();
      await db.execute(
        'INSERT INTO life_areas (id, user_id, name, color, icon, description, target_hours_weekly, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          newId,
          userId,
          name,
          color || '#3b82f6',
          icon || '🌐',
          description || '',
          target_hours_weekly || null,
          sort_order || 0,
        ]
      );

      // Also create REL entity for the area
      const areaUri = `brain://area/${newId}`;
      await db.execute(
        `INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata)
         VALUES (?, ?, 'Area', 'complete', ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), l1_summary = VALUES(l1_summary)`,
        [
          areaUri,
          name,
          description || '',
          description?.substring(0, 180) || '',
          JSON.stringify({ source_table: 'life_areas' }),
        ]
      );

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const data = req.body || {};
      const fields = [],
        values = [];
      const map = {
        name: 'name',
        color: 'color',
        icon: 'icon',
        description: 'description',
        target_hours_weekly: 'target_hours_weekly',
        health_score: 'health_score',
        sort_order: 'sort_order',
      };
      for (const [k, col] of Object.entries(map)) {
        if (data[k] !== undefined) {
          fields.push(`${col} = ?`);
          values.push(data[k]);
        }
      }
      if (fields.length) {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE life_areas SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM life_areas WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);
      await db.execute(
        'UPDATE projects SET life_area_id = NULL WHERE life_area_id = ? AND user_id = ?',
        [resourceId, userId]
      );

      return ok(res, { success: true });
    }
  }

  // ── GOALS ─────────────────────────────────────────────────
  if (resource === 'goals') {
    if (req.method === 'GET') {
      try {
        const [rows] = await db.execute(
          'SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC',
          [userId]
        );

        return ok(res, { goals: rows });
      } catch (e) {
        if (
          e.message.includes('Table') &&
          e.message.includes("doesn't exist")
        ) {
          return ok(res, { goals: [] });
        }
        throw e;
      }
    }
    if (req.method === 'POST') {
      const {
        id,
        title,
        target_amount,
        current_amount,
        currency,
        timeframe,
        category,
        description,
        parent_goal_id,
        status,
      } = req.body || {};
      if (!title || target_amount === undefined)
        return err(res, 'title and target_amount required');
      const newId = id || crypto.randomUUID();

      await db.query('BEGIN');
      try {
        await db.execute(
          `INSERT INTO goals (id, user_id, title, target_amount, current_amount, currency, timeframe, category, description, parent_goal_id, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            userId,
            title,
            target_amount,
            current_amount || 0,
            currency || 'GBP',
            timeframe || 'monthly',
            category || 'income',
            description || null,
            parent_goal_id || null,
            status || 'active',
          ]
        );

        // Also create REL entity for the goal
        const goalUri = `brain://goal/${newId}`;
        await db.execute(
          `INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata)
            VALUES (?, ?, 'Goal', 'complete', ?, ?, ?)
            ON DUPLICATE KEY UPDATE name = VALUES(name), l1_summary = VALUES(l1_summary)`,
          [
            goalUri,
            title,
            title,
            title?.substring(0, 180) || '',
            JSON.stringify({
              source_table: 'goals',
              description: description || null,
              parent_goal_id: parent_goal_id || null,
            }),
          ]
        );

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        return err(res, 'Goal creation failed: ' + e.message);
      }

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const data = req.body || {};
      const fields = [];
      const values = [];
      const map = {
        title: 'title',
        target_amount: 'target_amount',
        current_amount: 'current_amount',
        currency: 'currency',
        timeframe: 'timeframe',
        category: 'category',
        description: 'description',
        parent_goal_id: 'parent_goal_id',
        status: 'status',
      };
      for (const [k, col] of Object.entries(map)) {
        if (data[k] !== undefined) {
          fields.push(`${col} = ?`);
          values.push(data[k]);
        }
      }
      const needRelUpdate =
        data.title !== undefined || data.description !== undefined;

      if (fields.length === 0 && !needRelUpdate) {
        return err(res, 'No fields to update');
      }

      await db.query('BEGIN');
      try {
        // Update goals table if any fields
        if (fields.length) {
          values.push(resourceId, userId);
          await db.execute(
            `UPDATE goals SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
            values
          );
        }

        // Update REL entity if needed
        if (needRelUpdate) {
          const [goalRows] = await db.execute(
            'SELECT title, description, parent_goal_id FROM goals WHERE id = ?',
            [resourceId]
          );
          const goal = goalRows[0];
          if (goal) {
            const goalUri = `brain://goal/${resourceId}`;
            await db.execute(
              `UPDATE rel_entities SET name = ?, l1_summary = ?, metadata = ? WHERE uri = ?`,
              [
                goal.title,
                goal.title?.substring(0, 180) || '',
                JSON.stringify({
                  source_table: 'goals',
                  description: goal.description || null,
                  parent_goal_id: goal.parent_goal_id || null,
                }),
                goalUri,
              ]
            );
          }
        }

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        return err(res, 'Goal update failed: ' + e.message);
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      const goalUri = `brain://goal/${resourceId}`;

      // Recursively collect all descendant goal IDs (including the root)
      let allGoalIds = [resourceId];
      let queue = [resourceId];
      while (queue.length > 0) {
        const placeholders = queue.map(() => '?').join(',');
        const [childRows] = await db.execute(
          `SELECT id FROM goals WHERE parent_goal_id IN (${placeholders}) AND user_id = ?`,
          [...queue, userId]
        );
        const childIds = childRows.map((r) => r.id);
        allGoalIds = allGoalIds.concat(childIds);
        queue = childIds; // Recurse into next generation
      }

      // Build brain://goal URIs for all affected goals
      const allUris = allGoalIds.map((id) => `brain://goal/${id}`);

      await db.query('BEGIN');
      try {
        // Delete REL links where goal is source or target (covers entire subtree)
        if (allUris.length > 0) {
          const linkPlaceholders = allUris.map(() => '?').join(',');
          await db.execute(
            `DELETE FROM rel_entity_links WHERE source_uri IN (${linkPlaceholders}) OR target_uri IN (${linkPlaceholders})`,
            [...allUris, ...allUris]
          );
          // Delete REL tags for all affected goals
          await db.execute(
            `DELETE FROM rel_entity_tags WHERE entity_uri IN (${linkPlaceholders})`,
            [allUris]
          );
          // Delete REL entities for all affected goals
          await db.execute(
            `DELETE FROM rel_entities WHERE uri IN (${linkPlaceholders})`,
            [allUris]
          );
        }

        // Finally delete the goal(s) — DB ON DELETE CASCADE will remove child goal rows
        await db.execute('DELETE FROM goals WHERE id = ? AND user_id = ?', [
          resourceId,
          userId,
        ]);

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        return err(res, 'Goal delete failed: ' + e.message);
      }

      return ok(res, { success: true });
    }
  }

  // ── TEMPLATES ───────────────────────────────────────────────
  if (resource === 'templates') {
    if (req.method === 'GET') {
      try {
        const [rows] = await db.execute(
          'SELECT * FROM templates WHERE user_id IS NULL OR user_id = ? ORDER BY is_system DESC, name ASC',
          [userId]
        );

        return ok(res, {
          templates: rows.map((r) => ({
            ...r,
            config: safeJson(r.config, {}),
          })),
        });
      } catch (e) {
        if (
          e.message.includes('Table') &&
          e.message.includes("doesn't exist")
        ) {
          return ok(res, { templates: [] });
        }
        throw e;
      }
    }
    if (req.method === 'POST') {
      const { id, name, description, icon, category, config, is_system } =
        req.body || {};
      if (!name || !config) return err(res, 'name and config required');

      // Check if template with same name already exists
      const [existing] = await db.execute(
        'SELECT id FROM templates WHERE name = ? AND (user_id = ? OR user_id IS NULL) ORDER BY created_at DESC LIMIT 1',
        [name, userId]
      );

      if (existing.length > 0) {
        // Update existing instead of creating duplicate
        await db.execute(
          'UPDATE templates SET description = ?, icon = ?, category = ?, config = ?, updated_at = NOW() WHERE id = ?',
          [
            description || '',
            icon || '📄',
            category || 'custom',
            JSON.stringify(config),
            existing[0].id,
          ]
        );

        return ok(res, { success: true, id: existing[0].id, updated: true });
      }

      const newId = id || crypto.randomUUID();
      await db.execute(
        'INSERT INTO templates (id, user_id, name, description, icon, category, config, is_system) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          newId,
          userId,
          name,
          description || '',
          icon || '📄',
          category || 'custom',
          JSON.stringify(config),
          is_system ? 1 : 0,
        ]
      );

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const data = req.body || {};
      const fields = [],
        values = [];
      const map = {
        name: 'name',
        description: 'description',
        icon: 'icon',
        category: 'category',
        config: 'config',
        is_system: 'is_system',
      };
      for (const [k, col] of Object.entries(map)) {
        if (data[k] !== undefined) {
          fields.push(`${col} = ?`);
          values.push(k === 'config' ? JSON.stringify(data[k]) : data[k]);
        }
      }
      if (fields.length) {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE templates SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM templates WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);

      return ok(res, { success: true });
    }
  }

  // ── GOAL CONTRIBUTIONS ──────────────────────────────────────
  if (resource === 'contributions') {
    if (req.method === 'GET') {
      if (!goal_id) return err(res, 'goal_id required');
      try {
        const [rows] = await db.execute(
          'SELECT * FROM goal_contributions WHERE user_id = ? AND goal_id = ? ORDER BY date DESC',
          [userId, goal_id]
        );

        return ok(res, { contributions: rows });
      } catch (e) {
        if (
          e.message.includes('Table') &&
          e.message.includes("doesn't exist")
        ) {
          return ok(res, { contributions: [] });
        }
        throw e;
      }
    }
    if (req.method === 'POST') {
      const {
        goal_id: gid,
        project_id,
        source_label,
        amount,
        date,
        notes,
      } = req.body || {};
      if (!gid || amount === undefined)
        return err(res, 'goal_id and amount required');
      const id = crypto.randomUUID();

      await db.query('BEGIN');
      try {
        await db.execute(
          'INSERT INTO goal_contributions (id, goal_id, user_id, project_id, source_label, amount, date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            id,
            gid,
            userId,
            project_id || null,
            source_label || '',
            amount,
            date || new Date().toISOString().slice(0, 10),
            notes || '',
          ]
        );
        await db.execute(
          'UPDATE goals SET current_amount = current_amount + ? WHERE id = ? AND user_id = ?',
          [amount, gid, userId]
        );

        await db.query('COMMIT');
      } catch (e) {
        await db.query('ROLLBACK');
        return err(res, 'Goal contribution failed: ' + e.message);
      }

      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'DELETE' && resourceId) {
      const [rows] = await db.execute(
        'SELECT goal_id, amount FROM goal_contributions WHERE id = ? AND user_id = ?',
        [resourceId, userId]
      );
      if (rows.length) {
        const { goal_id: gid, amount } = rows[0];

        await db.query('BEGIN');
        try {
          await db.execute(
            'DELETE FROM goal_contributions WHERE id = ? AND user_id = ?',
            [resourceId, userId]
          );
          await db.execute(
            'UPDATE goals SET current_amount = current_amount - ? WHERE id = ? AND user_id = ?',
            [amount, gid, userId]
          );

          await db.query('COMMIT');
        } catch (e) {
          await db.query('ROLLBACK');
          return err(res, 'Goal contribution delete failed: ' + e.message);
        }
      }

      return ok(res, { success: true });
    }
  }

  // ── TAGS ──────────────────────────────────────────────────
  if (resource === 'tags') {
    try {
      if (req.method === 'GET') {
        const [rows] = await db.execute(
          'SELECT * FROM tags WHERE user_id = ? ORDER BY name ASC',
          [userId]
        );

        return ok(res, { tags: rows });
      }
      if (req.method === 'POST') {
        const { name, color, category } = req.body || {};
        if (!name?.trim()) return err(res, 'name required');
        const [existing] = await db.execute(
          'SELECT * FROM tags WHERE user_id = ? AND name = ?',
          [userId, name.trim()]
        );
        if (existing.length)
          return ok(
            res,
            { success: true, id: existing[0].id, tag: existing[0] },
            200
          );
        const id = crypto.randomUUID();
        await db.execute(
          'INSERT INTO tags (id, user_id, name, color, category) VALUES (?, ?, ?, ?, ?)',
          [id, userId, name.trim(), color || '#3b82f6', category || 'custom']
        );
        return ok(
          res,
          {
            success: true,
            id,
            tag: {
              id,
              user_id: userId,
              name: name.trim(),
              color: color || '#3b82f6',
              category: category || 'custom',
            },
          },
          201
        );
      }
      if (req.method === 'PUT' && resourceId) {
        const { name, color, category } = req.body || {};
        const fields = [],
          values = [];
        if (name) {
          fields.push('name = ?');
          values.push(name.trim());
        }
        if (color) {
          fields.push('color = ?');
          values.push(color);
        }
        if (category) {
          fields.push('category = ?');
          values.push(category);
        }
        if (fields.length) {
          values.push(resourceId, userId);
          await db.execute(
            `UPDATE tags SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
            values
          );
        }

        return ok(res, { success: true });
      }
      if (req.method === 'DELETE' && resourceId) {
        await db.execute(
          'DELETE FROM entity_tags WHERE tag_id = ? AND user_id = ?',
          [resourceId, userId]
        );
        await db.execute('DELETE FROM tags WHERE id = ? AND user_id = ?', [
          resourceId,
          userId,
        ]);

        return ok(res, { success: true });
      }
    } catch (e) {
      if (e.message.includes('Table') && e.message.includes("doesn't exist"))
        return ok(res, { tags: [] });
      throw e;
    }
  }

  // ── REL ENTITY TAGS ─────────────────────────────────────────────
  if (resource === 'rel-entity-tags') {
    try {
      if (req.method === 'GET') {
        const [rows] = await db.execute(
          `SELECT ret.uri, ret.tag, t.id as tag_id, t.color, t.category
           FROM rel_entity_tags ret
           JOIN tags t ON t.name = ret.tag AND t.user_id = ?
           ORDER BY ret.uri`,
          [userId]
        );
        return ok(res, { rel_entity_tags: rows });
      }
      if (req.method === 'POST') {
        const { action } = req.query;
        // ── BULK TAG OPERATION ──────────────────────────────────
        if (action === 'bulk') {
          const { operation, tag, color, uris } = req.body || {};
          if (!tag || !Array.isArray(uris) || uris.length === 0) {
            return err(res, 'tag and uris[] array required', 400);
          }
          const tagName = tag.trim();
          // Find or create tag in tags table
          let [tagRows] = await db.execute(
            'SELECT id, name FROM tags WHERE user_id = ? AND name = ?',
            [userId, tagName]
          );
          let tagId;
          if (tagRows.length === 0) {
            tagId = crypto.randomUUID();
            await db.execute(
              'INSERT INTO tags (id, user_id, name, color, category) VALUES (?, ?, ?, ?, ?)',
              [tagId, userId, tagName, color || '#3b82f6', 'custom']
            );
          } else {
            tagId = tagRows[0].id;
          }
          if (operation === 'attach') {
            // Build INSERT IGNORE for multiple URIs
            const placeholders = uris.map(() => '(?, ?)').join(', ');
            const flat = [];
            for (const uri of uris) {
              flat.push(uri, tagName);
            }
            await db.execute(
              `INSERT IGNORE INTO rel_entity_tags (uri, tag) VALUES ${placeholders}`,
              flat
            );
            return ok(res, {
              success: true,
              count: uris.length,
              tag_id: tagId,
            });
          } else if (operation === 'detach') {
            const placeholders = uris.map(() => '?').join(', ');
            const result = await db.execute(
              `DELETE FROM rel_entity_tags WHERE tag = ? AND uri IN (${placeholders})`,
              [tagName, ...uris]
            );
            // result[0].affectedRows gives count
            const count = result[0]?.affectedRows || 0;
            return ok(res, { success: true, count });
          } else {
            return err(res, 'invalid operation', 400);
          }
        }
        // ── SINGLE ATTACH ───────────────────────────────────────
        const { tag_name, tag_color, uri } = req.body || {};
        if (!tag_name || !uri) return err(res, 'tag_name and uri required');
        // Find or create tag
        let [tagRows] = await db.execute(
          'SELECT id, name FROM tags WHERE user_id = ? AND name = ?',
          [userId, tag_name.trim()]
        );
        let tagId;
        let resolvedTagName = tag_name.trim();
        if (tagRows.length === 0) {
          tagId = crypto.randomUUID();
          await db.execute(
            'INSERT INTO tags (id, user_id, name, color, category) VALUES (?, ?, ?, ?, ?)',
            [tagId, userId, tag_name.trim(), tag_color || '#3b82f6', 'custom']
          );
          resolvedTagName = tag_name.trim();
        } else {
          tagId = tagRows[0].id;
          resolvedTagName = tagRows[0].name;
        }
        // Insert into rel_entity_tags
        await db.execute(
          `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE)
           ON DUPLICATE KEY UPDATE inherited = FALSE`,
          [uri, resolvedTagName]
        );
        const [newTagRows] = await db.execute(
          'SELECT name, color FROM tags WHERE id = ?',
          [tagId]
        );
        const tag = newTagRows[0] || {
          name: resolvedTagName,
          color: tag_color || '#3b82f6',
        };
        return ok(
          res,
          { id: tagId, tag_id: tagId, name: tag.name, color: tag.color },
          201
        );
      }
      if (req.method === 'DELETE') {
        const { tag, uri } = req.query;
        if (!tag || !uri) return err(res, 'tag and uri required');
        await db.execute(
          'DELETE FROM rel_entity_tags WHERE tag = ? AND uri = ?',
          [tag, uri]
        );
        return ok(res, { success: true });
      }
    } catch (e) {
      if (e.message.includes('Table') && e.message.includes("doesn't exist"))
        return ok(res, { rel_entity_tags: [] });
      throw e;
    }
  }
  // ── LINKS ─────────────────────────────────────────────────────
  if (resource === 'links') {
    if (req.method === 'GET') {
      const { entity_type, entity_id } = req.query;
      if (!entity_type || !entity_id)
        return err(res, 'entity_type and entity_id required');
      const [rows] = await db.execute(
        'SELECT * FROM entity_links WHERE user_id = ? AND source_type = ? AND source_id = ? ORDER BY created_at DESC',
        [userId, entity_type, entity_id]
      );

      return ok(res, { links: rows });
    }
    if (req.method === 'POST') {
      const { action } = req.query;
      // ── BULK LINK OPERATION ───────────────────────────────────
      if (action === 'bulk') {
        const { links: linkDefs } = req.body || {};
        if (!Array.isArray(linkDefs) || linkDefs.length === 0) {
          return err(res, 'links[] array required', 400);
        }
        const ids = [];
        for (const link of linkDefs) {
          const {
            source_type,
            source_id,
            target_type,
            target_id,
            relationship,
          } = link || {};
          if (!source_type || !source_id || !target_type || !target_id) {
            return err(
              res,
              'each link requires source_type, source_id, target_type, target_id',
              400
            );
          }
          const id = crypto.randomUUID();
          await db.execute(
            'INSERT INTO entity_links (id, user_id, source_type, source_id, target_type, target_id, relationship) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
              id,
              userId,
              source_type,
              source_id,
              target_type,
              target_id,
              relationship || 'related',
            ]
          );
          ids.push(id);
        }
        return ok(res, { success: true, count: ids.length, ids }, 201);
      }
      // ── SINGLE LINK CREATE ────────────────────────────────────
      const { source_type, source_id, target_type, target_id, relationship } =
        req.body || {};
      if (!source_type || !source_id || !target_type || !target_id)
        return err(res, 'source and target required');
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO entity_links (id, user_id, source_type, source_id, target_type, target_id, relationship) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          userId,
          source_type,
          source_id,
          target_type,
          target_id,
          relationship || 'related',
        ]
      );

      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute(
        'DELETE FROM entity_links WHERE id = ? AND user_id = ?',
        [resourceId, userId]
      );

      return ok(res, { success: true });
    }
  }

  // ── REL CAPTURE ─────────────────────────────────────────────────
  if (resource === 'rel') {
    // Fast Capture API: POST /api/data?resource=rel
    // Input: { text, type?, tags? }
    // Output: Entity with status (pending_synthesis if uncertain)

    if (req.method === 'POST') {
      const { text, type, tags, metadata } = req.body || {};
      if (!text) return err(res, 'text required');

      // Enforce MAX_CAPTURE_SIZE (same as brain-capture endpoint)
      const maxSize = parseInt(process.env.MAX_CAPTURE_SIZE) || 100000;
      if (text.length > maxSize) {
        return err(res, `Content too large (max ${maxSize} characters)`, 413);
      }

      // Auto-analyze: determine confidence and status
      // Simple heuristic: short text = high confidence, long text = uncertain
      const textLength = text.trim().length;
      const isConfident =
        textLength > 10 && textLength < 500 && type && type.length > 0;
      const status = isConfident ? 'complete' : 'pending_synthesis';
      const statusDetail = isConfident ? 'auto_captured' : 'pending_synthesis';

      // Generate URI
      const uri = `brain://rel/${crypto.randomUUID()}`;

      // Insert into rel_entities
      await db.execute(
        `INSERT INTO rel_entities (uri, type, status, status_detail, metadata, l1_summary)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          uri,
          type || 'Note',
          status,
          statusDetail,
          metadata ? JSON.stringify(metadata) : null,
          text.substring(0, 200), // l1_summary = first 200 chars
        ]
      );

      // Add tags if provided
      if (tags && Array.isArray(tags)) {
        for (const tag of tags) {
          await db.execute(
            'INSERT IGNORE INTO rel_entity_tags (uri, tag) VALUES (?, ?)',
            [uri, tag]
          );
        }
      }

      return ok(
        res,
        {
          uri,
          status,
          status_detail: statusDetail,
          message: isConfident
            ? 'Auto-captured successfully'
            : 'Requires synthesis - added to review queue',
        },
        201
      );
    }

    // GET: Query rel entities
    if (req.method === 'GET') {
      const { status, type, tag, q, limit = 50, uri } = req.query;
      // Single entity fetch by URI
      if (uri) {
        const [[entity]] = await db.execute(
          `SELECT r.*,
               (SELECT COUNT(*) FROM entity_contradictions 
                 WHERE (entity_a_uri = r.uri OR entity_b_uri = r.uri) 
                   AND resolution_status = 'pending') AS contradiction_count
              FROM rel_entities r WHERE r.uri = ? AND r.user_id = ?`,
          [uri, userId]
        );
        if (!entity) return err(res, 'Entity not found', 404);
        entity.has_contradiction = (entity.contradiction_count || 0) > 0;
        return ok(res, { entity });
      }

      let query = `
           SELECT 
             r.*,
             (SELECT COUNT(*) FROM entity_contradictions 
               WHERE (entity_a_uri = r.uri OR entity_b_uri = r.uri) 
                 AND resolution_status = 'pending') AS contradiction_count
             FROM rel_entities r
             WHERE r.user_id = ?`;
      const params = [userId];

      if (status) {
        query += ' AND r.status = ?';
        params.push(status);
      }
      if (type && type !== 'all') {
        query += ' AND r.type = ?';
        params.push(type);
      }
      if (tag) {
        query +=
          ' AND EXISTS (SELECT 1 FROM rel_entity_tags t WHERE t.uri = r.uri AND t.tag = ?)';
        params.push(tag);
      }
      if (q) {
        query += ' AND (r.l1_summary LIKE ? OR r.metadata LIKE ?)';
        params.push(`%${q}%`, `%${q}%`);
      }

      const limitVal = Math.max(1, Math.min(15000, parseInt(limit) || 50));
      const offsetVal = Math.max(0, parseInt(req.query.offset) || 0);
      query += ` ORDER BY r.created_at DESC LIMIT ${limitVal} OFFSET ${offsetVal}`;

      const [rows] = await db.execute(query, params);

      // Add has_contradiction flag for UI convenience
      for (const r of rows) {
        r.has_contradiction = (r.contradiction_count || 0) > 0;
      }

      return ok(res, { entities: rows, count: rows.length });
    }
  }

  // ── ENTITY (alias for rel_entities) ─────────────────────────────────
  if (resource === 'entity' || resource === 'rel-entities') {
    if (req.method === 'POST') {
      // CREATE new REL entity
      const {
        uri,
        name,
        type,
        domain,
        status,
        status_detail,
        l0_raw,
        l1_summary,
        l2_insight,
        confidence,
        content,
        metadata,
        tags,
      } = req.body || {};

      if (!name && !uri) return err(res, 'name or uri required');

      const entUri = uri || `brain://${type || 'Note'}/${crypto.randomUUID()}`;
      const entType = type || 'Note';
      const entDomain = domain || 'general';
      const entStatus = status || 'active';
      const entStatusDetail = status_detail || 'l0_complete';
      const entConfidence = confidence !== undefined ? confidence : 0.85;

      // Ensure metadata is valid JSON
      let metaJson = null;
      if (metadata) {
        try {
          metaJson =
            typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
        } catch (e) {
          metaJson = JSON.stringify({});
        }
      }

      await db.execute(
        `INSERT INTO rel_entities
           (uri, name, type, domain, status, status_detail, l0_raw, l1_summary, l2_insight, confidence, user_id, content, metadata)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            name = VALUES(name), type = VALUES(type), domain = VALUES(domain),
            status = VALUES(status), status_detail = VALUES(status_detail),
            l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary),
            l2_insight = VALUES(l2_insight), confidence = VALUES(confidence),
            content = VALUES(content), metadata = VALUES(metadata),
            updated_at = NOW()`,
        [
          entUri,
          name || entUri,
          entType,
          entDomain,
          entStatus,
          entStatusDetail,
          l0_raw || null,
          l1_summary || null,
          l2_insight || null,
          entConfidence,
          userId,
          content || null,
          metaJson,
        ]
      );

      // Attach tags if provided
      if (tags && Array.isArray(tags) && tags.length > 0) {
        const placeholders = tags.map(() => '(?, ?)').join(', ');
        const flat = [];
        for (const tag of tags) {
          flat.push(entUri, tag);
        }
        await db.execute(
          `INSERT IGNORE INTO rel_entity_tags (uri, tag) VALUES ${placeholders}`,
          flat
        );
      }

      return ok(res, { success: true, uri: entUri, name, type: entType }, 201);
    }

    if (req.method === 'GET') {
      const { status, type, tag, q, limit = 50, uri } = req.query;
      // Single entity by URI
      if (uri) {
        const [[entity]] = await db.execute(
          `SELECT r.*,
               (SELECT COUNT(*) FROM entity_contradictions 
                 WHERE (entity_a_uri = r.uri OR entity_b_uri = r.uri) 
                   AND resolution_status = 'pending') AS contradiction_count
              FROM rel_entities r WHERE r.uri = ? AND r.user_id = ?`,
          [uri, userId]
        );
        if (!entity) return err(res, 'Entity not found', 404);
        entity.has_contradiction = (entity.contradiction_count || 0) > 0;
        return ok(res, { entity });
      }

      let query = `
           SELECT 
             r.*,
             (SELECT COUNT(*) FROM entity_contradictions 
               WHERE (entity_a_uri = r.uri OR entity_b_uri = r.uri) 
                 AND resolution_status = 'pending') AS contradiction_count
             FROM rel_entities r
             WHERE r.user_id = ?`;
      const params = [userId];

      if (status) {
        query += ' AND r.status = ?';
        params.push(status);
      }
      if (type && type !== 'all') {
        query += ' AND r.type = ?';
        params.push(type);
      }
      if (tag) {
        query +=
          ' AND EXISTS (SELECT 1 FROM rel_entity_tags t WHERE t.uri = r.uri AND t.tag = ?)';
        params.push(tag);
      }
      if (q) {
        query += ' AND (r.l1_summary LIKE ? OR r.metadata LIKE ?)';
        params.push(`%${q}%`, `%${q}%`);
      }

      const limitVal = Math.max(1, Math.min(15000, parseInt(limit) || 50));
      const offsetVal = Math.max(0, parseInt(req.query.offset) || 0);
      query += ` ORDER BY r.created_at DESC LIMIT ${limitVal} OFFSET ${offsetVal}`;

      const [rows] = await db.execute(query, params);

      for (const r of rows) {
        r.has_contradiction = (r.contradiction_count || 0) > 0;
      }

      return ok(res, { entities: rows, count: rows.length });
    }

    if (req.method === 'PUT') {
      const { uri } = req.query;
      if (!uri) return err(res, 'uri query parameter required', 400);

      const body = req.body || {};
      const allowed = [
        'name',
        'type',
        'domain',
        'status',
        'status_detail',
        'l0_raw',
        'l1_summary',
        'l2_insight',
        'confidence',
        'content',
        'metadata',
      ];
      const sets = [];
      const params = [];
      for (const field of allowed) {
        if (body[field] === undefined) continue;
        sets.push(`${field} = ?`);
        if (field === 'metadata') {
          params.push(
            typeof body.metadata === 'string'
              ? body.metadata
              : JSON.stringify(body.metadata)
          );
        } else {
          params.push(body[field]);
        }
      }
      if (sets.length === 0) {
        return err(res, 'No updatable fields in body', 400);
      }
      sets.push('updated_at = NOW()');
      params.push(uri, userId);

      const [result] = await db.execute(
        `UPDATE rel_entities SET ${sets.join(', ')} WHERE uri = ? AND user_id = ?`,
        params
      );
      if (result.affectedRows === 0) {
        return err(res, 'Entity not found', 404);
      }
      const [[entity]] = await db.execute(
        `SELECT * FROM rel_entities WHERE uri = ? AND user_id = ?`,
        [uri, userId]
      );
      return ok(res, { success: true, entity });
    }
  }

  // ── SMART DUMP ─────────────────────────────────────────────────
  if (resource === 'smart-dump') {
    // Dual-mode smart dump: structural + distiller with cost guard

    // POST: Run smart dump
    // Input: { projectId, mode: 'structural'|'distiller'|'both', content?, directoryTree?, options? }
    if (req.method === 'POST') {
      const {
        projectId,
        mode,
        content,
        directoryTree,
        options = {},
      } = req.body || {};

      if (!projectId) return err(res, 'projectId required');
      if (!mode && !content && !directoryTree) {
        return err(res, 'mode or content required');
      }

      // Estimate import for cost guard
      const { preFlightEstimate } =
        await import('../../../../src/smartDump.js');

      const results = { structural: null, distiller: null };

      // Structural mode
      if (mode === 'structural' || mode === 'both') {
        if (!directoryTree)
          return err(res, 'directoryTree required for structural mode');
        const { structuralDump } = await import('../../../../src/smartDump.js');
        results.structural = await structuralDump(
          db,
          projectId,
          directoryTree,
          options
        );
      }

      // Distiller mode
      if (mode === 'distiller' || mode === 'both') {
        if (!content) return err(res, 'content required for distiller mode');

        // Pre-flight check (required per D-03)
        const estimate = preFlightEstimate(content, options);
        if (!estimate.withinBudget) {
          return err(
            res,
            `EXCEEDS BUDGET: ${estimate.message}. Set options.tokenBudget higher or reduce content.`
          );
        }

        // Return estimate - user must confirm to proceed
        if (!options.confirmed) {
          return ok(res, {
            requires_confirmation: true,
            estimate,
            message: 'Call again with { confirmed: true } to execute',
          });
        }

        const { distillerDump } = await import('../../../../src/smartDump.js');
        results.distiller = await distillerDump(db, content, options);
      }

      return ok(res, { success: true, mode, results });
    }

    // GET: Pre-flight estimate only
    // Query: /api/data?resource=smart-dump&estimate=true&content=...
    if (req.method === 'GET') {
      const { content, max_chunk_size, token_budget, model } = req.query;

      if (!content) return err(res, 'content required for estimate');

      const { preFlightEstimate } =
        await import('../../../../src/smartDump.js');
      const estimate = preFlightEstimate(content, {
        maxChunkSize: max_chunk_size ? parseInt(max_chunk_size) : undefined,
        tokenBudget: token_budget ? parseInt(token_budget) : undefined,
        model,
      });

      return ok(res, {
        estimate,
        requires_confirmation: !estimate.withinBudget,
      });
    }
  }

  // ── SEARCH ────────────────────────────────────────────────────
  if (resource === 'search') {
    if (req.method === 'GET') {
      if (!q) return err(res, 'q parameter required');
      const searchTerm = `%${q}%`;
      let query = `
        SELECT DISTINCT p.id as project_id, p.name as project_name, p.emoji, pf.path, 
               SUBSTRING(pf.content, 1, 200) as excerpt
        FROM project_files pf
        JOIN projects p ON p.id = pf.project_id
        WHERE pf.user_id = ? AND pf.deleted_at IS NULL
        AND (pf.path LIKE ? OR pf.content LIKE ?)
      `;
      const params = [userId, searchTerm, searchTerm];
      if (project_id) {
        query += ' AND p.id = ?';
        params.push(project_id);
      }
      query += ' LIMIT 50';
      const [rows] = await db.execute(query, params);

      return ok(res, { rel_results: rows });
    }
  }

  if (resource === 'rel-links') {
    if (req.method === 'POST') {
      const { source_uri, target_uri, relation_type } = req.body || {};
      if (!source_uri || !target_uri || !relation_type)
        return err(res, 'source_uri, target_uri, relation_type required', 400);
      await db.execute(
        `INSERT IGNORE INTO rel_entity_links (id, source_uri, target_uri, relation_type) VALUES (?, ?, ?, ?)`,
        [crypto.randomUUID(), source_uri, target_uri, relation_type]
      );
      return ok(res, { success: true }, 201);
    }
    if (req.method === 'GET') {
      const { source_uri, target_uri } = req.query;
      if (!source_uri) return err(res, 'source_uri required', 400);
      let query = 'SELECT * FROM rel_entity_links WHERE source_uri = ?';
      const params = [source_uri];
      if (target_uri) {
        query += ' AND target_uri = ?';
        params.push(target_uri);
      }
      const [rows] = await db.execute(query, params);
      return ok(res, { links: rows });
    }
  }

  // ── SYNTHESIS WORKER ─────────────────────────────────────────────────
  if (resource === 'synthesis') {
    // GET: pending count or run worker
    // Query: /api/data?resource=synthesis&status=pending
    // Query: /api/data?resource=synthesis&run=true

    if (req.method === 'GET') {
      const { status, run, dry_run, batch_size } = req.query;

      // Get pending count
      if (status === 'pending') {
        console.log('[DEBUG] Checking pending_synthesis...');
        const [rows] = await db.execute(
          `SELECT COUNT(*) as count FROM rel_entities WHERE status = 'pending_synthesis'`
        );
        console.log('[DEBUG] Query result:', rows[0].count);

        return ok(res, { pending: rows[0].count });
      }

      // Run synthesis worker
      if (run === 'true') {
        const { runSynthesisWorker } =
          await import('../../../src/synthesisWorker.js');
        const results = await runSynthesisWorker(db, {
          batchSize: batch_size ? parseInt(batch_size) : undefined,
          dryRun: dry_run === 'true',
          uri: req.query.uri,
        });

        return ok(res, {
          success: true,
          processed: results.processed.length,
          errors: results.errors.length,
          skipped: results.skipped,
          errorDetails: results.errors, // DEBUG: include error messages
          processedURIs: results.processed.map((p) => p.uri), // DEBUG
          preview: results.processed.map((p) => p.preview), // DEBUG: show what was extracted
        });
      }

      return err(res, 'use: ?status=pending or ?run=true');
    }

    // POST: bulk actions
    // Body: { action: 'bulk_approve' | 'dismiss_low', trust_source?: 'manual' }
    if (req.method === 'POST') {
      const { action, trust_source } = req.body || {};
      const { bulkApproveTrusted, dismissLowImportance } =
        await import('../../../src/synthesisWorker.js');

      let result;
      if (action === 'bulk_approve') {
        result = await bulkApproveTrusted(db, trust_source || 'manual');
      } else if (action === 'dismiss_low') {
        result = await dismissLowImportance(db);
      } else {
        return err(res, 'action required: bulk_approve or dismiss_low');
      }

      return ok(res, { success: true, ...result });
    }
  }

  // ── TEMPORAL GOVERNANCE ─────────────────────────────────────────────────
  if (resource === 'temporal') {
    // GET: staleness check, conflicts
    // Query: /api/data?resource=temporal&check=stale
    // Query: /api/data?resource=temporal&check=conflicts&uri=...

    if (req.method === 'GET') {
      const { check, uri, threshold_days } = req.query;
      const {
        isTimeSensitive,
        flagStaleEntities,
        checkConflicts,
        detectRuleConflicts,
      } = await import('../../../src/temporalGovernance.js');

      if (check === 'stale') {
        const result = await flagStaleEntities(db, {
          thresholdDays: threshold_days ? parseInt(threshold_days) : undefined,
        });

        return ok(res, { ...result });
      }

      if (check === 'conflicts' && uri) {
        const conflicts = await detectRuleConflicts(db, uri);

        return ok(res, { conflicts, count: conflicts.length });
      }

      if (check === 'sensitive' && uri) {
        const isSensitive = isTimeSensitive(uri);

        return ok(res, { isTimeSensitive });
      }

      return err(res, 'use: ?check=stale or ?check=conflicts&uri=');
    }

    // POST: resolve conflicts, set temporal bounds
    // Body: { action: 'resolve_conflict' | 'set_bounds', uri, targetUri, validFrom, validUntil }
    if (req.method === 'POST') {
      const { action, uri, targetUri, validFrom, validUntil } = req.body || {};
      const { setTemporalBounds } =
        await import('../../../src/temporalGovernance.js');

      if (action === 'set_bounds' && uri && targetUri) {
        await setTemporalBounds(db, uri, targetUri, validFrom, validUntil);

        return ok(res, { success: true });
      }

      return err(res, 'use: action=set_bounds');
    }
  }

  // ── VECTOR SEARCH ─────────────────────────────────────────────────
  if (resource === 'vector') {
    // GET: search, status, enable check
    // Query: /api/data?resource=vector&q=...&mode=hybrid|semantic|sql
    // Query: /api/data?resource=vector&status=uri

    if (req.method === 'GET') {
      const { q, mode, status, uri } = req.query;
      const {
        isVectorEnabled,
        hybridSearch,
        semanticSearch,
        getEmbeddingStatus,
      } = await import('../../../src/vectorSearch.js');

      if (q) {
        const searchMode = mode || 'hybrid';
        let results;

        if (searchMode === 'semantic') {
          results = await semanticSearch(db, q);
        } else if (searchMode === 'sql') {
          const [rows] = await db.execute(
            `SELECT * FROM rel_entities WHERE l1_summary LIKE ? AND status != 'orphaned' ORDER BY created_at DESC LIMIT 50`,
            [`%${q}%`]
          );
          results = { method: 'sql', results: rows };
        } else {
          results = await hybridSearch(db, q);
        }

        return ok(res, {
          ...results,
          vector_enabled: isVectorEnabled(),
        });
      }

      if (status && uri) {
        const s = await getEmbeddingStatus(db, uri);
        return ok(res, s);
      }

      return ok(res, { enabled: isVectorEnabled() });
    }

    // POST: generate embedding for entity
    // Body: { uri, text }
    if (req.method === 'POST') {
      const { uri, text } = req.body || {};

      if (!uri) return err(res, 'uri required');
      if (!text) return err(res, 'text required');

      if (!isVectorEnabled()) {
        return err(res, 'Vector embeddings disabled (set ENABLE_VECTOR=true)');
      }

      const { storeEmbedding } = await import('../../../src/vectorSearch.js');
      const result = await storeEmbedding(db, uri, text);

      return ok(res, result);
    }
  }

  // ── REL EXPLORER ─────────────────────────────────────────────────
  if (resource === 'rel-explorer') {
    // GET: graph data, stats
    // Query: /api/data?resource=rel-explorer&uri=...&depth=2
    // Query: /api/data?resource=rel-explorer&stats=true

    if (req.method === 'GET') {
      const { uri, depth, hide_stale, limit, stats } = req.query;
      const { getGraphData, getGraphStats, NODE_COLORS } =
        await import('../../../src/relExplorer.js');

      if (stats === 'true') {
        const graphStats = await getGraphStats(db);

        return ok(res, { ...graphStats, colors: NODE_COLORS });
      }

      const data = await getGraphData(db, {
        focalUri: uri || null,
        depth: depth ? parseInt(depth) : 2,
        hideStale: hide_stale !== 'false',
        limit: limit ? parseInt(limit) : 100,
      });

      return ok(res, {
        ...data,
        colors: NODE_COLORS,
        depth: depth ? parseInt(depth) : 2,
      });
    }
  }

  // ── REL RELATIONSHIPS ───────────────────────────────────────────
  if (resource === 'rel-relationships') {
    // Try to create table at entry (ignore errors)
    try {
      await db.query(
        `CREATE TABLE IF NOT EXISTS rel_relationships (id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36), source_uri VARCHAR(500), target_uri VARCHAR(500), relationship VARCHAR(50), metadata JSON, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_src (source_uri), INDEX idx_tgt (target_uri), UNIQUE KEY uniq (source_uri, target_uri, relationship))`
      );
    } catch (e) {}

    if (req.method === 'GET') {
      const { source_uri, target_uri, relationship, limit = 50 } = req.query;
      let query = 'SELECT * FROM rel_relationships WHERE user_id = ?';
      const params = [userId];
      if (source_uri) {
        query += ' AND source_uri = ?';
        params.push(source_uri);
      } else if (target_uri) {
        query += ' AND target_uri = ?';
        params.push(target_uri);
      }
      if (relationship) {
        query += ' AND relationship = ?';
        params.push(relationship);
      }
      query += ` ORDER BY created_at DESC LIMIT ${parseInt(limit) || 50}`;
      const [rows] = await db.execute(query, params);

      return ok(res, { relationships: rows, count: rows.length });
    }

    if (req.method === 'POST') {
      const { source_uri, target_uri, relationship, metadata } = req.body || {};
      if (!source_uri || !target_uri)
        return err(res, 'source_uri and target_uri required');
      if (!relationship) return err(res, 'relationship required');
      const id = crypto.randomUUID();
      await db.execute(
        `INSERT INTO rel_relationships (id, user_id, source_uri, target_uri, relationship, metadata) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          source_uri,
          target_uri,
          relationship,
          metadata ? JSON.stringify(metadata) : null,
        ]
      );

      return ok(
        res,
        { success: true, id, source_uri, target_uri, relationship },
        201
      );
    }

    if (req.method === 'DELETE') {
      const { id } = req.query;
      if (!id) return err(res, 'id required');
      await db.execute(
        'DELETE FROM rel_relationships WHERE id = ? AND user_id = ?',
        [id, userId]
      );

      return ok(res, { success: true });
    }
  }

  // ── WORKFLOW ENTITY ─────────────────────────────────────────────
  if (resource === 'workflow-entity') {
    // Auto-create relationships table
    try {
      await db.execute(
        `CREATE TABLE IF NOT EXISTS rel_relationships (
          id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL,
          source_uri VARCHAR(500) NOT NULL, target_uri VARCHAR(500) NOT NULL,
          relationship VARCHAR(50) NOT NULL, metadata JSON,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_source (source_uri), INDEX idx_target (target_uri),
          UNIQUE KEY unique_link (source_uri, target_uri, relationship)
        )`
      );
    } catch (e) {
      /* ignore */
    }

    if (req.method === 'POST') {
      const { run_id, step, status, metadata, worker, input_uri, output_uri } =
        req.body || {};
      if (!run_id) return err(res, 'run_id required');
      const uri =
        step !== undefined
          ? `brain://wf/${run_id}/step-${step}`
          : `brain://wf/${run_id}`;
      const type = step !== undefined ? 'workflow_step' : 'workflow_run';

      await db.execute(
        `INSERT INTO rel_entities (uri, type, status, metadata, l1_summary)
         VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), updated_at = CURRENT_TIMESTAMP`,
        [
          uri,
          type,
          status || 'running',
          metadata ? JSON.stringify(metadata) : null,
          `Workflow ${type} - run: ${run_id}`,
        ]
      );

      // Auto-link input → step → output
      if (step !== undefined && (input_uri || output_uri)) {
        if (input_uri) {
          await db.execute(
            `INSERT IGNORE INTO rel_relationships (id, user_id, source_uri, target_uri, relationship)
             VALUES (?, ?, ?, ?, 'created_from')`,
            [crypto.randomUUID(), userId, uri, input_uri]
          );
        }
        if (output_uri) {
          await db.execute(
            `INSERT IGNORE INTO rel_relationships (id, user_id, source_uri, target_uri, relationship)
             VALUES (?, ?, ?, ?, 'produces')`,
            [crypto.randomUUID(), userId, uri, output_uri]
          );
        }
      }

      return ok(res, { success: true, uri, type });
    }
  }

  return null; // Not handled
}
