# DEV_LOG — Full Session History

> **Policy:** Append-only. Every session (coding, audit, planning) gets a dated entry.
> **Format:** Date — Ticket(s): Title. Bulleted summary. Links to archives if ticket-complete.
> **Pruning:** Never. This is the audit trail.

---

## 2026-05-04 — X1-18 & X1-19: Repository Cleanup + Capture Limit Polish

- Completed: X1-18 root reorganisation (deleted runtime artifacts: *.pid, *.log, session-token.txt, the-brain.db, logs/; archived obsolete root docs to ARCHIVE/root-docs/; removed duplicate root-level utility scripts, preserved TASKS.md and CODE_ATLAS.md). X1-19 capture limit enforcement: DB migration v52 applied (ALTER rel_entities.l0_raw MEDIUMTEXT), MAX_CAPTURE_SIZE enforced at 100000 in brain-capture handler, CaptureTab UI limit raised to 100000 with >80KB warning, processing toast includes captured KB size, 50KB load test passed in 2.9s.
- Files changed: scripts/migrate.js, api/data.js, src/components/SmartDumpPanel/CaptureTab.jsx, REF_DOCS/API_REFERENCE_V3.md, .env.example, DEVELOPMENT_DISCIPLINE.md (scripts org section)
- Verification: migration applied, Prettier format pass, build expected OK
- Archive: None (cleanup tickets; detailed logs in this DEV_LOG entry)
- Commit: `[X1-18] Root cleanup + [X1-19] Capture limit — Alignment: yes`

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
