---

## ✅ B3: Staging & Approval — Atomicity & REL Sync

### ✅ U1-05-05: Staging Create (B3-01)

**Resolved:** 2026-05-02

**Issue:** Staging item creation (`POST /api/data?resource=staging`) performed three writes (staging row, rel_entities insert, rel_entity_links insert) without transaction. Any failure (e.g., REL insert) left staging without graph representation.

**Fix:**
- Wrapped all three writes in `BEGIN`/`COMMIT`/`ROLLBACK`.
- REL entity inserted with type='Staging', domain='intake', status='complete', status_detail='pending_synthesis', and metadata (project_id, tag, status, source).
- Link to project created if `project_id` provided.
- Ensured atomicity: either all three succeed or none.

**Files:** `api/_lib/handlers/staging.js`

---

### ✅ U1-05-05: Staging Update (B3-02)

**Resolved:** 2026-05-02

**Issue:** Regular staging update (`PUT /api/data?resource=staging&id=...`) updated staging table but did not sync changes to shadow `rel_entities` (notes → l0_raw, status → metadata.status, project_id → metadata.project_id). Also not transactional with REL updates.

**Fix:**
- Wrapped staging UPDATE and corresponding `rel_entities` UPDATE in transaction.
- Sync logic:
  - `notes` → `l0_raw`
  - `status` → `metadata.status` via JSON_SET
  - `project_id` → `metadata.project_id` via JSON_SET
- On failure, rolls back both.

**Files:** `api/_lib/handlers/staging.js`

---

### ✅ U1-05-05: Staging Approval — Move to Folder (B3-03)

**Resolved:** 2026-05-02

**Issue:** Approval action (`PUT /api/data?resource=staging&id=...&action=moveToFolder`) performed file system move (project_files INSERT+DELETE), staging UPDATE, file REL entity creation (`ensureFileEntity`), staging REL entity update, and auto-categorization (note entity creation) — all without transaction. Partial failures left dangling files, mismatched staging state, inconsistent REL.

**Fix:**
- Wrapped entire approval sequence in atomic transaction.
- Steps within transaction:
  - Conflict-safe target filename resolution (timestamp suffix on collision)
  - Move file: INSERT into `project_files` (target) + DELETE from staging area
  - UPDATE staging (`folder_path`, `filed_at`)
  - `ensureFileEntity` to create/update file REL entity with metadata
  - Update staging REL entity (`status_detail='pending_synthesis'`, metadata folder_path/filed_at)
  - `autoCategorizeStagingContent` (creates note entity and link) — now part of same transaction
- Any exception triggers full rollback.

**Files:** `api/_lib/handlers/staging.js`

---

### ✅ U1-05-05: Staging Delete (B3-04)

**Resolved:** 2026-05-02

**Issue:** Staging deletion (`DELETE /api/data?resource=staging&id=...`) removed only the staging row, leaving REL shadow entity (`brain://staging/...`) and related `rel_entity_links` dangling.

**Fix:**
- Added transaction wrapping staging DELETE + REL cleanup.
- Deletes corresponding `rel_entities` by URI, its links, and tags.
- Guarantees complete removal atomically.

**Files:** `api/_lib/handlers/staging.js`

---

### ✅ B3-05: Staging UI Rollback

**Resolved:** 2026-05-02

**Issue:** UI hooks in `useStagingOps` performed optimistic updates without rollback on API failure, causing UI state divergence.

**Fixes applied:**

- **addStaging**: captures temporary ID; on failure filters the optimistic item out.
- **updateStagingStatus**: captures previous item snapshot; restores on error.
- **updateStagingProject**: same rollback pattern.
- **moveToFolder**: already rolled back staging fields on error; verified that project files update occurs only after successful API response (transaction commit), so no rollback needed there.

**Files:** `src/hooks/useStagingOps.js`

---

**Verification:**
- All staging mutation endpoints are now atomic and keep REL consistent.
- Prettier format clean.
- API transaction coverage: 100% of multi-entity writes.
- UI state reverts on simulated failures.

**Files changed (B3):**
- `api/_lib/handlers/staging.js`
- `src/hooks/useStagingOps.js`
