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

## 2026-05-07 — X1-34: User Flow Validation Sweep — UI Blockers Fixed

**Tickets:** X1-34 (active); X1-02, X1-03, X1-16 deferred

### Summary
Conducted first-pass manual QA of core user flows (signup → capture → synthesis → REL). Discovered and fixed six UI blockers that prevented smooth test execution:
- Onboarding wizard crash at template selection step
- Daily check-in modal incorrectly showing on first login
- Process Now button in Queued tab provided no immediate visual feedback
- Brain Dump (Capture) tab content not scrollable in Hub view
- Quick Dump quick-action button on Dashboard did nothing
- Cross-user queue contamination (users seeing other users' pending captures)

All fixes deployed; build successful. Manual verification now ready to proceed.

### What Was Done
- **UX-1 Onboarding crash:** Fixed undefined `selectedTemplate` → `selectedProjectTemplateId` (3 occurrences) in `OnboardingWizard.jsx`.
- **UX-2 Check-in modal timing:** Added guard `onboardingCompleted && lastSavedDate` to mandatory check-in logic in `TheBrain.jsx`; modal now only appears after onboarding + on subsequent days (not first login).
- **UX-3 Process Now feedback:** Added `processing` state to `PendingChatCard`; button text changes to "Processing..." and disables; toast fires immediately before API call (`QueuedTab.jsx` switched from `alert` to non-blocking toast).
- **UX-4 Capture scrollability:** Made `SmartDumpPanel` root a flex column container; content area now scrolls independently while TabBar stays fixed.
- **UX-5 Quick Dump action:** Mapped `'dump'` case in Dashboard→BrainTabsPanel `onQuickAction`; added modal rendering of `SmartDumpPanel` for `modal === 'brain-dump'` in `TheBrain.jsx`.
- **UX-6 Cross-user isolation:** Added `user_id = ?` filter to all `rel` and `entity` GET queries (single-by-URI and list) in `api/_lib/handlers/entities.js`; also added `userId` filters to `brain-context` handler queries in `api/data.js` (projects, pending count, staging stats, recent activity, tasks).

### Files Changed
- `src/components/OnboardingWizard.jsx` (variable rename)
- `src/TheBrain.jsx` (daily check-in guard + SmartDumpPanel import + brain-dump modal)
- `src/components/SmartDumpPanel/PendingChatCard.jsx` (processing state)
- `src/components/SmartDumpPanel/QueuedTab.jsx` (toast + immediate API trigger)
- `src/components/SmartDumpPanel.jsx` (flex column layout fix)
- `src/components/panels/BrainTabsPanel.jsx` (quick-action dump case)
- `api/_lib/handlers/entities.js` (user_id scoping added)
- `api/data.js` (brain-context queries user-scoped)
- `.planning/USER_FLOW_SWEEP_2026-05-07.md` (bug log + fix table added)
- `.planning/phases/X1-cleanup-deferred-work/X1-34.md` (fixes documented, checklist refreshed)

### Verification
- Build passes: `npm run build` ✅
- Lint: pre-existing project warnings; no new errors introduced ✅
- Logic review: All user-scoped queries now include `user_id`; state handling properly asynchronous

### Next Actions
- Perform full manual user flow test following `USER_FLOW_SWEEP_2026-05-07.md` steps 1–12.
- If any remaining failures, create follow-up tickets X1-35+.
- If all green, close X1-34 and declare X1 phase complete; proceed to X1-02 (Remotion), X1-03 (Dumb Worker), X1-16 (AICoach).

### Alignment
Aligns with BRAIN_ARCHITECTURE_ANCHOR (end-to-end user value) and BRAIN_WORKER_CONTRACT (UI thin, services do work). Addresses pain points from smoke test run 2026-05-07 (`smoke_test_run1.md`).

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

## 2026-05-07 — X1-34: User Flow Validation Sweep — UI Blockers Fixed

**Tickets:** X1-34 (active)

### Summary
Performed initial smoke test of core user flows (Auth → Projects → Capture → Synthesis → REL). Identified and fixed six UI blockers:
- Onboarding wizard crash at template selection (`selectedTemplate` undefined)
- Daily check-in modal appearing on first login before onboarding completes
- "Process Now" button in Queued tab: no visual feedback during synthesis start
- Brain Dump capture panel not scrollable in Hub view (content cutoff)
- Quick Dump quick-action on Dashboard dead
- Cross-user queue contamination (pending chats from other users visible)

All fixes implemented and built. Manual verification next.

### What Was Done
- **UX-1** `OnboardingWizard.jsx`: replaced `selectedTemplate` → `selectedProjectTemplateId` in step 4 summary JSX (3 locations).
- **UX-2** `TheBrain.jsx`: daily check-in effect now checks `onboardingCompleted && lastSavedDate` before auto-showing modal; skips first login.
- **UX-3** `SmartDumpPanel/PendingChatCard.jsx` + `QueuedTab.jsx`: added `processing` state; button shows "Processing..." while request in flight; toast fires before API call; replaced `alert` with non-blocking inline toast.
- **UX-4** `SmartDumpPanel.jsx`: root container flex column; content area scrolls independently.
- **UX-5** `BrainTabsPanel.jsx` + `TheBrain.jsx`: added `'dump'` case to `onQuickAction`; added `modal === 'brain-dump'` rendering `<SmartDumpPanel />`.
- **UX-6** `api/_lib/handlers/entities.js` + `api/data.js`: added `WHERE user_id = ?` to all user-scoped REL queries (rel/entity GET single+list; brain-context project/pending/staging/recent/task).

### Files Changed
- `src/components/OnboardingWizard.jsx`
- `src/TheBrain.jsx`
- `src/components/SmartDumpPanel/PendingChatCard.jsx`
- `src/components/SmartDumpPanel/QueuedTab.jsx`
- `src/components/SmartDumpPanel.jsx`
- `src/components/panels/BrainTabsPanel.jsx`
- `api/_lib/handlers/entities.js`
- `api/data.js`
- `.planning/USER_FLOW_SWEEP_2026-05-07.md`
- `.planning/phases/X1-cleanup-deferred-work/X1-34.md`
- `.planning/CURRENT_STATE.md`
- `.planning/PAIN_LOG.md`

### Next Actions
- Execute full manual test script in `USER_FLOW_SWEEP_2026-05-07.md` (12 steps).
- If failures remain, create follow-up tickets X1-35+.
- If all pass, close X1-34 and advance to X1-02 (Remotion), X1-03 (Dumb Worker), X1-16 (AICoach).

### Alignment
End-to-end user value (BRAIN_ARCHITECTURE_ANCHOR); thin UI, services do work (BRAIN_WORKER_CONTRACT). Resolves smoke test blockers (`smoke_test_run1.md`).

---
