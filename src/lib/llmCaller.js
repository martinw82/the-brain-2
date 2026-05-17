import { AI_PROVIDERS } from '../../api/_lib/providers.js';
import { logSynthesisAttempt } from '../utils/synthesisLogger.js';
import { logStep } from '../utils/stepLogger.js';

// ── FREE CASCADE ───────────────────────────────────────────────────────────
// Round-robin across providers: one model per provider per round.
// This avoids burning through all models of one provider before trying others.
// If a provider is rate-limited, we fail fast (15s) and catch a working one
// in the same round rather than exhausting that provider's entire queue.
const FREE_CASCADE = [
  // ── Round 1: fastest/free from each provider (Mistral first — most reliable) ──
  { provider: 'mistral',    model: 'mistral-small-latest' },
  { provider: 'kilocode',   model: 'kilo-auto/free' },
  { provider: 'groq',       model: 'qwen/qwen3-32b' },
  { provider: 'kilocode',   model: 'nvidia/nemotron-3-super-120b-a12b:free' },
  { provider: 'google',     model: 'gemini-2.5-flash-lite' },
  { provider: 'openrouter', model: 'liquid/lfm-2.5-1.2b-thinking:free' },
  { provider: 'nvidia',     model: 'deepseek-ai/deepseek-v4-flash' },

  // ── Round 2 ──
  { provider: 'mistral',    model: 'open-mixtral-8x7b' },
  { provider: 'nvidia',     model: 'deepseek-ai/deepseek-v4-pro' },
  { provider: 'google',     model: 'gemini-2.5-flash' },
  { provider: 'groq',       model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
  { provider: 'openrouter', model: 'nvidia/nemotron-3-nano-30b-a3b:free' },

  // ── Round 3 ──
  { provider: 'mistral',    model: 'mistral-tiny' },
  { provider: 'nvidia',     model: 'z-ai/glm-4.7' },
  { provider: 'groq',       model: 'openai/gpt-oss-20b' },
  { provider: 'openrouter', model: 'openai/gpt-oss-120b:free' },

  // ── Round 4 ──
  { provider: 'mistral',    model: 'codestral-latest' },
  { provider: 'nvidia',     model: 'minimaxai/minimax-m2.5' },
  { provider: 'groq',       model: 'openai/gpt-oss-120b' },
  { provider: 'openrouter', model: 'qwen/qwen3-next-80b-a3b-instruct:free' },

  // ── Round 5 ──
  { provider: 'mistral',    model: 'devstral-2512' },
  { provider: 'nvidia',     model: 'google/gemma-4-31b-it' },
  { provider: 'openrouter', model: 'z-ai/glm-4.5-air:free' },

  // ── Round 6 ──
  { provider: 'mistral',    model: 'devstral-medium-latest' },
  { provider: 'nvidia',     model: 'stepfun-ai/step-3.5-flash' },
  { provider: 'openrouter', model: 'qwen/qwen3-coder:free' },

  // ── Round 7 ──
  { provider: 'nvidia',     model: 'mistralai/mistral-small-4-119b-2603' },
  { provider: 'openrouter', model: 'liquid/lfm-2.5-1.2b-instruct:free' },

  // ── Round 8 ──
  { provider: 'nvidia',     model: 'deepseek-ai/deepseek-v3_2' },
  { provider: 'openrouter', model: 'cognitivecomputations/dolphin-mistral-24b-venice-edition:free' },

  // ── Round 9 ──
  { provider: 'nvidia',     model: 'moonshotai/kimi-k2-thinking' },
  { provider: 'openrouter', model: 'nousresearch/hermes-3-llama-3.1-405b:free' },

  // ── Round 10 ──
  { provider: 'nvidia',     model: 'mistral-large-3-675b-instruct-2512' },
  { provider: 'openrouter', model: 'nvidia/nemotron-3-super-120b-a12b:free' },

  // ── Round 11 ──
  { provider: 'nvidia',     model: 'deepseek-ai/deepseek-v3_1-terminus' },
  { provider: 'openrouter', model: 'minimax/minimax-m2.5:free' },

  // ── Round 12 ──
  { provider: 'nvidia',     model: 'bytedance/seed-oss-36b-instruct' },
  { provider: 'openrouter', model: 'tencent/hy3-preview:free' },

  // ── Round 13 ──
  { provider: 'nvidia',     model: 'qwen/qwen3-coder-480b-a35b-instruct' },
  { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },

  // ── Round 14 ──
  { provider: 'nvidia',     model: 'moonshotai/kimi-k2-instruct' },
  { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },

  // ── Round 15 ──
  { provider: 'nvidia',     model: 'mistralai/mistral-medium-3-instruct' },
  { provider: 'nvidia',     model: 'meta/llama-4-maverick-17b-128e-instruct' },
];

async function callProvider(entry, messages, settings, chatUri, chunkIndex) {
  const config = AI_PROVIDERS[entry.provider];
  if (!config) {
    logStep({ uri: chatUri, phase: 'cascade_skip', message: `Unknown provider: ${entry.provider}` });
    return null;
  }

  const envKey = `${config.key.toUpperCase()}_API_KEY`;
  const apiKey = process.env[envKey];
  if (!apiKey) {
    logStep({ uri: chatUri, phase: 'cascade_skip', message: `No API key for ${entry.provider} (${envKey})` });
    return null;
  }

  const requestBody = config.formatRequest(null, messages, { ...settings, model: entry.model }, null);
  const requestUrl = config.buildUrl
    ? config.buildUrl(config.baseUrl, entry.model, apiKey)
    : config.baseUrl;

  const modelStart = Date.now();
  logStep({ uri: chatUri, phase: 'cascade_try', message: `Trying ${entry.provider}/${entry.model}`, detail: { provider: entry.provider, model: entry.model } });

  let res;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    res = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(apiKey),
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch (err) {
    if (err.name === 'AbortError') {
      logStep({ uri: chatUri, phase: 'cascade_timeout', message: `${entry.provider}/${entry.model} timeout (15s)`, detail: { durationMs: Date.now() - modelStart } });
      logSynthesisAttempt({
        phase: 'attempt',
        chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
        chunkIndex,
        provider: entry.provider,
        model: entry.model,
        error: 'Timeout (15s)',
        isValid: false,
      });
      return null;
    }
    logStep({ uri: chatUri, phase: 'cascade_error', message: `${entry.provider}/${entry.model} fetch error: ${err.message}`, detail: { durationMs: Date.now() - modelStart } });
    throw err;
  }

  if (res.status === 429) {
    const retryAfter = parseInt(res.headers.get('Retry-After') || '2', 10) * 1000;
    logStep({ uri: chatUri, phase: 'cascade_retry', message: `${entry.provider}/${entry.model} rate limited (429), retry after ${retryAfter}ms` });
    await new Promise((r) => setTimeout(r, retryAfter));
    res = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(apiKey),
      body: JSON.stringify(requestBody),
    });
  }

  if (!res.ok) {
    logStep({ uri: chatUri, phase: 'cascade_http_error', message: `${entry.provider}/${entry.model} HTTP ${res.status}`, detail: { durationMs: Date.now() - modelStart } });
    logSynthesisAttempt({
      phase: 'attempt',
      chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
      chunkIndex,
      provider: entry.provider,
      model: entry.model,
      error: `HTTP ${res.status}`,
      isValid: false,
    });
    return null;
  }

  const data = await res.json();
  const parsed = config.parseResponse(data);

  if (!parsed.content || parsed.content.trim().length === 0) {
    logStep({ uri: chatUri, phase: 'cascade_empty', message: `${entry.provider}/${entry.model} empty content`, detail: { durationMs: Date.now() - modelStart } });
    logSynthesisAttempt({
      phase: 'attempt',
      chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
      chunkIndex,
      provider: entry.provider,
      model: entry.model,
      error: 'Empty content',
      isValid: false,
    });
    return null;
  }

  let jsonObj;
  try {
    jsonObj = JSON.parse(parsed.content);
  } catch (e) {
    logStep({ uri: chatUri, phase: 'cascade_bad_json', message: `${entry.provider}/${entry.model} invalid JSON`, detail: { snippet: parsed.content.slice(0, 100), durationMs: Date.now() - modelStart } });
    logSynthesisAttempt({
      phase: 'invalid_json',
      chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
      chunkIndex,
      provider: entry.provider,
      model: entry.model,
      responseLength: parsed.content.length,
      inputTokens: parsed.usage?.input_tokens,
      outputTokens: parsed.usage?.output_tokens,
      stopReason: parsed.stopReason,
      snippet: parsed.content.slice(0, 100),
      error: 'JSON parse failed',
      isValid: false,
    });
    return null;
  }

  if (!jsonObj.l1_summary || !jsonObj.rel_entities || !jsonObj.relationships) {
    logStep({ uri: chatUri, phase: 'cascade_missing_fields', message: `${entry.provider}/${entry.model} missing required JSON fields` });
    logSynthesisAttempt({
      phase: 'invalid_json',
      chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
      chunkIndex,
      provider: entry.provider,
      model: entry.model,
      responseLength: parsed.content.length,
      error: 'Missing required fields',
      isValid: false,
    });
    return null;
  }

  const responseLen = parsed.content.length;
  const modelDuration = Date.now() - modelStart;
  logStep({ uri: chatUri, phase: 'cascade_success', message: `${entry.provider}/${entry.model} OK`, detail: { responseLength: responseLen, durationMs: modelDuration } });
  console.log(`[LLMCaller] ${entry.provider}/${entry.model} → ${responseLen} chars, ${modelDuration}ms`);

  logSynthesisAttempt({
    phase: 'success',
    chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
    chunkIndex,
    provider: entry.provider,
    model: entry.model,
    responseLength: responseLen,
    inputTokens: parsed.usage?.input_tokens,
    outputTokens: parsed.usage?.output_tokens,
    stopReason: parsed.stopReason || 'unknown',
    isValid: true,
  });

  return parsed.content;
}

/**
 * Fall back to the hardcoded FREE_CASCADE of 50+ free models across 6 providers.
 * Hard timeout: 90s total for the cascade (aborts early if all models fail fast).
 */
async function callCascade(prompt, chatUri, chunkIndex) {
  const messages = [{ role: 'user', content: prompt }];
  const settings = { model: null, max_tokens: 10000, temperature: 0.1 };
  const cascadeStart = Date.now();

  for (const entry of FREE_CASCADE) {
    if (Date.now() - cascadeStart > 90000) {
      console.log(`[LLMCaller] Cascade timeout (90s) reached for ${chatUri} chunk ${chunkIndex}`);
      break;
    }
    const result = await callProvider(entry, messages, settings, chatUri, chunkIndex);
    if (result) return result;
  }

  logStep({ uri: chatUri, phase: 'cascade_all_failed', message: `All cascade models failed for chunk ${chunkIndex}` });

  logSynthesisAttempt({
    phase: 'all_failed',
    chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
    chunkIndex,
    provider: 'cascade',
    model: 'all',
    error: 'All LLM providers failed for this chunk',
    isValid: false,
  });

  throw new Error('All LLM providers failed');
}

/**
 * Read user's AI provider settings from the database.
 * Returns { provider, model, api_key, base_url } or null.
 */
async function getUserAISettings(db, userId) {
  if (!db || !userId) return null;
  try {
    const [rows] = await db.execute(
      'SELECT settings FROM users WHERE id = ?',
      [userId]
    );
    if (!rows[0]?.settings) return null;
    const allSettings = typeof rows[0].settings === 'string'
      ? JSON.parse(rows[0].settings)
      : rows[0].settings;
    const aps = allSettings.ai_provider_settings;
    if (!aps || !aps.api_key) return null;
    return {
      provider: aps.provider || 'openrouter',
      model: aps.model || 'meta-llama/llama-3.3-70b-instruct:free',
      api_key: aps.api_key,
      base_url: aps.base_url || null,
      max_tokens: aps.max_tokens || 10000,
      temperature: aps.temperature ?? 0.1,
    };
  } catch (e) {
    console.error('[LLMCaller] Error reading user AI settings:', e.message);
    return null;
  }
}

/**
 * Make a direct OpenAI-compatible API call to a user-configured provider or gateway.
 */
async function callUserGateway(prompt, settings, chatUri, chunkIndex) {
  const config = AI_PROVIDERS[settings.provider];
  if (!config) {
    console.log(`[LLMCaller] Unknown provider in user settings: ${settings.provider}, falling back`);
    return null;
  }

  const messages = [{ role: 'user', content: prompt }];
  const callSettings = {
    model: settings.model,
    max_tokens: settings.max_tokens,
    temperature: settings.temperature,
  };
  const requestBody = config.formatRequest(null, messages, callSettings, null);
  const requestUrl = settings.base_url
    ? settings.base_url.replace(/\/+$/, '') + '/chat/completions'
    : config.buildUrl
      ? config.buildUrl(config.baseUrl, settings.model, settings.api_key)
      : config.baseUrl;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(requestUrl, {
      method: 'POST',
      headers: config.headers(settings.api_key),
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.log(`[LLMCaller] User gateway returned ${res.status}: ${body.slice(0, 200)}`);
      return null;
    }

    const data = await res.json();
    const parsed = config.parseResponse(data);

    if (!parsed.content || parsed.content.trim().length === 0) {
      console.log('[LLMCaller] User gateway returned empty content');
      return null;
    }

    // Validate JSON structure
    try {
      const jsonObj = JSON.parse(parsed.content);
      if (!jsonObj.l1_summary || !jsonObj.rel_entities || !jsonObj.relationships) {
        console.log('[LLMCaller] User gateway response missing required JSON fields');
        return null;
      }
    } catch (e) {
      console.log('[LLMCaller] User gateway returned invalid JSON');
      return null;
    }

    const usageInfo = parsed.usage
      ? `input=${parsed.usage.input_tokens}, output=${parsed.usage.output_tokens}`
      : 'no-usage';
    console.log(`[LLMCaller] User gateway (${settings.provider}) → ${parsed.content.length} chars, ${usageInfo}`);

    logSynthesisAttempt({
      phase: 'success',
      chatUri: typeof chatUri === 'string' ? chatUri.substring(0, 20) : chatUri,
      chunkIndex,
      provider: settings.provider,
      model: settings.model,
      responseLength: parsed.content.length,
      inputTokens: parsed.usage?.input_tokens,
      outputTokens: parsed.usage?.output_tokens,
      stopReason: parsed.stopReason,
      isValid: true,
    });

    return parsed.content;
  } catch (e) {
    console.log(`[LLMCaller] User gateway error: ${e.message}`);
    return null;
  }
}

/**
 * Main entry: try user's configured AI gateway first, fall back to cascade.
 *
 * Called by synthesisWorker.runSynthesisWorker for each chunk.
 * Signature matches the previous cascadeLLMCall so it's a drop-in replacement.
 *
 * @param {object}  db          Database connection
 * @param {string}  userId       User ID for settings lookup
 * @param {string}  prompt       The synthesis prompt text
 * @param {string}  chatUri      URI of the Chat entity being processed
 * @param {number}  chunkIndex   Index of the current chunk
 * @returns {string}             JSON string with l1_summary, rel_entities, relationships
 */
export async function callLLM(db, userId, prompt, chatUri, chunkIndex) {
  const settings = await getUserAISettings(db, userId);
  if (settings && settings.api_key) {
    const result = await callUserGateway(prompt, settings, chatUri, chunkIndex);
    if (result) return result;
    console.log('[LLMCaller] User gateway failed, falling back to cascade');
  }
  return callCascade(prompt, chatUri, chunkIndex);
}

export { FREE_CASCADE, callCascade, callProvider, getUserAISettings, callUserGateway };
