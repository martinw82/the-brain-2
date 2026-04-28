// Handler for synthesis-status — returns aggregated data for dashboard widget

export default async function handleSynthesisStatus(req, res, { db, userId, ok, err }) {
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405);

  try {
    // Get pending synthesis count (Chats with status='pending_synthesis')
    const [pendingSynthesisResult] = await db.execute(
      `SELECT COUNT(*) as count FROM rel_entities WHERE type='Chat' AND status='pending_synthesis'`
    );
    const pendingSynthesis = pendingSynthesisResult[0]?.count || 0;

    // Get pending review count (entities with status='pending_review')
    const [pendingReviewResult] = await db.execute(
      `SELECT COUNT(*) as count FROM rel_entities WHERE status='pending_review'`
    );
    const pendingReview = pendingReviewResult[0]?.count || 0;

    // Get most recent synthesis run
    const [lastRunResult] = await db.execute(
      `SELECT TIMESTAMPDIFF(MINUTE, MAX(created_at), NOW()) as minutes_ago FROM synthesis_audit`
    );
    const lastRunAgoMinutes = lastRunResult[0]?.minutes_ago;
    const lastRunAgo = lastRunAgoMinutes !== null && lastRunAgoMinutes >= 0 
      ? lastRunAgoMinutes 
      : null;

    // Get today's cost estimate from synthesis_audit
    const [todayCostResult] = await db.execute(
      `SELECT COALESCE(SUM(estimated_cost_usd), 0) as today_cost FROM synthesis_audit WHERE DATE(created_at) = CURDATE()`
    );
    const todayCost = parseFloat(todayCostResult[0]?.today_cost || 0);

    // Get user's daily cost cap setting (default 5.00)
    let dailyCap = 5.00;
    if (userId) {
      const [settingsResult] = await db.execute(`
        SELECT metadata FROM rel_entities
        WHERE type='Note' AND domain='settings' AND metadata->>'$.user_id' = ?
        LIMIT 1
      `, [userId]);
      
      if (settingsResult[0] && settingsResult[0].metadata) {
        try {
          const settings = JSON.parse(settingsResult[0].metadata);
          if (settings.daily_cost_cap_usd !== undefined) {
            dailyCap = parseFloat(settings.daily_cost_cap_usd);
          }
        } catch (e) {
          console.error('[SynthesisStatus] Failed to parse settings metadata:', e.message);
        }
      }
    }

    // Calculate if cost is near cap (80% threshold)
    const costNearCap = dailyCap > 0 && (todayCost / dailyCap) > 0.8;

    // Check if backlog is high (>20 items)
    const backlogHigh = pendingReview > 20;

    return ok(res, {
      pending_synthesis: pendingSynthesis,
      pending_review: pendingReview,
      last_run_ago_minutes: lastRunAgo,
      today_cost_usd: todayCost,
      daily_cap_usd: dailyCap,
      cost_near_cap: costNearCap,
      backlog_high: backlogHigh
    });
  } catch (e) {
    console.error('[SynthesisStatus] Error:', e.message);
    return err(res, 'Failed to fetch synthesis status', 500);
  }
}