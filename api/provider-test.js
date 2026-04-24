// api/provider-test.js — Provider Forensic Test Endpoint (Sprint 1.6-01)
// Sends a single test prompt to one provider and returns forensic results.
// No full agent execution — just a bare HTTP call for diagnostic baselining.

import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';
import AI_PROVIDERS, {
  maskApiKey,
  maskProviderUrl,
  classifyProviderError,
  logProviderForensic,
} from './_lib/providers.js';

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

export default async function handler(req, res) {
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = getAuth(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method !== 'POST')
    return res.status(405).json({ error: 'Method not allowed' });

  const {
    provider: providerKey,
    model: requestedModel,
    prompt,
  } = req.body || {};

  if (!providerKey) {
    return res.status(400).json({ error: 'Missing provider field' });
  }

  const config = AI_PROVIDERS[providerKey];
  if (!config) {
    return res.status(400).json({ error: `Unknown provider: ${providerKey}` });
  }

  const apiKey = ENV_API_KEYS[providerKey];
  const model = requestedModel || config.models[0]?.id;
  const testPrompt = prompt || 'Say hello in one sentence.';

  // If no key, return immediately — this is a valid baseline result
  if (!apiKey) {
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'no_key',
      httpStatus: null,
      keyPrefix: maskApiKey(apiKey),
      url: null,
      responseSnippet: null,
      errorType: null,
      durationMs: 0,
      tokenUsage: null,
    });
  }

  // Build minimal request — no tools, just a simple chat completion
  const messages = [{ role: 'user', content: testPrompt }];
  const settings = { model };

  let requestBody;
  try {
    requestBody = config.formatRequest(
      'You are a test assistant. Respond briefly.',
      messages,
      settings,
      null // no tools
    );
  } catch (fmtErr) {
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'error',
      httpStatus: null,
      keyPrefix: maskApiKey(apiKey),
      url: null,
      responseSnippet: `formatRequest failed: ${fmtErr.message}`,
      errorType: 'FORMAT_ERROR',
      durationMs: 0,
      tokenUsage: null,
    });
  }

  // Build URL — Google needs model in URL path
  const requestUrl = config.buildUrl
    ? config.buildUrl(config.baseUrl, model, apiKey)
    : config.baseUrl;

  // Forensic pre-request log
  logProviderForensic({
    phase: 'pre',
    provider: providerKey,
    model,
    url: requestUrl,
    apiKey,
  });

  const startTime = Date.now();
  let response;
  let fetchError = null;

  try {
    response = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(apiKey),
      body: JSON.stringify(requestBody),
    });
  } catch (err) {
    fetchError = err;
  }

  const durationMs = Date.now() - startTime;

  // Handle fetch error (network/DNS/timeout)
  if (fetchError) {
    logProviderForensic({
      phase: 'post',
      provider: providerKey,
      model,
      status: null,
      bodySnippet: fetchError.message,
      classification: 'FETCH_ERROR',
      durationMs,
    });
    const classification = classifyProviderError(
      providerKey,
      model,
      fetchError,
      null
    );
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'error',
      httpStatus: null,
      keyPrefix: maskApiKey(apiKey),
      url: maskProviderUrl(requestUrl),
      responseSnippet: fetchError.message,
      errorType: classification.type,
      durationMs,
      tokenUsage: null,
    });
  }

  const responseText = await response.text().catch(() => '(unreadable)');

  // Handle HTTP error
  if (!response.ok) {
    logProviderForensic({
      phase: 'post',
      provider: providerKey,
      model,
      status: response.status,
      bodySnippet: responseText,
      durationMs,
    });
    const classification = classifyProviderError(
      providerKey,
      model,
      { message: responseText },
      response
    );
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'error',
      httpStatus: response.status,
      keyPrefix: maskApiKey(apiKey),
      url: maskProviderUrl(requestUrl),
      responseSnippet: responseText.substring(0, 500),
      errorType: classification.type,
      durationMs,
      tokenUsage: null,
    });
  }

  // Parse success response
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'error',
      httpStatus: response.status,
      keyPrefix: maskApiKey(apiKey),
      url: maskProviderUrl(requestUrl),
      responseSnippet: responseText.substring(0, 500),
      errorType: 'INVALID_JSON',
      durationMs,
      tokenUsage: null,
    });
  }

  let parsed;
  try {
    parsed = config.parseResponse(data);
  } catch (parseErr) {
    return res.status(200).json({
      provider: providerKey,
      model,
      status: 'error',
      httpStatus: response.status,
      keyPrefix: maskApiKey(apiKey),
      url: maskProviderUrl(requestUrl),
      responseSnippet: `parseResponse failed: ${parseErr.message}. Raw: ${responseText.substring(0, 300)}`,
      errorType: 'PARSE_ERROR',
      durationMs,
      tokenUsage: null,
    });
  }

  // Forensic post-request log (success)
  logProviderForensic({
    phase: 'post',
    provider: providerKey,
    model,
    status: response.status,
    bodySnippet: (parsed.content || '').substring(0, 100),
    durationMs,
  });

  // Success
  return res.status(200).json({
    provider: providerKey,
    model,
    status: 'success',
    httpStatus: response.status,
    keyPrefix: maskApiKey(apiKey),
    url: maskProviderUrl(requestUrl),
    responseSnippet: (parsed.content || '').substring(0, 500),
    errorType: null,
    durationMs,
    tokenUsage: parsed.usage
      ? {
          input: parsed.usage.input_tokens || 0,
          output: parsed.usage.output_tokens || 0,
        }
      : null,
  });
}
