// Handler for REL Explorer: graph stats, health report, orphan analysis, link pruning suggestions
import {
  getGraphData,
  getGraphStats,
  getOrphans,
  getLinkPruningSuggestions,
  getHealthScore,
} from '../../../src/relExplorer.js';

export default async function handleRelExplorer(req, res, { db, ok, err }) {
  const { action } = req.query;

  try {
    // ── GRAPH STATS & HEALTH SCORE ─────────────────────────────
    if (!action || action === 'health') {
      const stats = await getGraphStats(db);
      const orphanCount = (await getOrphans(db, 1000)).length;

      // Get total link count
      const [linkRows] = await db.execute(
        'SELECT COUNT(*) as cnt FROM rel_entity_links'
      );
      const linkCount = linkRows[0]?.cnt || 0;

      const healthScore = getHealthScore(stats, orphanCount);

      return ok(res, {
        stats,
        orphanCount,
        linkCount,
        healthScore,
        grade: healthScore >= 80 ? 'good' : healthScore >= 60 ? 'fair' : 'poor',
      });
    }

    // ── ORPHAN ANALYSIS ────────────────────────────────────────
    if (action === 'orphans') {
      const limit = parseInt(req.query.limit) || 100;
      const orphans = await getOrphans(db, limit);
      return ok(res, { orphans, count: orphans.length });
    }

    // ── LINK PRUNING SUGGESTIONS ───────────────────────────────
    if (action === 'prune') {
      const threshold = parseFloat(req.query.threshold) || 0.5;
      const suggestions = await getLinkPruningSuggestions(db, threshold);
      return ok(res, { suggestions, count: suggestions.length });
    }

    // ── GRAPH DATA (with filters) ──────────────────────────────
    if (action === 'graph') {
      const focalUri = req.query.focalUri || null;
      const depth = parseInt(req.query.depth) || 2;
      const hideStale = req.query.hideStale !== 'false';
      const relationType = req.query.relationType || null;
      const minConfidence = req.query.minConfidence
        ? parseFloat(req.query.minConfidence)
        : null;
      const limit = parseInt(req.query.limit) || 100;

      const { nodes, links } = await getGraphData(db, {
        focalUri,
        depth,
        hideStale,
        relationType,
        minConfidence,
        limit,
      });

      return ok(res, {
        nodes,
        links,
        nodeCount: nodes.length,
        linkCount: links.length,
      });
    }

    return err(res, 'invalid action', 400);
  } catch (e) {
    console.error('[rel-explorer] ERROR:', e.message);
    console.error('[rel-explorer] STACK:', e.stack);
    return err(res, e.message, 500);
  }
}
