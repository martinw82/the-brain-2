// Competition Pipeline handler for W1-03
// Wires competition agents to produce Campaign, Task, Metric entities

import crypto from 'crypto';

export default async function handleCompetitionPipeline(
  req,
  res,
  { db, userId, ok, err }
) {
  const { resource, id } = req.query;

  // POST: start competition hunt
  if (resource === 'competition-hunt' && req.method === 'POST') {
    const { prize_amount, deadlines, platforms } = req.body || {};

    // Create Campaign entity for this hunt
    const campaignUri = `campaign:comp-${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Campaign', 'competition', ?, 'active', ?)`,
      [
        campaignUri,
        `Competition hunt ${new Date().toISOString().split('T')[0]}`,
        JSON.stringify({
          prize_amount,
          deadline_filter: deadlines,
          platforms,
          created_via: 'competition-hunt',
        }),
      ]
    );

    // Create Task for the hunt
    const taskUri = `task:comp-${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Task', 'action_item', ?, 'pending', ?)`,
      [
        taskUri,
        'Run competition research',
        JSON.stringify({ campaign_uri: campaignUri }),
      ]
    );

    // Link Campaign → Task
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'has_action')`,
      [campaignUri, taskUri]
    );

    return ok(res, {
      success: true,
      campaign: campaignUri,
      task: taskUri,
    });
  }

  // GET: competition results
  if (resource === 'competition-hunt' && req.method === 'GET') {
    const [campaigns] = await db.execute(
      `SELECT * FROM rel_entities 
       WHERE type = 'Campaign' AND domain = 'competition' 
       ORDER BY created_at DESC LIMIT 10`
    );

    return ok(res, { campaigns, count: campaigns.length });
  }

  return null;
}
