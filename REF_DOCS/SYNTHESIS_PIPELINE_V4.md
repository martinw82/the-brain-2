# Synthesis Pipeline & LLM Cascade — Reference v4

> Current state as of 2026-05-17. Live document — update as the pipeline evolves.

---

## 1. Architecture Overview

```
Brain Capture → Chat entity → runSynthesisWorker() → Derived Entities
                                  │
                           ┌──────┴──────┐
                           │  Chunk text  │  (src/lib/chunking.js)
                           └──────┬──────┘
                                  │
                           ┌──────┴──────┐
                           │  callLLM()   │  (src/lib/llmCaller.js)
                           │  per chunk   │
                           └──────┬──────┘
                                  │
                    ┌─────────────┼─────────────┐
                    │             │             │
               User Gateway  FREE_CASCADE   Both fail
               (settings)   (50+ models)   → error
```

## 2. LLM Cascade (`src/lib/llmCaller.js`)

### Call Order
1. **User AI Gateway** — reads `users.settings.ai_provider_settings` (if `settings` column exists)
2. **FREE_CASCADE** — hardcoded list of 50+ free models across 6 providers

### FREE_CASCADE Design
- **Round-robin across providers**: one model per provider per round
- Prevents burning through all models of one provider before trying others
- 15s timeout per model (AbortController)
- 90s total cascade timeout per chunk

### Provider Order (Round 1)
1. `mistral/mistral-small-latest` — most reliable free provider
2. `kilocode/kilo-auto/free` — auto-selects best Kilo model
3. `groq/qwen/qwen3-32b`
4. `kilocode/nvidia/nemotron-3-super-120b-a12b:free`
5. `google/gemini-2.5-flash-lite`
6. `openrouter/liquid/lfm-2.5-1.2b-thinking:free`

### Required ENV vars
| Variable | Provider |
|----------|----------|
| `MISTRAL_API_KEY` | Mistral AI |
| `KILOCODE_API_KEY` | Kilo AI Gateway |
| `GOOGLE_API_KEY` | Google Gemini |
| `GROQ_API_KEY` | Groq |
| `OPENROUTER_API_KEY` | OpenRouter |

## 3. Synthesis Worker (`src/synthesisWorker.js`)

### Status Flow
```
captured → processing → llm_synthesis (complete)
                      → parse_error (failed)
                      → skipped_empty
```

### Per-Entity Steps
1. **Start** — log phase, check content length
2. **Chunking** — `chunkText()` with 6000 char max, 500 char overlap
3. **LLM Call** — per chunk: load prompt → call cascade → parse JSON
4. **Cross-chunk merge** — deduplicate entities by title across chunks
5. **Dedup** — against existing REL entities (4-layer: digest, title, fuzzy, cross-doc)
6. **Entity creation** — INSERT into `rel_entities`, create links
7. **Contradiction detection** — within-batch + against recent entities
8. **Finalize** — generate L1 summary + L2 insight, update Chat status

### Entity Schema (from LLM)
```json
{
  "title": "Display name (field must be 'title', not 'name' or 'id')",
  "base_type": "Task | Note | Goal | Metric",
  "domain": "business | technical | personal | general",
  "content": "Detailed description",
  "confidence": 0.0-1.0,
  "suggested_project": null,
  "metadata": {}
}
```

## 4. Key Files

| File | Purpose |
|------|---------|
| `src/synthesisWorker.js` | Core worker — orchestrates the pipeline |
| `src/lib/llmCaller.js` | LLM cascade — user gateway + free model fallback |
| `src/lib/chunking.js` | Text chunking with line tracking |
| `prompts/synthesis_v4.md` | LLM prompt (JSON schema + rules) |
| `src/utils/stepLogger.js` | File-based step logging (logs/synthesis-steps.log) |
| `src/utils/synthesisLogger.js` | LLM call logging (logs/synthesis-llm.jsonl) |
| `api/_lib/handlers/runSynthesis.js` | API handler — fires worker in background |
| `scripts/debug-synthesis.js` | Standalone debug runner |

## 5. Known Issues & Schema Drift

- `users.settings` column may be missing (has `ai_settings` instead). `ALTER TABLE users ADD COLUMN settings JSON DEFAULT NULL AFTER ai_settings;`
- `synthesis_logs` table may be missing. CREATE TABLE definition in schema.sql.
- `entity_contradictions` table may be missing on older deployments.
- Stuck entities at `status_detail='processing'` can be retried — the worker picks them up regardless when passed by URI.

## 6. Triggering

**API:** `GET /api/data?resource=synthesis&run=true` (async, returns immediately)
**Specific entity:** `GET /api/data?resource=synthesis&run=true&uri=chat:capture-...`
**Local debug:** `node scripts/debug-synthesis.js` (uses .env, creates test capture)

## 7. Debugging

Logs at two levels:
- `logs/synthesis-llm.jsonl` — per-LLM-call attempts (which provider/model, timing, errors)
- `logs/synthesis-steps.log` — per-worker-step with timing (start, chunking, LLM call, parse, dedup, entity creation, contradictions, finalize)

Cascade debugging: watch `logs/synthesis-steps.log` for `cascade_try` / `cascade_skip` / `cascade_success` entries.
