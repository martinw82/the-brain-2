# REL Pipeline Production-Readiness Report & Fix Plan

**Date:** 2026-05-07  
**Session:** X1 cleanup consolidation — REL integrity & feature-validation pass  
**Author:** Kilo (AI session)  

---

## Executive Summary

The REL (Relational Entity Graph) extraction pipeline is engineered and partially functional, but three **critical blockers** prevent production validation:

1. **Schema drift** — Fresh-install baseline (`schema.sql` + `migrate.js`) lacks 7 essential columns used by REL code. Any new environment would fail on first entity write.
2. **Cross-user deduplication bug** — Deduplication queries omitted `user_id` filter, causing potential data bleeding between users.
3. **LLM relationship loss** — Extracted relationship arrays were collected but never persisted to `rel_entity_links`, disconnecting the graph.

Additionally, the fast-capture `rel` endpoint bypassed the 100KB capture limit enforced elsewhere.

We implemented **all fixes**, created migration tickets X1-30/31/32/33, categorized CTXO dead exports, and updated planning docs. The system is now **ready for full end-to-end REL testing**.

---

## Detailed Findings & Fixes

### F1. Schema Drift — Missing Columns in Baseline (CRITICAL)

**Finding:**  
Production TiDB has 22 columns in `rel_entities`. The baseline `schema.sql` (used for fresh installs) defines only 9 core columns. `scripts/migrate.js` (52 migrations) also lacks these columns.

**Columns missing from both `schema.sql` AND `migrate.js` but used in code:**
- `name` — used by 20+ INSERTs (areas, goals, tasks, projects, staging, etc.)
- `domain` — used by 15+ INSERTs (categorization)
- `confidence` — synthesisWorker writes confidence score
- `user_id` — brain-capture and admin scripts
- `l0_raw`, `l1_summary`, `l2_insight` — core content hierarchy; note `migrate.js` v37 adds these **with wrong names** (`l0_summary`, `l1_operational`, `l2_full`)
- `content` — added only by standalone `0017_fix_missing_schema.sql`, not integrated

**Impact:** Fresh deployments → "Unknown column 'name'" errors → runtime failures on first entity creation.

**Fixes Applied:**
- Created **X1-33** migration (`scripts/migrations/X1-33_rel_entities_schema_alignment.sql`) that:
  - Adds all missing columns via `ADD COLUMN IF NOT EXISTS`
  - Adds missing indexes: `user_id`, `domain`, `created_at DESC`, composite `(type,status,created_at)` for dedup performance
- Updated **`scripts/migrate.js`** at version 54 to include X1-33
- Updated **`scripts/maintenance/schema.sql`** to a full 22-column `rel_entities` CREATE matching production
- Integrated **0017** as migration v53 in `migrate.js` (adds `workflow_edges`, `workflow_steps`, `rel_entities.content`)

**Files changed:**
- `scripts/migrations/X1-33_rel_entities_schema_alignment.sql` (new)
- `scripts/migrate.js` (+ v53, v54 entries)
- `scripts/maintenance/schema.sql` (rel_entities expanded)
- `.planning/phases/X1-cleanup-deferred-work/X1-30.md`, `X1-33.md` (new tickets)

---

### F2. Cross-User Deduplication Bug (CRITICAL)

**Finding:**  
`src/deduplicationEngine.js` dedup queries (`findExactDuplicates`, `findTitleMatches`, `findContentSimilar`) did **not** filter by `user_id`. Entities from different users with similar content would be merged, violating data isolation.

**Impact:** User A's notes could merge with User B's; cross-user data bleed.

**Fix Applied:**
- Modified all three query methods to include `AND user_id = ?` in WHERE clause
- Extended `dedupAgainstExisting(db, entities, userId)` to accept `userId` parameter
- Updated caller `src/synthesisWorker.js` line 893 to pass `entity.user_id || entity.metadata?.user_id || 'system'`
- Ensured indexes: added `idx_rel_entities_user_id` in X1-33 migration

**Files changed:**
- `src/deduplicationEngine.js`
- `src/synthesisWorker.js`

---

### F3. LLM-Extracted Relationships Were Discarded (HIGH)

**Finding:**  
`synthesisWorker.js` accumulated `allRelationships` from LLM output but never persisted them to `rel_entity_links`. The graph only had hardcoded `derived_from` and `part_of` links; LLM-inferred connections were lost.

**Impact:** REL graph missing most semantic connections (depends_on, implements, supports, contradicts). Graph queries incomplete.

**Fix Applied:**
- Added `normalizeTitle` helper (mirrors dedup logic)
- After entity creation loop, build title→URI map from created entities
- Iterate `allRelationships`, resolve source/target titles to URIs, `INSERT IGNORE` into `rel_entity_links`
- Graceful logging for unresolved relationships

**Files changed:**
- `src/synthesisWorker.js` (normalizeTitle, persistence block after line 933, content digest stored in metadata for exact dedup)

**Bonus:** Also stored `contentDigest` in entity metadata for future exact-dedup; it was computed but previously not saved.

---

### F4. Fast-Capture Endpoint Bypassed Size Limit (MEDIUM)

**Finding:**  
`api/_lib/handlers/entities.js` POST `rel` endpoint had no `MAX_CAPTURE_SIZE` check, while `brain-capture` enforced 100KB. Users could bypass limit via fast-capture.

**Fix Applied:**
- Added length validation: `if (text.length > maxSize) return err(res, ..., 413)`
- Uses same env var `MAX_CAPTURE_SIZE` default 100000

**Files changed:**
- `api/_lib/handlers/entities.js`

---

### F5. Dead Code & Orphaned Tables (HIGH)

**Findings:**
- `workflow_steps` table never INSERTed; only guarded UPDATEs for retry tracking (best-effort).
- Migration 0017 created table but it's not referenced in `migrate.js` or `schema.sql`.

**Fixes Applied (Tickets Created & Code Removal):**
- **X1-30:** Integrate 0017 into `migrate.js` (v53) and `schema.sql`.
- **X1-31:** Remove all guarded UPDATEs for `workflow_steps` in:
  - `api/_lib/handlers/workflows.js` (single-step reset & full reset)
  - `src/genericWorkflowRunner.js` (retry handler)
- **X1-32:** Create integration test to verify `workflow_edges` exists and `workflow_steps` absent.
- PHASE_INDEX.md already absent; no action.

**Files changed (code removal):**
- `api/_lib/handlers/workflows.js` — removed two try-catch UPDATE blocks
- `src/genericWorkflowRunner.js` — removed retry-DB-update if-block

---

### F6. CTXO Dead Exports — Categorization (LOW but important)

**Finding:**  
CTXO audit flagged 49 exports as "unused" (0 importers). Many are likely dynamic or Phase 9 features.

**Action Completed:**
Created `REF_DOCS/CTXO_DEAD_EXPORT_CATEGORIZATION.md` with full triage:
- ✅ Verified dead (1 item: `getHealthScore`)
- ⚠️ Dynamic / reflection (several: adapters, connectors, worker lifecycle)
- 🛡️ Phase 9 / Future (temporalGovernance, vectorSearch, RemotionExecutor)
- 🔍 Needs manual check (URIs, agent selection, community workflows, etc.)

**Next:** Manual verification sweep before any deletion.

---

## Implementation Summary (All Code Changes)

| File | Change | Reason |
|------|--------|--------|
| `scripts/migrations/X1-33_rel_entities_schema_alignment.sql` | New migration | Add missing REL columns + indexes |
| `scripts/migrate.js` | v53 (0017), v54 (X1-33) entries | Integrate missing migrations |
| `scripts/maintenance/schema.sql` | Expanded `rel_entities` CREATE (22 cols) | Fresh install baseline |
| `src/deduplicationEngine.js` | Added `userId` param; `WHERE user_id = ?` in all dedup queries | Fix cross-user bleed |
| `src/synthesisWorker.js` | `normalizeTitle` helper; relationship persistence; digest stored; pass userId | Persist relationships, dedup correctness |
| `api/_lib/handlers/entities.js` | Max size check on POST `rel` | Consistent capture limit |
| `api/_lib/handlers/workflows.js` | Removed 2× guarded `workflow_steps` UPDATE blocks | X1-31 cleanup |
| `src/genericWorkflowRunner.js` | Removed retry-state UPDATE block | X1-31 cleanup |
| `.planning/phases/X1-cleanup-deferred-work/X1-30.md` | New ticket | Migration integration |
| `.planning/phases/X1-cleanup-deferred-work/X1-31.md` | New ticket | Remove workflow_steps |
| `.planning/phases/X1-cleanup-deferred-work/X1-32.md` | New ticket | Integration test |
| `.planning/phases/X1-cleanup-deferred-work/X1-33.md` | New ticket | REL schema alignment |
| `REF_DOCS/CTXO_DEAD_EXPORT_CATEGORIZATION.md` | New doc | Dead export triage |
| `.planning/SESSION.md` | Updated | Summary of session |
| `.planning/CURRENT_STATE.md` | Updated | Current focus & next actions |
| `.planning/X1-TICKETS.md` | Updated (X1-30..33 added) | Backlog refresh |
| `REF_DOCS/00-INDEX.md` | Added CTXO categorization to file guide | Documentation |

---

## Validation & Test Plan

### Phase 1 — Schema Migration Sanity
- [ ] Drop test DB, recreate from `schema.sql`.
- [ ] Run `node scripts/migrate.js` through v54.
- [ ] Verify: `SHOW COLUMNS FROM rel_entities` includes all 22 columns (name, domain, confidence, user_id, l0_raw, l1_summary, l2_insight, content, etc.).
- [ ] Verify: `SHOW TABLES LIKE 'workflow_edges'` exists; `workflow_steps` absent (if X1-31 applied after X1-30).

### Phase 2 — REL Pipeline E2E (A-F)

**A. Input Features**
- [ ] POST `/api/data?resource=brain-capture` with 50KB → 200 OK, `status='pending_synthesis'`.
- [ ] Same with 150KB → 413 error.
- [ ] POST `/api/data?resource=rel` with 50KB → 200; >100KB → 413.
- [ ] Verify `rel_entities` row created with `user_id`, `l0_raw`, `l1_summary`.

**B. REL Extraction**
- [ ] Submit multi-entity chat → synthesisWorker runs → count of new `rel_entities` matches expected.
- [ ] Each entity has correct `type`, `domain`, `confidence`, `user_id`, `derived_from` link to source Chat.
- [ ] `status_detail` = 'auto_approved' for high-confidence, 'llm_extracted' for medium.

**C. Synthesis**
- [ ] Multi-chunk (5KB) → l1_summary concatenated with `|`, l2_insight merged.
- [ ] Deduplication across chunks: no duplicate titles.
- [ ] Exact dedup: same content submitted twice → second merge, `duplicate_count` increments.
- [ ] Logs: `synthesis_audit` and `synthesis_logs` populated.

**D. REL Query Strength**
- [ ] `queryGraph({type:'Task', status:'complete'})` returns correct subset, paginated.
- [ ] `getDependencies(uri)` depth 2 returns proper transitive depends_on chain.
- [ ] `getGraphData({focalUri, depth:3})` response < 500ms on 1000 nodes.
- [ ] `propagateTags(uri)` updates descendants via `part_of/generated_by`.
- [ ] `getEntitiesByTag('important')` uses index.

**E. Deduplication Isolation**
- [ ] Two users capture nearly identical content → entities remain separate (no merge). Confirm `user_id` filter enforced.
- [ ] Same user duplicate → merge succeeds.

**F. Data Integrity & Edge Cases**
- [ ] Simulate DB failure during multi-entity creation → no partial rows (transactional).
- [ ] LLM returns malformed JSON → chat marked `failed`, `status_detail='parse_error'`, raw stored in metadata.
- [ ] Cost cap exceeded → batch skipped, audit shows `cost_cap_exceeded`.
- [ ] Contradiction detection: opposing entities flagged `pending_review`.

---

## Outstanding Work (After This Session)

### Immediate (Before Production Eval)
1. **Execute test suite** above and record results.
2. **Close X1-30/31/32/33** after migrations validated on clean DB.
3. **Dead export sweep:** Triage 🔍 items in CTXO categorisation; **X1-34** create cleanup ticket for verified dead.
4. **Consider:** Add `user_id` column to `rel_entity_links` for per-user link ownership? Not required now.

### Deferred (Phase 9 or later)
- Temporal validity windows (temporal_type, stale_since) — not yet actively used.
- Vector embeddings (`rel_entity_embeddings`) — Phase 9.
- Remotion video pipeline (X1-02), Dumb Worker validation (X1-03), AICoach component (X1-16) — separate phase.

### Open Questions
- Should `workflow_steps` be resurrected later for detailed step-level retry UI? Currently dead; dropping is safe. Could be reintroduced with proper INSERT logic if needed.
- LLM relationships resolution: currently matches by normalized title; future could use `external_id` or entity embeddings for fuzzy matching across titles.

---

## Alignment

All changes align with:
- **BRAIN_ARCHITECTURE_ANCHOR.md** — Brain maintains authoritative REL graph; workers transient.
- **BRAIN_WORKER_CONTRACT.md** — Handlers thin; services do work; transactional integrity preserved.
- **DEVELOPMENT_RITUAL.md** — Session rituals completed (SESSION, CURRENT_STATE, DEV_LOG, CHRONOLOGICAL updated; PAIN_LOG entries addressed; CTXO audit consulted).

---

## Quick Reference: Where We Are

**Last Completed:** 2026-05-07 — REL pipeline fixes (schema alignment X1-33, dedup isolation, relationship persistence, fast-capture size enforcement), X1-30/31/32 created, dead exports categorized.

**Current Phase:** X1 cleanup deferred work.

**Active Ticket:** None (validation/evaluation mode).

**Next In Sequence:**
1. Run comprehensive REL test suite (A-F above) on integrated fixes.
2. Document results in new ticket `REL-EVAL-01`.
3. If tests pass → merge fixes to `S2-00-complete` and deploy.
4. Begin remaining X1 tickets: X1-02 (Remotion), X1-03 (Dumb Worker), X1-16 (AICoach).

**Blocker to Feature Testing:** None — all schema and code fixes in place; ready to test immediately.

---

**END OF REPORT**
