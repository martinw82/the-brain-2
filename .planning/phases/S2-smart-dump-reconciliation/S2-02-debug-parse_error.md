# S2-02-DEBUG-01: Synthesis Parse Error — Root Cause Investigation

> **Status:** ACTIVE (2026-04-27) — Infrastructure fixes complete, now debugging LLM output quality
> **Phase:** S2-02 (SmartDumpPanel UI) — blocking full testing until parse errors resolved
> **Owner:** Debug Session
> **Related:** SESSION.md, STATE.md, PAIN_LOG.md

---

## Problem Statement

Smart dump Chats (status=`pending_synthesis`) fail during LLM synthesis with `status_detail='parse_error'`. The LLM returns malformed JSON despite explicit "strict JSON only" prompting.

**Impact:**
- User cannot successfully run synthesis on captured chats
- Workflow stops at LLM extraction phase
- Entity creation fails; no output entities produced
- Multiple chats affected (not isolated incident)

**What we know:**
- Parse errors are **intermittent** — some chats succeed, others fail
- Failure is **reproducible** on same input content (retry same chat → same parse error)
- Diagnostic data is now **fully visible** (after S2-02 visibility fixes):
  - `metadata.llm_raw` — complete raw LLM response text
  - `metadata.parse_error` — error message from JSON.parse failure
  - `synthesis_audit` table — phase-by-phase audit trail
  - `synthesis_logs` table — detailed per-phase logs (now accessible via Info modal)

---

## Session History (2026-04-27)

### Fixes Applied This Session

1. **Synthesis logs visibility** — Added Authorization header to `/api/data?resource=synthesis-logs` fetches in:
   - `PendingChatCard.jsx` (Info modal)
   - `ProviderDiagnostics.jsx` (diagnostics tab)
   - **Before:** 401 Unauthorized → empty logs; **After:** logs display correctly

2. **Parse error inline display** — `PendingChatCard` now shows `metadata.parse_error` directly on the card (no need to open modal)

3. **synthesisWorker.js logPhase() enhancement** — Now logs successful writes and detailed DB errors (code, sqlMessage) to console for visibility

4. **TiDB LIMIT bind incompatibility** — Replaced `LIMIT ?` with embedded integer literals in:
   - `synthesis-logs` handler
   - `sessions` handler (2 queries)
   - `api/data.js` pagination helper
   - `api/projects.js` pagination helper
   - `trustLadder.js` regression query
   - **Before:** `ER_WRONG_ARGUMENTS: Incorrect arguments to LIMIT` 500 errors
   - **After:** All endpoints return 200

5. **SmartDump preview crash** — Fixed `content.split is not a function` by correcting `smartDump.preview` signature in `src/api.js` to accept a single `body` object (matching `capture`). Frontend was already passing object; backend now receives correctly.

6. **Duplicate chunk error on re-synthesis** — Added `DELETE FROM synthesis_chunks WHERE chat_uri = ?` before chunk insertion to allow re-synthesizing manually reset chats without unique key violation. Chunks are transient working data; safe to clear on re-run.

7. **Rate limit 429 flooding** — Raised `RATE_LIMIT_MAX` from 100 → 200 (per user, 60s window). Added logging when limit exceeded. Page-load burst (~15-20 concurrent requests) was triggering 429s.

### Result

- ✅ Synthesis logs visible in PendingChatCard Info modal
- ✅ Parse errors shown inline on card
- ✅ Preview and Capture workflows functional end-to-end
- ✅ Re-synthesis of reset chats succeeds
- ✅ All TiDB LIMIT-related 500 errors resolved
- ✅ API server stable on port 3100, Vite on 5173
- ⏳ **Root cause of malformed LLM JSON still under investigation**

---

## Current Diagnostic State

### Data Now Available

We can now inspect the actual LLM output and failure patterns via:

```sql
-- Failed chats with parse_error
SELECT 
  uri, 
  name, 
  status_detail,
  metadata->>'$.parse_error' AS parse_error,
  metadata->>'$.llm_raw' AS llm_raw,
  created_at
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail = 'parse_error'
ORDER BY created_at DESC 
LIMIT 20;

-- Synthesis audit trail for a specific chat
SELECT * FROM synthesis_audit WHERE chat_uri = ? ORDER BY created_at ASC;

-- Full synthesis logs for a specific chat
SELECT * FROM synthesis_logs WHERE chat_uri = ? ORDER BY created_at ASC;
```

**Via UI:** Click "Info" button on any failed PendingChatCard to see synthesis logs in modal.

### Observed Patterns (Preliminary)

From PAIN_LOG and session notes:
- Error manifests as `JSON.parse` failure in `synthesisWorker.js` when parsing LLM response
- LLM is supposed to return pure JSON array of entities per `synthesis_v4` prompt
- Actual output may include:
  - Markdown code fences ( ```json ... ``` )
  - Preamble text ("Here are the extracted entities:")
  - Trailing commentary
  - Incomplete/truncated JSON
  - Hallucinated non-JSON content

---

## Root Cause Hypotheses

| # | Hypothesis | How to verify | Likelihood |
|---|-----------|---------------|------------|
| 1 | **Markdown fences** — LLM wraps JSON in ```json ... ``` | Check `llm_raw` for fence patterns; try `stripFences()` before parse | High |
| 2 | **Preamble text** — LLM adds explanatory text before JSON array | Check if output starts with non-JSON text before `[` | High |
| 3 | **Trailing commentary** — LLM adds notes after JSON | Check if characters after closing `]` | Medium |
| 4 | **Truncated response** — LLM output cut off mid-JSON (token limit) | Check if JSON is incomplete (no closing brackets) | Medium |
| 5 | **Model-specific quirk** — Certain free models (Mistral, Google) more prone to fence-addiction | Correlate failures with `metadata.ai_provider` or `ai_model` fields | Medium |
| 6 | **Prompt ambiguity** — v4 prompt may not emphasise "NO TEXT, ONLY JSON" strongly enough | Review `synthesis_v4` prompt for strength of constraint | Low |
| 7 | **Context overflow** — Very large chunk causes LLM to forget instruction | Check chunk size vs model context window; look for failures on longer chunks | Low |

---

## Debugging Plan (Step-by-Step)

### Step 1 — Collect Sample Failures (NOW)

**Action:** Query DB for 5-10 recent `parse_error` chats with full `llm_raw`.

```sql
SELECT 
  uri,
  metadata->>'$.parse_error' AS parse_error,
  metadata->>'$.llm_raw' AS llm_raw,
  metadata->>'$.ai_provider' AS provider,
  metadata->>'$.ai_model' AS model,
  metadata->>'$.chunk_count' AS chunks,
  created_at
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail = 'parse_error'
ORDER BY created_at DESC 
LIMIT 10;
```

**Expected outcome:** See actual malformed JSON patterns. Copy `llm_raw` values into a scratch file for analysis.

### Step 2 — Pattern Classification

Categorise each failure type:

| Pattern | Detection | Count |
|---------|-----------|-------|
| Fenced ( ```json ... ``` ) | `llm_raw.includes('```')` | |
| Has preamble (starts with text before `[`) | `!/^\[/.test(llm_raw)` | |
| Trailing text after `]` | Characters after final `]` | |
| Incomplete JSON (missing `]` or `}`) | `JSON.parse` fails even after stripping fences | |
| Truncated (ends abruptly) | `llm_raw.length` near model's typical max, no closing brackets | |
| Other | notes | |

**Decision point:** If >50% are fenced or have preamble, implement preprocessing strip. If truncated, consider chunk size reduction or retry with "continue" prompt.

### Step 3 — Implement Preprocessing in synthesisWorker.js

Where: `synthesisWorker.js`, function that calls LLM and parses response (around line ~450-500 depending on version).

Add helper:

```javascript
function preprocessLLMResponse(raw, context = {}) {
  let cleaned = raw;

  // 1. Strip markdown fences ( ```json ... ``` or ``` ... ``` )
  cleaned = cleaned.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();

  // 2. Remove preamble: find first '[' and take everything from there
  const firstBracket = cleaned.indexOf('[');
  if (firstBracket > 0) {
    cleaned = cleaned.substring(firstBracket);
  }

  // 3. Remove trailing commentary after final ']'
  const lastBracket = cleaned.lastIndexOf(']');
  if (lastBracket >= 0 && lastBracket < cleaned.length - 1) {
    cleaned = cleaned.substring(0, lastBracket + 1);
  }

  // 4. Validate it's JSON array
  if (!cleaned.startsWith('[') || !cleaned.endsWith(']')) {
    throw new Error(`Preprocessed response is not a JSON array (first=${cleaned[0]}, last=${cleaned[cleaned.length-1]})`);
  }

  return cleaned;
}
```

Modify LLM response handling:

```javascript
// After receiving llmRaw from AI provider
try {
  const parsed = JSON.parse(llmRaw);
  // ... proceed
} catch (e) {
  console.log(`[Synthesis] JSON parse failed, attempting preprocessing...`);
  try {
    const cleaned = preprocessLLMResponse(llmRaw, { chatUri, chunkIndex });
    const parsed = JSON.parse(cleaned);
    // Log recovery: metadata_recovery = { original_error, cleaned }
    // Continue with parsed
  } catch (retryError) {
    // Mark as parse_error with details
    await db.execute(`UPDATE rel_entities SET 
      status_detail = 'parse_error',
      metadata = JSON_SET(metadata, '$.parse_error', ?) 
      WHERE uri = ?`, [retryError.message, chatUri]);
  }
}
```

**Logging:** Increment `synthesis_audit` with `outcome='parse_error_recovered'` if preprocessing succeeds.

### Step 4 — Test Recovery

1. Find a failed chat from Step 1 (copy its `uri`)
2. In DB, manually reset it: `UPDATE rel_entities SET status='pending_synthesis', status_detail='captured', metadata=JSON_REMOVE(metadata, '$.parse_error') WHERE uri = ?`
3. Trigger synthesis via UI "Process Now" or call `/api/data?resource=synthesis&action=run`
4. Watch `synthesis_logs` for that chat — confirm:
   - LLM response received
   - Preprocessing triggered (log "JSON parse failed, attempting preprocessing...")
   - Parse succeeds after cleaning
   - Entities created

### Step 5 — If Preprocessing Fails (Truncation)

If `llm_raw` is incomplete (no closing brackets):

- **Fix:** Reduce `CHUNK_SIZE` in `synthesisWorker.js` (currently probably ~4000 chars). Try 2000.
- **Or:** Implement retry with "continue from where you left off" prompt (more complex — defer to later).

### Step 6 — Add Observability

Add metrics to track recovery success:

```sql
-- In synthesis_audit, capture:
outcome: 'parse_error_recovered' | 'parse_error_unrecovered'
metadata: { original_error, cleaned_length, llm_raw_length, provider, model }
```

Weekly query: "What percentage of synthesis runs require preprocessing?" If >20%, prompt strength needs improvement.

---

## Fallback Plan (If Preprocessing Isn't Enough)

If patterns vary too much to catch with simple regex:

1. **Retry with clarification prompt** — On first parse failure, re-prompt LLM: "Your response was not valid JSON. Return ONLY a JSON array, no markdown, no commentary. Here's what you gave: [snippet]"
2. **Provider fallback cascade** — If a specific model consistently fences, downgrade it in FREE_CASCADE priority or add it to a blacklist with auto-retry on alternate provider
3. **Pre-parsing validation** — Before `JSON.parse`, run a lightweight state machine to extract the first `[` to last `]` substring and attempt parse on that only

---

## Success Criteria

- [ ] At least 10 parse_error samples collected and classified
- [ ] Preprocessing implemented and committed
- [ ] At least one failed chat successfully re-synthesised after fix (verified via UI and DB)
- [ ] `synthesis_audit` shows `parse_error_recovered` outcomes
- [ ] No new parse_error occurrences **on retry of previously-failed chats**
- [ ] Documentation updated (this doc + SESSION/STATE)

---

## Rollback Plan

If preprocessing introduces new errors:
- Revert `preprocessLLMResponse` call
- Keep original `JSON.parse(llmRaw)` attempt
- We still have parse_error visibility; can try alternative approach

---

## Next After This

Once parse_error root cause resolved:
- **S2-03** — Deduplication UI integration & contradiction resolution modal
- **S2-04** — TASKS.md sync & decoupling

---

## Docs Location

- **This doc:** `.planning/phases/S2-smart-dump-reconciliation/S2-02-debug-parse_error.md`
- **Session log:** `.planning/SESSION.md` (updated each turn)
- **State:** `.planning/STATE.md` (current position)
- **Pain log:** `.planning/PAIN_LOG.md` (issues found/fixed)

---

**Last updated:** 2026-04-27 21:50 UTC  
**By:** Kilo (debug session)
