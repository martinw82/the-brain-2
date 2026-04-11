// Internal synthesis endpoint - uses server env keys for LLM calls
// Bypasses user auth for server-to-server operations

import { getDb } from '../_lib/db.js';
import { getAuth } from '../_lib/auth.js';
import { AI_PROVIDERS } from '../_lib/providers.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  const auth = getAuth(req);
  if (!auth) return res.status(401).json({ error: 'Unauthorized' });

  const { action } = req.body || {};
  const db = await getDb();

  try {
    if (action === 'run') {
      // Import and run synthesis with internal LLM
      const { runSynthesisWorker } =
        await import('../../src/synthesisWorker.js');

      // Create server-side LLM caller using env keys (provider cascade)
      const aiCall = async (prompt) => {
        // Try providers in priority order until one works
        const providers = [
          'anthropic',
          'deepseek',
          'moonshot',
          'mistral',
          'openai',
        ];

        for (const key of providers) {
          try {
            const apiKey = process.env[key.toUpperCase() + '_API_KEY'];
            if (!apiKey) continue;

            const provider = AI_PROVIDERS[key];
            if (!provider) continue;

            const body = provider.formatRequest(
              'You are a helpful synthesis assistant.',
              prompt,
              { max_tokens: 500, temperature: 0.3 }
            );

            const resp = await fetch(provider.baseUrl, {
              method: 'POST',
              headers: provider.headers(apiKey),
              body: JSON.stringify(body),
            });

            if (resp.ok) {
              const data = await resp.json();
              return provider.parseResponse(data);
            }
          } catch (e) {
            console.log(`[Internal Synth] ${key} failed: ${e.message}`);
          }
        }
        return null;
      };

      const results = await runSynthesisWorker(db, { aiCall });

      return res.status(200).json({
        success: true,
        processed: results.processed.length,
        errors: results.errors.length,
        skipped: results.skipped,
        details: results.processed,
      });
    }

    if (action === 'status') {
      const [rows] = await db.execute(
        `SELECT COUNT(*) as count FROM rel_entities WHERE status = 'pending_synthesis'`
      );
      return res.status(200).json({ pending: rows[0].count });
    }

    return res.status(400).json({ error: 'action required: run or status' });
  } catch (e) {
    console.error('[Internal Synth]', e);
    return res.status(500).json({ error: e.message });
  }
}
