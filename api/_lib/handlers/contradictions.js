// Contradiction endpoints: GET entity contradictions, POST resolve

import crypto from 'crypto';
import DeduplicationEngine from '../../../src/deduplicationEngine.js';

// GET /api/data?resource=entity-contradictions&uri=<> (list pending contradictions for an entity)
export async function handleEntityContradictions(req, res, { db, ok, err }) {
  if (req.method !== 'GET') return err(res, 'GET only', 405);
  const { uri } = req.query;
  if (!uri) return err(res, 'uri required', 400);
  const [rows] = await db.execute(
    `SELECT * FROM entity_contradictions 
     WHERE (entity_a_uri = ? OR entity_b_uri = ?) 
       AND resolution_status = 'pending'
     ORDER BY created_at DESC`,
    [uri, uri]
  );
  return ok(res, { contradictions: rows });
}

// POST /api/data?resource=resolve-contradiction (resolves a contradiction)
export async function handleResolveContradiction(req, res, { db, ok, err }) {
  if (req.method !== 'POST') return err(res, 'POST required', 405);
  const { contradiction_id, resolution_strategy, resolution_notes } = req.body;
  if (!contradiction_id || !resolution_strategy) {
    return err(res, 'contradiction_id and resolution_strategy required', 400);
  }

  // Load pending contradiction
  const [contraRows] = await db.execute(
    `SELECT * FROM entity_contradictions WHERE id = ? AND resolution_status = 'pending'`,
    [contradiction_id]
  );
  if (contraRows.length === 0) {
    return err(res, 'Contradiction not found or already resolved', 404);
  }
  const contra = contraRows[0];
  const { entity_a_uri: aUri, entity_b_uri: bUri } = contra;

  await db.execute('START TRANSACTION');
  try {
    // Update contradiction record
    await db.execute(
      `UPDATE entity_contradictions 
       SET resolution_status = 'resolved', resolution_strategy = ?, resolution_notes = ?, resolved_at = NOW()
       WHERE id = ?`,
      [resolution_strategy, resolution_notes || null, contradiction_id]
    );

    // Apply resolution to entities
    switch (resolution_strategy) {
      case 'keep_a':
        await db.execute(
          `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
          [bUri]
        );
        break;
      case 'keep_b':
        await db.execute(
          `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
          [aUri]
        );
        break;
      case 'merge':
        // Fetch both entities
        const [ents] = await db.execute(
          `SELECT * FROM rel_entities WHERE uri IN (?, ?)`,
          [aUri, bUri]
        );
        const existing = ents.find(e => e.uri === aUri);
        const incoming =ents.find(e => e.uri === bUri);
        if (!existing || !incoming) {
          throw new Error('One or both entities not found');
        }
        const dedupEngine = new DeduplicationEngine();
        // Perform merge (keep A, absorb B's data)
        await dedupEngine.performMerge(db, existing, incoming, 'manual', 1.0);
        // Orphan B
        await db.execute(
          `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
          [bUri]
        );
        break;
      case 'dismiss_both':
        await db.execute(
          `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri IN (?, ?)`,
          [aUri, bUri]
        );
        break;
      case 'ignore':
        // No entity changes
        break;
      default:
        throw new Error(`Unknown resolution strategy: ${resolution_strategy}`);
    }

    await db.execute('COMMIT');
    return ok(res, { success: true });
  } catch (e) {
    await db.execute('ROLLBACK');
    console.error('Resolve contradiction error:', e);
    return err(res, 'Resolution failed: ' + e.message, 500);
  }
}

export default {
  handleEntityContradictions,
  handleResolveContradiction,
};
