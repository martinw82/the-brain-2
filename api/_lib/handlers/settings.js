// Handler for settings-related resources
import crypto from 'crypto';

const PROVIDERS = [
  { key: 'anthropic', name: 'Anthropic (Claude)', freeTier: false, pricing: { input: 3, output: 15 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', context: 200000 }] },
  { key: 'openai', name: 'OpenAI (GPT)', freeTier: false, pricing: { input: 2.5, output: 10 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'gpt-4o', name: 'GPT-4o', context: 128000 }] },
  { key: 'deepseek', name: 'DeepSeek', freeTier: false, pricing: { input: 0.14, output: 0.28 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'deepseek-chat', name: 'DeepSeek V3', context: 64000 }] },
  { key: 'moonshot', name: 'Moonshot AI (Kimi)', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'moonshot-v1-8k', name: 'Kimi 8K', context: 8192, free: true }] },
  { key: 'mistral', name: 'Mistral AI', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'mistral-tiny', name: 'Mistral Tiny', context: 32000, free: true }] },
  { key: 'openrouter', name: 'OpenRouter', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'meta-llama/llama-3.2-3b-instruct:free', name: 'Llama 3.2 3B (Free)', context: 128000, free: true }] },
  { key: 'kilocode', name: 'Kilocode', freeTier: false, pricing: { input: 0.5, output: 2 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'kilocode-mini', name: 'Kilocode Mini', context: 128000 }] },
  { key: 'google', name: 'Google (Gemini)', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash', context: 1000000, free: true }] },
  { key: 'groq', name: 'Groq', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B', context: 128000 }] },
  { key: 'together', name: 'Together AI', freeTier: false, pricing: { input: 0.18, output: 0.18 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'meta-llama/Llama-3.2-3B-Instruct-Turbo', name: 'Llama 3.2 3B', context: 128000 }] },
];

export default async function handleSettings(req, res, { db, userId, ok, err, safeJson }) {
  const { resource, id: resourceId, date, days } = req.query;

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

  if (resource === 'user-ai-settings') {
    if (req.method === 'GET') {
      const { providers: listProviders, free_tier } = req.query;
      
      if (listProviders === 'true') {
        return ok(res, {
          providers: PROVIDERS,
          freeTierProviders: PROVIDERS.filter(p => p.freeTier),
          recommended: { free: 'openrouter', cheap: 'deepseek', tools: 'anthropic' }
        });
      }
      
      if (free_tier === 'true') {
        return ok(res, { providers: PROVIDERS.filter(p => p.freeTier) });
      }
      
      let provider = null;
      let settings = {};
      
      try {
        const [rows] = await db.execute('SELECT ai_provider, ai_settings FROM users WHERE id = ?', [userId]);
        provider = rows[0]?.ai_provider || null;
        settings = safeJson(rows[0]?.ai_settings, {});
      } catch (e) {
        console.log('[Settings] DB error:', e.message);
      }
      
      return ok(res, { provider, settings, providers: PROVIDERS });
    }
    
    if (req.method === 'PUT') {
      const { provider, settings: aiSettings } = req.body || {};
      try {
        await db.execute('UPDATE users SET ai_provider = ?, ai_settings = ? WHERE id = ?', [provider, JSON.stringify(aiSettings || {}), userId]);
      } catch (e) {
        console.log('[Settings] Update error:', e.message);
      }
      return ok(res, { success: true });
    }
    
    if (req.method === 'DELETE') {
      try {
        await db.execute('UPDATE users SET ai_provider = NULL, ai_settings = NULL WHERE id = ?', [userId]);
      } catch (e) {
        console.log('[Settings] Delete error:', e.message);
      }
      return ok(res, { success: true });
    }
  }

  if (resource === 'outreach-log') {
    if (req.method === 'GET') {
      if (date) {
        const [rows] = await db.execute('SELECT * FROM outreach_log WHERE user_id = ? AND date = ?', [userId, date]);
        return ok(res, { entries: rows });
      } else {
        const lookbackDays = parseInt(days || '7');
        const [rows] = await db.execute('SELECT * FROM outreach_log WHERE user_id = ? AND date >= DATE_SUB(CURDATE(), INTERVAL ? DAY) ORDER BY date DESC', [userId, lookbackDays]);
        return ok(res, { entries: rows });
      }
    }
    if (req.method === 'POST') {
      const { date: entryDate, type, target, project_id: pid, notes } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute('INSERT INTO outreach_log (id, user_id, date, type, target, project_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, userId, entryDate || new Date().toISOString().split('T')[0], type || 'message', target || null, pid || null, notes || '']);
      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM outreach_log WHERE id = ? AND user_id = ?', [resourceId, userId]);
      return ok(res, { success: true });
    }
  }

  if (resource === 'ai-metadata-suggestions') {
    if (req.method === 'POST') {
      const { content } = req.body || {};
      if (!content) return err(res, 'content required');
      
      const isCode = content.includes('function') || content.includes('class') || content.includes('import');
      const isDesign = content.includes('design') || content.includes('mockup') || content.includes('figma');
      
      return ok(res, {
        suggestions: {
          category: isCode ? 'code' : isDesign ? 'design' : 'documentation',
          suggested_tags: isCode ? ['javascript'] : isDesign ? ['design'] : [],
          confidence: 0.75,
        }
      });
    }
  }

  return null;
}
