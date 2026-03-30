console.log('[Settings] Module loading...');

import crypto from 'crypto';

console.log('[Settings] Crypto imported');

const PROVIDERS = [
  { key: 'anthropic', name: 'Anthropic (Claude)', freeTier: false, pricing: { input: 3, output: 15 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', context: 200000 }] },
  { key: 'openrouter', name: 'OpenRouter', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'meta-llama/llama-3.2-3b-instruct:free', name: 'Llama 3.2 3B (Free)', context: 128000, free: true }] },
  { key: 'google', name: 'Google (Gemini)', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash', context: 1000000, free: true }] },
  { key: 'deepseek', name: 'DeepSeek', freeTier: false, pricing: { input: 0.14, output: 0.28 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'deepseek-chat', name: 'DeepSeek V3', context: 64000 }] },
];

console.log('[Settings] Providers defined');

export default async function handleSettings(req, res, { db, userId, ok, err, safeJson }) {
  console.log('[Settings] Handler called, resource:', req.query.resource, 'method:', req.method);
  
  const { resource } = req.query;

  if (resource === 'user-ai-settings' && req.method === 'GET') {
    console.log('[Settings] Processing user-ai-settings GET');
    const { providers: listProviders } = req.query;
    
    if (listProviders === 'true') {
      console.log('[Settings] Returning provider list');
      return ok(res, {
        providers: PROVIDERS,
        freeTierProviders: PROVIDERS.filter(p => p.freeTier),
        recommended: { free: 'openrouter', cheap: 'deepseek', tools: 'anthropic' }
      });
    }
    
    let provider = null;
    let settings = {};
    
    try {
      console.log('[Settings] Querying DB for user settings');
      const [rows] = await db.execute('SELECT ai_provider, ai_settings FROM users WHERE id = ?', [userId]);
      provider = rows[0]?.ai_provider || null;
      settings = safeJson(rows[0]?.ai_settings, {});
    } catch (e) {
      console.log('[Settings] DB error:', e.message);
    }
    
    console.log('[Settings] Returning settings response');
    return ok(res, { provider, settings, providers: PROVIDERS });
  }

  console.log('[Settings] Resource not handled, returning null');
  return null;
}

console.log('[Settings] Module loaded successfully');
