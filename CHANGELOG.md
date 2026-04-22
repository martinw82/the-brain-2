# Brain System Changelog

**Latest Update:** 2026-04-22

---

## 2026-04-22 - V2.0 Roadmap Complete (T1 + S1 + W1)

### ✅ COMPLETE - All 12/12 Plans

| Phase                   | Plans | Status | Key Deliverables                    |
| ----------------------- | ----- | ------ | ----------------------------------- |
| T1: Task System         | 4/4   | ✅     | TASKS.md ↔ REL sync, task scheduler |
| S1: Intelligent Sorting | 4/4   | ✅     | Hybrid Dump Parser, auto-categorize |
| W1: Working Workflows   | 4/4   | ✅     | YouTube E2E, Content Factory        |

### Phase T1: Task System (4/4)

- T1-01: TASKS.md ↔ REL sync (bidirectional)
- T1-02: Task scheduler with due dates
- T1-03: Multi-source task aggregation
- T1-04: Task → workflow auto-link

### Phase S1: Intelligent Sorting (4/4)

- S1-01: Hybrid Dump Parser (Note CRUD, chunkText, cost estimation)
- S1-02: Project Suggestion Engine (BrainDumpPanel UI)
- S1-03: Auto-categorize staging (classifyStagingContent)
- S1-04: Content → REL entity linking (auto-link)

### Phase W1: Working Workflows (4/4)

- W1-01: YouTube Pipeline E2E (verify-template, workflow-complete)
- W1-02: Content Factory (content-factory.json)
- W1-03: Competition Hunter (competition-hunt handler)
- W1-04: Workflow Metrics (workflowHandoff.js)

### Files Created

- `api/_lib/handlers/notes.js` - Note CRUD + extraction
- `api/_lib/handlers/contentFactory.js` - Content Factory
- `api/_lib/handlers/competitionPipeline.js` - Competition
- `api/_lib/handlers/workflowHandoff.js` - Generic handoff
- `src/utils/dumpParser.js` - Chunking + cost estimation
- `src/components/BrainDumpPanel.jsx` - Dump UI
- `src/components/NoteDetailPanel.jsx` - Link suggestions
- `public/agents/workflows/content-factory.json` - Workflow

### Tests

- 48+ unit tests across dumpParser, notes, staging, workflows

---

## 2026-04-20 - V3 Synthesis Pipeline

### ✅ COMPLETE - Task Extraction Fix

| Issue                                 | Fix                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------- |
| Tasks not extracted from captures     | Implemented v3 synthesis prompt with explicit `rel_entities` extraction |
| Preview showing empty `extracted: []` | Fixed scope bug - moved `extractedEntitiesFromLLM` to outer scope       |
| No diagnostics visible                | Added `sync_diagnostics` to preview output                              |
| Priority not extracted                | v3 prompt now extracts P0-P3 from content                               |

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

_See git history for earlier entries_
