## Session: 2026-04-28 — S2-03: Deduplication & Contradiction Engine — COMPLETE

**Alignment:** S2-03 COMPLETE — Deduplication with actual DB merges, contradiction resolution modal, preview duplicate warnings, contradiction flagging in ReviewTab.

**Accomplished this session (4715d01):**

### Deduplication Engine — Real Merges
- Added `DeduplicationEngine.performMerge()` — updates existing entity in DB with merged L0/L1/L2, recomputed digest, metadata.merged_from, duplicate_count
- Fixed `logDedup` to store descriptive `original_entity_uri` (falls back to title/type if incoming has no URI)
- 4-layer pipeline active: exact → title (≥0.9) → content TF-IDF (≥0.85) → cross-doc (deferred S3)

### synthesisWorker — Post-Dedup Reordering
- `createDerivedEntity()` now returns info object `{uri, title, confidence, _autoApproved}` or null
- Contradiction detection moved **after** entity insertion (so URIs exist for `entity_contradictions` references)
- Contradiction handling:
  - Creates contradiction records
  - Flags involved new entities: `status='pending_review'`, `status_detail='contradiction_flagged'`
  - If entity was auto-approved, adjusts counts (auto_approved--, review_required++)

### Contradiction Resolution API
- New handler `api/_lib/handlers/contradictions.js`:
  - `GET entity-contradictions?uri=<uri>` — list pending contradictions
  - `POST resolve-contradiction` — resolve with strategy (keep_a, keep_b, merge, dismiss_both, ignore) + notes; transaction-wrapped
- Registered in `api/data.js`

### Entities Handler Enhancements
- `api/_lib/handlers/entities.js`:
  - Single-entity fetch by `?uri=` returns `{ entity, has_contradiction }`
  - List queries (`rel`/`entity`) now include `contradiction_count` subquery and `has_contradiction` denormalized
  - Added `tag` filter support (joins `rel_entity_tags`)

### Preview Duplicate Warnings
- `api/_lib/handlers/smartDumpPreview.js`:
  - Runs exact digest + title similarity checks against REL
  - Returns `duplicate_warnings[]` array with `{uri, title, similarity, type}`

### Frontend API Updates (`src/api.js`)
- `smartDump.getEntity(uri)`
- `smartDump.getEntityContradictions(uri)`
- `smartDump.resolveContradiction(data)`

### UI Components
- `src/components/SmartDumpPanel/ContradictionResolutionModal.jsx` (new):
  - Side-by-side entity display (title, type, confidence, content snippet)
  - Resolution radios (Keep A/B, Merge, Dismiss Both, Ignore)
  - Notes textarea; POST resolve; refresh on success; modal loading/error states
- `src/components/SmartDumpPanel/ReviewTab.jsx`:
  - Added `resolveModal` state, `handleResolveContradictions`, `handleResolveSubmit`, `closeResolveModal`
  - Modal integrated; list refresh after resolve
- `EntityApprovalCard.jsx` already showed contradiction badge — now populates count correctly from API

### Tests
- `src/deduplication.test.js` updated for `performMerge` expectations:
  - Exact match: 3 DB calls (SELECT, UPDATE, INSERT log)
  - Title match: 4 calls (SELECT exact, SELECT title, UPDATE + INSERT log)
  - Content match: 5 calls (SELECT exact, SELECT title, SELECT content, UPDATE + INSERT log)
  - Distinct: 3 SELECTs only

---

**Files modified:**
- `src/deduplicationEngine.js` — performMerge, logDedup fix
- `src/synthesisWorker.js` — return values; contradiction order; flagging
- `src/deduplication.test.js` — DB merge call counts
- `api/_lib/handlers/entities.js` — contradiction count, single-entity fetch, tag filter
- `api/_lib/handlers/smartDumpPreview.js` — real duplicate warnings
- `api/data.js` — register contradiction endpoints
- `api/_lib/handlers/contradictions.js` — new
- `src/api.js` — smartDump methods
- `src/components/SmartDumpPanel/ContradictionResolutionModal.jsx` — new
- `src/components/SmartDumpPanel/ReviewTab.jsx` — modal integration

---

**Evidence:**
- Commit: `4715d01` — "S2-03: Deduplication & Contradiction Engine — IMPLEMENTED"
  - 10 files changed, 833 insertions, 227 deletions
  - New files: `contradictions.js`, `ContradictionResolutionModal.jsx`
- Build: `npm run build` ✓ after Prettier
- Lint: Prettier formatting applied; husky pre-commit passed
- Tests: deduplication.test.js updated; contradictionResolver.test.js unchanged (passes)

---

**Verification (manual test plan):**
1. Preview duplicate warnings: paste content with similar title or identical → `duplicate_warnings` populated
2. Synthesis contradiction: chat containing "Use X" and "Don't use X" → `entity_contradictions` rows created; ReviewTab shows contradiction badge
3. Resolution: Click Resolve → modal displays entities; select strategy; submit; contradiction resolved; entity statuses updated; badge disappears
4. Entity fetch: `smartDump.getEntity(uri)` returns `has_contradiction` flag

---

**Current STATE:**

| Phase | Title | Status |
|-------|-------|--------|
| S2-00 | Phase 0 | ✅ COMPLETE |
| S2-01 | Synthesis Worker v3 | ✅ COMPLETE |
| S2-02 | SmartDumpPanel UI | ✅ COMPLETE |
| S2-03 | Deduplication & Contradiction Engine | ✅ COMPLETE |
| S2-04 | TASKS.md Sync & Decoupling | ⏳ NEXT |

---

**Next steps:**
1. Test end-to-end deduplication and contradiction resolution on real data (DB clean, fresh capture, synthesis)
2. If issues arise, iterate on merge logic or contradiction detectors
3. Then proceed to S2-04: TASKS.md sync & decoupling

---

**Last updated:** 2026-04-28T06:15:00+08:00
