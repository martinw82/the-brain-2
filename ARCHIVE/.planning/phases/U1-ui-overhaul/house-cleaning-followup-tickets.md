# House Cleaning Session — Follow-up Tickets

## U1-04-99: Ctxo Index Maintenance & Reliability
**Priority:** High
**Type:** Infrastructure

**Description:**
Ctxo index became stale (917 file changes) leading to false dead code positives. `api/_lib/cors.js` and `api/_lib/crypto.js` were incorrectly reported as unused but are imported by 8+ API files each.

**Requirements:**
1. Re-index Ctxo database: `ctxo index`
2. Verify dead code analysis accuracy post-reindex
3. Add index staleness check to DEVELOPMENT_RITUAL.md pre-flight
4. Investigate why index didn't auto-update after commits
5. Consider automated re-indexing in CI/CD pipeline

**Acceptance Criteria:**
- Ctxo index shows 0 stale files
- Dead code analysis matches actual import usage
- Development ritual includes index freshness check
- Documentation updated with re-indexing procedures

**Risk:** High - trusting stale Ctxo data could lead to breaking working code

---

## U1-04-100: CODE_ATLAS.md Population & Verification
**Priority:** Medium
**Type:** Documentation

**Description:**
CODE_ATLAS.md created with initial mappings but needs verification and completion. Some entries marked with ⚠️ for dead exports that need investigation.

**Requirements:**
1. Verify all critical symbol mappings against actual code
2. Investigate dead export warnings (synthesisWorker, workflow functions, etc.)
3. Complete dependency graphs for remaining critical flows
4. Add Ctxo query examples for each mapping
5. Create maintenance checklist for keeping ATLAS current

**Acceptance Criteria:**
- All ⚠️ entries resolved or documented as intentional
- Major data flows fully documented with step-by-step dependencies
- Ctxo commands included for verification of each entry
- Maintenance process documented and assigned

**Risk:** Medium - incomplete ATLAS reduces effectiveness for future development

---

## U1-04-101: Dead Code Audit (Safe Phase)
**Priority:** Low
**Type:** Cleanup

**Description:**
After Ctxo re-indexing, perform careful dead code audit focusing only on obviously safe removals.

**Requirements:**
1. Wait for Ctxo re-index completion
2. Re-run dead code analysis
3. Identify truly safe removals (experimental files, unused prototypes)
4. Create removal plan with rollback procedures
5. Document removed code in git history for potential future restoration

**Acceptance Criteria:**
- Only files with verified zero usage removed
- Rollback plan documented
- Build passes after removals
- Dead code percentage improved but not at risk of breaking anything

**Risk:** Low (with proper verification) - cleanup opportunity identified but needs careful execution

---

## U1-04-102: Task Deletion & Status Transition Fixes
**Priority:** High
**Type:** Bug Fix

**Description:**
Tasks didn't delete (they reappeared from REL), status transitions (start/update) only affected `tasks` table, and TASKS.md sync missed these mutations. Root cause: missing dual-write to `rel_entities` for DELETE and non-complete status changes.

**Requirements:**
1. Extend DELETE handler to also remove corresponding `rel_entities` entry
2. Ensure `start` action updates `rel_entities.status` with `status_detail='started_via_ui'`
3. Ensure regular PUT (status + field updates) syncs both `tasks` and `rel_entities` (metadata + status)
4. Add `queueSync()` calls after delete/start/update to keep TASKS.md current
5. Add `updateTask` method to `useTaskOps` and wire UI edit modal

**Acceptance Criteria:**
- Delete: task removed permanently (does not reappear on reload)
- Start: status changes to "in_progress" in both tables
- Edit: all mutable fields update in both tables
- TASKS.md reflects create/update/delete within debounce window
- Build passes; no regressions in existing task flows

**Risk:** Medium - touches core task persistence; requires careful dual-write consistency