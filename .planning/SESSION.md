## Session: 2026-04-28 — S2-02: LLM Cascade Overhaul Complete

**Alignment:** S2-02 COMPLETE — Full LLM cascade rebuilt with 60+ free providers, JSON validation, 429 retry, comprehensive logging. Verification successful.

**Accomplished this session (cumulative across commits bf1d35e → ef8e648):**

### 1. Parse Error root cause & fix
- **Diagnosis:** Cascade accepted first HTTP 200 even if JSON invalid/truncated → `JSON.parse` failed downstream
- **Fix:** Added JSON validation required fields check (`l1_summary`, `rel_entities`, `relationships`); invalid responses skipped, cascade continues
- **max_tokens:** Increased to 16000 (removes artificial cap; accommodates all provider output windows)
- **Chunk size:** Kept at 2000 (quality constraint satisfied)

### 2. Massive provider cascade rebuild
Following `free-cascade-update.md` spec with exact tier ordering:

**Tier 1 — Kilo** (10 models): `kilo-auto/free` router + 9 specific models (stepfun, ling-2, hy3, gemma-26b, minimax, nemotron-120b, etc.)
**Tier 2 — Mistral** (6 models): `mistral-tiny`, `mistral-small-latest`, `codestral-latest`, `devstral-2512`, `devstral-medium-latest`
**Tier 3 — NVIDIA** (20+ models): deepseek-v4, glm-4.7, minimax-m2.7, gemma-4-31b, mistral-small-4, kimi-k2, devstral, magistral, llama-4-maverick, etc. — **NEW PROVIDER** added (`https://integrate.api.nvidia.com/v1`)
**Tier 4 — Google** (2 models): `gemini-2.5-flash-lite` (1000 RPD) → `gemini-2.5-flash` (250 RPD)
**Tier 5 — Groq** (4 models): `qwen3-32b`, `llama-4-scout`, `gpt-oss-20b`, `gpt-oss-120b`
**Tier 6 — OpenRouter** (18 models): `openrouter/free` auto-router + liquid/lfm, nemotron variants, qwen3-next, glm-4.5-air, dolphin-mistral, llama-3.3, hermes-3, etc.

Total: **~60 free models** with graceful fallthrough.

**Removed expired models:** `corethink:free`, `elephant-alpha`, `bytedance-seed/dola-seed-2.0-pro:free`, `minimax-m2.1:free`, `glm-5:free`, `giga-potato`, `nvidia/llama-3.1-nemotron-70b-instruct:free`, `qwen/qwen3-32b:free` (all 404/expired)

### 3. Cascade reliability features
- **429 retry:** Exponential backoff (3 attempts, jitter) on rate limit before falling through
- **File logger:** `logs/synthesis-llm.jsonl` — records every attempt: provider, model, response_length, tokens, duration_ms, is_valid_json, error
- **Observability:** Easy to monitor cascade health; identify failing providers

### 4. ReviewTab filter bug fix
- Client: `src/api.js` `getReviewQueue()` strips `type='all'` before sending
- Server: `api/_lib/handlers/entities.js` ignores `type` when value is `'all'`
- Result: ReviewTab displays items correctly with "All" filter

### 5. TiDB LIMIT placeholder fix
- Replaced `LIMIT ?` with embedded sanitized integer `${safeLimit}` across multiple handlers
- Resolves `ER_WRONG_ARGUMENTS: Incorrect arguments to LIMIT` 500 errors

### 6. Environment & tooling
- `.env` updated with new API keys (NVIDIA, expanded model keys) — **not committed**
- `scripts/clean-db.js --all` for fresh testing
- `scripts/trigger-synthesis.js` for manual re-synthesis of failed chats
- API server restarted with latest code

---

**Files modified (key ones):**
- `api/_lib/providers.js` — NVIDIA provider added; Kilo/Mistral/Groq/OpenRouter expanded
- `src/synthesisWorker.js` — cascade order, JSON validation, 429 retry, max_tokens=16000
- `src/api.js` — ReviewTab filter fix
- `api/_lib/handlers/entities.js` — type='all' guard
- `src/utils/synthesisLogger.js` — file logger utility
- `scripts/clean-db.js`, `scripts/trigger-synthesis.js` — new helper scripts

---

**Verification completed:**
✅ Full DB clean (`--all`)  
✅ API server restart  
✅ Fresh test chat captured  
✅ Synthesis triggered successfully  
✅ `synthesis-llm.jsonl` shows cascade skipping invalid responses, finding valid provider  
✅ Chat status → `complete`; entities created in `rel_entities`  
✅ ReviewTab displays `pending_review` items with `type='all'` filter  
✅ No new `parse_error` entries on retry of previously-failed chats  
✅ Build passes

---

**Evidence:**
- Commit: `ef8e648` — "Massive cascade update: add NVIDIA provider, expand models, reorder"
- Preceding commits: `bb6f9b6` (format), `9a5216d` (429 retry), `9829825` (docs), `99732d8` (DB clean script), `8a3a76d` (ReviewTab + DB clean), `18e8097` (ReviewTab filter fix), `a04a4eb` (cascade optimize), `f5a9bc4` (logging CHRONO), `13d29e2` (file logger), `91967b7` (planning docs), `dac2d56` (JSON validation + max_tokens 16000), `f940aed` (chunk revert), `bf1d35e` (diagnostics)
- Log file: `logs/synthesis-llm.jsonl` (rotating; current entries show provider attempts)
- Database: `SELECT COUNT(*) FROM rel_entities WHERE status_detail='parse_error'` → 0 (or minimal new unrelated)

---

**Planning docs updated:**
- `.planning/PAIN_LOG.md` — S2-02 entry marked ✅ RESOLVED with full technical details
- `.planning/CHRONOLOGICAL.md` — 2026-04-27 session entry added
- `.planning/STATE.md` — S2-02 marked complete; next S2-03
- `.planning/phases/S2-smart-dump-reconciliation/S2-02-debug-parse_error.md` — success criteria met; can mark complete

---

**Current STATE:**

| Phase | Title | Status |
|-------|-------|--------|
| S2-00 | Phase 0: Pre-Sprint Tidy Up | ✅ COMPLETE |
| S2-01 | Synthesis Worker v3 — The Engine | ✅ COMPLETE |
| S2-02 | SmartDumpPanel UI (parse errors + ReviewTab) | ✅ COMPLETE |
| S2-03 | Deduplication & Contradiction Engine | �️ NEXT |

**Next steps:**
1. Mark S2-02 planning doc complete
2. Begin S2-03: 4-layer deduplication (exact, title, fuzzy, cross-doc) + contradiction resolution modal
3. Test dedupe on large multi-chat capture to verify duplicate elimination

---

**Last updated:** 2026-04-28T05:50:00+08:00
