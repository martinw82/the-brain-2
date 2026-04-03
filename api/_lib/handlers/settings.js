// AI Provider Settings Handler
import { encryptApiKey } from '../crypto.js';

export default async function handleSettings(
  req,
  res,
  { db, userId, ok, err }
) {
  const { resource, providers: listProviders } = req.query;

  // ── GENERAL SETTINGS (users.settings JSON column) ─────────
  if (resource === 'settings') {
    if (req.method === 'GET') {
      if (!userId) return ok(res, { settings: {} });
      try {
        const [rows] = await db.execute(
          'SELECT settings FROM users WHERE id = ?',
          [userId]
        );
        const settings = rows[0]?.settings
          ? typeof rows[0].settings === 'string'
            ? JSON.parse(rows[0].settings)
            : rows[0].settings
          : {};
        return ok(res, { settings });
      } catch (e) {
        console.error('[Settings] GET error:', e.message);
        return ok(res, { settings: {} });
      }
    }
    if (req.method === 'PUT') {
      if (!userId) return err(res, 'Unauthorised', 401);
      try {
        const [rows] = await db.execute(
          'SELECT settings FROM users WHERE id = ?',
          [userId]
        );
        let existing = rows[0]?.settings
          ? typeof rows[0].settings === 'string'
            ? JSON.parse(rows[0].settings)
            : rows[0].settings
          : {};
        const merged = { ...existing, ...req.body };
        await db.execute('UPDATE users SET settings = ? WHERE id = ?', [
          JSON.stringify(merged),
          userId,
        ]);
        return ok(res, { success: true, settings: merged });
      } catch (e) {
        console.error('[Settings] PUT error:', e.message);
        return err(res, 'Failed to save settings', 500);
      }
    }
    return err(res, 'Method not allowed', 405);
  }

  // ── OUTREACH LOG (stub — returns empty) ───────────────────
  if (resource === 'outreach-log') {
    return ok(res, { logs: [] });
  }

  // ── AI METADATA SUGGESTIONS (stub — returns empty) ────────
  if (resource === 'ai-metadata-suggestions') {
    return ok(res, { suggestions: [] });
  }

  // ── USER AI SETTINGS (provider configuration) ────────────
  if (resource !== 'user-ai-settings') return null;

  // GET: return current settings + provider list
  if (req.method === 'GET') {
    try {
      const [rows] = await db.execute(
        'SELECT provider, model, api_key_encrypted FROM user_ai_settings WHERE user_id = ?',
        [userId]
      );
      const settings = rows[0] || {
        provider: 'openrouter',
        model: 'meta-llama/llama-3.3-70b-instruct:free',
      };
      return ok(res, { settings });
    } catch (e) {
      console.error('[Settings] GET error:', e.message);
      return ok(res, {
        settings: {
          provider: 'openrouter',
          model: 'meta-llama/llama-3.3-70b-instruct:free',
        },
      });
    }
  }

  // PUT: save settings
  if (req.method === 'PUT') {
    if (!userId) return err(res, 'Unauthorised', 401);
    const { provider, model, max_tokens, temperature, api_key } =
      req.body || {};

    try {
      // Check if row exists
      const [existing] = await db.execute(
        'SELECT id FROM user_ai_settings WHERE user_id = ?',
        [userId]
      );

      const encryptedKey = api_key ? encryptApiKey(api_key) : undefined;

      if (existing.length > 0) {
        // Update
        const fields = [];
        const values = [];
        if (provider) {
          fields.push('provider = ?');
          values.push(provider);
        }
        if (model) {
          fields.push('model = ?');
          values.push(model);
        }
        if (encryptedKey) {
          fields.push('api_key_encrypted = ?');
          values.push(encryptedKey);
        }
        fields.push('updated_at = NOW()');
        values.push(userId);

        if (fields.length > 1) {
          await db.execute(
            `UPDATE user_ai_settings SET ${fields.join(', ')} WHERE user_id = ?`,
            values
          );
        }
      } else {
        // Insert
        await db.execute(
          'INSERT INTO user_ai_settings (user_id, provider, model, api_key_encrypted) VALUES (?, ?, ?, ?)',
          [
            userId,
            provider || 'openrouter',
            model || 'meta-llama/llama-3.3-70b-instruct:free',
            encryptedKey || null,
          ]
        );
      }

      return ok(res, {
        success: true,
        settings: { provider, model, max_tokens, temperature },
      });
    } catch (e) {
      console.error('[Settings] PUT error:', e.message);
      return err(res, 'Failed to save settings', 500);
    }
  }

  // DELETE: remove API key
  if (req.method === 'DELETE') {
    if (!userId) return err(res, 'Unauthorised', 401);
    try {
      await db.execute(
        'UPDATE user_ai_settings SET api_key_encrypted = NULL WHERE user_id = ?',
        [userId]
      );
      return ok(res, { success: true });
    } catch (e) {
      console.error('[Settings] DELETE error:', e.message);
      return err(res, 'Failed to delete key', 500);
    }
  }

  return err(res, 'Method not allowed', 405);
}
