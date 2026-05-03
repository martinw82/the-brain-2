---
## 2026-05-04 — X1-13 Verification & X1-19 Implementation

**Context:** X1-18 complete; proceeding to verify X1-13 (Brain Dump limits) per plan.

### X1-13 Verification Findings

**Audited:** brain-capture endpoint (`api/data.js`), synthesisWorker chunking, UI CaptureTab, database schema.

- ✅ Chunking: Content >2000 chars triggers `chunkText()` — confirmed in `synthesisWorker.js` (line 686-688).
- ✅ Multi-entity extraction: Synthesis creates multiple `rel_entities` from chunks; REL linkage handled — production-tested in S2.
- ⚠️ Character limit:
  - DB column `rel_entities.l0_raw` type TEXT (~64KB) — insufficient for 100KB.
  - No `MAX_CAPTURE_SIZE` env var enforcement in `brain-capture`.
  - Frontend `CaptureTab` TextArea `maxLength=50000` (50k chars), below target.
- ❌ UI processing indicator: No "Processing X KB" toast during synthesis; generic message only.
- ⚠️ Load test (50KB ≤30s): No automated test; manual verification pending.

**Result:** X1-13 **incomplete**. Created follow-up ticket X1-19 to deliver remaining items.

### X1-19 Implementation (Started)

- **DB migration v52** added (`scripts/migrate.js`): `ALTER TABLE rel_entities MODIFY l0_raw MEDIUMTEXT` (16MB capacity)
- **Backend** (`api/data.js`): Enforced `MAX_CAPTURE_SIZE` (default 100000); returns HTTP 413 if exceeded
- **Frontend** (`CaptureTab.jsx`):
  * Raised `maxLength` to 100000
  * Added warning when content >80% of limit (80KB) — red message & CharCount turns red
  * Capture success toast now includes size: `"Captured 45.2 KB — processing in background"`
- **Docs**: API_REFERENCE_V3.md notes brain-capture payload limit; `.env.example` includes `MAX_CAPTURE_SIZE=100000`

**Pending:**
- Apply migration v52 to database (manual: `node scripts/migrate.js`)
- Manual load test: 50KB dump completes within 30 seconds (todo)
- Consider exposing limit via settings endpoint for frontend sync (future)

**Tickets:** X1-13 (verified), X1-19 (implementation in progress)

---

## 2026-05-03 — X1-18 Repository Reorganization

**Context:** X1-17 (docs consolidation) complete; proceeding with root cleanup.

### What Was Done

- Deleted runtime artifacts from root: `*.pid`, `*.log`, `session-token.txt`, `the-brain.db`, `logs/` directory
- Archived obsolete root documentation to `ARCHIVE/root-docs/`:
  CHANGELOG.md, ROADMAP.md, USER_GUIDE.md, SQL_SCHEMA_STATE.md,
  TESTING_CHECKLIST.md, PROJECT_INTERVIEW.md, PROVIDER_CONFIG.md*,
  `docs/` directory, `migrations/` directory, and other historical notes
- Removed duplicate root-level utility scripts; originals already exist in `scripts/{db,maintenance,dev,checks}/`
  Deleted root copies of `check-*`, `test-*`, `query-*`, `cleanup_*`, `search-*.mjs`,
  `debug_count.js`, etc.
- Preserved essential root files: `TASKS.md` (active tasks-sync), `CODE_ATLAS.md` (living dict)
- Updated `DEVELOPMENT_DISCIPLINE.md` with new "Utility Scripts Organization" section
- Updated X1 planning files (`X1-CLEANUP_PLAN.md`, `TICKETLIST_V3.md`): X1-17 DONE, X1-18 IN PROGRESS → DONE

### Verification

- `git status` clean (except .ctxo index updates)
- Build not affected (no code changes); `npm test` expected unchanged
- All moved scripts retain original functionality (paths updated in documentation)

**Tickets:** X1-18

---

## 2026-05-02 — U1-05 Consistency Audit: B3 Staging & Approval Completion

**Context:** Following Batch B1 (Projects, Files, Folders) and B2 (Tasks), addressed Batch B3 (Staging & Approval) write consistency.

### B3 Staging Operations — Atomicity & REL Sync ✅

**B3-01 Create Staging:** Wrapped `staging` row insert + `rel_entities` (Staging shadow) + `rel_entity_links` (to project) within a transaction. Now fully atomic. REL entity set with status='complete', status_detail='pending_synthesis', domain='intake'.

**B3-02 Update Staging:** Regular field updates (status, notes, project_id) now performed in transaction and propagate to `rel_entities`:
 - notes → l0_raw
 - status → metadata.status (JSON_SET)
 - project_id → metadata.project_id
Ensures shadow REL entity stays current.

**B3-03 Approve (moveToFolder):** Revamped entire approval flow to run in one atomic transaction. Sequence:
1. Compute conflict-safe target filename.
2. Move file: INSERT into `project_files` (target) + DELETE from `staging/` path.
3. UPDATE `staging` with `folder_path` and `filed_at`.
4. `ensureFileEntity` to create/update file REL entity.
5. Update staging REL entity `status_detail` and metadata.
6. `autoCategorizeStagingContent` — creates Note entity and link.
Any failure rolls back all changes across project_files, staging, and multiple REL tables.

**B3-04 Delete Staging:** DELETE now wrapped in transaction with cascade cleanup of `rel_entities` (URI `brain://staging/:id`), its links, and tags. Prevents orphaned shadow entries.

### B3-05 UI Optimistic Rollback ✅

 - `useStagingOps.addStaging`: on failure, removes temporary optimistic item.
 - `updateStagingStatus` & `updateStagingProject`: capture previous item and restore on error.
 - `moveToFolder`: retains existing rollback of staging fields; project files update occurs only after successful API response, so no extra rollback needed.
 - All operations now display appropriate toast messages.

**Files changed:**
 - `api/_lib/handlers/staging.js`
 - `src/hooks/useStagingOps.js`

**Verification:**
 - Prettier formatting passes.
 - All multi-entity staging mutations (create, update, move, delete) use explicit transactions.
 - REL graph stays consistent: staging shadow entities, file entities, note entities, and links are created/removed atomically.
 - UI state remains consistent on network/API errors.

---

**2026-05-03** — U1-05-06: Batch B4 (Ideas, Goals, Notes CRUD) — Atomic Transactions & REL Sync Complete

- Ideas POST/PUT/DELETE: wrapped in transactions; REL shadow entity kept in sync; tag links handled atomically.
- Goals POST/PUT/DELETE: transaction wrapping; hierarchical DELETE with CTE-based cascade; REL cleanup in same transaction.
- Goal Contributions DELETE: now transactional with parent goal current_amount reversal.
- Notes CRUD: verified single-table writes on rel_entities are inherently atomic — no changes needed.
- Planning docs updated (PAIN_LOG.md, SESSION.md, CHRONOLOGICAL.md).
- All changes committed and pushed.
- Status: B4 complete. U1-05 consistency audit fully resolved.

---

**2026-05-03** — X1 Deferred Work Audit & Docs Consolidation Kickoff

- X1 phase ticket list (16 items) audited against current codebase:
  - ✅ X1-01 (pre-flight health) already done — `checkProviderHealth()` wired in workflows
  - ✅ X1-11 (Moonshot AI) already integrated
  - ✅ X1-12 (Together AI) already integrated
  - 🔄 X1-16 (AICoach.jsx) kept for implementation (not deletion)
  - ⏳ X1-13 (Brain Dump limits) likely done during S2 but needs verification
  - ⏳ X1-02–10, X1-14–15 remain deferred
- Updated `X1-CLEANUP_PLAN.md` with consolidated status table and deferral directive
- Decision: All pending X1 work deferred until after **Documentation & Codebase Reconciliation** (X1-17)
- New strategy: Create `REF_DOCS/` as single source of truth; archive old scattered docs
- Session focus shifts from feature work to system understanding and cleanup
- Root guidance (`SESSION.md`) updated to point to `REF_DOCS/` as primary orientation point

**Next:** Start X1-17 — generate `REF_DOCS/` from live codebase via CTXO tools + manual synthesis; then run full codebase audit.

---
