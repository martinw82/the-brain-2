# CURRENT_PAIN_LOG.md
Last updated: 2026-04-03

## Session 2026-04-03 – S1-00 Provider Cascade Finalised
- Discovered: Provider failures were not classified, causing "All providers failed" with no diagnostic info. Rate limits from all providers (Google 429 quota, OpenRouter 429 upstream, Groq 429 TPM, Moonshot insufficient balance) hit simultaneously.
- Location: `api/agent-execute.js` fallback chain, `api/_lib/providers.js` configuration
- Expected vs Actual: Expected intelligent fallback with classified errors and retry delays. Got generic "All providers failed" with no actionable information.
- Potential impact on Anchor/Contract/REL model: Brain-layer execution reliability is critical for Contract v1.2 — worker must be able to execute reliably.
- Action taken or decision: 
  1. Implemented `classifyProviderError()` with 9 error types (KEY_INVALID, INSUFFICIENT_CREDIT, RATE_LIMITED, MODEL_NOT_FOUND, TOOL_CALLING_UNSUPPORTED, CONTEXT_TOO_LONG, ENDPOINT_WRONG, TIMEOUT, UNKNOWN)
  2. Added `tool_calling: true/false` flag to all 34 models
  3. Implemented two-step cascade: Step 1 (user-selected provider) → Step 2 (9-position free cascade)
  4. Free cascade order: kilo/minimax-m2.1:free → kilo/kilo-auto/free → mistral/small-latest → google/flash-lite → deepseek/chat → groq/llama-3.3-70b → google/flash → openrouter/llama-3.3-70b-free → openrouter/auto
  5. Removed Moonshot entirely (paid only, no free tier)
  6. Updated Kilo endpoint to `https://api.kilo.ai/api/gateway/chat/completions`
  7. Added token usage logging to `ai_usage` table on every successful call
  8. Added smart retry: 60s for RPM, 30s for TPM, 10s for upstream, 90s full-chain retry if all rate-limited
- Status: **RESOLVED** — S1-00 complete, ready for S1-01 Step 0

## Open Pain Points (prioritised)
1. **[RESOLVED]** AI provider selection failing with "All AI providers failed" — Fixed with S1-00 provider cascade finalisation

2. [next item]

## Closed / Resolved Items
- S1-00 Provider cascade finalised — 2026-04-03 — User-selected first, 9-position free cascade, Kilo endpoints corrected, token logging added
