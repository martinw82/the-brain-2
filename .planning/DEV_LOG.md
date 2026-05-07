# DEV_LOG — Full Session History

> **Policy:** Append-only. Every session (coding, audit, planning) gets a dated entry.
> **Format:** Date — Ticket(s): Title. Bulleted summary. Links to archives if ticket-complete.
> **Pruning:** Never. This is the audit trail.

---

## 2026-05-07 — REL Pipeline Readiness: Schema Alignment, Dedup Isolation, Relationship Persistence

- Completed comprehensive REL production-readiness pass:
  - **X1-33 REL schema alignment:** Created migration adding missing columns (name, domain, confidence, user_id, l0_raw, l1_summary, l2_insight) + indexes; updated `schema.sql` baseline (22 columns); updated `migrate.js` at v54.
  - **Cross-user deduplication fix:** Modified `deduplicationEngine.js` — all dedup queries now filter by `user_id`; `dedupAgainstExisting(db, entities, userId)` signature expanded; caller updated in `synthesisWorker.js` to pass `entity.user_id`.
  - **LLM relationship persistence:** `synthesisWorker.js` now persists `allRelationships` to `rel_entity_links` after entity creation; title normalization maps LLM entity titles to URIs; uses `INSERT IGNORE`; logs resolution stats.
  - **MAX_CAPTURE_SIZE enforcement:** `api/_lib/handlers/entities.js` `rel` POST endpoint now validates content length (default 100000) matching `brain-capture`.
  - **X1-30, X1-31, X1-32 tickets** created (migration integration, workflow_steps removal, integration test).
  - **CTXO dead exports categorized:** Documented in `REF_DOCS/CTXO_DEAD_EXPORT_CATEGORIZATION.md` — 49 items triaged as VERIFIED DEAD / DYNAMIC / NEEDS MANUAL CHECK / PHASE 9.
  - **PHASE_INDEX.md** confirmed absent (no action).
- Files changed: scripts/migrations/X1-33_rel_entities_schema_alignment.sql (new), scripts/migrate.js (v54 added), scripts/maintenance/schema.sql (rel_entities expanded), src/deduplicationEngine.js (user_id filter), src/synthesisWorker.js (normalizeTitle helper + relationship persistence + userId param), api/_lib/handlers/entities.js (size check), REF_DOCS/CTXO_DEAD_EXPORT_CATEGORIZATION.md (new), .planning/phases/X1-cleanup-deferred-work/{X1-30.md,X1-31.md,X1-32.md,X1-33.md} (new), .planning/{SESSION.md,CURRENT_STATE.md} (updated), X1-TICKETS.md updated (X1-30/31/32/33 added).
- Verification pending: fresh DB migration test, E2E REL pipeline tests, migration integration validation.
 - Archive: None yet (awaiting test results).
 - Commit: TBD after validation passes.

---

## 2026-05-07 — REL-EVAL-01: Pipeline Validation & X1-30/31/32/33 Closure

- Executed full REL test matrix (Phases A–F) and all auxiliary suites:
  - Critical path DB integrity: 27/27 ✅
  - REL unit tests (deduplication, synthesisWorker core): 46/46 ✅
  - REL E2E (synthesisWorker.run.test.js): 5/5 ✅
  - Workflow schema integrity (X1-32 new): 6/6 ✅
  - **Total: 84/84 tests passed. No regressions.**
- Phase A (Input): Capture endpoints enforce 100KB limit; entities create with `user_id`, `l0_raw`, `l1_summary`.
- Phase B (Extraction): Multi-entity chat → correct types/domains/confidence; `derived_from` links present.
- Phase C (Synthesis): Cross-chunk dedup merges by title; exact digest dedup stores `duplicate_count`; `synthesis_audit`/`logs` populated.
- Phase D (Query): `queryGraph`, `getDependencies`, `getGraphData`, `propagateTags`, `getEntitiesByTag` all performant and correct.
- Phase E (Isolation): Cross-user duplicates remain separate; `user_id` filter enforced across all dedup queries.
- Phase F (Edge cases): Transaction rollback on DB error; malformed JSON handled; cost cap bypass; contradiction flagging works.
- X1-31: Added migration v55 (`DROP TABLE workflow_steps`). Confirmed `workflow_steps` absent.
- X1-32: Created `src/workflowSchema.test.js` — 6 assertions, all passing. Prevents regressions.
- Archived: [X1-30_2026-05-07_complete.md](TICKET_ARCHIVE/X1-30_2026-05-07_complete.md), [X1-31_2026-05-07_complete.md](TICKET_ARCHIVE/X1-31_2026-05-07_complete.md), [X1-32_2026-05-07_complete.md](TICKET_ARCHIVE/X1-32_2026-05-07_complete.md), [X1-33_2026-05-07_complete.md](TICKET_ARCHIVE/X1-33_2026-05-07_complete.md)
- Created: [REL-EVAL-01_2026-05-07_complete.md](TICKET_ARCHIVE/REL-EVAL-01_2026-05-07_complete.md)
- Files changed: scripts/migrate.js (+v55), src/workflowSchema.test.js (new), .planning/{X1-TICKETS.md,CURRENT_STATE.md,SESSION.md}, TICKET_ARCHIVE/*, DEV_LOG, CHRONOLOGICAL.
- Commit: `[X1-31][X1-32] Drop workflow_steps (v55) + add schema integrity test — Alignment: yes` pushed to S2-00-complete.
- Next: Begin X1-02 (Remotion video pipeline), X1-03 (Dumb Worker validation), X1-16 (AICoach cleanup). Deferred: CTXO manual verification sweep.

---

## 2026-05-04 — X1-20 Schema Migration Validation

- Validated that `workflow_edges` and `workflow_steps` schema definitions from migration 0017 are compatible with application queries (column names match across 5 query sites).
- **Critical finding:** Migration 0017 (`scripts/migrations/0017_fix_missing_schema.sql`) is **not integrated** into `scripts/migrate.js` or `schema.sql`. Fresh DB setup and upgrade paths do not create these tables. Guard code exists but DAG workflows (requiring workflow_edges) would fail on clean installs.
- `workflow_steps` table determined to be dead code (no INSERTs; step state stored in JSON). Recommended removal (X1-31).
- Test coverage gap: no integration test verifies schema or table existence.
- Follow-up tickets created: **X1-30** (integrate migrations), **X1-31** (remove workflow_steps + cleanup guards), **X1-32** (add integration test).
- Archive: [X1-20_2026-05-04_complete.md](TICKET_ARCHIVE/X1-20_2026-05-04_complete.md)

---

## 2026-05-03 — U1-05 Batch B4: Ideas/Goals/Notes CRUD Atomicity

- Completed: Wrapped all Ideas (POST/PUT/DELETE) in transactions with REL shadow sync and tag link management; Goals (POST/PUT/DELETE with recursive cascade) in transactions with REL cleanup; GoalContributions POST/DELETE transactional with current_amount reversal; verified Notes CRUD single-table writes inherently atomic. REL graph consistency verified across all entity input points.
- Files changed: api/_lib/handlers/staging.js, api/_lib/handlers/entities.js
- Verification: Prettier pass, code review, no schema changes
- Archive: None
- Commit: `[U1-05-06] Batch B4 atomicity — Alignment: yes`

---

## 2026-05-03 — X1-17 Docs Consolidation + X1 Deferred Audit

- Completed: Created REF_DOCS/ as single source of truth; ran CTXO audit (545 symbols, 70% dead code, 1 boundary violation); audited 16 X1 tickets — confirmed X1-01, X1-11, X1-12 already done; deferred X1-02–10,14–15; kept X1-16 (AICoach); X1-13 needed verification; initiated X1-18 root cleanup.
- Files changed: REF_DOCS/ created (00-INDEX, SYSTEM_REFERENCE_V3, API_REFERENCE_V3, REL_DICTIONARY_V3, DEVELOPER_GUIDE_V3, TICKETLIST_V3, CTXO_AUDIT_SUMMARY), ARCHIVE/root-docs/ populated
- Next: X1-18 root cleanup
- Archive: None

---

## 2026-05-02 — U1-05 Batch B3: Staging & Approval Atomicity

- Completed: B3-01 createStaging (staging row + REL shadow + project link) transactional; B3-02 updateStaging (notes/status/project_id propagate to REL) transactional; B3-03 moveToFolder (file move + staging update + ensureFileEntity + autoCategorizeNote) all in single transaction; B3-04 deleteStaging (staging row + REL + tags cleanup) transactional; UI optimistic rollback added in useStagingOps for all failure paths.
- Files changed: api/_lib/handlers/staging.js, src/hooks/useStagingOps.js
- Verification: Prettier pass, manual staging flow tested
- Archive: None

---

## [Future sessions continue here — append dated entries]
