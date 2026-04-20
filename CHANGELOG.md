# Brain System Changelog

**Latest Update:** 2026-04-20

---

## 2026-04-20 - V3 Synthesis Pipeline

### ✅ COMPLETE - Task Extraction Fix

| Issue | Fix |
|-------|-----|
| Tasks not extracted from captures | Implemented v3 synthesis prompt with explicit `rel_entities` extraction |
| Preview showing empty `extracted: []` | Fixed scope bug - moved `extractedEntitiesFromLLM` to outer scope |
| No diagnostics visible | Added `sync_diagnostics` to preview output |
| Priority not extracted | v3 prompt now extracts P0-P3 from content |

### Files Modified
- `prompts/synthesis_v3.md` - NEW (v3 REL-aligned prompt)
- `src/synthesisWorker.js` - extraction logic, scoping fix, diagnostics
- `api/data.js` - removed truncation

### Key Changes

**1. v3 Synthesis Prompt** (`prompts/synthesis_v3.md`)
- Extracts `rel_entities` array with base_type, domain, title, content, status, metadata
- Includes `sync_diagnostics`: total_extracted, tasks_found, new_items_count
- Priority extraction: P0/P1/P2/P3
- Status inference: pending/active/completed/blocked

**2. Extraction Logic Fix** (`src/synthesisWorker.js`)
```javascript
// Changed from (line 304):
let summary, l1, source, parsed = null, extractedEntitiesFromLLM = [], syncDiag = {};

// Now saves to outer scope:
extractedEntitiesFromLLM = parsed.rel_entities || [];
syncDiag = parsed.sync_diagnostics || {};

// Preview now shows:
preview: { extracted: extractedEntitiesFromLLM, diagnostics: syncDiag }
```

**3. Guardrail** 
- Logs warning if zero extraction from substantial input (>500 chars)
- Diagnostics show: tasks_found, new_items_count, uncertain_items

### Current State
- **Total Tasks in REL:** 20
- **Status:** 19 pending, 1 complete
- **Preview: ✅** Shows extracted entities and diagnostics

### Next Steps (from plan)
1. Add TASKS.md sync hook (Phase 4)
2. Add 3-way sync verification (Phase 5)
3. Add failure recovery table (Phase 6)

---

## Previous Log

*See git history for earlier entries*