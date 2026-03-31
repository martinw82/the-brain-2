import crypto from 'crypto';

export default async function handleNotifications(
  req,
  res,
  { db, userId, ok, err }
) {
  const { resource, id: resourceId, action } = req.query;

  if (resource === 'notifications') {
    if (req.method === 'GET') {
      const { unread_only, limit } = req.query;
      const limitNum = Math.min(Math.max(parseInt(limit) || 50, 1), 200);
      let query = 'SELECT * FROM notifications WHERE user_id = ?';
      const params = [userId];

      if (unread_only === 'true') {
        query += ' AND `read` = 0';
      }
      query += ` ORDER BY created_at DESC LIMIT ${limitNum}`;

      const [rows] = await db.execute(query, params);
      return ok(res, { notifications: rows });
    }

    if (req.method === 'POST') {
      const { type, message, action_url } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO notifications (id, user_id, type, message, action_url) VALUES (?, ?, ?, ?, ?)',
        [id, userId, type || 'info', message || '', action_url || null]
      );
      return ok(res, { success: true, id }, 201);
    }

    if (req.method === 'PUT' && resourceId) {
      await db.execute(
        'UPDATE notifications SET `read` = 1 WHERE id = ? AND user_id = ?',
        [resourceId, userId]
      );
      return ok(res, { success: true });
    }
    
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM notifications WHERE id = ? AND user_id = ?', [resourceId, userId]);
      return ok(res, { success: true });
    }
  }
  
  if (resource === 'notification-check' && req.method === 'GET') {
    return ok(res, { has_notifications: false, count: 0 });
  }

  return null;
}

    if (req.method === 'DELETE' && resourceId) {
      await db.execute(
        'DELETE FROM notifications WHERE id = ? AND user_id = ?',
        [resourceId, userId]
      );
      return ok(res, { success: true });
    }
  }

  if (resource === 'notification-check' && req.method === 'GET') {
    // Return notification triggers/checks
    return ok(res, { has_notifications: false, count: 0 });
  }

  return null;
}
