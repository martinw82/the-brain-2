/**
 * REL Explorer - Graph Visualization Data
 * Phase 09-07
 *
 * Query and format REL data for react-force-graph
 * Visual states: active (green), stale (yellow), no-summary (orange), low (red)
 */

import { queryGraph } from './entityGraph.js';

// Configuration
const DEFAULT_GRAPH_DEPTH = parseInt(process.env.DEFAULT_GRAPH_DEPTH) || 2;

/**
 * Node colors by state
 */
export const NODE_COLORS = {
  active: '#10B981', // Green - has summary + not stale
  stale: '#F59E0B', // Yellow - stale
  noSummary: '#F97316', // Orange - needs processing
  lowImportance: '#EF4444', // Red - user marked low
};

/**
 * Determine visual state for entity
 */
export function getVisualState(entity) {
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
 * @param {object} options - { focalUri, depth, hideStale }
 * @returns {Promise<object>} - { nodes: [], links: [] }
 */
export async function getGraphData(db, options = {}) {
  const focalUri = options.focalUri;
  const depth = options.depth || DEFAULT_GRAPH_DEPTH;
  const hideStale = options.hideStale !== false;

  let nodes, links;

  if (focalUri) {
    // Get subgraph around focal node
    const [nodeRows] = await db.execute(
      `SELECT re.* FROM rel_entities re
       WHERE re.uri = ?`,
      [focalUri]
    );

    if (nodeRows.length === 0) {
      return { nodes: [], links: [] };
    }

    // Get links within depth
    const [linkRows] = await db.execute(
      `WITH RECURSIVE rels AS (
        SELECT source_uri, target_uri, relation_type, 1 as depth
        FROM rel_entity_links
        WHERE source_uri = ? OR target_uri = ?
        UNION ALL
        SELECT l.source_uri, l.target_uri, l.relation_type, r.depth + 1
        FROM rel_entity_links l
        JOIN rels r ON l.source_uri = r.target_uri
        WHERE r.depth < ?
      )
      SELECT * FROM rels`,
      [focalUri, focalUri, depth]
    );

    links = linkRows.map((l) => ({
      source: l.source_uri,
      target: l.target_uri,
      type: l.relation_type,
    }));

    // Get unique nodes from links
    const uris = new Set([focalUri]);
    linkRows.forEach((l) => {
      uris.add(l.source_uri);
      uris.add(l.target_uri);
    });

    const [nodeRows2] = await db.execute(
      `SELECT re.*, GROUP_CONCAT(ret.tag) as tags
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
        type: n.type,
        ...visual,
        uri: n.uri,
      };
    });
  } else {
    // Get all entities (limited for performance)
    const limitVal = Math.max(1, Math.min(100, options.limit || 100));

    const [nodeRows] = await db.execute(
      `SELECT re.*, GROUP_CONCAT(ret.tag) as tags
       FROM rel_entities re
       LEFT JOIN rel_entity_tags ret ON re.uri = ret.uri
       WHERE re.status != 'orphaned'
       GROUP BY re.uri
       ORDER BY re.created_at DESC
       LIMIT ${limitVal}`
    );

    const [linkRows] = await db.execute(
      `SELECT * FROM rel_entity_links 
       LIMIT ${limitVal}`
    );

    nodes = nodeRows.map((n) => {
      const visual = getVisualState(n);
      return {
        id: n.uri,
        label: n.uri.split('/').pop(),
        type: n.type,
        ...visual,
        uri: n.uri,
      };
    });

    links = linkRows.map((l) => ({
      source: l.source_uri,
      target: l.target_uri,
      type: l.relation_type,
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
  const [rows] = await db.execute(
    `SELECT 
       SUM(CASE WHEN l1_summary IS NOT NULL AND l1_summary != '' THEN 1 ELSE 0 END) as withSummary,
       SUM(CASE WHEN stale_since IS NOT NULL THEN 1 ELSE 0 END) as stale,
       SUM(CASE WHEN l1_summary IS NULL OR l1_summary = '' THEN 1 ELSE 0 END) as noSummary,
       (SELECT COUNT(*) FROM rel_entity_tags WHERE tag = 'low-importance') as lowImportance,
       COUNT(*) as total
     FROM rel_entities`
  );

  const stats = rows[0];
  return {
    total: stats.total,
    withSummary: parseInt(stats.withSummary || 0),
    stale: parseInt(stats.stale || 0),
    noSummary: parseInt(stats.noSummary || 0),
    lowImportance: parseInt(stats.lowImportance || 0),
  };
}
