# X1-17: Documentation & Codebase Reconciliation

**Original:** New ticket created during X1 status audit (2026-05-03)
**Deferred from:** N/A — this is the prerequisite for all other deferred work
**Priority:** P0 — blocking all X1-02–15, X1-16, and v1.2 planning

---

## Context

The codebase and documentation are fragmented:
- API endpoints and entity models documented in 10+ places (SYSTEM_REFERENCE_V2.md, API_REFERENCE.md, REL_DICTIONARY.md, docs/archive/, .planning/phases/*)
- No single file gives accurate orientation; new sessions require reading 20+ files to understand current state
- CTXO codebase mapping (symbol index, dependency graph, dead code) exists in session logs but not consolidated
- X1 deferred work cannot proceed without clear, up-to-date reference

This ticket creates `REF_DOCS/` as the **single source of truth** and archives old docs, then runs a full CTXO audit to produce `CTXO_AUDIT_SUMMARY.md`.

---

## Scope

### In Scope
1. **Generate current reference docs from live code:**
   - `API_REFERENCE_V3.md` — enumerate all `/api/*` endpoints by scanning handler files + `api/data.js` router
   - `REL_DICTIONARY_V3.md` — entity types, domains, status_detail values, URI scheme from `rel_entities` + handler code
   - `SYSTEM_REFERENCE_V3.md` — synthesize from SYSTEM_REFERENCE_V2.md but reconcile with actual code (verify patterns, update transaction coverage, add B4 findings)
   - `DEVELOPER_GUIDE_V3.md` — extract from DEVELOPMENT_DISCIPLINE.md + DEVELOPMENT_RITUAL.md + verified run/migrate/test steps

2. **Run CTXO codebase audit:**
   - Use `ctxo_get_symbol_importance`, `ctxo_find_dead_code`, `ctxo_get_changed_symbols`, `ctxo_get_blast_radius` on all B4-modified files
   - Generate `CTXO_AUDIT_SUMMARY.md` with: symbol index (top 50 by importance), dead code report, transaction coverage matrix (per handler), REL sync validation
   - Verify: all multi-entity writes have BEGIN/COMMIT/ROLLBACK; all entity creates have corresponding rel_entities upserts

3. **Archive old docs:**
   - Move `.planning/phases/` (except `X1-cleanup-deferred-work/`) to `.planning/archive/phases/`
   - Move `docs/archive/` → `ARCHIVE/docs/`
   - Move obsolete reference files (pre-2026-05-03) to `ARCHIVE/ref/`
   - Update root `README.md` (if exists) to point to `REF_DOCS/` as primary docs

4. **Update root orientation files:**
   - `SESSION.md` — point to `REF_DOCS/00-INDEX.md` as primary read
   - `CHRONOLOGICAL.md` — note consolidation complete
   - `AGENTS.md` — add note about `REF_DOCS/` location
   - `DEVELOPMENT_DISCIPLINE.md` — add doc update pre-flight requirement

### Out of Scope
- Implementing any X1-02–10, X1-13–15 deferred features
- Major code refactoring (only documentation generation and archiving)
- Creating new API endpoints or changing existing behavior

---

## Acceptance Criteria

- [ ] `REF_DOCS/` directory exists with at least 5 files: `00-INDEX.md`, `SYSTEM_REFERENCE_V3.md`, `API_REFERENCE_V3.md`, `REL_DICTIONARY_V3.md`, `DEVELOPER_GUIDE_V3.md`, `TICKETLIST_V3.md`
- [ ] Every doc accurately reflects **current codebase** (verified by spot-check grep against actual files)
- [ ] `API_REFERENCE_V3.md` lists every endpoint under `/api/*` with method, resource, brief description, handler file location
- [ ] `REL_DICTIONARY_V3.md` documents all REL entity types in use (≥12 types), domains (≥10), status_detail values, and URI patterns
- [ ] `SYSTEM_REFERENCE_V3.md` includes: transaction rules (all multi-entity writes wrapped), synthesis levels (L0→L1→L2), REL sync points (every input source), and B4 audit outcome
- [ ] `DEVELOPER_GUIDE_V3.md` includes: prerequisites, clone + install, DB connect, migrate, run, test, commit + format-check, pre-flight checklist
- [ ] `TICKETLIST_V3.md` consolidates all X1 tickets with updated statuses (X1-01/11/12 DONE, X1-16 KEPT, others deferred) and points to individual ticket files
- [ ] Old docs archived: `.planning/phases/` moved to `.planning/archive/phases/` (X1 directory kept); `docs/archive/` → `ARCHIVE/docs/`
- [ ] `SESSION.md` updated to direct readers to `REF_DOCS/00-INDEX.md` as primary orientation
- [ ] `CTXO_AUDIT_SUMMARY.md` generated and placed in `REF_DOCS/` with: top 20 important symbols, dead code list, transaction coverage confirmation
- [ ] All changes committed to `S2-00-complete` with message `X1-17: docs consolidation + CTXO audit — REF_DOCS/ created, old docs archived`

---

## Dependencies

- None within codebase (documentation-only)
- Requires: successful B4 completion ( ✅ done )
- Blocks: All other pending X1 tickets (X1-02–10, X1-13–16) until complete

---

## Estimate

TBD — likely 6–8 hours total:
- 2–3h generate/verify reference docs (manual extraction + CTXO queries)
- 1–2h CTXO audit runs and summary
- 1h archive old docs and update cross-references
- 1h commit, push, verify

---

**Deferred to:** X1-17 (this ticket) — current sprint  
**Cross-references:** `REF_DOCS/` (output), `CTXO_AUDIT_SUMMARY.md` (output), `.planning/phases/X1-cleanup-deferred-work/` (ticket home), `SESSION.md` (orientation update)
