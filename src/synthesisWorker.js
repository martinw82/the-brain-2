/**
 * Synthesis Worker - Generates L0/L1 summaries for pending entities
 * Phase 09-03 — Fixed: skip logic, built-in server-side LLM cascade
 *
 * Fixes:
 * - Skip condition was checking l1_operational existence (wrong — light extraction
 *   populates it, then real LLM never runs). Now skips only on status_detail='llm_synthesis'
 * - aiCall was never passed from handleEntities, falling through to /api/agents (broken).
 *   Now has built-in cascade using server-side env keys — same cascade as diagnostics test.
 */

import { createNode } from './entityGraph.js';

const DEFAULT_BATCH_SIZE = parseInt(process.env.SYNTHESIS_BATCH_SIZE) || 10;

// ── SERVER-SIDE LLM CASCADE ────────────────────────────────────
// Mirrors FREE_CASCADE in provider-diagnostics.js
// Used when no external aiCall is provided (the normal case for handleEntities)

const ENV_API_KEYS = {
  kilocode: () => process.env.KILOCODE_API_KEY,
  mistral:  () => process.env.MISTRAL_API_KEY,
  google:   () => process.env.GOOGLE_API_KEY,
  groq:     () => process.env.GROQ_API_KEY,
  openrouter: () => process.env.OPENROUTER_API_KEY,
  anthropic: () => process.env.ANTHROPIC_API_KEY,
  openai:   () => process.env.OPENAI_API_KEY,
};

const CASCADE_OPTIONS = [
  // Free tier first
  { provider: 'kilocode',   model: 'kilo-auto/free' },
  { provider: 'kilocode',   model: 'corethink:free' },
  { provider: 'mistral',    model: 'mistral-small-latest' },
  { provider: 'google',     model: 'gemini-2.5-flash-lite' },
  { provider: 'groq',       model: 'llama-3.3-70b-versatile' },
  { provider: 'google',     model: 'gemini-2.5-flash' },
  { provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free' },
  // Paid fallback — only if all free fail
  { provider: 'kilocode',   model: 'kilo-auto/balanced' },
  { provider: 'anthropic',  model: 'claude-3-5-haiku-20241022' },
  { provider: 'openai',     model: 'gpt-4o-mini' },
];

// Provider configs — minimal set needed for synthesis (text-only, no tools)
const PROVIDER_CONFIGS = {
  kilocode: {
    baseUrl: 'https://api.kilo.ai/api/gateway/chat/completions',
    headers: (key) => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: 500,
      temperature: 0.3,
    }),
    parseContent: (data) => data?.choices?.[0]?.message?.content || null,
  },
  mistral: {
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    headers: (key) => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: 500,
    }),
    parseContent: (data) => data?.choices?.[0]?.message?.content || null,
  },
  google: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    headers: () => ({ 'Content-Type': 'application/json' }),
    buildUrl: (base, model, key) => `${base}/${model}:generateContent?key=${key}`,
    formatBody: (model, systemPrompt, userContent) => ({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userContent }] }],
      generationConfig: { maxOutputTokens: 500, temperature: 0.3 },
    }),
    parseContent: (data) => data?.candidates?.[0]?.content?.parts?.[0]?.text || null,
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    headers: (key) => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: 500,
    }),
    parseContent: (data) => data?.choices?.[0]?.message?.content || null,
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    headers: (key) => ({
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`,
      'HTTP-Referer': 'https://the-brain-2.vercel.app',
    }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: 500,
    }),
    parseContent: (data) => data?.choices?.[0]?.message?.content || null,
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1/messages',
    headers: (key) => ({
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
      max_tokens: 500,
    }),
    parseContent: (data) => data?.content?.[0]?.text || null,
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    headers: (key) => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }),
    buildUrl: (base) => base,
    formatBody: (model, systemPrompt, userContent) => ({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: 500,
    }),
    parseContent: (data) => data?.choices?.[0]?.message?.content || null,
  },
};

const SYNTHESIS_SYSTEM_PROMPT =
  'You are a concise summarisation assistant. Extract structured summaries from content. ' +
  'Always respond with valid JSON only, no markdown, no explanation.';

/**
 * Built-in cascade LLM call — tries free providers first, paid as fallback.
 * Returns the text response string, or null if all fail.
 */
async function cascadeLLMCall(userPrompt) {
  for (const { provider, model } of CASCADE_OPTIONS) {
    const config = PROVIDER_CONFIGS[provider];
    if (!config) continue;

    const apiKey = ENV_API_KEYS[provider]?.();
    if (!apiKey) {
      console.log(`[Synthesis] Skip ${provider}/${model} — no API key`);
      continue;
    }

    const url = config.buildUrl(config.baseUrl, model, apiKey);
    const body = config.formatBody(model, SYNTHESIS_SYSTEM_PROMPT, userPrompt);

    try {
      const start = Date.now();
      const resp = await fetch(url, {
        method: 'POST',
        headers: config.headers(apiKey),
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.log(`[Synthesis] ${provider}/${model} HTTP ${resp.status}: ${errText.substring(0, 80)}`);
        continue;
      }

      const data = await resp.json().catch(() => null);
      const content = data ? config.parseContent(data) : null;

      if (content) {
        console.log(`[Synthesis] ✓ ${provider}/${model} succeeded (${Date.now() - start}ms)`);
        return content;
      }

      console.log(`[Synthesis] ${provider}/${model} — empty response`);
    } catch (e) {
      console.log(`[Synthesis] ${provider}/${model} error: ${e.message}`);
    }
  }

  console.log('[Synthesis] All cascade providers failed');
  return null;
}

// ── COMPLEXITY ANALYSIS ────────────────────────────────────────

export function analyzeContentComplexity(text) {
  const length = text.trim().length;
  if (length < 100) return { needsLLM: false, confidence: 'high', reason: 'short_content' };

  const lower = text.toLowerCase();
  if (lower.includes('meeting') || lower.includes('notes:') || lower.includes('action:')) {
    return { needsLLM: false, confidence: 'high', reason: 'structured_content' };
  }
  if (length > 2000) return { needsLLM: true, confidence: 'low', reason: 'long_content' };
  if (lower.includes('error') || lower.includes('failed') || lower.includes('exception')) {
    return { needsLLM: true, confidence: 'medium', reason: 'log_analysis' };
  }
  return { needsLLM: true, confidence: 'medium', reason: 'unclear_structure' };
}

// ── LIGHT EXTRACTION ───────────────────────────────────────────

function lightExtract(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const lower = text.toLowerCase();
  const extracted = { type: 'Note', tags: [], entities: [] };

  if (lower.includes('meeting') || lower.includes('discussed')) {
    extracted.type = 'Conversation';
    extracted.tags.push('meeting');
  } else if (lower.includes('decision') || lower.includes('decided')) {
    extracted.type = 'Decision';
    extracted.tags.push('decision');
  } else if (lower.includes('error') || lower.includes('failed')) {
    extracted.type = 'Outcome';
    extracted.tags.push('error');
  } else if (lower.includes('rule') || lower.includes('guideline')) {
    extracted.type = 'Guideline';
  }

  const namePattern = /([A-Z][a-z]+ [A-Z][a-z]+)/g;
  const names = text.match(namePattern);
  if (names) extracted.entities = [...new Set(names)].slice(0, 5);

  extracted.l0_summary = text.substring(0, 200);
  extracted.l1_operational =
    lines.length > 0 && lines[0].length < 100
      ? lines[0]
      : `${extracted.type} - ${lines.length} items`;

  return extracted;
}

// ── MAIN WORKER ────────────────────────────────────────────────

/**
 * Run synthesis on a batch of pending entities.
 *
 * Skip logic (fixed):
 * - Skip if status_detail = 'llm_synthesis' (already processed by real LLM)
 * - Do NOT skip based on l1_operational existence — light extraction populates
 *   l1 but leaves status_detail as 'llm_fallback', which should be re-processed.
 *
 * @param {object} db - Database connection
 * @param {object} options - { batchSize, dryRun, aiCall }
 * @returns {Promise<object>} - { processed, errors, skipped }
 */
export async function runSynthesisWorker(db, options = {}) {
  const batchSize = Math.max(1, Math.min(100, options.batchSize || DEFAULT_BATCH_SIZE));
  const dryRun = options.dryRun === true;
  // aiCall can be injected externally; falls back to built-in cascade
  const aiCall = options.aiCall || cascadeLLMCall;

  const [rows] = await db.execute(
    `SELECT * FROM rel_entities 
     WHERE status = 'pending_synthesis' 
     ORDER BY created_at ASC 
     LIMIT ${batchSize}`
  );

  const results = { processed: [], errors: [], skipped: 0 };

  for (const entity of rows) {
    try {
      // FIXED skip condition: only skip if already processed by real LLM
      // 'llm_fallback' and 'light_extraction' should be re-processed
      if (entity.status_detail === 'llm_synthesis') {
        results.skipped++;
        continue;
      }

      const synthesisText = entity.l2_full || entity.l0_summary || entity.metadata || '';
      if (!synthesisText || synthesisText.trim().length === 0) {
        results.skipped++;
        continue;
      }

      const { needsLLM, confidence } = analyzeContentComplexity(synthesisText);

      let summary, l1, source;

      if (needsLLM) {
        const prompt = `Extract JSON with exactly these keys: {"l0":"one sentence summary","l1":"key action or insight"}\n\nContent:\n${synthesisText.substring(0, 3000)}`;
        const llmResult = await aiCall(prompt);

        if (llmResult) {
          try {
            // Strip markdown code fences if present
            const cleaned = llmResult.replace(/```json\n?|\n?```/g, '').trim();
            const parsed = JSON.parse(cleaned);
            summary = parsed.l0 || synthesisText.substring(0, 200);
            l1 = parsed.l1 || synthesisText.substring(0, 100);
            source = 'llm_synthesis';
          } catch {
            // LLM returned text but not valid JSON — use as summary directly
            summary = llmResult.substring(0, 200);
            l1 = synthesisText.substring(0, 100);
            source = 'llm_synthesis';
          }
        } else {
          // Cascade completely failed — fall back to light extraction
          const extracted = lightExtract(synthesisText);
          summary = extracted.l0_summary;
          l1 = extracted.l1_operational;
          source = 'llm_fallback';
        }
      } else {
        const extracted = lightExtract(synthesisText);
        summary = extracted.l0_summary;
        l1 = extracted.l1_operational;
        source = 'light_extraction';
      }

      if (!dryRun) {
        await db.execute(
          `UPDATE rel_entities 
           SET l0_summary = ?, l1_operational = ?, status_detail = ?, status = 'complete', updated_at = NOW()
           WHERE uri = ?`,
          [summary, l1, source, entity.uri]
        );
      }

      results.processed.push({ uri: entity.uri, confidence, source, needsLLM });
    } catch (e) {
      console.error(`[Synthesis] Error processing ${entity.uri}:`, e.message);
      results.errors.push({ uri: entity.uri, error: e.message });
    }
  }

  return results;
}

// ── HELPERS ────────────────────────────────────────────────────

export async function getPendingCount(db) {
  const [rows] = await db.execute(
    `SELECT COUNT(*) as count FROM rel_entities WHERE status = 'pending_synthesis'`
  );
  return rows[0].count;
}

export async function bulkApproveTrusted(db, trustSource = 'manual') {
  const metadataFilter = `%${trustSource}%`;
  const [result] = await db.execute(
    `UPDATE rel_entities 
     SET status = 'complete', status_detail = 'auto_approved', updated_at = NOW()
     WHERE status = 'pending_synthesis' 
     AND metadata LIKE ?`,
    [metadataFilter]
  );
  return { affected: result.affectedRows };
}

export async function dismissLowImportance(db) {
  const [result] = await db.execute(
    `UPDATE rel_entities 
     SET status = 'orphaned', status_detail = 'dismissed', updated_at = NOW()
     WHERE status = 'pending_synthesis' 
     AND (l0_summary IS NULL OR LENGTH(l0_summary) < 20)`
  );
  return { affected: result.affectedRows };
}
