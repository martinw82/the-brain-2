# AI Provider Configuration Reference

**Last updated:** April 2026  
**Purpose:** Quick reference for AI provider endpoints, auth patterns, and model details.

---

## Free Tier Fallback Chain (9-Position Cascade)

| Position | Provider | Model | Free Tier Limits | Tool Calling |
|----------|----------|-------|------------------|--------------|
| 1 | Kilo | `kilo-auto/free` | Varies by upstream | ✅ |
| 2 | Kilo | `elephant-alpha` | Via Kilo gateway | ✅ |
| 3 | Kilo | `bytedance-seed/dola-seed-2.0-pro:free` | Via Kilo gateway | ✅ |
| 4 | Mistral | `mistral-small-latest` | ~1B tokens/month | ✅ |
| 5 | Google | `gemini-2.5-flash-lite` | 15 RPM, 1000 RPD | ✅ |
| 6 | Groq | `llama-3.3-70b-versatile` | 30 RPM | ✅ |
| 7 | Google | `gemini-2.5-flash` | 10 RPM, 250 RPD | ✅ |
| 8 | OpenRouter | `meta-llama/llama-3.3-70b-instruct:free` | Shared 1000/day pool | ✅ |
| 9 | OpenRouter | `auto` | Varies by availability | ✅ |

**Paid Fallback:** If all free tiers fail → `kilo-auto/balanced` → `claude-3-5-haiku` → `gpt-4o-mini`

**Note:** User-selected provider (if configured in settings) is attempted before the cascade.

---

## Provider Details

### Kilo (AI Gateway)
- **Endpoint:** `https://api.kilo.ai/api/gateway/chat/completions`
- **Auth:** `Authorization: Bearer {KILOCODE_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://kilo.ai/docs

**Free Models (Cascade Positions 1-2):**
- `minimax/minimax-m2.1:free` — tool_calling: true
- `kilo-auto/free` — tool_calling: true
- `z-ai/glm-5:free` — tool_calling: true
- `corethink:free` — tool_calling: true

**Subscription Models (Settings Only):**
- `kilo-auto/balanced` — Kimi K2.5 for planning, MiniMax for code
- `kilo-auto/frontier` — Claude / GPT routing

### Mistral (Direct)
- **Endpoint:** `https://api.mistral.ai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {MISTRAL_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://console.mistral.ai
- **Free Tier:** Experiment plan — ~1B tokens/month, phone verify only

**Free Models (Cascade Position 3):**
- `mistral-small-latest` — tool_calling: true
- `open-mixtral-8x7b` — tool_calling: true

### Google Gemini (Direct)
- **Endpoint:** `https://generativelanguage.googleapis.com/v1beta/models`
- **Auth:** URL param `?key={GOOGLE_API_KEY}`
- **OpenAI Compatible:** No (custom handler)
- **Docs:** https://ai.google.dev

**Free Models (Cascade Positions 4, 7):**
- `gemini-2.5-flash-lite` — 1000 RPD, tool_calling: true
- `gemini-2.5-flash` — 250 RPD, tool_calling: true
- `gemini-2.5-pro` — 100 RPD, tool_calling: true

### DeepSeek (Direct)
- **Endpoint:** `https://api.deepseek.com/v1/chat/completions`
- **Auth:** `Authorization: Bearer {DEEPSEEK_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://platform.deepseek.com
- **Free Tier:** 5M tokens on new account signup, no documented rate limits

**Free Model (Cascade Position 5):**
- `deepseek-chat` — V3.2, tool_calling: true

### Groq (Direct)
- **Endpoint:** `https://api.groq.com/openai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {GROQ_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://console.groq.com
- **Free Tier:** 30 RPM

**Free Model (Cascade Position 6):**
- `llama-3.3-70b-versatile` — tool_calling: true

### OpenRouter (Aggregator)
- **Endpoint:** `https://openrouter.ai/api/v1/chat/completions`
- **Auth:** `Authorization: Bearer {OPENROUTER_API_KEY}`
- **OpenAI Compatible:** Yes
- **Docs:** https://openrouter.ai/docs
- **Free Tier:** Shared 1000 requests/day pool across all users

**Free Models (Cascade Positions 8-9):**
- `meta-llama/llama-3.3-70b-instruct:free`
- `auto` — Automatic model selection

---

## Paid/Non-Free Providers (Settings Only)

### Anthropic (Claude)
- **Status:** Paid only
- **Endpoint:** `https://api.anthropic.com/v1/messages`
- **Auth:** `x-api-key` header + `anthropic-version`
- **Models:** claude-3-5-sonnet, claude-3-5-haiku, claude-3-opus

### OpenAI (GPT)
- **Status:** Paid only
- **Endpoint:** `https://api.openai.com/v1/chat/completions`
- **Auth:** `Authorization: Bearer {OPENAI_API_KEY}`
- **Models:** gpt-4o, gpt-4o-mini, o3-mini

### Moonshot (Kimi)
- **Status:** REMOVED from cascade — paid only, no free tier
- **Endpoint:** `https://api.moonshot.ai/v1/chat/completions`
- **Auth:** `Authorization: Bearer {MOONSHOT_API_KEY}`
- **Note:** Requires account balance, causes "suspended due to insufficient balance" errors

---

## Environment Variables

```bash
# Free tier providers (required for cascade)
KILOCODE_API_KEY=       # kilo.ai (includes MiniMax, GLM-5, CoreThink free models)
MISTRAL_API_KEY=        # console.mistral.ai (free experiment plan, phone verify only)
GOOGLE_API_KEY=         # makersuite.google.com
DEEPSEEK_API_KEY=       # platform.deepseek.com (5M free tokens on signup)
GROQ_API_KEY=           # console.groq.com
OPENROUTER_API_KEY=     # openrouter.ai (shared 1000/day pool)

# Paid providers (optional, settings only)
ANTHROPIC_API_KEY=      # console.anthropic.com
OPENAI_API_KEY=         # platform.openai.com
MOONSHOT_API_KEY=       # platform.moonshot.cn (paid only, not in cascade)
```

---

## Model Retirement Notes

- **gemini-2.0-flash** — Retired March 3 2026, shutdown June 1 2026 — **REMOVED**
- **gemini-2.0-flash-lite** — Retired March 3 2026, shutdown June 1 2026 — **REMOVED**
- **moonshot-v1-8k/32k/128k** — Paid only, removed from free cascade

---

## Tool Calling Support Matrix

| Provider | Tool Calling | Notes |
|----------|--------------|-------|
| Kilo | ✅ | All models except legacy free models |
| Mistral | ✅ | `mistral-small-latest`, `open-mixtral-8x7b` |
| Google | ✅ | All Gemini 2.5+ models |
| DeepSeek | ✅ | `deepseek-chat` only |
| Groq | ✅ | `llama-3.3-70b-versatile` only |
| OpenRouter | ✅ | Most models, varies by upstream |
| Anthropic | ✅ | All Claude 3.5+ models |
| OpenAI | ✅ | All GPT-4o models |

---

## Error Classification

The system classifies provider errors for intelligent fallback:

| Error Type | HTTP | Action |
|------------|------|--------|
| KEY_INVALID | 401 | Skip permanently |
| INSUFFICIENT_CREDIT | 402 | Skip permanently |
| RATE_LIMITED (RPM) | 429 | Wait 60s, retry once |
| RATE_LIMITED (TPM) | 429 | Wait 30s, retry once |
| RATE_LIMITED (upstream) | 429 | Wait 10s, try free model |
| MODEL_NOT_FOUND | 404 | Try default model |
| TIMEOUT | — | Retry once immediately |
| TOOL_CALLING_UNSUPPORTED | 200 | Skip to next model |

---

## Related Files

- `api/_lib/providers.js` — Provider registry and configuration
- `api/agent-execute.js` — Execution logic with two-step cascade
- `CURRENT_PAIN_LOG.md` — Observed provider failures and resolutions
- `sprints/SPRINT_1_STABILISATION.md` — Sprint 1 tickets


---

## Synthesis Output Format (L-Level Fields)

The synthesis worker extracts structured data from raw content:

| Field | Key | Description |
|-------|-----|-------------|
| **L0 (Raw)** | `l0_raw` | First ~500 chars of raw content |
| **L1 (Summary)** | `l1_summary` | One sentence capturing main topic |
| **L2 (Insight)** | `l2_insight` | 2-3 bullet points: decisions, actions, outcomes |

**Prompt generates JSON:**
```
{"l1_summary":"...","l2_insight":["..."],"l0_raw":"..."}
```

**Status flow:** `pending_synthesis` → (LLM processes) → `llm_synthesis` → `complete`
