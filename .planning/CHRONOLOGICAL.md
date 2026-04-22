# CHRONOLOGICAL DEVELOPMENT LOG

> **Created:** 2026-04-21
> **Purpose:** Consolidated timeline from ALL sources - shows what happened when
> **Sources:** CHANGELOG.md, CURRENT_PAIN_LOG.md, sprints/, dev-log, PHASE_INDEX, STATE.md

---

## 2026-04-21 — T1 Task System Complete

### ✅ Phase T1: Task System Overhaul (v2.0 Roadmap)

**Resumed from crash** at T1-01 (bidirectional sync). Session crashed mid-implementation.

**Completed:**

| Plan  | Name                              | Status      |
| ----- | --------------------------------- | ----------- |
| T1-01 | TASKS.md ↔ REL bidirectional sync | ✅ Complete |
| T1-02 | Task scheduler (due dates)        | ✅ Complete |
| T1-03 | Multi-source task aggregation     | ✅ Working  |
| T1-04 | Task → workflow auto-link         | ✅ Complete |

**Key Deliverables:**

1. **Due date field** - Added to task form + display (overdue in red)
2. **Full bidirectional sync** - UI ↔ REL ↔ TASKS.md
3. **New endpoint** - `tasks-sync-file` syncs file edits → REL
4. **UI button** - "↻ File" triggers reverse sync
5. **Multi-source aggregation** - UI + REL + file (already working)

**Files Modified:**

- `src/TheBrain.jsx` - due_date field
- `src/hooks/useTaskOps.js` - due_date + reset form
- `src/components/panels/BrainTabsPanel.jsx` - due display + sync button
- `src/api.js` - syncFromFile method
- `api/data.js` - registered tasks-sync-file
- `api/_lib/handlers/tasks.js` - sync logic + auto-link

**Docs Updated:**

- ROADMAP_V2.md - T1 complete (progress table)
- PHASE_INDEX.md - Added T1, S1, W1 phases
- SYSTEM_REFERENCE_V2.md - Tasks API + sync pattern
- CURRENT_PAIN_LOG.md - T1-01 through T1-04 entries
- STATE.md - Updated position

**Next:** Phase S1: Intelligent Sorting (S1-01: Hybrid dump parser)

---

## 2026-04-20 — V3 Synthesis Pipeline

### COMPLETE - Task Extraction Fix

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

- Changed from (line 304):

```javascript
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

---

## 2026-04-19 — Framework Registry + Memory Loop

### ⭐ NEW — Framework Registry (Phase 6)

- Created `src/utils/frameworkRegistry.js` - extensible framework config
- Frameworks: buidl (6 phases), life (4 phases), content (4 phases)
- Dynamic wizard steps from registry - no more hardcoded UI
- Template → Framework → Phase mapping wired

### ⭐ NEW — Staging → REL Integration

- Shadow copy on staging CREATE → writes to rel_entities
- Type: Staging, Domain: intake
- On moveToFolder → updates metadata.folder_path + triggers synthesis flag
- brain-context endpoint now returns staging_area stats

### Bug Fixes

- Fixed `parsed is not defined` in synthesisWorker.js (line 357-399 scope)
- ProviderDiagnostics module loading errors - rebuilt UI

### Database Hardening (Phase 0)

- `rel_entities`: Added `name`, `parent_uri` columns + indexes
- `projects`: Added `parent_id`, `framework`, `current_phase` columns

### Synthesis Lockdown (Phase 1)

- Created `src/utils/relRegistry.js` - system "constitution"
- Upgraded synthesis prompt to extract multiple entities
- Bumped max_tokens: 500 → 1500
- Enhanced dry-run output with preview

### Root Anchors (Phase 2)

- Created: identity:martin, project:the-brain-2026
- Created: area:health, area:business, area:relationships, area:creative, area:admin
- Created links between identity and project

### Memory Loop (Phase 3)

- Added `POST /api/data?resource=brain-capture` - session end
- Added `GET /api/data?resource=brain-context` - session start

### Feature Bridge (Phase 4)

- Daily check-ins now also write to REL
- Training logs now also write to REL
- Ideas now also write to REL

### Framework Unlock (Phase 5)

- New projects can select: BUIDL, Life, Content, Admin, Learning (later added: Learning)
- Phase dropdown updates dynamically based on framework

### Files Created/Modified

- `src/utils/frameworkRegistry.js` - NEW
- `src/utils/relRegistry.js` - NEW
- `src/synthesisWorker.js` - Multiple fixes
- `src/TheBrain.jsx` - Framework selector
- `api/_lib/handlers/sessions.js` - REL bridge
- `api/_lib/handlers/staging.js` - REL bridge

---

## 2026-04-18 — Synthesis Pipeline Complete (from ROADMAP.md)

### Complete

- Synthesis cascade fully working (free tier fallback → paid)
- Custom synthesis prompt editor in Diagnostics UI
- L-level fields renamed: l0_summary → l1_summary, l1_operational → l2_insight, l2_full → l0_raw
- 8 free providers configured (Kilo, Mistral, Google, Groq, OpenRouter)
- ProviderDiagnostics API endpoint added (was missing)
- Capture→Synthesize→Brief cycle documented

### The Capture → Synthesize → Brief Cycle

```
1. CAPTURE: POST /api/data?resource=rel {text, type, tags}
   → Creates rel_entity with status=pending_synthesis
   → If <500 chars + has type → status=complete (auto_captured)
                   ↓
2. SYNTHESIZE: synthesisWorker.js processes pending entities
   → Light extraction: first 200 chars as l1_summary
   → LLM extraction: generates l1_summary, l2_insight, l0_raw
   → status_detail = 'llm_synthesis' on success
                   ↓
3. BRIEF: Query /api/data?resource=rel&status=complete
   → Returns entities with l1_summary, l2_insight
```

### Confidence Logic (entities.js:633)

```javascript
const isConfident =
  textLength > 10 && textLength < 500 && type && type.length > 0;
// Confident → status='complete', status_detail='auto_captured'
// Uncertain → status='pending_synthesis' → triggers LLM synthesis
```

---

## 2026-04-16 — Provider Diagnostics + Multiple Fixes

### From ROADMAP.md

- Provider Diagnostics working (phase 8 complete)
- Multiple provider stability fixes
- Diagnostics UI shows all provider statuses

---

## 2026-04-13 — Phase 9 Testing + Synthesis Worker Fix

### From CURRENT_PAIN_LOG.md

#### ✅ Phase 1-2 Bootstrap Resource 500 Errors — VERIFIED FIXED

All 5 endpoints now return valid responses (not 500):

- `/api/data?resource=entity-tags` → `{"entity_tags":[]}`
- `/api/data?resource=tags` → `{"tags":[]}`
- `/api/data?resource=outreach-log` → `{"logs":[]}`
- `/api/data?resource=training-logs` → `{"logs":[]}`
- `/api/data?resource=notification-check` → `{"has_notifications":false}`

**Note:** These now require JWT auth (return "Unauthorised" without token) - expected behavior

#### ✅ 09-03: Synthesis Worker LLM Integration — FIXED

**Problem:**

- Synthesis worker attempts to call `/api/agents` for LLM synthesis but fails silently from server context
- Falls back to light extraction which produces basic L1 summaries
- UI shows "5 skipped" with no visibility into what happened

**Fix:**

- Verbose logging to Synthesis UI showing: what was sent to LLM, what failed, fallback used
- Created internal synthesis endpoint with server-side env API keys

#### ✅ 09-06: Verification — FIXED

- Raw source → L2 → L1 → L0 trace
- Manual edit survival
- valid_until hiding

---

## 2026-04-12 — Workflow Input Form Fix + Template Duplication

### From CURRENT_PAIN_LOG.md

#### 🔴 Template Duplication Bug — FIXED (code), DATA STILL DUPLICATED

**Problem:**

- Templates table has massive duplicates: 46 rows = only 5 unique templates!
- "BUIDL Framework" appears 10 times, "Blank" 10 times, etc.

**Root cause (FIXED):**

- POST to `/api/data?resource=templates` always inserts without checking if template exists
- No duplicate checking on create

**Fix applied (2026-04-11):**

- Code now checks for existing template by name before inserting
- If exists, updates instead of creating duplicate

**Data cleanup needed:**

- Run SQL to keep only most recent per template name

#### 🔴 04-12: Workflow Input Form Missing — ✅ RESOLVED

**Problem:**

- When starting video-auto-pipeline workflow, workflow skipped input modal and went straight to execution
- Console showed "No inputs needed, starting immediately" — but workflow HAS 3 input fields

**Root cause:**

- `workflow_templates` table `inputs` column was not being populated during `seedSystemWorkflows()`
- The JSON file has correct inputs, but database had empty `inputs` field
- Code was using `ON DUPLICATE KEY UPDATE` but missing `is_system` in update clause

**Fix applied (2026-04-12):**

1. **api/\_lib/handlers/workflows.js** — Added auto-reload on GET:
   - When loading system workflows, if `inputs` is empty, fetch from `/agents/workflows/{id}.json` and update database
   - Added `is_system` to the UPDATE clause
2. **src/components/WorkflowRunner.jsx** — Added debug logging to trace input parsing

---

## 2026-04-11 — Phase 9 Tasks + Synthesis Issues

### From CURRENT_PAIN_LOG.md

#### 🔴 09-03: Synthesis Worker LLM Integration — OPEN (later fixed 04-13)

**Problem:**

- Synthesis worker attempts to call `/api/agents` for LLM synthesis but fails silently from server context (no browser cookies)
- Falls back to light extraction which produces basic L1 summaries
- UI shows "5 skipped" with no visibility

**Technical root cause:**

- Server-side synthesis runs in Vercel serverless context
- `/api/agents` endpoint requires browser authentication (cookies)
- No server-to-server auth path exists

---

## 2026-04-06 — Provider Testing + Full Schema Audit

### From CURRENT_PAIN_LOG.md

#### ✅ 1.6-01: AI Provider Ghost API Problem — Root Cause Identified and Fixed

**Root cause:** Providers ARE being hit. The "ghost" appearance was caused by broken configs (out-of-credits, wrong model IDs, rate limits), not phantom routing.

**Baseline Run 1 (prompt: "who is awake"):**

- Mistral ✅ HTTP 200 | Kilo AI ✅ HTTP 200 | Google Gemini ✅ HTTP 200 | Groq ✅ HTTP 200
- DeepSeek ❌ HTTP 402 (out of credits) | OpenRouter ❌ HTTP 429 (rate-limited) | Together AI ❌ HTTP 400 (wrong model) | Moonshot — not implemented

**Baseline Run 2 — Free model deep test (prompt: "wagwan jiggabon"):**

- Working: `kilo-auto/free` ✅, `corethink:free` ✅, `arcee-ai/trinity-large-preview:free` ✅, `openrouter/free` ✅, `mistral-tiny` ✅, `gemini-2.5-flash` ✅
- Dead: `minimax/minimax-m2.1:free`, `z-ai/glm-5:free`, `giga-potato`, `nvidia/llama-3.1-nemotron-70b-instruct:free` (404), `qwen/qwen3-32b:free` (404)
- Rate-limited (kept as fallback): `meta-llama/llama-3.3-70b-instruct:free` (429 upstream Venice)

**All fixes applied:**

- SECURITY: `maskProviderUrl()` — Google API key masked
- DeepSeek, Moonshot, Together AI removed from cascade/advertised list
- 6 dead free models removed from `api/data.js`
- `free: true` added to Groq models
- FREE_CASCADE restructured

#### ✅ 1.6-02: SQL Schema Audit — Complete

**Result:** All 46 tables documented in `SQL_SCHEMA_STATE.md`

#### ⚠️ 1.6-03: REL Foundation Audit — IN PROGRESS

**Phase 1 findings (SQL baseline):**

- REL entity system: ✅ WORKING (108 entities, 364 links, 0 orphans)
- Task workflow linkage: ✅ WORKING
- Trust event logging: ✅ WORKING
- Trust aggregation: ✅ FIXED

**Phase 2 finding — TWO DISCONNECTED SYSTEMS:**

- **System A (User-Facing):** `tags`, `entity_tags`, `entity_links` — ALL 0 ROWS, never used
- **System B (REL Graph):** `rel_entities`, `rel_entity_links` — 108/364/0 rows
- **Gap:** Nothing connects them. User tags → System A, workflow outputs → System B.

---

## 2026-04-05 — Full End-to-End + Worker Integration

### From CURRENT_PAIN_LOG.md + SPRINT files

#### ✅ Sprint 1.5: Full Worker Integration

**Resolved:**

- TiDB JSON double-parse (`JSON.parse([object Object])`)
- Brain-Worker handshake (polling, job assignment, callback, workflow continuation)
- Worker shows "busy" with stuck job — "Reset Worker" button added
- `execution_location` field now respected by workflow engine

#### ✅ Complete Execution — 12-Step YouTube Pipeline

**Evidence:** Full 12-step YouTube pipeline (topic: alpha dog) executed end-to-end with Smart Worker (OpenClaw on Fly.io). All 12 steps completed.

---

## 2026-04-04 — Sprint 1 Complete + Archive

### From SPRINT_1_STABILISATION.md

#### Sprint 1 Complete — All Tickets DONE

| Ticket | Status      | Summary                             |
| ------ | ----------- | ----------------------------------- |
| S1-00  | ✅ COMPLETE | Provider diagnostic + 9 error types |
| S1-01  | ✅ COMPLETE | Generic Workflow Runner skeleton    |
| S1-02  | ✅ COMPLETE | YouTube Factory → Lego Format       |
| S1-03  | ✅ COMPLETE | Controlled Two-Way Sync             |
| S1-04  | ✅ COMPLETE | Basic Validation & Alignment        |
| S1-05  | ✅ COMPLETE | Documentation Update                |

#### Key Deliverables

- `src/genericWorkflowRunner.js` — 538 lines
- Workflow validation and execution
- Contract v1.2 compliance
- 12-step YouTube pipeline executed

#### Transition to Sprint 1.5

During S1-04, discovered that **real worker integration is larger scope than anticipated**

- Created `SPRINT_1_5_WORKER_INTEGRATION.md`

---

## 2026-04-03 — Provider Errors Classified

### From CURRENT_PAIN_LOG.md + SPRINT files

#### ✅ S1-00: Provider Diagnostic Layer COMPLETE

**Implemented:**

- `classifyProviderError()` — 9 error types
- `tool_calling: true/false` flags on all 34 models
- Two-step cascade: user-selected provider → 9-position free cascade
- Verbose logging for every provider attempt

#### Resolved Issues

- ✅ Mistral tool calling bug (`content: null` fix)
- ✅ Provider error misdiagnosis fixed
- Multiple model configurations cleaned up

---

## 2026-04-01 — Spine PoC Implementation Complete

### From archive/dev-log.md

#### Session 058 — Full Implementation

**Completed:** All 10 steps of Spine PoC Implementation Plan

**Key Changes:**

1. Database Schema Update �� Added `content_type`, `storage_ref` columns
2. Shared REL Tracking Utility (`api/_lib/relTracking.js`) — Created
3. Refactored Agent Execution — Uses shared REL tracking
4. Output Path Resolution — `{topic}`, `{date}`, `{run_id}` placeholders
5. Enhanced Worker Result Handling — Tier 1 inline, Tier 2 R2/S3
6. Trust Gate Pause Implementation — Workflows pause at gates
7. Trust Approval Handler Wiring — Resume on approval
8. TrustApprovalPanel UI Update — Output file display, navigation
9. Pipeline Templates Update — Namespaced output paths
10. Build Verification — All API files pass syntax checks

#### Architecture Impact

The Brain ↔ Worker architecture is now fully implemented:

1. **REL Entity Graph:** Unified tracking across agent and worker paths
2. **Trust Gates:** Workflows pause at gates, show in UI, resume on approval
3. **Output Path Resolution:** Template variables resolved before agent execution
4. **File Processing:** Tier 1 (inline) and Tier 2 (R2/S3) file storage supported
5. **Metadata Tracking:** Tags, decisions, metrics, review flags attached to REL entities

---

## 2026-03-31 — Previous Session Summaries

### From archive/SESSION-SUMMARY-2026-03-31.md

**Key Focus:** Initial test runs, provider config fixes, basic architecture

---

## 2026-03-18 — Test Suite Implementation

### From archive/dev-log.md

#### Session 056 — Comprehensive Test Suite

**Implemented:** 18 test modules, 175+ individual tests

**Test Modules:**

- Infrastructure: jest.config.js, babel.config.js, setupTests.js, run-tests.js
- Utilities: uri.test.js, modeHelper.test.js, projectFactory.test.js, constants.test.js (43 tests)
- Hooks: useUndoRedo.test.js, useBreakpoint.test.js, useSessionOps.test.js, useTaskOps.test.js (38 tests)
- Services: agents.test.js, workflows.test.js, memory.test.js, summaries.test.js, retrieval.test.js, agentFunctions.test.js (54 tests)
- Components: SmallComponents.test.jsx (12 tests)
- Integration: api.test.js, critical-path.test.js (25 tests)

---

## Quick Reference: Key Milestones

| Date       | Milestone                           | Status |
| ---------- | ----------------------------------- | ------ |
| 2026-03-18 | Test suite implemented (175+ tests) | ✅     |
| 2026-04-01 | Spine PoC complete (10 steps)       | ✅     |
| 2026-04-03 | Provider diagnostic layer           | ✅     |
| 2026-04-04 | Sprint 1 complete                   | ✅     |
| 2026-04-05 | Worker integration                  | ✅     |
| 2026-04-06 | Schema audit (46 tables)            | ✅     |
| 2026-04-12 | Workflow input fix                  | ✅     |
| 2026-04-13 | Synthesis worker fix                | ✅     |
| 2026-04-19 | Framework registry                  | ✅     |
| 2026-04-20 | V3 synthesis pipeline               | ✅     |

---

## Key Files Created Over Time

### Core Architecture

- `src/genericWorkflowRunner.js` — 538 lines
- `src/utils/frameworkRegistry.js` — 299 lines
- `src/utils/relRegistry.js` — Entity types/relations
- `api/_lib/relTracking.js` — Shared REL tracking
- `api/_lib/handlers/relTracking.js`

### Workflows

- `public/agents/workflows/video-auto-pipeline-generic.json`
- Multiple pipeline templates

### Database

- `SQL_SCHEMA_STATE.md` — 46 tables documented
- Multiple migrations executed

### Testing

- `src/genericWorkflowRunner.test.js` — 13 unit tests
- 18 test modules across codebase

---

## 2026-04-22 — S1 Intelligent Sorting Plans Created

### Session Resume: T1 Complete → S1 Pending

**Resumed from:** 2026-04-21T19:28:00Z
**Session start:** 2026-04-22T06:18:27+08:00

### Phase S1: Intelligent Sorting — Plans Created

| Plan  | Name                         | Status     | Key Deliverables                                                 |
| ----- | ---------------------------- | ---------- | ---------------------------------------------------------------- |
| S1-01 | Hybrid Dump Parser           | ✅ PLANNED | Note CRUD, dump parser, synthesis integration, BrainDumpPanel UI |
| S1-02 | Project Suggestion Engine    | ✅ PLANNED | Project suggestion logic, note → project link, suggestion UI     |
| S1-03 | Auto-categorize              | ✅ PLANNED | Domain classifier, staging → Note on moveToFolder                |
| S1-04 | Content → REL Entity Linking | ✅ PLANNED | Auto-link engine, link suggestions, approval UI                  |

### Files Created

- `.planning/phases/S1-intelligent-sorting/S1-01-PLAN.md`
- `.planning/phases/S1-intelligent-sorting/S1-02-PLAN.md`
- `.planning/phases/S1-intelligent-sorting/S1-03-PLAN.md`
- `.planning/phases/S1-intelligent-sorting/S1-04-PLAN.md`

### Next

- **Execute S1-01:** Hybrid Dump Parser (TDD flow)
- Start with Note CRUD handler + dump parsing tests

### Files Modified

- `.planning/STATE.md` — Updated position to S1
- `.planning/ROADMAP_V2.md` — Updated progress table
- `.planning/PHASE_INDEX.md` — Added S1 plan details
- `CURRENT_PAIN_LOG.md` — Added session entry

---

## 2026-04-23 — Documentation Consolidation

### Session: Documentation Structure Fix

**Problem:** CHRONOLOGICAL.md was in `.planning/temp/` (wrong), CURRENT_PAIN_LOG.md was in root (wrong), SESSION.md was missing.

**Completed:**

| Action                                                           | Status  |
| ---------------------------------------------------------------- | ------- |
| Moved CHRONOLOGICAL.md to `.planning/`                           | ✅ Done |
| Renamed CURRENT_PAIN_LOG.md → PAIN_LOG.md, moved to `.planning/` | ✅ Done |
| Created SESSION.md (1-liner, crash-safe)                         | ✅ Done |
| Updated AGENTS.md with new file paths                            | ✅ Done |
| Updated DEVELOPMENT_DISCIPLINE.md with new file paths            | ✅ Done |
| Archived old temp files to `.planning/temp/old/`                 | ✅ Done |

**Files Modified:**

- `AGENTS.md` — Updated all file references to `.planning/`
- `DEVELOPMENT_DISCIPLINE.md` — Updated all file references to `.planning/`

**Next:** Continue debugging or start new phase. Check `.planning/ROADMAP_V2.md`.

**Open issues:** See `.planning/PAIN_LOG.md`

---

_Last consolidated: 2026-04-23_
