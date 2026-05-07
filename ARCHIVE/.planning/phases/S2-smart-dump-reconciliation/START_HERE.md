# S2-02 Debug Session — Parse Error Investigation: Start Here

> **Date:** 2026-04-27
> **Status:** ACTIVE — Infrastructure complete, pattern analysis pending
> **Next:** Run diagnostic queries, classify patterns, implement preprocessing
> **Read order:** This → `S2-02-debug-parse_error.md` → `parse_error_queries.sql` → `synthesisWorker.js`

---

## What You're Looking At

You're in the middle of debugging the SmartDump synthesis `parse_error` issue. The infrastructure is now stable — you just need to figure out **why the LLM keeps returning malformed JSON** and fix it.

---

## What's Already Done

**Infrastructure (completed this session):**
- ✅ Synthesis logs visible in UI (Auth header fix)
- ✅ Parse errors shown inline on PendingChatCard
- ✅ Rate limit raised to 200 (60s window) — eliminates 429 noise
- ✅ TiDB LIMIT incompatibilities fixed (5+ endpoints)
- ✅ smartDump.preview signature corrected
- ✅ Duplicate chunk on re-synthesis fixed
- ✅ API server (3100) + Vite (5173) running cleanly with logging

**Docs updated:**
- `SESSION.md` — reflects current debugging focus
- `STATE.md` — shows S2-02 as `DEBUGGING PARSE_ERROR`
- `CHRONOLOGICAL.md` — 2026-04-27 entry extended with this work
- **New debug kit:** `.planning/phases/S2-smart-dump-reconciliation/`
  - `S2-02-debug-parse_error.md` ← **main plan** (read this)
  - `parse_error_queries.sql` ← diagnostic queries
  - `debug-parse-error.js` ← automated sample collector
  - `DEBUG_README.md` ← quick-start

**Old error files deleted:** `newerrors*.md`, `moreerrors.md` (stale)

---

## What's Left (The Actual Bug)

LLM returns malformed JSON in `synthesis_v4` extraction step → `JSON.parse` fails → Chat status = `parse_error`.

**You need to:**
1. Run diagnostic queries (see `parse_error_queries.sql`)
2. Look at actual `llm_raw` content from failed chats
3. Identify common pattern (likely: markdown fences, preamble text, truncation)
4. Implement `preprocessLLMResponse()` in `synthesisWorker.js` (code provided in main plan doc)
5. Test recovery on a failed chat
6. Verify `synthesis_audit` shows `parse_error_recovered`

---

## Quick Start (5 min)

```bash
# 1. Connect to DB (use your preferred client)
mysql -h $DB_HOST -P $DB_PORT -u $DB_USER -p $DB_NAME

# 2. Paste query #1 from parse_error_queries.sql
#    (or run: node debug-parse-error.js from the phase folder)

# 3. Copy 5-10 llm_raw values into a text file
#    Look for: fences (```json), preamble text, trailing commentary

# 4. Open synthesisWorker.js (~line 450-550), find where LLM response is parsed
#    Add preprocessing helper (copy from S2-02-debug-parse_error.md)

# 5. Reset a failed chat and retry via UI "Process Now"
#    Watch Info modal logs — should show "JSON parse failed, attempting preprocessing..."
```

---

## Files You'll Touch

| File | Change |
|------|--------|
| `src/synthesisWorker.js` | Add `preprocessLLMResponse()` + recovery try-catch |
| `src/api.js` (optional) | May need to adjust AI provider cascade if specific model is culprit |
| DB (manual) | Reset test chats: `UPDATE rel_entities SET status='pending_synthesis', status_detail='captured' WHERE uri=?` |

---

## Success Signal

After fix:
- New parse_error occurrences → 0 for retry of previously-failed chats
- Info modal shows entities extracted, not error
- `synthesis_audit.outcome` = `parse_error_recovered` for recovered ones
- **You can now complete S2-02** and move to S2-03 (deduplication UI)

---

## If Preprocessing Fails

Rollback: comment out preprocessing call, keep original `JSON.parse(llmRaw)`.

Alternative strategies in the plan doc (retry with clarification prompt, provider blacklist, chunk size reduction).

---

## Server Monitoring

```bash
# API logs
tail -f /root/.openclaw/brain-local/api-server.log

# Frontend logs (Vite)
tail -f /root/.openclaw/brain-local/vite-dev.log

# Live reload: Both already running
#   API:  http://localhost:3100
#   UI:   http://localhost:5173
```

---

## Questions?

Check:
- Main plan: `.planning/phases/S2-smart-dump-reconciliation/S2-02-debug-parse_error.md`
- Quick start: `.planning/phases/S2-smart-dump-reconciliation/DEBUG_README.md`
- SQL queries: `.planning/phases/S2-smart-dump-reconciliation/parse_error_queries.sql`

---

**Ready to debug.** Start with the diagnostic SQL queries.
