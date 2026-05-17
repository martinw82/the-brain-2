// api/provider-diagnostics.js — Provider Diagnostics API Endpoints
// Provides diagnostics, testing, and management for AI providers
// Added: POST /synthesize — server-side LLM cascade test for Diagnostics tab only

import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';
import AI_PROVIDERS, {
  checkProviderHealth,
  maskApiKey,
  maskProviderUrl,
  classifyProviderError,
  logProviderForensic,
} from './_lib/providers.js';
import {
  getProviderStats,
  getAllProvidersStats,
  updateProviderStatus,
  updateProviderOrder,
  recordLastTest,
  trackUsage,
} from './_lib/providerStats.js';
import { callProvider, FREE_CASCADE } from '../src/lib/llmCaller.js';

const JWT_SECRET = process.env.JWT_SECRET;

function getAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), JWT_SECRET);
  } catch {
    return null;
  }
}

// ── SINGLE PROVIDER TEST ───────────────────────────────────────────
async function testProvider(providerKey, modelId) {
  console.log('[testProvider] Starting for', providerKey, 'model:', modelId);
  const config = AI_PROVIDERS[providerKey];
  if (!config) {
    console.log('[testProvider] Unknown provider:', providerKey);
    return {
      success: false,
      latency: 0,
      error: `Unknown provider: ${providerKey}`,
    };
  }

  const apiKey = ENV_API_KEYS[providerKey];
  console.log('[testProvider] API key present:', !!apiKey);
  const model = modelId || config.models[0]?.id;
  const testPrompt = 'Say hello in one sentence.';

  if (!apiKey) {
    console.log('[testProvider] No API key for', providerKey);
    return { success: false, latency: 0, error: 'No API key configured' };
  }

  const messages = [{ role: 'user', content: testPrompt }];
  const settings = { model };

  let requestBody;
  try {
    requestBody = config.formatRequest(
      'You are a test assistant.',
      messages,
      settings,
      null
    );
  } catch (fmtErr) {
    return {
      success: false,
      latency: 0,
      error: `Request format error: ${fmtErr.message}`,
    };
  }

  const requestUrl = config.buildUrl
    ? config.buildUrl(config.baseUrl, model, apiKey)
    : config.baseUrl;

  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutMs = 60000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(apiKey),
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const latency = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      const snippet = errorText.substring(0, 150);
      return {
        success: false,
        latency,
        error: `HTTP ${response.status}: ${snippet}`,
      };
    }

    const data = await response.json().catch(() => ({}));
    let parsed;
    try {
      parsed = config.parseResponse(data);
    } catch (parseErr) {
      return { success: false, latency, error: parseErr.message };
    }

    if (!parsed.content) {
      return { success: false, latency, error: 'No content in response' };
    }

    return {
      success: true,
      provider: providerKey,
      model,
      tier: 'unknown',
      latency,
      response: parsed.content,
      tokens: parsed.usage
        ? {
            input: parsed.usage.input_tokens || 0,
            output: parsed.usage.output_tokens || 0,
          }
        : null,
    };
  } catch (fetchErr) {
    clearTimeout(timeoutId);
    const latency = Date.now() - startTime;
    return { success: false, latency, error: fetchErr.message };
  }
}

// ── SYNTHESIS CASCADE ──────────────────────────────────────────────
async function runSynthesisCascade(prompt, options = {}) {
  const { customPrompt } = options;
  const log = [];
  const timestamp = () => new Date().toISOString();

  log.push(`[${timestamp()}] Synthesis cascade starting (${FREE_CASCADE.length} models)`);
  log.push(`[INFO] Prompt length: ${prompt.length} chars`);
  log.push('');

  const messages = [{ role: 'user', content: prompt }];
  const settings = { max_tokens: 8000, temperature: 0.1 };

  let lastError = null;

  for (const entry of FREE_CASCADE) {
    log.push(`  [TRY] ${entry.provider}/${entry.model}`);

    const attemptStart = Date.now();
    const result = await callProvider(entry, messages, settings, 'diagnostics', 0);
    const elapsed = Date.now() - attemptStart;

    if (result) {
      log.push(`    ✓ SUCCESS ${elapsed}ms — "${result.substring(0, 80)}..."`);
      return {
        success: true,
        provider: entry.provider,
        model: entry.model,
        latency: elapsed,
        response: result,
        log,
      };
    } else {
      log.push(`    [FAIL] ${elapsed}ms`);
      lastError = `${entry.provider}/${entry.model} failed (${elapsed}ms)`;
    }
  }

  log.push('');
  log.push(`✗ ALL ${FREE_CASCADE.length} providers failed`);
  log.push(`  Last error: ${lastError}`);

  return { success: false, lastError, log };
}

// ── MAIN HANDLER ───────────────────────────────────────────────────
export default async function handler(req, res) {
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = getAuth(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const { method } = req;
  const action = req.query?.action || (method === 'GET' ? 'list' : null);

  // GET /api/provider-diagnostics — list all providers
  if (method === 'GET' && (!action || action === 'list')) {
    return handleGetDiagnostics(req, res);
  }
  // GET /api/provider-diagnostics?action=history
  if (method === 'GET' && action === 'history') {
    return handleGetHistory(req, res);
  }
  // POST /api/provider-diagnostics?action=test
  if (method === 'POST' && action === 'test') {
    return handleTestProvider(req, res);
  }
  // POST /api/provider-diagnostics?action=toggle
  if (method === 'POST' && action === 'toggle') {
    return handleToggleProvider(req, res);
  }
  // POST /api/provider-diagnostics?action=reorder
  if (method === 'POST' && action === 'reorder') {
    return handleReorderProviders(req, res);
  }
  // POST /api/provider-diagnostics?action=synthesize
  if (method === 'POST' && action === 'synthesize') {
    return handleSynthesizeTest(req, res);
  }

  return res.status(404).json({ error: 'Not found', action, method });
}

// ── HANDLERS ────────────────────────────────────────────────────────

async function handleGetDiagnostics(req, res) {
  const providers = [];
  for (const [key, config] of Object.entries(AI_PROVIDERS)) {
    const stats = getProviderStats(key);
    const hasApiKey = !!ENV_API_KEYS[key];

    let status = 'unknown';
    if (!hasApiKey) status = 'no_key';
    else if (stats.lastTest)
      status = stats.lastTest.success ? 'healthy' : 'down';
    else if (config.freeTier) status = 'available';

    providers.push({
      id: key,
      name: config.name,
      enabled: stats.enabled,
      status,
      freeTier: config.freeTier,
      models: config.models.length,
      stats: {
        totalCalls: stats.totalCalls,
        successCount: stats.successCount,
        failureCount: stats.failureCount,
        totalCost: stats.totalCost,
        successRate: stats.successRate,
        avgResponseTime: stats.avgResponseTime,
      },
      lastTest: stats.lastTest,
    });
  }
  return res.status(200).json({ providers });
}

async function handleTestProvider(req, res) {
  console.log(
    '[ProviderTest] Received request, method:',
    req.method,
    'query:',
    req.query,
    'body:',
    req.body
  );
  const { providerId, modelId } = req.body || {};
  if (!providerId) {
    console.log('[ProviderTest] Missing providerId');
    return res.status(400).json({ error: 'Missing providerId' });
  }

  console.log(
    '[ProviderTest] Testing provider:',
    providerId,
    'model:',
    modelId
  );
  try {
    const result = await testProvider(providerId, modelId);
    console.log('[ProviderTest] Raw test result:', JSON.stringify(result));

    recordLastTest(providerId, result);

    // Map to UI-friendly shape
    const uiResult = {
      ...result,
      status: result.success ? 'success' : 'error',
      errorType: !result.success ? result.error || 'TEST_FAILED' : undefined,
      responseSnippet: result.success ? result.response : result.error || '',
      durationMs: result.latency || 0,
      tokenUsage: result.tokens || null, // rename tokens → tokenUsage for UI
    };

    console.log('[ProviderTest] Sending UI result:', JSON.stringify(uiResult));
    return res.status(200).json(uiResult);
  } catch (err) {
    console.error('[ProviderTest] Error:', err);
    return res.status(500).json({
      success: false,
      status: 'error',
      error: 'Test failed',
      details: err.message,
    });
  }
}

async function handleToggleProvider(req, res) {
  const { providerId, enabled } = req.body || {};
  if (!providerId) return res.status(400).json({ error: 'Missing providerId' });
  if (typeof enabled !== 'boolean')
    return res.status(400).json({ error: 'Missing or invalid enabled field' });

  updateProviderStatus(providerId, enabled);
  return res.status(200).json({ success: true, providerId, enabled });
}

async function handleReorderProviders(req, res) {
  const { providerIds } = req.body || {};
  if (!Array.isArray(providerIds))
    return res.status(400).json({ error: 'Missing providerIds array' });

  providerIds.forEach((providerId, index) =>
    updateProviderOrder(providerId, index)
  );
  return res.status(200).json({ success: true, order: providerIds });
}

async function handleGetHistory(req, res) {
  const { providerId, startDate, endDate } = req.query || {};
  const history = [];

  if (providerId) {
    const stats = getProviderStats(providerId);
    history.push(
      ...stats.recentCalls.map((c) => ({
        date: c.timestamp,
        providerId,
        calls: 1,
        cost: c.cost || 0,
        failures: c.success ? 0 : 1,
      }))
    );
  } else {
    for (const [key] of Object.entries(AI_PROVIDERS)) {
      const stats = getProviderStats(key);
      history.push(
        ...stats.recentCalls.map((c) => ({
          date: c.timestamp,
          providerId: key,
          calls: 1,
          cost: c.cost || 0,
          failures: c.success ? 0 : 1,
        }))
      );
    }
  }

  let filtered = history;
  if (startDate)
    filtered = filtered.filter((h) => new Date(h.date) >= new Date(startDate));
  if (endDate)
    filtered = filtered.filter((h) => new Date(h.date) <= new Date(endDate));
  filtered.sort((a, b) => new Date(b.date) - new Date(a.date));

  return res.status(200).json({ history: filtered });
}

async function handleSynthesizeTest(req, res) {
  const { prompt, dryRun, maxTokens, customPrompt } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

  console.log(
    '[SynthesizeTest] Starting cascade for prompt length:',
    prompt.length
  );
  const result = await runSynthesisCascade(prompt, { customPrompt });
  console.log('[SynthesizeTest] Completed. Success:', result.success);
  return res.status(200).json(result);
}
