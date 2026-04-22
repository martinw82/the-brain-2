// Content Factory handler for W1-02
// Wires content agents to produce Asset + Note entities

import crypto from 'crypto';

export default async function handleContentFactory(
  req,
  res,
  { db, userId, ok, err }
) {
  const { resource, id } = req.query;

  // POST: start content factory pipeline
  if (resource === 'content-factory' && req.method === 'POST') {
    const { content_type, topic, target_audience } = req.body || {};

    if (!topic) return err(res, 'topic required');
    if (!content_type) return err(res, 'content_type required');

    // Create campaign for this run
    const campaignUri = `campaign:cf-${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Campaign', 'content', ?, 'active', ?)`,
      [
        campaignUri,
        `Content Factory: ${topic}`,
        JSON.stringify({
          content_type,
          topic,
          target_audience,
          created_via: 'content-factory',
        }),
      ]
    );

    return ok(res, {
      success: true,
      campaign: campaignUri,
      workflow: 'content-factory',
      inputs: { content_type, topic, target_audience },
    });
  }

  // GET: get content factory status
  if (resource === 'content-factory' && req.method === 'GET') {
    const { campaign_uri } = req.query;

    if (!campaign_uri) return err(res, 'campaign_uri required');

    const [rows] = await db.execute(
      'SELECT * FROM rel_entities WHERE uri = ?',
      [campaign_uri]
    );

    if (!rows.length) return err(res, 'Campaign not found', 404);

    // Get related assets
    const [links] = await db.execute(
      `SELECT * FROM rel_entity_links 
       WHERE from_uri = ? AND relation_type = 'part_of'`,
      [campaign_uri]
    );

    const assets = links.filter((l) => l.to_uri?.startsWith('asset:'));

    return ok(res, {
      campaign: rows[0],
      assets: assets,
      asset_count: assets.length,
    });
  }

  return null;
}
