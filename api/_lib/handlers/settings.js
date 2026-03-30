// Handler for settings-related resources: settings, user-ai-settings, outreach-log, ai-metadata-suggestions
// Extracted from api/data.js

import crypto from 'crypto';

// Provider functions - will be populated on first use
let providersLoaded = false;
let getAllProvidersFn = null;
let getFreeTierProvidersFn = null;

async function loadProviders() {
  if (providersLoaded) return;
  try {
    const providers = await import('../providers.js');
    getAllProvidersFn = providers.getAllProviders;
    getFreeTierProvidersFn = providers.getFreeTierProviders;
  } catch (e) {
    console.error('[Settings] Failed to load providers:', e.message);
  }
  providersLoaded = true;
}

function getAllProviders() {
  return getAllProvidersFn ? getAllProvidersFn() : [];
}

function getFreeTierProviders() {
  return getFreeTierProvidersFn ? getFreeTierProvidersFn() : [];
}

export default async function handleSettings(req, res, { db, userId, ok, err, safeJson }) {
  const { resource, id: resourceId, date, days } = req.query;

  // ── SETTINGS ──────────────────────────────────────────────
  if (resource === 'settings') {
    if (req.method === 'GET') {
      const [rows] = await db.execute('SELECT settings FROM users WHERE id = ?', [userId]);
      let parsed = {};
      try { parsed = JSON.parse(rows[0]?.settings || '{}'); } catch (_) {}
      return ok(res, { settings: parsed });
    }
    if (req.method === 'PUT') {
      const settingsJson = JSON.stringify(req.body || {});
      await db.execute('UPDATE users SET settings = ? WHERE id = ?', [settingsJson, userId]);
      return ok(res, { success: true });
    }
  }

  // ── USER AI SETTINGS ─────────────────────────────────────────
  if (resource === 'user-ai-settings') {
    // Ensure providers are loaded
    await loadProviders();
    
    if (req.method === 'GET') {
      const { providers: listProviders, free_tier } = req.query;
      
      // Return provider list if requested
      if (listProviders === 'true') {
        const allProviders = getAllProviders();
        const freeProviders = getFreeTierProviders();
        return ok(res, {
          providers: allProviders,
          freeTierProviders: freeProviders,
          recommended: {
            free: 'openrouter', // Most free models
            cheap: 'deepseek',  // Cheapest paid
            tools: 'anthropic', // Best tool support
          }
        });
      }
      
      // Return free tier only if requested
      if (free_tier === 'true') {
        return ok(res, {
          providers: getFreeTierProviders()
        });
      }
      
      // Return user settings - try users table first, fallback to user_ai_settings table
      let provider = null;
      let settings = {};
      
      try {
        // Try the users table columns first (migration v31)
        const [rows] = await db.execute('SELECT ai_provider, ai_settings FROM users WHERE id = ?', [userId]);
        provider = rows[0]?.ai_provider || null;
        settings = safeJson(rows[0]?.ai_settings, {});
      } catch (e) {
        // If columns don't exist, try the user_ai_settings table (migration v18)
        if (e.message && e.message.includes("Unknown column")) {
          try {
            const [rows] = await db.execute(
              'SELECT provider, model, max_tokens, temperature FROM user_ai_settings WHERE user_id = ?',
              [userId]
            );
            if (rows[0]) {
              provider = rows[0].provider;
              settings = {
                provider: rows[0].provider,
                model: rows[0].model,
                max_tokens: rows[0].max_tokens,
                temperature: rows[0].temperature,
              };
            }
          } catch (e2) {
            // user_ai_settings table might not exist either, return defaults
            console.log('[Settings] user_ai_settings table error:', e2.message);
          }
        }
      }
      
      return ok(res, { 
        provider,
        settings,
        providers: getAllProviders(), // Always include provider list
      });
    }
    if (req.method === 'PUT') {
      const { provider, settings: aiSettings } = req.body || {};
      
      try {
        // Try to update users table first (migration v31)
        await db.execute(
          'UPDATE users SET ai_provider = ?, ai_settings = ? WHERE id = ?',
          [provider, JSON.stringify(aiSettings || {}), userId]
        );
      } catch (e) {
        // If columns don't exist, the migration hasn't run yet - ignore error
        if (e.message && e.message.includes("Unknown column")) {
          console.log('[Settings] ai_provider column not found, migration may be pending');
        } else {
          throw e;
        }
      }
      
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE') {
      try {
        await db.execute('UPDATE users SET ai_provider = NULL, ai_settings = NULL WHERE id = ?', [userId]);
      } catch (e) {
        // Ignore if columns don't exist
        if (!(e.message && e.message.includes("Unknown column"))) {
          throw e;
        }
      }
      return ok(res, { success: true });
    }
  }

  // ── OUTREACH LOG (Phase 2.7) ─────────────────────────────────
  if (resource === 'outreach-log') {
    if (req.method === 'GET') {
      if (date) {
        const [rows] = await db.execute('SELECT * FROM outreach_log WHERE user_id = ? AND date = ?', [userId, date]);
        return ok(res, { entries: rows });
      } else {
        const lookbackDays = parseInt(days || '7');
        const [rows] = await db.execute(
          'SELECT * FROM outreach_log WHERE user_id = ? AND date >= DATE_SUB(CURDATE(), INTERVAL ? DAY) ORDER BY date DESC',
          [userId, lookbackDays]
        );
        return ok(res, { entries: rows });
      }
    }
    if (req.method === 'POST') {
      const { date: entryDate, type, target, project_id: pid, notes } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO outreach_log (id, user_id, date, type, target, project_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, userId, entryDate || new Date().toISOString().split('T')[0], type || 'message', target || null, pid || null, notes || '']
      );
      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM outreach_log WHERE id = ? AND user_id = ?', [resourceId, userId]);
      return ok(res, { success: true });
    }
  }

  // ── AI METADATA SUGGESTIONS (Phase 3.1) ───────────────────────
  if (resource === 'ai-metadata-suggestions') {
    if (req.method === 'POST') {
      const { project_id: pid, file_path: fp, content, project_name, project_phase } = req.body || {};
      if (!content) return err(res, 'content required');
      
      // In production, this would call the AI service
      // For now, return mock suggestions based on content analysis
      const suggestions = {
        category: content.includes('design') ? 'design' : content.includes('code') ? 'code' : 'documentation',
        suggested_tags: [],
        confidence: 0.75,
      };
      
      if (content.match(/\b(function|class|import|export|const|let|var)\b/)) {
        suggestions.category = 'code';
        suggestions.suggested_tags.push('javascript', 'development');
      } else if (content.match(/\b(mockup|wireframe|design|ui|ux|figma)\b/i)) {
        suggestions.category = 'design';
        suggestions.suggested_tags.push('design', 'ui');
      }
      
      return ok(res, { suggestions });
    }
  }

  return null; // Not handled
}
