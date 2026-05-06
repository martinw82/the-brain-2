---

## 2026-05-07 — REL Pipeline Readiness: Schema Alignment, Dedup Isolation, Relationship Persistence

**Tickets:** X1-30, X1-31, X1-33 (implementation); X1-32 pending

### Summary
Completed REL production-readiness fixes discovered during X1-20 follow-up audit. Addressed schema drift blocking fresh installs, cross-user deduplication data-isolation bug, missing LLM relationship persistence, and fast-capture size bypass. Created X1-30 (migration integration), X1-31 (workflow_steps cleanup), X1-32 (integration test), X1-33 (REL schema alignment). Categorized CTXO dead exports (49 items) into triage categories.

### What Was Done
- **Schema driftFix:** Added missing rel_entities columns (name, domain, confidence, user_id, l0_raw, l1_summary, l2_insight) + indexes via X1-33 migration (v54). Updated schema.sql baseline to 22 columns. Integrated 0017 as v53 (workflow_edges/steps, rel.content).
- **Deduplication isolation:** Modified deduplicationEngine.js — all dedup queries now filter by user_id; synthesisWorker passes source chat user_id; index on user_id added.
- **Relationship persistence:** synthesisWorker.js now persists allRelationships to rel_entity_links using title-based URI resolution; INSERT IGNORE; logs resolution count.
- **Size enforcement:** Added MAX_CAPTURE_SIZE (100KB) check to rel fast-capture endpoint (api/_lib/handlers/entities.js).
- **Code cleanup:** Removed all guarded UPDATEs referencing workflow_steps (workflows.js ×2, genericWorkflowRunner.js ×1).
- **Exact dedup:** Now storing metadata.digest on entity creation (was computed but not saved).
- **Documentation:** Created REL_READINESS_REPORT.md, CTXO_DEAD_EXPORT_CATEGORIZATION.md; updated 00-INDEX, SESSION, CURRENT_STATE, X1-TICKETS.

### Files Changed
- scripts/migrations/X1-33_rel_entities_schema_alignment.sql (new)
- scripts/migrate.js (+v53, v54)
- scripts/maintenance/schema.sql (rel_entities expanded)
- src/deduplicationEngine.js (user_id filter)
- src/synthesisWorker.js (normalizeTitle, relationship persistence, userId passthrough, digest storage)
- api/_lib/handlers/entities.js (size check)
- api/_lib/handlers/workflows.js (removed 2× workflow_steps UPDATE)
- src/genericWorkflowRunner.js (removed retry UPDATE)
- .planning/{SESSION.md,CURRENT_STATE.md,DEV_LOG.md,X1-TICKETS.md} (updated)
- REF_DOCS/{00-INDEX.md,REL_READINESS_REPORT.md,CTXO_DEAD_EXPORT_CATEGORIZATION.md} (new/updated)
- .planning/phases/X1-cleanup-deferred-work/{X1-30.md,X1-31.md,X1-32.md,X1-33.md} (new)

### Alignment
All changes align with BRAIN_ARCHITECTURE_ANCHOR.md (Brain as REL source of truth) and BRAIN_WORKER_CONTRACT.md (handlers thin, services do work). Fixes cross-user data isolation, graph completeness, and schema consistency.

---

(Showing lines 1-102 of 102. Use offset=103 to continue.)