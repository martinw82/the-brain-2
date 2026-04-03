# AI Provider Configuration Reference

**Last updated:** April 2026  
**Purpose:** Quick reference for AI provider endpoints, auth patterns, and model details.

---

## Free Tier Fallback Chain (Stacked Independent Limits)

| Position | Provider | Model | Free Tier Limits | Tool Calling |
|----------|----------|-------|------------------|--------------|
| 1 | Mistral | `mistral-small-latest` | ~1B tokens/month (Experiment plan) | ✅ |
| 2 | Google | `gemini-2.5-flash-lite` | 15 RPM, 1000 RPD | ✅ |
| 3 | DeepSeek | `deepseek-chat` | 5M tokens (signup bonus), no rate limit | ✅ |
| 4 | Groq | `llama-3.3-70b-versatile` | 30 RPM | ✅ |
| 5 | Google | `gemini-2.5-flash` | 10 RPM, 250 RPD | ✅ |
| 6 | OpenRouter | `meta-llama/llama-3.3-70b-instruct:free` | Shared 1000/day pool | ✅ |
| 7 | OpenRouter | `auto` | Varies by availability | ✅ |

---

## Provider Details

### Mistral (Direct)
- **Endpoint:** `https://api.mistral.ai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {MISTRAL_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://console.mistral.ai
- **Free Tier:** Experiment plan — generous monthly allowance, no credit card

### Google Gemini (Direct)
- **Endpoint:** `https://generativelanguage.googleapis.com/v1beta/models`
- **Auth:** `x-goog-api-key` header (URL param in buildUrl)
- **OpenAI Compatible:** No (custom handler)
- **Docs:** https://ai.google.dev
- **Free Tier:** 1000 RPD (flash-lite), 250 RPD (flash)
- **Primary Model:** `gemini-2.5-flash-lite` (higher limits)
- **Secondary Model:** `gemini-2.5-flash` (lower limits)

### DeepSeek (Direct)
- **Endpoint:** `https://api.deepseek.com/v1/chat/completions`
- **Auth:** `Authorization: Bearer {DEEPSEEK_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://platform.deepseek.com
- **Free Tier:** 5M tokens on new account signup
- **Primary Model:** `deepseek-chat` (V3.2, tool calling)
- **Notes:** No documented rate limits

### Groq (Direct)
- **Endpoint:** `https://api.groq.com/openai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {GROQ_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://console.groq.com
- **Free Tier:** 30 RPM, tiered limits
- **Primary Model:** `llama-3.3-70b-versatile`

### OpenRouter (Aggregator)
- **Endpoint:** `https://openrouter.ai/api/v1/chat/completions`
- **Auth:** `Authorization: Bearer {OPENROUTER_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://openrouter.ai/docs
- **Free Tier:** Shared 1000 requests/day pool across all users
- **Models:** `meta-llama/llama-3.3-70b-instruct:free`, `auto`

---

## Paid/Non-Free Providers

### Moonshot (Kimi)
- **Status:** No free tier — requires paid balance
- **Endpoint:** `https://api.moonshot.ai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {MOONSHOT_API_KEY}`
- **OpenAI Compatible:** Yes
- **Notes:** Removed from free fallback chain due to "suspended due to insufficient balance" errors

### Anthropic (Claude)
- **Status:** Paid only
- **Endpoint:** `https://api.anthropic.com/v1/messages`
- **Auth:** `x-api-key` header + `anthropic-version`
- **OpenAI Compatible:** No (custom handler)

### OpenAI (GPT)
- **Status:** Paid only
- **Endpoint:** `https://api.openai.com/v1/chat/completions`
- **Auth:** `Authorization: Bearer {OPENAI_API_KEY}`
- **OpenAI Compatible:** Yes (native)

---

## Environment Variables

```bash
# Free tier providers (required for fallback chain)
MISTRAL_API_KEY=        # console.mistral.ai
GOOGLE_API_KEY=         # makersuite.google.com
DEEPSEEK_API_KEY=       # platform.deepseek.com
GROQ_API_KEY=           # console.groq.com
OPENROUTER_API_KEY=     # openrouter.ai

# Paid providers (optional)
ANTHROPIC_API_KEY=      # console.anthropic.com
OPENAI_API_KEY=         # platform.openai.com
MOONSHOT_API_KEY=       # platform.moonshot.cn (paid only)
KILOCODE_API_KEY=       # kilo.ai
TOGETHER_API_KEY=       # together.ai
```

---

## Model Retirement Notes

- **gemini-2.0-flash** — Retired March 3 2026, shutdown June 1 2026 — **REMOVED**
- **gemini-2.0-flash-lite** — Retired March 3 2026, shutdown June 1 2026 — **REMOVED**

---

## Tool Calling Support Matrix

| Provider | Tool Calling | Notes |
|----------|--------------|-------|
| Mistral | ✅ | All models except `mistral-tiny` |
| Google | ✅ | All Gemini 2.5+ models |
| DeepSeek | ✅ | `deepseek-chat` only |
| Groq | ✅ | `llama-3.3-70b-versatile` only |
| OpenRouter | ✅ | Most models, varies by upstream |
| Anthropic | ✅ | All Claude 3.5+ models |
| OpenAI | ✅ | All GPT-4o models |
| Moonshot | ✅ | All models |

---

## Related Files

- `api/_lib/providers.js` — Provider registry and configuration
- `api/agent-execute.js` — Execution logic with fallback chain
- `CURRENT_PAIN_LOG.md` — Observed provider failures and resolutions
