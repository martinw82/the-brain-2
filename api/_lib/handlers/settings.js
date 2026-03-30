// AI Provider Settings Handler - v2
export default async function handleSettings(req, res, context) {
  try {
    const { db, userId, ok } = context;

    const { resource } = req.query;
    if (resource === 'user-ai-settings' && req.method === 'GET') {
      const PROVIDERS = [
        { key: 'anthropic', name: 'Anthropic (Claude)', freeTier: false, pricing: { input: 3, output: 15 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', context: 200000 }] },
        { key: 'openrouter', name: 'OpenRouter', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'meta-llama/llama-3.2-3b-instruct:free', name: 'Llama 3.2 3B (Free)', context: 128000, free: true }] },
        { key: 'google', name: 'Google (Gemini)', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash', context: 1000000, free: true }] },
        { key: 'deepseek', name: 'DeepSeek', freeTier: false, pricing: { input: 0.14, output: 0.28 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'deepseek-chat', name: 'DeepSeek V3', context: 64000 }] },
      ];

      const { providers: listProviders } = req.query;
      
      if (listProviders === 'true') {
        return ok(res, {
          providers: PROVIDERS,
          freeTierProviders: PROVIDERS.filter(p => p.freeTier),
          recommended: { free: 'openrouter', cheap: 'deepseek', tools: 'anthropic' }
        });
      }
      
      // Columns may not exist yet, just return defaults
      return ok(res, { provider: null, settings: {}, providers: PROVIDERS });
    }

    return null;
  } catch (innerError) {
    console.error('[Settings] Handler error:', innerError.message);
    throw innerError;
  }
}
