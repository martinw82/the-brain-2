# S2-02 Parse Error Debug Kit

Quick-start for debugging synthesis parse failures.

---

## Quick Diagnostic (One-liner SQL)

Paste into your MySQL/TiDB client:

```sql
SELECT 
  uri,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.parse_error')) AS error,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')) AS llm,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')) AS provider,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model')) AS model
FROM rel_entities
WHERE type='Chat' AND status_detail='parse_error'
ORDER BY created_at DESC LIMIT 10;
```

---

## Files in This Kit

| File | Purpose |
|------|---------|
| `S2-02-debug-parse_error.md` | Full debugging plan: hypotheses, steps, remediation code |
| `parse_error_queries.sql` | SQL queries to collect failure samples and classify patterns |
| `debug-parse-error.js` | Node script to run query #1 automatically and print snippets |

---

## Step-by-Step Debug Flow

1. **Collect samples** — Run query #1 from `parse_error_queries.sql` (or `node debug-parse-error.js`)
2. **Copy `llm_raw`** values into a text file `llm_samples.txt`
3. **Pattern classification** — Manually scan for:
   - ```json fences ```
   - Text before first `[` (preamble)
   - Text after last `]` (trailing)
   - Missing closing brackets (truncation)
4. **Implement preprocessing** in `src/synthesisWorker.js` (see code in main plan doc)
5. **Test recovery** on a failed chat (reset + reprocess)
6. **Verify** via Info modal or `synthesis_audit` outcome = `parse_error_recovered`

---

## Expected Patterns (Before Fix)

**Fenced:**
```
```json
[ { "type": "note", ... } ]
```
```

**Preamble + Fenced:**
```
Here are the extracted entities:

```json
[ { "type": "note" } ]
```
Hope this helps!
```

**Truncated:**
```
[ { "type": "note", "content": "...
```

---

## Success Signal

After preprocessing fix:
- `synthesis_audit.outcome` contains `'parse_error_recovered'`
- Chat status moves from `parse_error` → `complete` (or `pending_review` if confidence low)
- Info modal shows entities, not error

---

## Rollback

If preprocessing breaks valid responses:
```javascript
// Comment out the try-catch retry block in synthesisWorker.js
// Revert to original: JSON.parse(llmRaw) only
```

Keep the old code in a git branch for safety.

---

**Last updated:** 2026-04-27 21:55 UTC
