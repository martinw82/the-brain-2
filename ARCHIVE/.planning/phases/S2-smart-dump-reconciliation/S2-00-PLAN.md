# S2-00-PLAN.md — Phase 0: Pre-Sprint Tidy Up — Schema Lock & Intake Unification

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 0/8 (Pre-requisite)  
**Type:** infrastructure  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 1 day  
**Priority:** BLOCKER (must complete before Phases 1–3)

---

## Objective

Lock schema, unify intake on `brain-capture`, fix field-name bugs, add observability tables, and decouple TASKS.md sync from autosave. Nothing in Phases 1–3 works if Phase 0 is skipped.

---

## Success Criteria

1. `rel_entities` has `confidence` (DECIMAL 3,2) and `user_id` (VARCHAR 36) columns + all required indexes
2. `brain-capture` endpoint stores full raw text in `l0_raw`, sets `status='pending_synthesis'`, injects `user_id`
3. `notes-extract` endpoint returns HTTP 410 with redirect message
4. `BrainDumpPanel.jsx` removed from UI (Brain tab no longer imports it)
5. Migration script runs cleanly on production backup; fixes old Chat entities; creates 4 new tables
6. `smartDump` API wrapper added to `src/api.js`
7. `tasksMdSync.js` utility created with `syncTasksToMd()` and `syncMdToTasks()` (no autosave hooks)
8. "Sync Now" button added to Synthesis panel; background interval runs every 5 minutes

---

## Tasks

### S2-00-T1: Schema Lock — Add confidence + user_id + indexes

**File:** `scripts/migrate-s2-phase0.js` (NEW)

Run SQL from the spec (see `.planning/S2-SMARTDUMP_SYSTEM_UPDATED_ROADMAP.md` lines 34–58):
- ADD COLUMN `confidence` DECIMAL(3,2) DEFAULT 0.00
- ADD COLUMN `user_id` VARCHAR(36) DEFAULT NULL
- Indexes: `idx_rel_entities_status_created`, `idx_rel_entities_confidence`, `idx_rel_entities_user_status`, `idx_rel_entities_status_detail`, `idx_rel_entities_l0_digest`, `idx_rel_entities_source_uri`

**Verification:**
```sql
SHOW COLUMNS FROM rel_entities LIKE 'confidence';
SHOW COLUMNS FROM rel_entities LIKE 'user_id';
SHOW INDEX FROM rel_entities WHERE Key_name LIKE 'idx_rel_entities_%';
```

---

### S2-00-T2: Fix brain-capture endpoint

**File:** `api/data.js`

Replace existing `brain-capture` handler with corrected version from spec (lines 71–88):
- Inject `ctx.userId` into `metadata.user_id` and `user_id` column
- Store full raw text in `l0_raw` (not `l1_summary`)
- Set `status='pending_synthesis'`, `status_detail='captured'`
- Set `l1_summary='pending'`

**Verification:**
```bash
curl -X POST http://localhost:3000/api/data?resource=brain-capture \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"content":"test","tags":[],"project_uri":null}'
# Check DB: l0_raw contains full text; user_id populated; status correct
```

---

### S2-00-T3: Deprecate notes-extract endpoint

**File:** `api/_lib/handlers/notes.js`

Add 410 response for `resource === 'notes-extract'` (spec lines 94–101).

**File:** `src/TheBrain.jsx`
- Remove `BrainDumpPanel` import and usage
- Delete or archive `src/components/BrainDumpPanel.jsx`

**Verification:**
```bash
curl -X POST http://localhost:3000/api/data?resource=notes-extract
# Expect: 410 { error: 'notes-extract is deprecated', redirect_to: '/api/data?resource=brain-capture' }
# UI: Brain tab no longer shows Brain Dump button/panel
```

---

### S2-00-T4: Migration script — fix legacy data + create observability tables

**File:** `scripts/migrate-s2-phase0.js`

Implement full script from spec lines 111–215:
1. Schema changes (T1 already adds columns; re-run safely with IF NOT EXISTS)
2. Update old `notes-extract` Chat entities: `status='pending_synthesis'`, `status_detail='captured'`, `type='Chat'`
3. Fix Chat entities with missing `status_detail` → `'captured'`
4. Backfill `user_id` for existing Chats (use `metadata->>'$.user_id'` or `'system'`)
5. Create 4 new tables:
   - `synthesis_chunks` (chunk tracking)
   - `entity_contradictions` (contradiction log)
   - `deduplication_log` (dedup decisions)
   - `synthesis_audit` (worker run metrics)

**Verification:**
```bash
node scripts/migrate-s2-phase0.js
# Check: 4 tables created; old notes-extract rows updated; no errors
```

---

### S2-00-T5: Add smartDump API wrapper

**File:** `src/api.js`

Add `smartDump` object with methods from spec lines 221–231:
- `capture(body)`
- `getPending()`
- `runSynthesis(uri)`
- `getReviewQueue(filters)`
- `approveEntity(uri, edits)`
- `dismissEntity(uri)`
- `preview(content, projectUri)`
- `runDedupCheck(entity)`

**Verification:**
```javascript
import { smartDump } from './src/api';
console.log(typeof smartDump.capture); // function
```

---

### S2-00-T5: Add smartDump API wrapper

**File:** `src/api.js`

Add `smartDump` object with methods from spec lines 221–231:
- `capture(body)`
- `getPending()`
- `runSynthesis(uri)`
- `getReviewQueue(filters)`
- `approveEntity(uri, edits)`
- `dismissEntity(uri)`
- `preview(content, projectUri)`
- `runDedupCheck(entity)`

**Verification:**
```javascript
import { smartDump } from './src/api';
console.log(typeof smartDump.capture); // function
```

---

## Acceptance Criteria

| Criterion | How to Verify |
|-----------|--------------|
| Schema columns + indexes exist | `DESCRIBE rel_entities; SHOW INDEX FROM rel_entities;` |
| brain-capture stores correct fields | Insert → verify `l0_raw`, `user_id`, `status`, `status_detail` in DB |
| notes-extract dead | `curl` returns 410; grep codebase → no `notes-extract` references |
| BrainDumpPanel removed | `grep -r "BrainDumpPanel" src` → no hits; UI no longer shows it |
| Migration succeeds | `node scripts/migrate-s2-phase0.js` exits 0; tables created; old rows fixed |
| smartDump API available | `import { smartDump }` in console; methods exist |
| Build passes | `npm run build` ✓; Prettier formatted |

---

## Dependencies

- **Blocked on:** U1 phase complete (UI stable)
- **Blocks:** S2-01 (Synthesis Worker v3), S2-02 (SmartDumpPanel UI)

---

## Files to Create

- `scripts/migrate-s2-phase0.js`

---

## Files to Modify

- `api/data.js` (brain-capture fix)
- `api/_lib/handlers/notes.js` (deprecate notes-extract)
- `src/TheBrain.jsx` (remove BrainDumpPanel)
- `src/api.js` (add smartDump wrapper)

---

## Files to Remove

- `src/components/BrainDumpPanel.jsx` (delete or archive to `src/components/archived/BrainDumpPanel.jsx`)
- Any unused `dumpParser.js` or `notes-extract` handler code (already cleaned in U1-04-12)

---

_Last updated: 2026-04-26_
