// api/provider-diagnostics.js — Provider Diagnostics API Endpoints
// Provides diagnostics, testing, and management for AI providers

import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';
import AI_PROVIDERS, { checkProviderHealth } from './_lib/providers.js';
import {
  getProviderStats,
  getAllProvidersStats,
  updateProviderStatus,
  updateProviderOrder,
  recordLastTest,
  trackUsage,
} from './_lib/providerStats.js';

const JWT_SECRET = process.env.JWT_SECRET;

const ENV_API_KEYS = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  moonshot: process.env.MOONSHOT_API_KEY,
  deepseek: process.env.DEEPSEEK_API_KEY,
  mistral: process.env.MISTRAL_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  openrouter: process.env.OPENROUTER_API_KEY,
  kilocode: process.env.KILOCODE_API_KEY,
  google: process.env.GOOGLE_API_KEY,
  groq: process.env.GROQ_API_KEY,
  together: process.env.TOGETHER_API_KEY,
};

function getAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), JWT_SECRET);
  } catch {
    return null;
  }
}

function calculateCost(provider, modelId) {
  const p = AI_PROVIDERS[provider];
  if (!p) return 0;
  const model = p.models.find((m) => m.id === modelId);
  if (!model) return 0;
  return (model.pricing?.input || 0) + (model.pricing?.output || 0);
}

async function testProvider(providerKey, modelId) {
  const config = AI_PROVIDERS[providerKey];
  if (!config) {
    return {
      success: false,
      latency: 0,
      error: `Unknown provider: ${providerKey}`,
    };
  }

  const apiKey = ENV_API_KEYS[providerKey];
  const model = modelId || config.models[0]?.id;
  const testPrompt = 'Say hello in one sentence.';

  if (!apiKey) {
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

  try {
    const response = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(apiKey),
      body: JSON.stringify(requestBody),
    });

    const latency = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      return {
        success: false,
        latency,
        error: `HTTP ${response.status}: ${errorText.substring(0, 100)}`,
      };
    }

    const data = await response.json().catch(() => ({}));
    const parsed = config.parseResponse(data);

    if (parsed.content || parsed.toolCalls) {
      return { success: true, latency, error: null };
    }

    return { success: false, latency, error: 'No content in response' };
  } catch (err) {
    const latency = Date.now() - startTime;
    return { success: false, latency, error: err.message };
  }
}

export default async function handler(req, res) {
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = getAuth(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const { method, url } = req;
  const pathname = url?.split('?')[0] || '';

  if (method === 'GET' && pathname === '/api/provider-diagnostics') {
    return handleGetDiagnostics(req, res);
  }

  if (method === 'GET' && pathname === '/api/provider-diagnostics/history') {
    return handleGetHistory(req, res);
  }

  if (method === 'POST' && pathname === '/api/provider-diagnostics/test') {
    return handleTestProvider(req, res);
  }

  if (method === 'POST' && pathname === '/api/provider-diagnostics/toggle') {
    return handleToggleProvider(req, res);
  }

  if (method === 'POST' && pathname === '/api/provider-diagnostics/reorder') {
    return handleReorderProviders(req, res);
  }

  return res.status(404).json({ error: 'Not found' });
}

async function handleGetDiagnostics(req, res) {
  const providers = [];

  for (const [key, config] of Object.entries(AI_PROVIDERS)) {
    const stats = getProviderStats(key);
    const hasApiKey = !!ENV_API_KEYS[key];

    let status = 'unknown';
    if (!hasApiKey) {
      status = 'no_key';
    } else if (!config.freeTier && stats.lastTest) {
      status = stats.lastTest.success ? 'healthy' : 'down';
    } else if (config.freeTier) {
      status = 'available';
    }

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
  const { providerId, modelId } = req.body || {};

  if (!providerId) {
    return res.status(400).json({ error: 'Missing providerId' });
  }

  const result = await testProvider(providerId, modelId);
  recordLastTest(providerId, result);

  return res.status(200).json(result);
}

async function handleToggleProvider(req, res) {
  const { providerId, enabled } = req.body || {};

  if (!providerId) {
    return res.status(400).json({ error: 'Missing providerId' });
  }

  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'Missing or invalid enabled field' });
  }

  updateProviderStatus(providerId, enabled);

  return res.status(200).json({
    success: true,
    providerId,
    enabled,
  });
}

async function handleReorderProviders(req, res) {
  const { providerIds } = req.body || {};

  if (!Array.isArray(providerIds)) {
    return res.status(400).json({ error: 'Missing providerIds array' });
  }

  providerIds.forEach((providerId, index) => {
    updateProviderOrder(providerId, index);
  });

  return res.status(200).json({
    success: true,
    order: providerIds,
  });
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
    for (const [key, config] of Object.entries(AI_PROVIDERS)) {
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

  if (startDate) {
    const start = new Date(startDate);
    filtered = filtered.filter((h) => new Date(h.date) >= start);
  }

  if (endDate) {
    const end = new Date(endDate);
    filtered = filtered.filter((h) => new Date(h.date) <= end);
  }

  filtered.sort((a, b) => new Date(b.date) - new Date(a.date));

  return res.status(200).json({ history: filtered });
}
