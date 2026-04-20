/**
 * Temporal Governance & Conflict Detection
 * Phase 09-04
 *
 * - Temporal validity (valid_from, valid_until)
 * - Stale detection (type-based)
 * - Conflict detection (hybrid: rule-based + LLM)
 */

import { queryGraph } from './entityGraph.js';

// Configuration
const DEFAULT_STALE_THRESHOLD_DAYS =
  parseInt(process.env.STALE_THRESHOLD_DAYS) || 90;

/**
 * Type categories for stale detection
 */
export const TYPE_TEMPORAL = {
  // time-sensitive = can go stale after threshold
  'time-sensitive': ['Conversation', 'Note', 'Outcome', 'task', 'workflow'],
  // eternal = never auto-stale
  eternal: ['Guideline', 'Decision', 'Asset', 'file', 'agent'],
};

export function isTimeSensitive(type) {
  return TYPE_TEMPORAL['time-sensitive'].includes(type);
}

export function isEternal(type) {
  return TYPE_TEMPORAL['eternal'].includes(type);
}

/**
 * Get entities that are stale (time-sensitive + old)
 */
export async function getStaleEntities(db, options = {}) {
  const thresholdDays = options.thresholdDays || DEFAULT_STALE_THRESHOLD_DAYS;
  const [rows] = await db.execute(
    `SELECT * FROM rel_entities 
     WHERE temporal_type = 'time-sensitive'
     AND stale_since IS NULL
     AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
     LIMIT 100`,
    [thresholdDays]
  );
  return rows;
}

/**
 * Flag entities as stale
 */
export async function flagStaleEntities(db, options = {}) {
  const thresholdDays = options.thresholdDays || DEFAULT_STALE_THRESHOLD_DAYS;

  const [result] = await db.execute(
    `UPDATE rel_entities 
     SET stale_since = NOW(), status = 'stale'
     WHERE temporal_type = 'time-sensitive'
     AND stale_since IS NULL
     AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [thresholdDays]
  );

  return { flagged: result.affectedRows };
}

/**
 * Rule-based conflict detection
 * Returns array of { source, target, reason }
 */
export async function detectRuleConflicts(db, entityUri) {
  const conflicts = [];

  // Get entity to check
  const [rows] = await db.execute(`SELECT * FROM rel_entities WHERE uri = ?`, [
    entityUri,
  ]);

  if (rows.length === 0) return conflicts;

  const entity = rows[0];
  const type = entity.type;
  const metadata = entity.metadata ? JSON.parse(entity.metadata) : {};
  const l0 = entity.l1_summary || '';

  // Rule 1: Outcome:failed + active Guideline = conflict
  if (
    type === 'Outcome' &&
    (l0.toLowerCase().includes('failed') || metadata.status === 'failed')
  ) {
    // Check for active guidelines on related topic
    const [guidelines] = await db.execute(
      `SELECT re.* FROM rel_entities re
       JOIN rel_entity_links rel ON re.uri = rel.target_uri
       WHERE re.type = 'Guideline' 
       AND re.status = 'active'
       AND rel.source_uri = ?
       AND (rel.valid_until IS NULL OR rel.valid_until > NOW())`,
      [entityUri]
    );

    if (guidelines.length > 0) {
      conflicts.push({
        type: 'outcome_vs_guideline',
        reason: 'Failed outcome conflicts with active guideline',
        conflictingWith: guidelines.map((g) => g.uri),
      });
    }
  }

  // Rule 2: Explicit opposite decisions
  if (type === 'Decision') {
    const [opposites] = await db.execute(
      `SELECT re.* FROM rel_entities re
       WHERE re.type = 'Decision'
       AND re.uri != ?
       AND re.status = 'active'
       AND re.uri LIKE CONCAT('%', SUBSTRING(?, LENGTH(re.uri) - LOCATION('.', REVERSE(re.uri)) + 1)`,
      [entityUri, entityUri]
    );

    // Simple opposite check (v1 vs v2, yes vs no, etc.)
    if (
      l0.toLowerCase().includes('not ') ||
      l0.toLowerCase().includes("don't")
    ) {
      conflicts.push({
        type: 'explicit_opposite',
        reason: 'May contradict earlier decision',
        conflictingWith: opposites.map((o) => o.uri),
      });
    }
  }

  return conflicts;
}

/**
 * Full conflict check (hybrid: rule + LLM optional)
 */
export async function checkConflicts(db, entityUri, options = {}) {
  const useLLM = options.llm === true;
  const conflicts = await detectRuleConflicts(db, entityUri);

  // If rule-based found conflict, no need for LLM
  if (conflicts.length > 0 && !useLLM) {
    return { conflicts, source: 'rule-based' };
  }

  // LLM check (placeholder - would call LLM in production)
  if (useLLM) {
    // Would analyze entity against full context
    // This is expensive - only use when flagged
    return {
      conflicts,
      source: 'llm',
      note: 'LLM conflict check not implemented - placeholder',
    };
  }

  return { conflicts: [], source: 'none' };
}

/**
 * Query entities respecting temporal bounds
 */
export async function queryWithTemporal(db, filters = {}) {
  let query = `
    SELECT re.* FROM rel_entities re
    LEFT JOIN rel_entity_links rel ON re.uri = rel.target_uri
    WHERE re.status != 'orphaned'
  `;
  const params = [];

  // Temporal filter
  if (filters.excludeStale) {
    query += ` AND (re.stale_since IS NULL OR re.stale_since > NOW())`;
  }

  // Temporal bounds on links
  query += ` AND (
    rel.valid_from IS NULL 
    OR rel.valid_from <= NOW()
  ) AND (
    rel.valid_until IS NULL 
    OR rel.valid_until > NOW()
  )`;

  if (filters.type) {
    query += ' AND re.type = ?';
    params.push(filters.type);
  }

  const limitVal = Math.max(1, Math.min(100, filters.limit || 50));
  query += ` ORDER BY re.created_at DESC LIMIT ${limitVal}`;

  const [rows] = await db.execute(query, params);
  return rows;
}

/**
 * Set temporal bounds on a link
 */
export async function setTemporalBounds(
  db,
  sourceUri,
  targetUri,
  validFrom,
  validUntil
) {
  await db.execute(
    `UPDATE rel_entity_links 
     SET valid_from = ?, valid_until = ?
     WHERE source_uri = ? AND target_uri = ?`,
    [validFrom, validUntil, sourceUri, targetUri]
  );
}
