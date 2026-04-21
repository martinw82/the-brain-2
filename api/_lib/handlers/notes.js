// Handler for Note-related resources: notes, notes-extract, notes-link, notes-suggest
import crypto from 'crypto';

export default async function handleNotes(req, res, { db, userId, ok, err }) {
  const { resource, id: noteId, action } = req.query;

  // ── NOTES CRUD ─────────────────────────────────────────────────
  if (resource === 'notes') {
    if (req.method === 'GET') {
      const { type, domain, project_id, status, limit = 50 } = req.query;
      let query = 'SELECT * FROM rel_entities WHERE type = ?';
      const params = ['Note'];

      if (type) {
        query += ' AND type = ?';
        params.push(type);
      }
      if (domain) {
        query += ' AND domain = ?';
        params.push(domain);
      }
      if (status) {
        query += ' AND status = ?';
        params.push(status);
      }
      if (project_id) {
        query += ' AND metadata LIKE ?';
        params.push(`%"project_id":"${project_id}"%`);
      }

      query += ` ORDER BY created_at DESC LIMIT ${parseInt(limit) || 50}`;

      const [rows] = await db.execute(query, params);
      return ok(res, { entities: rows });
    }

    if (req.method === 'POST') {
      const {
        type,
        domain,
        l1_summary,
        l2_insight,
        content,
        status,
        metadata,
      } = req.body || {};

      const uri = `note:${crypto.randomUUID()}`;
      const noteMetadata = {
        ...metadata,
        created_via: 'notes_handler',
      };

      await db.execute(
        `INSERT INTO rel_entities (uri, type, domain, l1_summary, l2_insight, content, status, status_detail, metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uri,
          type || 'Note',
          domain || 'chat_dump',
          l1_summary || '',
          l2_insight || '',
          content || '',
          status || 'pending',
          'notes_handler_created',
          JSON.stringify(noteMetadata),
        ]
      );

      return ok(res, { success: true, uri }, 201);
    }

    if (req.method === 'PUT' && noteId) {
      const data = req.body || {};
      const fields = [];
      const values = [];

      if (data.status !== undefined) {
        fields.push('status = ?');
        values.push(data.status);
      }
      if (data.domain !== undefined) {
        fields.push('domain = ?');
        values.push(data.domain);
      }
      if (data.l1_summary !== undefined) {
        fields.push('l1_summary = ?');
        values.push(data.l1_summary);
      }
      if (data.l2_insight !== undefined) {
        fields.push('l2_insight = ?');
        values.push(data.l2_insight);
      }
      if (data.metadata !== undefined) {
        fields.push('metadata = ?');
        values.push(JSON.stringify(data.metadata));
      }

      fields.push('updated_at = NOW()');
      values.push(noteId);

      if (fields.length) {
        await db.execute(
          `UPDATE rel_entities SET ${fields.join(', ')} WHERE uri = ?`,
          values
        );
      }

      return ok(res, { success: true });
    }

    if (req.method === 'DELETE' && noteId) {
      await db.execute(
        `UPDATE rel_entities SET status = 'deleted' WHERE uri = ?`,
        [noteId]
      );
      return ok(res, { success: true });
    }
  }

  // ── NOTES EXTRACT ───────────────────────────────────────
  if (resource === 'notes-extract') {
    if (req.method === 'POST') {
      const { text } = req.body || {};
      if (!text) return err(res, 'text required');

      // Estimate cost
      const estimatedCost = estimateLLMCost(text, 'chat_dump_extraction');
      const COST_LIMIT = 0.5;

      if (estimatedCost > COST_LIMIT) {
        return ok(res, {
          error: 'cost_exceeded',
          estimatedCost,
          limit: COST_LIMIT,
        });
      }

      // Chunk text
      const chunks = chunkText(text, 1000, 200);
      const entities = [];

      // For each chunk, simulate LLM extraction
      // In production, this would call synthesisWorker
      for (const chunk of chunks) {
        const extracted = extractEntitiesFromChunk(chunk);
        entities.push(...extracted);
      }

      // Deduplicate
      const unique = deduplicateBySimilarity(entities);

      // Create notes
      const created = [];
      for (const entity of unique) {
        const uri = `note:${crypto.randomUUID()}`;
        await db.execute(
          `INSERT INTO rel_entities (uri, type, domain, l1_summary, l2_insight, status, status_detail, metadata)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uri,
            'Note',
            'chat_dump',
            entity.title || entity.l1_summary || '',
            entity.insight || '',
            entity.status || 'pending',
            'chat_dump_extracted',
            JSON.stringify({
              source_type: 'chat_dump',
              confidence: entity.confidence || 0.7,
              extracted_type: entity.extracted_type || 'unknown',
              chunk_count: chunks.length,
            }),
          ]
        );
        created.push({
          uri,
          title: entity.title || entity.l1_summary,
          type: 'Note',
          domain: 'chat_dump',
          confidence: entity.confidence || 0.7,
        });
      }

      return ok(res, { created: created.length, entities: created });
    }
  }

  // ── NOTES LINK ────────────────────────────────────────────────
  if (resource === 'notes-link' || resource === 'notes-link-project') {
    if (req.method === 'POST') {
      const {
        note_uri,
        project_uri,
        relation_type = 'part_of',
      } = req.body || {};
      if (!note_uri) return err(res, 'note_uri required');
      if (!project_uri) return err(res, 'project_uri required');

      // Create link
      await db.execute(
        `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
         VALUES (?, ?, ?, ?)`,
        [
          note_uri,
          project_uri,
          relation_type,
          JSON.stringify({ source: 'notes_handler' }),
        ]
      );

      // Update note domain to match project
      const [projectRows] = await db.execute(
        'SELECT domain FROM rel_entities WHERE uri = ?',
        [project_uri]
      );
      if (projectRows.length > 0) {
        await db.execute(
          'UPDATE rel_entities SET domain = ?, updated_at = NOW() WHERE uri = ?',
          [projectRows[0].domain, note_uri]
        );
      }

      return ok(res, { success: true, link: relation_type });
    }
  }

  // ── NOTES SUGGEST ─────────────────────────────────────────
  if (resource === 'notes-suggest') {
    if (req.method === 'GET') {
      const { note_id } = req.query;
      if (!note_id) return err(res, 'note_id required');

      // Get note content
      const [noteRows] = await db.execute(
        'SELECT * FROM rel_entities WHERE uri = ?',
        [note_id]
      );
      if (!noteRows.length) return err(res, 'Note not found', 404);
      const note = noteRows[0];

      // Query all active Projects
      const [projects] = await db.execute(
        `SELECT * FROM rel_entities WHERE type = 'Project' AND status != 'archived'`
      );

      // Score each project
      const scored = projects.map((project) => ({
        ...project,
        score: calculateRelevanceScore(note, project),
      }));

      // Sort by score, return top 3
      scored.sort((a, b) => b.score - a.score);

      return ok(res, { suggestions: scored.slice(0, 3) });
    }
  }

  // ── NOTES AUTO LINK ─────────────────────────────────────────
  if (resource === 'notes-auto-link') {
    if (req.method === 'POST') {
      const { note_uri } = req.body || {};
      if (!note_uri) return err(res, 'note_uri required');

      // Get note content
      const [noteRows] = await db.execute(
        'SELECT * FROM rel_entities WHERE uri = ?',
        [note_uri]
      );
      if (!noteRows.length) return err(res, 'Note not found', 404);
      const note = noteRows[0];

      // Find related entities
      const related = await findRelatedEntities(note, db);

      // Create links for strong matches (score > 0.5)
      const linksCreated = [];
      for (const entity of related) {
        if (entity.score > 0.5) {
          await db.execute(
            `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)`,
            [
              note_uri,
              entity.uri,
              entity.relation_type,
              JSON.stringify({ score: entity.score, source: 'auto_link' }),
            ]
          );
          linksCreated.push(entity);
        }
      }

      return ok(res, {
        links_created: linksCreated.length,
        suggestions: related.filter((e) => e.score <= 0.5),
      });
    }
  }

  // ── NOTES SUGGEST LINKS ────────────────────────────────────────
  if (resource === 'notes-suggest-links') {
    if (req.method === 'GET') {
      const { note_uri } = req.query;
      if (!note_uri) return err(res, 'note_uri required');

      // Get note
      const [noteRows] = await db.execute(
        'SELECT * FROM rel_entities WHERE uri = ?',
        [note_uri]
      );
      if (!noteRows.length) return err(res, 'Note not found', 404);
      const note = noteRows[0];

      // Find related entities
      const related = await findRelatedEntities(note, db);

      // Return only weak suggestions (score <= 0.5)
      const suggestions = related.filter((e) => e.score <= 0.5);

      return ok(res, { suggestions });
    }
  }

  // ── NOTES LINK APPROVE ─────────────────────────────────────────
  if (resource === 'notes-link-approve') {
    if (req.method === 'POST') {
      const { note_uri, target_uri, relation_type } = req.body || {};
      if (!note_uri) return err(res, 'note_uri required');
      if (!target_uri) return err(res, 'target_uri required');
      if (!relation_type) return err(res, 'relation_type required');

      // Create the approved link
      await db.execute(
        `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)`,
        [
          note_uri,
          target_uri,
          relation_type,
          JSON.stringify({
            source: 'auto_link_approved',
            approved_at: new Date().toISOString(),
          }),
        ]
      );

      return ok(res, { success: true, link: relation_type });
    }
  }

  return null;
}

// ── HELPER FUNCTIONS ─────────────────────────────────────────────

function estimateLLMCost(text, prompt) {
  // Simple estimation: ~4 chars per token
  const chars = text.length;
  const tokens = Math.ceil(chars / 4);
  const costPerToken = 0.0001; // Simplified cost model
  return tokens * costPerToken;
}

function chunkText(text, size, overlap) {
  if (!text || text.length === 0) return [];
  const chunks = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + size));
    i += size - overlap;
  }
  return chunks;
}

function extractEntitiesFromChunk(chunk) {
  // Simplified extraction - in production uses LLM
  const lines = chunk.split('\n').filter((l) => l.trim());
  const entities = [];

  for (const line of lines) {
    // Extract simple patterns
    const patterns = [
      /([A-Z][a-z]+):\s*(.+)/, // Speaker: content
      /(\w+)\s+(task|action|idea|decision):\s*(.+)/i, // keyword: content
      /\[.*?\]\s*(.+)/, // [timestamp] content
    ];

    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match) {
        entities.push({
          title: match[1] || match[0].substring(0, 100),
          l1_summary: match[2] || match[0].substring(0, 200),
          confidence: 0.7,
          extracted_type: 'conversation_fragment',
        });
      }
    }
  }

  return entities;
}

function deduplicateBySimilarity(entities) {
  const unique = [];
  const seen = new Set();

  for (const entity of entities) {
    const key = (entity.title || entity.l1_summary || '').toLowerCase().trim();
    if (!seen.has(key) && key.length > 0) {
      seen.add(key);
      unique.push(entity);
    }
  }

  return unique;
}

function calculateRelevanceScore(note, project) {
  let score = 0;
  const noteText =
    `${note.l1_summary || ''} ${note.l2_insight || ''} ${note.content || ''}`.toLowerCase();
  const projectText =
    `${project.l1_summary || ''} ${project.name || ''} ${project.domain || ''}`.toLowerCase();

  // Domain match (30%)
  if (note.domain === project.domain) score += 0.3;

  // Content keyword overlap (40%)
  const words = (project.l1_summary || project.name || '')
    .toLowerCase()
    .split(/\s+/);
  for (const word of words) {
    if (word.length > 3 && noteText.includes(word)) score += 0.1;
  }

  return Math.min(score, 1.0);
}

async function findRelatedEntities(note, db) {
  const related = [];
  const noteText =
    `${note.l1_summary || ''} ${note.l2_insight || ''} ${note.content || ''}`.toLowerCase();

  // Find Projects with same domain
  const [projects] = await db.execute(
    `SELECT * FROM rel_entities WHERE type = 'Project' AND domain = ? AND uri != ?`,
    [note.domain, note.uri]
  );
  for (const project of projects) {
    related.push({
      uri: project.uri,
      type: project.type,
      name: project.name || project.l1_summary,
      score: 0.8,
      relation_type: 'part_of',
    });
  }

  // Find Notes with similar content
  const [notes] = await db.execute(
    `SELECT * FROM rel_entities WHERE type = 'Note' AND uri != ?`,
    [note.uri]
  );
  for (const other of notes) {
    const otherText =
      `${other.l1_summary || ''} ${other.l2_insight || ''} ${other.content || ''}`.toLowerCase();
    const similarity = calculateTextSimilarity(noteText, otherText);
    if (similarity > 0.3) {
      related.push({
        uri: other.uri,
        type: other.type,
        name: other.l1_summary,
        score: similarity,
        relation_type: 'relates_to',
      });
    }
  }

  // Find Tasks mentioned in content
  const taskMentions = note.l2_insight?.match(/task[:\s]+(\w+)/gi) || [];
  const seenTasks = new Set();
  for (const mention of taskMentions) {
    const taskName = mention.replace(/task[:\s]+/i, '').trim();
    if (!taskName || seenTasks.has(taskName)) continue;
    seenTasks.add(taskName);

    const [tasks] = await db.execute(
      `SELECT * FROM rel_entities WHERE type = 'Task' AND l1_summary LIKE ? AND uri != ?`,
      [`%${taskName}%`, note.uri]
    );
    for (const task of tasks) {
      related.push({
        uri: task.uri,
        type: task.type,
        name: task.l1_summary,
        score: 0.9,
        relation_type: 'generated_by',
      });
    }
  }

  return related;
}

function calculateTextSimilarity(text1, text2) {
  const words1 = new Set(text1.split(/\s+/).filter((w) => w.length > 3));
  const words2 = new Set(text2.split(/\s+/).filter((w) => w.length > 3));
  const intersection = [...words1].filter((w) => words2.has(w));
  const union = new Set([...words1, ...words2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}
