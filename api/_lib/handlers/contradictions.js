// Contradiction endpoints: GET entity contradictions, list all pending, POST resolve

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

// GET /api/data?resource=pending-contradictions (list ALL pending contradictions with entity names)
export async function handlePendingContradictions(req, res, { db, ok, err }) {
  if (req.method !== 'GET') return err(res, 'GET only', 405);
  const [rows] = await db.execute(
    `SELECT c.*,
            a.name AS entity_a_name, a.type AS entity_a_type,
            b.name AS entity_b_name, b.type AS entity_b_type
     FROM entity_contradictions c
     LEFT JOIN rel_entities a ON a.uri = c.entity_a_uri
     LEFT JOIN rel_entities b ON b.uri = c.entity_b_uri
     WHERE c.resolution_status = 'pending'
     ORDER BY c.created_at DESC`
  );
  return ok(res, { contradictions: rows, count: rows.length });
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

  const isRelUri = (uri) =>
    typeof uri === 'string' && uri.startsWith('brain://');

  await db.beginTransaction();
  try {
    // Update contradiction record
    await db.execute(
      `UPDATE entity_contradictions 
       SET resolution_status = 'resolved', resolution_strategy = ?, resolution_notes = ?, resolved_at = NOW()
       WHERE id = ?`,
      [resolution_strategy, resolution_notes || null, contradiction_id]
    );

    // Apply resolution to rel_entities only (task:/chat: URIs have no rel_entities row)
    switch (resolution_strategy) {
      case 'keep_a':
        if (isRelUri(bUri)) {
          await db.execute(
            `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
            [bUri]
          );
        }
        break;
      case 'keep_b':
        if (isRelUri(aUri)) {
          await db.execute(
            `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
            [aUri]
          );
        }
        break;
      case 'merge':
        if (!isRelUri(aUri) || !isRelUri(bUri)) {
          // e.g. task vs task — mark resolved only; no REL merge possible
          break;
        }
        const [ents] = await db.execute(
          `SELECT * FROM rel_entities WHERE uri IN (?, ?)`,
          [aUri, bUri]
        );
        const existing = ents.find((e) => e.uri === aUri);
        const incoming = ents.find((e) => e.uri === bUri);
        if (!existing || !incoming) {
          throw new Error('One or both entities not found');
        }
        const dedupEngine = new DeduplicationEngine();
        await dedupEngine.performMerge(db, existing, incoming, 'exact', 1.0);
        await db.execute(
          `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri = ?`,
          [bUri]
        );
        break;
      case 'dismiss_both':
        if (isRelUri(aUri) && isRelUri(bUri)) {
          await db.execute(
            `UPDATE rel_entities SET status = 'orphaned', status_detail = 'dismissed' WHERE uri IN (?, ?)`,
            [aUri, bUri]
          );
        }
        break;
      case 'ignore':
        break;
      default:
        throw new Error(`Unknown resolution strategy: ${resolution_strategy}`);
    }

    await db.commit();
    return ok(res, { success: true });
  } catch (e) {
    await db.rollback();
    console.error('Resolve contradiction error:', e);
    return err(res, 'Resolution failed: ' + e.message, 500);
  }
}

export default {
  handleEntityContradictions,
  handleResolveContradiction,
};
