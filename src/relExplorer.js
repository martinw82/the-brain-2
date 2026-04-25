/**
 * REL Explorer - Graph Visualization Data
 * Phase 09-07
 *
 * Query and format REL data for react-force-graph
 * Visual states: active (green), stale (yellow), no-summary (orange), low (red)
 */

// Configuration
const DEFAULT_GRAPH_DEPTH = parseInt(process.env.DEFAULT_GRAPH_DEPTH) || 2;
const PRUNE_CONFIDENCE_THRESHOLD = 0.5;

/**
 * Node colors by state
 */
export const NODE_COLORS = {
  active: '#10B981', // Green - has summary + not stale
  stale: '#F59E0B', // Yellow - stale
  noSummary: '#F97316', // Orange - needs processing
  lowImportance: '#EF4444', // Red - user marked low
  orphan: '#6B7280', // Gray - no links
};

/**
 * Determine visual state for entity
 */
export function getVisualState(entity) {
  // Defensive: ensure entity exists
  if (!entity) return { state: 'noSummary', color: NODE_COLORS.noSummary };

  // Check user-tagged low importance
  const tags = entity.tags || [];
  if (tags.includes('low-importance')) {
    return { state: 'lowImportance', color: NODE_COLORS.lowImportance };
  }

  // Check stale (from 09-04 temporal governance)
  if (entity.stale_since) {
    return { state: 'stale', color: NODE_COLORS.stale };
  }

  // Check if has summary
  if (!entity.l1_summary || entity.l1_summary.length === 0) {
    return { state: 'noSummary', color: NODE_COLORS.noSummary };
  }

  // Active
  return { state: 'active', color: NODE_COLORS.active };
}

/**
 * Get graph data for visualization
 * @param {object} db - Database connection
 * @param {object} options - { focalUri, depth, hideStale, relationType, minConfidence }
 * @returns {Promise<object>} - { nodes: [], links: [] }
 */
export async function getGraphData(db, options = {}) {
  const focalUri = options.focalUri;
  const depth = options.depth || DEFAULT_GRAPH_DEPTH;
  const hideStale = options.hideStale !== false;
  const relationType = options.relationType || null;
  const minConfidence = options.minConfidence || null;

  let nodes, links;

  if (focalUri) {
    // Get subgraph around focal node
    const [nodeRows] = await db.execute(
      `SELECT re.uri, re.type, re.status, re.created_at, re.updated_at
       FROM rel_entities re
       WHERE re.uri = ?`,
      [focalUri]
    );

    if (nodeRows.length === 0) {
      return { nodes: [], links: [] };
    }

    // Get links within depth
    const [linkRows] = await db.execute(
      `WITH RECURSIVE rels AS (
        SELECT source_uri, target_uri, relation_type, confidence, 1 as depth
        FROM rel_entity_links
        WHERE source_uri = ? OR target_uri = ?
        UNION ALL
        SELECT l.source_uri, l.target_uri, l.relation_type, l.confidence, r.depth + 1
        FROM rel_entity_links l
        JOIN rels r ON l.source_uri = r.target_uri
        WHERE r.depth < ?
      )
      SELECT * FROM rels`,
      [focalUri, focalUri, depth]
    );

    links = linkRows
      .filter((l) => {
        if (relationType && l.relation_type !== relationType) return false;
        if (minConfidence && l.confidence < minConfidence) return false;
        return true;
      })
      .map((l) => ({
        source: l.source_uri,
        target: l.target_uri,
        type: l.relation_type,
        confidence: l.confidence,
      }));

    // Get unique nodes from links
    const uris = new Set([focalUri]);
    linkRows.forEach((l) => {
      if (!relationType || l.relation_type === relationType) {
        if (!minConfidence || l.confidence >= minConfidence) {
          uris.add(l.source_uri);
          uris.add(l.target_uri);
        }
      }
    });

    const [nodeRows2] = await db.execute(
      `SELECT re.uri, re.type, re.status, re.created_at, re.updated_at,
              GROUP_CONCAT(ret.tag) as tags
       FROM rel_entities re
       LEFT JOIN rel_entity_tags ret ON re.uri = ret.uri
       WHERE re.uri IN (${Array.from(uris)
         .map(() => '?')
         .join(',')})
       GROUP BY re.uri`,
      Array.from(uris)
    );

    nodes = nodeRows2.map((n) => {
      const visual = getVisualState(n);
      return {
        id: n.uri,
        label: n.uri.split('/').pop(),
        type: n.type || 'unknown',
        ...visual,
        uri: n.uri,
      };
    });
  } else {
    // Get all entities (limited for performance)
    const limitVal = Math.max(1, Math.min(100, options.limit || 100));
    const [nodeRows] = await db.execute(
      `SELECT re.uri, re.type, re.status, re.created_at, re.updated_at,
              GROUP_CONCAT(ret.tag) as tags
       FROM rel_entities re
       LEFT JOIN rel_entity_tags ret ON re.uri = ret.uri
       GROUP BY re.uri
       ORDER BY re.created_at DESC
       LIMIT ${limitVal}`
    );

    const [linkRows] = await db.execute(
      `SELECT * FROM rel_entity_links
       WHERE (? IS NULL OR relation_type = ?)
         AND (? IS NULL OR confidence >= ?)`,
      [relationType, relationType, minConfidence, minConfidence]
    );

    nodes = nodeRows.map((n) => {
      const visual = getVisualState(n);
      return {
        id: n.uri,
        label: n.uri.split('/').pop(),
        type: n.type || 'unknown',
        ...visual,
        uri: n.uri,
      };
    });

    links = linkRows.map((l) => ({
      source: l.source_uri,
      target: l.target_uri,
      type: l.relation_type,
      confidence: l.confidence,
    }));
  }

  // Filter if hideStale
  if (hideStale) {
    const filtered = nodes.filter((n) => n.state !== 'stale');
    const staleUris = new Set(
      nodes.filter((n) => n.state === 'stale').map((n) => n.uri)
    );
    links = links.filter(
      (l) => !staleUris.has(l.source) && !staleUris.has(l.target)
    );
    nodes = filtered;
  }

  return { nodes, links };
}

/**
 * Get stats for visualization
 */
export async function getGraphStats(db) {
  // Base entity count (always safe)
  const [[{ total }]] = await db.execute(
    'SELECT COUNT(*) as total FROM rel_entities'
  );

  // With summary count — try l1_summary, fallback to l0_summary if l1 missing, else 0
  let withSummary;
  try {
    const [[r]] = await db.execute(
      `SELECT COUNT(*) as c FROM rel_entities 
       WHERE (l1_summary IS NOT NULL AND l1_summary != '')`
    );
    withSummary = r.c;
  } catch {
    // Column may not exist — try l0_summary (pre-rename)
    try {
      const [[r2]] = await db.execute(
        `SELECT COUNT(*) as c FROM rel_entities 
         WHERE (l0_summary IS NOT NULL AND l0_summary != '')`
      );
      withSummary = r2.c;
    } catch {
      withSummary = 0;
    }
  }

  // Stale count — only if stale_since column exists
  let stale;
  try {
    const [[r]] = await db.execute(
      'SELECT COUNT(*) as c FROM rel_entities WHERE stale_since IS NOT NULL'
    );
    stale = r.c;
  } catch {
    stale = 0;
  }

  const noSummary = total - withSummary;

  // Low-importance tag count — always safe (tags table likely exists)
  let lowImportance;
  try {
    const [[r]] = await db.execute(
      "SELECT COUNT(DISTINCT uri) as c FROM rel_entity_tags WHERE tag = 'low-importance'"
    );
    lowImportance = r.c;
  } catch {
    lowImportance = 0;
  }

  return {
    total: total || 0,
    withSummary,
    stale,
    noSummary,
    lowImportance,
  };
}

/**
 * Get orphan entities (no incoming or outgoing links)
 */
export async function getOrphans(db, limit = 100) {
  const safeLimit = Math.max(1, Math.min(1000, parseInt(limit) || 100));
  const [rows] = await db.execute(
    `SELECT e.uri, e.type, e.status, e.created_at, e.updated_at,
            GROUP_CONCAT(ret.tag) as tags
     FROM rel_entities e
     LEFT JOIN rel_entity_tags ret ON e.uri = ret.uri
     WHERE e.uri NOT IN (
       SELECT source_uri FROM rel_entity_links
       UNION
       SELECT target_uri FROM rel_entity_links
     )
     GROUP BY e.uri
     ORDER BY e.created_at DESC
     LIMIT ${safeLimit}`
  );

  return rows.map((r) => ({
    uri: r.uri,
    type: r.type || 'unknown',
    l1_summary: r.l1_summary || '',
    tags: r.tags ? r.tags.split(',') : [],
    status: r.status || 'active',
    created_at: r.created_at,
  }));
}

/**
 * Get link pruning suggestions — low-confidence links or links to stale/orphan nodes
 */
export async function getLinkPruningSuggestions(
  db,
  confidenceThreshold = PRUNE_CONFIDENCE_THRESHOLD
) {
  let rows;
  try {
    [rows] = await db.execute(
      `SELECT l.*, 
              s.type as source_type, s.stale_since as source_stale, s.status as source_status,
              t.type as target_type, t.stale_since as target_stale, t.status as target_status
       FROM rel_entity_links l
       JOIN rel_entities s ON l.source_uri = s.uri
       JOIN rel_entities t ON l.target_uri = t.uri
       WHERE l.confidence < ?
          OR s.stale_since IS NOT NULL
          OR t.stale_since IS NOT NULL
          OR s.status = 'orphaned'
          OR t.status = 'orphaned'
       ORDER BY l.confidence ASC
       LIMIT 200`,
      [confidenceThreshold]
    );
  } catch (e) {
    // If stale_since column doesn't exist, fall back to orphan-only query
    if (
      e.message.includes('stale_since') ||
      e.message.includes('Unknown column')
    ) {
      [rows] = await db.execute(
        `SELECT l.*, 
                s.type as source_type, 0 as source_stale, s.status as source_status,
                t.type as target_type, 0 as target_stale, t.status as target_status
         FROM rel_entity_links l
         JOIN rel_entities s ON l.source_uri = s.uri
         JOIN rel_entities t ON l.target_uri = t.uri
         WHERE l.confidence < ?
            OR s.status = 'orphaned'
            OR t.status = 'orphaned'
         ORDER BY l.confidence ASC
         LIMIT 200`,
        [confidenceThreshold]
      );
    } else {
      throw e;
    }
  }

  return rows.map((r) => ({
    id: r.id,
    source_uri: r.source_uri,
    target_uri: r.target_uri,
    relation_type: r.relation_type,
    confidence: r.confidence,
    source_type: r.source_type || 'unknown',
    target_type: r.target_type || 'unknown',
    source_stale: !!r.source_stale,
    target_stale: !!r.target_stale,
    source_orphan: r.source_status === 'orphaned',
    target_orphan: r.target_status === 'orphaned',
    reason:
      r.confidence < confidenceThreshold
        ? 'low confidence'
        : r.source_stale || r.target_stale
          ? 'connects to stale node'
          : 'connects to orphan',
  }));
}

/**
 * Compute overall health score (0-100)
 */
export function getHealthScore(graphStats, orphanCount) {
  const { total, withSummary, stale, lowImportance } = graphStats;

  if (!total) return 100;

  // Weights
  const SUMMARY_WEIGHT = 0.35; // more summaries = healthier
  const STALE_WEIGHT = 0.25; // fewer stale = healthier
  const ORPHAN_WEIGHT = 0.2; // fewer orphans = healthier
  const LOWIMP_WEIGHT = 0.1; // fewer low-importance = healthier

  const summaryPct = (withSummary / total) * 100;
  const stalePct = total > 0 ? (stale / total) * 100 : 0;
  const orphanPct = total > 0 ? (orphanCount / total) * 100 : 0;
  const lowImpPct = total > 0 ? (lowImportance / total) * 100 : 0;

  const score =
    summaryPct * SUMMARY_WEIGHT +
    (100 - stalePct) * STALE_WEIGHT +
    (100 - orphanPct) * ORPHAN_WEIGHT +
    (100 - lowImpPct) * LOWIMP_WEIGHT;

  return Math.round(score);
}
