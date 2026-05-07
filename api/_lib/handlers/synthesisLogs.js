// Handler for synthesis_logs — read-only diagnostics for synthesis worker runs

export default async function handleSynthesisLogs(req, res, { db, userId, ok, err }) {
  if (req.method !== 'GET') return err(res, 'Method not allowed', 405);

  const { chat_uri, uri, limit = 50 } = req.query;
  const filterUri = chat_uri || uri;

  if (!filterUri) return err(res, 'chat_uri or uri parameter required', 400);

  try {
    const safeLimit = Math.max(1, Math.min(100, parseInt(limit) || 50));
    const [rows] = await db.execute(
      `SELECT * FROM synthesis_logs WHERE chat_uri = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
      [filterUri]
    );
    return ok(res, { logs: rows, count: rows.length });
  } catch (e) {
    if (e.message.includes('Table') && e.message.includes("doesn't exist")) {
      return ok(res, { logs: [], count: 0 });
    }
    throw e;
  }
}