/**
 * Settings persistence layer — reusable by both API handlers and background workers
 */

import { DEFAULT_SETTINGS } from './settingsSchema.js';

/**
 * Get smart dump settings for a user from rel_entities
 * Falls back to DEFAULT_SETTINGS if not found
 */
export async function getSettings(db, userId) {
  if (!userId) return DEFAULT_SETTINGS;

  try {
    const [rows] = await db.execute(
      `
      SELECT metadata FROM rel_entities
      WHERE type='Note' AND domain='settings' AND metadata->>'$.user_id' = ?
      LIMIT 1
    `,
      [userId]
    );

    if (rows[0] && rows[0].metadata) {
      const stored =
        typeof rows[0].metadata === 'string'
          ? JSON.parse(rows[0].metadata)
          : rows[0].metadata;
      return { ...DEFAULT_SETTINGS, ...stored };
    }
    return DEFAULT_SETTINGS;
  } catch (e) {
    console.error('[Settings] GET error:', e.message);
    return DEFAULT_SETTINGS;
  }
}

/**
 * Update (upsert) smart dump settings for a user
 */
export async function updateSetting(db, userId, updates) {
  // Get current settings
  const current = await getSettings(db, userId);
  const merged = { ...current, ...updates };

  // Upsert into rel_entities
  await db.execute(
    `
    INSERT INTO rel_entities (uri, name, type, domain, status, metadata)
    VALUES (?, 'Smart Dump Settings', 'Note', 'settings', 'active', ?)
    ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)
  `,
    [
      `smart-dump-settings:${userId}`,
      JSON.stringify({ ...merged, user_id: userId }),
    ]
  );

  return merged;
}
