// Handler for staging and ideas resources
// Extracted from api/data.js

import crypto from 'crypto';
import { ensureFileEntity } from '../relTracking.js';

export default async function handleStaging(
  req,
  res,
  { db, userId, ok, err, safeJson, captureToREL }
) {
  const { resource, id: resourceId, project_id } = req.query;

  // ── STAGING ──────────────────────────────────────────────
  if (resource === 'staging') {
    if (req.method === 'GET') {
      const [rows] = project_id
        ? await db.execute(
            'SELECT * FROM staging WHERE user_id = ? AND project_id = ? ORDER BY created_at DESC',
            [userId, project_id]
          )
        : await db.execute(
            'SELECT * FROM staging WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
          );
      return ok(res, { staging: rows });
    }
    if (req.method === 'POST') {
      const {
        id,
        project_id: pid,
        name,
        tag,
        status,
        notes,
        added,
      } = req.body || {};
      if (!name) return err(res, 'name required');
      const newId = id || crypto.randomUUID();

      await db.execute('BEGIN');
      try {
        // Insert staging row
        await db.execute(
          'INSERT INTO staging (id, user_id, project_id, name, tag, status, notes, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            newId,
            userId,
            pid || null, // allow null project_id
            name,
            tag || 'IDEA_',
            status || 'in-review',
            notes || '',
            added || new Date().toISOString().slice(0, 7),
          ]
        );

        // ── REL SHADOW COPY ───────────────────────────────────────
        const relUri = `brain://staging/${newId}`;
        await db.execute(
          `INSERT INTO rel_entities 
           (uri, name, type, domain, status, status_detail, l0_raw, metadata) 
           VALUES (?, ?, 'Staging', 'intake', 'complete', 'pending_synthesis', ?, ?)
           ON DUPLICATE KEY UPDATE l0_raw = VALUES(l0_raw), updated_at = NOW()`,
          [
            relUri,
            name,
            notes || '',
            JSON.stringify({
              project_id: pid,
              tag: tag || 'IDEA_',
              status: status || 'in-review',
              folder_path: null,
              source: 'staging-ui',
            }),
          ]
        );
        // Link to project if provided
        if (pid) {
          const projectUri = `project:${pid}`;
          await db.execute(
            `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type)
             VALUES (?, ?, 'part_of')
             ON DUPLICATE KEY UPDATE relation_type = 'part_of'`,
            [relUri, projectUri]
          );
        }

        await db.execute('COMMIT');
      } catch (e) {
        await db.execute('ROLLBACK');
        return err(res, 'Staging creation failed: ' + e.message);
      }

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { action } = req.query;
      const { status, notes, project_id, folder_id, filename } = req.body || {};

      if (action === 'moveToFolder' && folder_id && filename) {
        try {
          const [stagingRows] = await db.execute(
            'SELECT * FROM staging WHERE id = ? AND user_id = ?',
            [resourceId, userId]
          );
          if (!stagingRows.length)
            return err(res, 'Staging item not found', 404);
          const stagingItem = stagingRows[0];

          const [existingFiles] = await db.execute(
            'SELECT * FROM project_files WHERE project_id = ? AND path = ?',
            [stagingItem.project_id, `${folder_id}/${filename}`]
          );

          let finalPath = `${folder_id}/${filename}`;
          if (existingFiles.length > 0) {
            const ext = filename.split('.').pop();
            const base = filename.replace(new RegExp(`\\.${ext}$`), '');
            const timestamp = new Date()
              .toISOString()
              .replace(/[:-]/g, '')
              .slice(0, 15);
            finalPath = `${folder_id}/${base}_${timestamp}.${ext}`;
          }

          const [stagingFileRows] = await db.execute(
            'SELECT * FROM project_files WHERE project_id = ? AND path = ?',
            [stagingItem.project_id, `staging/${stagingItem.name}`]
          );

          // Begin atomic transaction
          await db.execute('BEGIN');
          try {
            // Move file: insert into project target, delete from staging
            if (stagingFileRows.length > 0) {
              const stagingFile = stagingFileRows[0];
              await db.execute(
                'INSERT INTO project_files (project_id, user_id, path, content) VALUES (?, ?, ?, ?)',
                [stagingItem.project_id, userId, finalPath, stagingFile.content]
              );
              await db.execute(
                'DELETE FROM project_files WHERE project_id = ? AND path = ?',
                [stagingItem.project_id, `staging/${stagingItem.name}`]
              );
            }

            const filedAt = new Date().toISOString();
            await db.execute(
              'UPDATE staging SET folder_path = ?, filed_at = ? WHERE id = ? AND user_id = ?',
              [finalPath, filedAt, resourceId, userId]
            );

            // Create/update REL entity for the file
            const filePath = finalPath.replace(/^\//, '');
            await ensureFileEntity(db, {
              projectId: stagingItem.project_id,
              filePath: filePath,
              type: 'file',
              metadata: {
                staging_id: resourceId,
                filed_at: filedAt,
                original_name: stagingItem.name,
              },
            });

            // Update staging REL entity
            const relUri = `staging:${resourceId}`;
            await db.execute(
              `UPDATE rel_entities 
               SET status_detail = 'pending_synthesis', 
                   metadata = JSON_SET(metadata, '$.folder_path', ?, '$.filed_at', ?)
               WHERE uri = ?`,
              [finalPath, filedAt, relUri]
            );

            // Auto-categorize content (may create note entity and links)
            await autoCategorizeStagingContent(
              db,
              stagingItem,
              stagingFileRows[0],
              relUri
            );

            await db.execute('COMMIT');
          } catch (e) {
            await db.execute('ROLLBACK');
            throw e;
          }

          return ok(res, {
            success: true,
            folder_path: finalPath,
            filed_at: filedAt,
          });
        } catch (e) {
          console.error('moveToFolder error:', e);
          return err(res, 'Failed to move file to folder');
        }
      }

      const fields = [],
        values = [];
      if (status !== undefined) {
        fields.push('status = ?');
        values.push(status);
      }
      if (notes !== undefined) {
        fields.push('notes = ?');
        values.push(notes);
      }
      if (project_id !== undefined) {
        fields.push('project_id = ?');
        values.push(project_id);
      }
      if (fields.length) {
        await db.execute('BEGIN');
        try {
          values.push(resourceId, userId);
          await db.execute(
            `UPDATE staging SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
            values
          );

          // Sync to REL shadow entity
          const relUri = `brain://staging/${resourceId}`;
          const relUpdates = [];
          const relValues = [];
          if (status !== undefined) {
            relUpdates.push(
              'metadata = JSON_SET(COALESCE(metadata, "{}"), "$.status", ?)'
            );
            relValues.push(status);
          }
          if (project_id !== undefined) {
            relUpdates.push(
              'metadata = JSON_SET(COALESCE(metadata, "{}"), "$.project_id", ?)'
            );
            relValues.push(project_id || null);
          }
          if (notes !== undefined) {
            relUpdates.push('l0_raw = ?');
            relValues.push(notes || '');
          }
          if (relUpdates.length) {
            await db.execute(
              `UPDATE rel_entities SET ${relUpdates.join(', ')} WHERE uri = ?`,
              [...relValues, relUri]
            );
          }

          await db.execute('COMMIT');
        } catch (e) {
          await db.execute('ROLLBACK');
          return err(res, 'Staging update failed: ' + e.message);
        }
      }
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('BEGIN');
      try {
        await db.execute('DELETE FROM staging WHERE id = ? AND user_id = ?', [
          resourceId,
          userId,
        ]);
        const relUri = `staging:${resourceId}`;
        await db.execute(
          'DELETE FROM rel_entity_links WHERE source_uri = ? OR target_uri = ?',
          [relUri, relUri]
        );
        await db.execute('DELETE FROM rel_entity_tags WHERE uri = ?', [relUri]);
        await db.execute('DELETE FROM rel_entities WHERE uri = ?', [relUri]);
        await db.execute('COMMIT');
      } catch (e) {
        await db.execute('ROLLBACK');
        throw e;
      }
      return ok(res, { success: true });
    }
  }

  // ── IDEAS ─────────────────────────────────────────────────
  if (resource === 'ideas') {
    if (req.method === 'GET') {
      const [rows] = await db.execute(
        'SELECT * FROM ideas WHERE user_id = ? ORDER BY score DESC, created_at DESC',
        [userId]
      );
      return ok(res, {
        ideas: rows.map((r) => ({
          ...r,
          tags: safeJson(r.tags, []),
          content: r.content || null,
        })),
      });
    }
    if (req.method === 'POST') {
      const { id, title, content, score, tags, added, project_id } =
        req.body || {};
      if (!title) return err(res, 'title required');
      const newId = id || crypto.randomUUID();

      await db.execute('BEGIN');
      try {
        // Insert into ideas table (content may be null)
        await db.execute(
          'INSERT INTO ideas (id, user_id, project_id, title, content, score, tags, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            newId,
            userId,
            project_id || null,
            title,
            content || null,
            score || 5,
            JSON.stringify(tags || []),
            added || new Date().toISOString().slice(0, 7),
          ]
        );

        // ── SYNC TO REL ───────────────────────────────────────────
        const ideaUri = `brain://idea/${newId}`;

        // Insert REL entity
        await db.execute(
          `INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata)
            VALUES (?, ?, ?, 'complete', ?, ?, ?)
            ON DUPLICATE KEY UPDATE name = VALUES(name), l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary), metadata = VALUES(metadata)`,
          [
            ideaUri,
            title,
            'Idea',
            content || title,
            title.substring(0, 180),
            JSON.stringify({
              score: score || 5,
              tags: tags || [],
              status: 'banked',
              source_table: 'ideas',
            }),
          ]
        );

        // Attach tags to rel_entity_tags
        if (tags && Array.isArray(tags)) {
          for (const tag of tags) {
            await db.execute(
              `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE)
                ON DUPLICATE KEY UPDATE inherited = FALSE`,
              [ideaUri, tag]
            );
          }
        }

        await db.execute('COMMIT');
      } catch (e) {
        await db.execute('ROLLBACK');
        return err(res, 'Idea creation failed: ' + e.message);
      }

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { score, tags, title, content, project_id } = req.body || {};
      const updates = [];
      const values = [];

      if (score !== undefined) {
        updates.push('score = ?');
        values.push(score);
      }
      if (tags !== undefined) {
        updates.push('tags = ?');
        values.push(JSON.stringify(tags || []));
      }
      if (title !== undefined) {
        updates.push('title = ?');
        values.push(title);
      }
      if (project_id !== undefined) {
        updates.push('project_id = ?');
        values.push(project_id || null);
      }
      if (content !== undefined) {
        updates.push('content = ?');
        values.push(content);
      }

      if (updates.length === 0) return err(res, 'No fields to update');

      await db.execute('BEGIN');
      try {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE ideas SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );

        // ── UPDATE REL ENTITY ────────────────────────────────────
        const relUri = `brain://idea/${resourceId}`;
        const relUpdates = [];
        const relValues = [];

        if (title !== undefined) {
          relUpdates.push('name = ?');
          relValues.push(title);
          // Also update l1_summary to title snippet
          relUpdates.push('l1_summary = ?');
          relValues.push(title.substring(0, 180));
        }
        if (content !== undefined) {
          relUpdates.push('l0_raw = ?');
          relValues.push(content || '');
        }
        // Always update metadata (JSON) with latest score/tags if provided
        if (score !== undefined || tags !== undefined) {
          const metaSet = [];
          const metaValues = [];
          if (score !== undefined) {
            metaSet.push('$.score');
            metaValues.push(score);
          }
          if (tags !== undefined) {
            metaSet.push('$.tags');
            metaValues.push(JSON.stringify(tags || []));
          }
          relUpdates.push(
            `metadata = JSON_SET(COALESCE(metadata, '{}'), ${metaSet.map(() => '?').join(', ')})`
          );
          relValues.push(...metaValues);
        }

        if (relUpdates.length > 0) {
          await db.execute(
            `UPDATE rel_entities SET ${relUpdates.join(', ')} WHERE uri = ?`,
            [...relValues, relUri]
          );
        }

        // Sync tags if tags provided
        if (tags !== undefined) {
          // Clear existing tags for this idea
          await db.execute('DELETE FROM rel_entity_tags WHERE uri = ?', [
            relUri,
          ]);
          if (tags && tags.length > 0) {
            for (const tag of tags) {
              await db.execute(
                `INSERT INTO rel_entity_tags (uri, tag, inherited) VALUES (?, ?, FALSE)
                  ON DUPLICATE KEY UPDATE inherited = FALSE`,
                [relUri, tag]
              );
            }
          }
        }

        await db.execute('COMMIT');
      } catch (e) {
        await db.execute('ROLLBACK');
        return err(res, 'Idea update failed: ' + e.message);
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('BEGIN');
      try {
        // Delete from ideas
        await db.execute('DELETE FROM ideas WHERE id = ? AND user_id = ?', [
          resourceId,
          userId,
        ]);

        // Clean up REL entity and its links/tags
        const ideaUri = `brain://idea/${resourceId}`;
        await db.execute(
          'DELETE FROM rel_entity_links WHERE source_uri = ? OR target_uri = ?',
          [ideaUri, ideaUri]
        );
        await db.execute('DELETE FROM rel_entities WHERE uri = ?', [ideaUri]);
        // tags cascade via FK

        await db.execute('COMMIT');
      } catch (e) {
        await db.execute('ROLLBACK');
        return err(res, 'Idea delete failed: ' + e.message);
      }

      return ok(res, { success: true });
    }
  }

  return null; // Not handled
}

// ── AUTO-CATEGORIZE STAGING CONTENT ────────────────────────────────
async function autoCategorizeStagingContent(
  db,
  stagingItem,
  stagingFile,
  relUri
) {
  const content = stagingFile?.content || stagingItem?.notes || '';
  if (content.length < 20) return null;

  const domain = classifyStagingContent(content);
  if (domain.confidence < 0.3) return null;

  const noteUri = `note:${crypto.randomUUID()}`;
  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, l2_insight, status, status_detail, metadata)
     VALUES (?, 'Note', ?, ?, ?, ?, ?, ?)`,
    [
      noteUri,
      domain.value,
      content.substring(0, 200),
      content.substring(200, 500),
      domain.value === 'idea' || domain.value === 'insight'
        ? 'pending_synthesis'
        : 'pending',
      'staging_auto',
      JSON.stringify({
        source: 'staging_auto',
        confidence: domain.confidence,
        signals: domain.signals,
        staging_id: stagingItem.id,
      }),
    ]
  );

  // Link staging to note
  await db.execute(
    `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
     VALUES (?, ?, 'generated_by', ?)`,
    [relUri, noteUri, JSON.stringify({ source: 'staging_auto' })]
  );

  return { noteUri, domain };
}

function classifyStagingContent(content) {
  const text = content.toLowerCase();

  const signals = {
    chat_dump: [/chat \d+|conversation|meeting|session|discord|slack/i],
    idea: [/idea| brainstorm|what if|concept|could we/i],
    insight: [/realized|discovered|figured out|found that/i],
    decision: [/decided|going with|choosing|going to|i will/i],
    action: [/todo|need to|should|must|action item|task/i],
  };

  const matchedSignals = [];
  for (const [domain, patterns] of Object.entries(signals)) {
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        matchedSignals.push(domain);
      }
    }
  }

  const score = Math.min(matchedSignals.length * 0.2, 1.0);

  return {
    value: matchedSignals[0] || 'unclassified',
    confidence: score,
    signals: matchedSignals,
  };
}
