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

- Completed: X1-18 repository reorganisation (clean root, scripts organized, obsolete docs archived). X1-19 capture limit 100KB enforced (DB migration v52, handler validation, UI polish, 50KB load test passed in 2.9s). Full system audit performed (DB, API security, performance, code quality) with critical fixes: migration 0017 created `workflow_steps` and `workflow_edges` tables, added `rel_entities.content`; hardened auth (removed AUTH_EXEMPT from brain-capture/brain-context, added dual JWT-or-service-token with SERVICE_USER_ID, removed `'system'` fallback); agents API made fail-stop (JWT_SECRET required); N+1 queries fixed (batch edge fetch/insert, LIMIT 200 on dedup candidates); batch tag propagation (multi-row INSERT); removed ~450 lines dead duplicate code in BrainTabsPanel.jsx; added PropTypes to 9 components; enforced 30s timeouts on external AI calls (synthesisWorker, api/ai, api/agent-execute); removed stack trace leakage from api/data.js.
- Files changed: scripts/migrations/0017_fix_missing_schema.sql (new), api/data.js, api/agents.js, api/ai.js, api/agent-execute.js, api/_lib/handlers/workflows.js, src/deduplicationEngine.js, src/entityGraph.js, src/synthesisWorker.js, src/TheBrain.jsx, src/components/panels/{BrainTabsPanel.jsx,TasksPanel.jsx}, src/components/{ProjectHub.jsx,TrustApprovalPanel.jsx,ProjectCard.jsx}, src/components/SmartDumpPanel/{CaptureTab.jsx,ReviewTab.jsx,EntityApprovalCard.jsx}, package.json, package-lock.json, REF_DOCS/API_REFERENCE_V3.md, .env.example, .planning/{SESSION.md,CHRONOLOGICAL.md}, scripts/add_prop_types.py
- Verification: node --check on all patched JS; syntax errors fixed; migration applied to live TiDB; Prettier pass expected; load test passed earlier
- Archive: None (consolidated audit tickets; detailed logs in PAIN_LOG and CHRONOLOGICAL)
- Commit: `[X1-18] Root cleanup + [X1-19] Capture limit + [X1-20..28] Audit fixes — Alignment: yes`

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
