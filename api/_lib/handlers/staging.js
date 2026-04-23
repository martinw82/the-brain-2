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
      if (!name || !pid) return err(res, 'name and project_id required');
      const newId = id || crypto.randomUUID();
      await db.execute(
        'INSERT INTO staging (id, user_id, project_id, name, tag, status, notes, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          newId,
          userId,
          pid,
          name,
          tag || 'IDEA_',
          status || 'in-review',
          notes || '',
          added || new Date().toISOString().slice(0, 7),
        ]
      );

      // ── REL SHADOW COPY ───────────────────────────────────────
      const relUri = `staging:${newId}`;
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
      // Link to project
      const projectUri = `project:${pid}`;
      await db.execute(
        `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type)
         VALUES (?, ?, 'part_of')
         ON DUPLICATE KEY UPDATE relation_type = 'part_of'`,
        [relUri, projectUri]
      );

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { action } = req.query;
      const { status, notes, folder_id, filename } = req.body || {};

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

          // Create REL entity for the moved file
          // Strip leading slash if present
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

          // ── REL UPDATE + MARK FOR SYNTHESIS ───────────────────────
          const relUri = `staging:${resourceId}`;
          await db.execute(
            `UPDATE rel_entities 
             SET status_detail = 'pending_synthesis', 
                 metadata = JSON_SET(metadata, '$.folder_path', ?, '$.filed_at', ?)
             WHERE uri = ?`,
            [finalPath, filedAt, relUri]
          );

          // ── AUTO-CATEGORIZE STAGING CONTENT ─────────────────────
          await autoCategorizeStagingContent(
            db,
            stagingItem,
            stagingFileRows[0],
            relUri
          );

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
      if (fields.length) {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE staging SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );
      }
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM staging WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);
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
        ideas: rows.map((r) => ({ ...r, tags: safeJson(r.tags, []) })),
      });
    }
    if (req.method === 'POST') {
      const { id, title, score, tags, added, project_id } = req.body || {};
      if (!title) return err(res, 'title required');
      const newId = id || crypto.randomUUID();
      await db.execute(
        'INSERT INTO ideas (id, user_id, project_id, title, score, tags, added) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          newId,
          userId,
          project_id || null,
          title,
          score || 5,
          JSON.stringify(tags || []),
          added || new Date().toISOString().slice(0, 7),
        ]
      );

      // ── REL SHADOW COPY ───────────────────────────────────────
      if (captureToREL) {
        const project_uri = project_id ? `project:${project_id}` : null;
        await captureToREL(db, {
          type: 'Idea',
          name: title,
          content: title,
          metadata: { score: score || 5, tags: tags || [], status: 'banked' },
          area_uri: 'area:creative',
          project_uri,
          userId,
        });
      }

      return ok(res, { success: true, id: newId }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { score, tags, title, project_id } = req.body || {};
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

      if (updates.length === 0) return err(res, 'No fields to update');

      values.push(resourceId, userId);
      await db.execute(
        `UPDATE ideas SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
        values
      );

      // ── UPDATE REL SHADOW COPY ─────────────────────────────────────
      if (captureToREL) {
        const relUri = `idea:${resourceId}`;
        const relUpdates = [];
        const relValues = [];

        if (title !== undefined) {
          relUpdates.push('name = ?');
          relValues.push(title);
        }
        // Update metadata fields
        if (score !== undefined || tags !== undefined) {
          const metaSet = [];
          if (score !== undefined) {
            metaSet.push('$.score');
            relValues.push(score);
          }
          if (tags !== undefined) {
            metaSet.push('$.tags');
            relValues.push(JSON.stringify(tags || []));
          }
          relUpdates.push(
            `metadata = JSON_SET(metadata, ${metaSet.map(() => '?').join(', ')})`
          );
        }

        if (relUpdates.length > 0) {
          await db.execute(
            `UPDATE rel_entities SET ${relUpdates.join(', ')} WHERE uri = ? AND user_id = ?`,
            [...relValues, relUri, userId]
          );
        }

        // Update project link if project_id changed
        if (project_id !== undefined) {
          const newProjectUri = project_id ? `project:${project_id}` : null;
          if (newProjectUri) {
            await db.execute(
              `DELETE FROM rel_entity_links WHERE source_uri = ? AND relation_type = 'part_of'`,
              [relUri]
            );
            await db.execute(
              `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'part_of')`,
              [relUri, newProjectUri]
            );
          } else {
            await db.execute(
              `DELETE FROM rel_entity_links WHERE source_uri = ? AND relation_type = 'part_of'`,
              [relUri]
            );
          }
        }
      }

      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM ideas WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);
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
