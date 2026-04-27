// Handler for rel-approve — approve or dismiss an entity (with optional edits)

export default async function handleRelApprove(req, res, { db, userId, ok, err }) {
  const { action, uri, ...edits } = req.body || {};

  if (!action || !uri) return err(res, 'action and uri required');

  if (action !== 'approve' && action !== 'dismiss') {
    return err(res, "action must be 'approve' or 'dismiss'", 400);
  }

  // Build update set
  const updates = [];
  const values = [];

  if (action === 'approve') {
    updates.push('status = ?');
    values.push('approved');
    // Apply edits if any
    if (edits.project_uri) {
      updates.push('metadata = JSON_SET(COALESCE(metadata, \'{}\'), \'$.project_uri\', ?)');
      values.push(edits.project_uri);
    }
    if (edits.name !== undefined) {
      updates.push('name = ?');
      values.push(edits.name);
    }
    if (edits.l2_insight !== undefined) {
      updates.push('l2_insight = ?');
      values.push(edits.l2_insight);
    }
  } else if (action === 'dismiss') {
    updates.push('status = ?');
    values.push('dismissed');
  }

  if (updates.length === 0) return err(res, 'No fields to update', 400);

  values.push(uri);

  try {
    const [result] = await db.execute(
      `UPDATE rel_entities SET ${updates.join(', ')} WHERE uri = ?`,
      values
    );

    if (result.affectedRows === 0) {
      return err(res, 'Entity not found or already processed', 404);
    }

    return ok(res, { success: true, uri, action });
  } catch (e) {
    throw e;
  }
}