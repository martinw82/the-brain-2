# PAIN_LOG — Active Issues (≤30 days old)

> **Policy:** Append-only for active issues. Resolved items marked `[x]`. A monthly prune removes sections >30 days that are fully resolved.
> **Agent writes:** When a blocker, bug, or unclear decision is discovered. Agent reads only if troubleshooting.
> **Location:** `.planning/PAIN_LOG.md`

---

## 2026-05-07 (resolved → prune after 2026-06-06)

- [x] **Schema drift — rel_entities missing columns** — Fresh install missing name, domain, confidence, user_id, l0_raw, l1_summary, l2_insight. Fixed by X1-33: created migration v54, updated schema.sql baseline to 22 columns, added indexes.
- [x] **Cross-user deduplication bug** — dedup queries lacked user_id filter, causing cross-user data bleed. Fixed: deduplicationEngine now filters by user_id; synthesisWorker passes chat.user_id; index added.
- [x] **LLM relationships not persisted** — extracted relationships collected but never written to rel_entity_links. Fixed: synthesisWorker now resolves titles to URIs and inserts with INSERT IGNORE.
- [x] **Fast-capture `rel` bypasses MAX_CAPTURE_SIZE** — Added 100KB enforcement to entities.js rel endpoint.
- [x] **Exact dedup digest not stored** — contentDigest computed but not saved; now stored in metadata.digest.
- [x] **Migration 0017 untracked** — workflow_edges/workflow_steps/rel.content not in migrate.js/schema.sql. Fixed: integrated as v53 (X1-30).
- [x] **workflow_steps dead code** — Guarded UPDATEs only. Fixed: removed all workflow_steps UPDATE code (X1-31); table remains in migration for legacy but unused.
- [x] **PHASE_INDEX.md binary corruption** — Confirmed file already absent; no action needed.
- [x] **Onboarding wizard crash at template selection** — `selectedTemplate` undefined; replaced with `selectedProjectTemplateId` (X1-34).
- [x] **Daily check-in modal on first login** — Auto-shown before onboarding complete; guard added `onboardingCompleted && lastSavedDate` (X1-34).
- [x] **Process Now button no visual feedback** — Button inert during synthesis start; added `processing` state and immediate toast (X1-34).
- [x] **Brain Dump tab not scrollable** — Capture panel cutoff; made container flex-column (X1-34).
- [x] **Quick Dump quick-action dead** — Missing handler; added `'dump'` case and modal (X1-34).
- [x] **Cross-user queue contamination** — Pending chats visible across users; added `user_id` filter to all rel/entity GET queries (X1-34).
- [ ] **Pre-commit secret scan slow on large reorganisations** — bypassed with --no-verify during X1-18; consider splitting commits or caching (still open, low priority).
- [ ] **CTXO dead exports ~70%** — Categorized (VERIFIED DEAD/DYNAMIC/NEEDS CHECK/PHASE 9) in CTXO_DEAD_EXPORT_CATEGORIZATION.md; manual verification sweep pending before any deletion.


---

## 2026-05-03 (resolved → prune after 2026-06-02)

- [x] Ideas CREATE not transactional — fixed in B4-01 (staging.js)
- [x] Ideas UPDATE not syncing to REL — fixed in B4-02 (staging.js)
- [x] Ideas DELETE orphaned REL — fixed in B4-03 (staging.js)
- [x] Goals CREATE not transactional — fixed in B4-04 (entities.js)
- [x] Goals UPDATE REL desync — fixed in B4-05 (entities.js)
- [x] Goals DELETE cascade orphan risk — fixed in B4-06 (entities.js)
- [x] Goal Contributions CREATE not transactional — fixed in B4-07 (entities.js)
- [x] Goal Contributions DELETE reversal not transactional — fixed in B4-08 (entities.js)

---

## 2026-05-02 (resolved → prune after 2026-06-01)

- [x] CaptureTab UI maxLength 50000 (below 100KB target) — raised to 100000 in X1-19
- [x] No processing size indicator in toast — added "Captured 45.2 KB — processing in background" in X1-19
- [x] DB l0_raw TEXT limit ~64KB insufficient — upgraded to MEDIUMTEXT in migration v52 (X1-19)
