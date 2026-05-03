# X1-19: Brain Dump Capture Limits & Processing UI Polish

**Status:** 🔄 IN PROGRESS (created during X1-13 verification)
**Created:** 2026-05-04
**Milestone:** v1.2+
**Dependencies:** X1-13 (verification), S2-01 (chunking), S2-00 (brain-capture)

---

## Context

X1-13 verification revealed incomplete acceptance criteria:
- No configurable capture size limit (MAX_CAPTURE_SIZE env var not implemented)
- UI TextArea capped at 50,000 chars, but acceptance required 100KB
- No "processing X KB" indicator during synthesis
- Database column `l0_raw` is TEXT (≈64KB) — insufficient for 100KB payloads; needs MEDIUMTEXT

This ticket encompasses the remaining implementation needed to satisfy original X1-13 criteria.

---

## Scope

1. **Database schema upgrade**: Alter `rel_entities.l0_raw` from TEXT → MEDIUMTEXT (or LONGTEXT) to support ≥100KB raw content.
2. **Backend limit enforcement**: Read `MAX_CAPTURE_SIZE` env var in `api/data.js` brain-capture handler; reject payloads exceeding limit with clear error.
3. **Frontend limit increase**: Raise `maxLength` on CaptureTab TextArea to match `MAX_CAPTURE_SIZE` (or remove if truly unlimited). Ensure value is read from config (exposed via endpoint or build-time env).
4. **Processing indicator**: Add UI feedback (toast or status bar) showing "Processing X KB" when synthesis begins. Hook into synthesis start event.
5. **Load test**: Add simple load test script or manually verify 50KB dump completes within 30 seconds; document results.
6. **Update documentation**: REF_DOCS to reflect new limit and configuration.

---

## Acceptance Criteria

- [ ] `MAX_CAPTURE_SIZE` environment variable respected by brain-capture (default 100KB if unset)
- [ ] `rel_entities.l0_raw` column type expanded to MEDIUMTEXT (16MB capacity)
- [ ] Capture UI max length ≥ configured limit; displays current size and warning near limit (e.g., >80%)
- [ ] When synthesis starts for a chat, UI displays "Processing {size} KB" toast/notice
- [ ] Verified manually: 50KB dump captured, synthesized, and entities created within 30 seconds
- [ ] Updated API reference in REF_DOCS with limit details
- [ ] All changes committed and pushed

---

## Estimate

4–6 hours (DB migration, backend guard, UI changes, testing, docs)

---

**Parent ticket:** X1-13 (verification complete — found gaps)
**Cross-references:** `api/data.js` (brain-capture), `src/components/SmartDumpPanel/CaptureTab.jsx`, `SYSTEM_REFERENCE_V3.md` (l0_raw field)
