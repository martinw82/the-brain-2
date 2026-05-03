# X1-18: Root Folder Cleanup & Scripts Reorganization

**Status:** 🔄 IN PROGRESS
**Created:** 2026-05-03
**Milestone:** v1.2
**Dependencies:** X1-17 (Docs Consolidation) — REF_DOCS/ now canonical

---

## Scope

Systematically clean the repository root folder by:
1. Deleting obvious temporary and runtime artifacts (logs, pids, server artifacts)
2. Archiving obsolete root documentation to `ARCHIVE/root-docs/`
3. Organizing utility and one-off scripts into `scripts/{db,maintenance,dev,checks}/` hierarchy
4. Preserving `TASKS.md` if actively used by tasks-sync
5. Leaving `CODE_ATLAS.md` at root (active living document)
6. Leaving `REF_DOCS/` as canonical reference (already created in X1-17)
7. Not touching Phase 9 code in `remotion/` per user directive

---

## What to Delete (Immediate)

**Runtime artifacts:**
- `api-server.pid` — stale PID file
- `daemon.log` — old daemon log
- `dev_server.log` — dev server log
- `logs/` directory — aggregated logs
- `session-token.txt` — session artifact
- `the-brain.db` — empty/stale database file
- `vite-dev.pid`, `vite.pid` — PID files
- `tasks-sync.log` — sync log (keep if TASKS.md is active; verify first)

**Obsolete/minimal-value scripts to DELETE (not archive):**
- `debug_count.js` — one-off debug, no longer needed
- `search-consolidate-broad.mjs` — one-off search script
- `search-consolidate.mjs` — one-off search script
- `search-rel-entities.mjs` — one-off search script
- `synthesis_audit_table_dump.md` — one-off dump

---

## What to Archive (to `ARCHIVE/root-docs/`)

**Root documentation superseded by REF_DOCS/ or obsolete:**
- `CHANGELOG.md` — historical only; current state in REF_DOCS/
- `new_project_upgrade_plan.md` — historical planning doc
- `nvid-sample.md` — sample note, not reference
- `PROJECT_INTERVIEW.md` — onboarding artifact
- `PROVIDER_CONFIG.md` and `PROVIDER_CONFIG.md.txt` — superseded by API docs
- `ROADMAP.md` — historical planning; active roadmap in TICKETLIST_V3
- `SQL_SCHEMA_STATE.md` — superseded by REF_DOCS/ API reference
- `TESTING_CHECKLIST.md` — superseded by DEVELOPER_GUIDE_V3
- `USER_GUIDE.md` — superseded by DEVELOPER_GUIDE_V3
- `errorlogging.md.txt` — historical design note
- `migrations/` — old SQL migration scripts; consolidated in schema.sql / REF_DOCS/
- `docs/` — old docs tree; content migrated to REF_DOCS/
- `docs-migration.sh` — migration script, no longer needed

---

## What to Move to `scripts/` Subdirectories

**Database-related (`scripts/db/`):**
- `check-columns.js`
- `check-db.js`
- `check-schema.js`
- `check-tasks.mjs`
- `check-triggers.js`
- `check-wf-versions.js`
- `check-wf-versions-table.js`
- `cleanup_orphans.mjs`
- `cleanup_test_tasks.mjs`
- `insert-setup-note.js`
- `query-db.mjs`
- `query_tasks.sql`
- `query_verification.sql`
- `run_queries.js`
- `run-query.mjs`
- `verify_cleanup.mjs`
- `CHECK_TRUST_SCHEMA.sql`

**Maintenance/admin (`scripts/maintenance/`):**
- `add-brain-docs.js`
- `backfill-projects.js`
- `create-brain-project.js`
- `get-projects.js`
- `schema.sql`

**Development utilities (`scripts/dev/`):**
- `check-ai-usage.js`
- `check-all-schema.js`
- `check-all-wf-versions.js`
- `check-project-rel.js`
- `check-rel-links.js`
- `check-strange-id.js`
- `test-*.js` (all test scripts)
- `test-create-wf.js`
- `test-full-params.js`
- `test-mismatch.js`
- `test-save.js`
- `test-version-insert.js`
- `test-wf-*.js`
- `run-test.sh`
- `vite.config.js` (if used for dev; consider whether to keep at root)
- `eslint.config.js` (keep at root unless moved; root-level configs stay)
- `babel.config.cjs` (keep at root)
- `jest.config.cjs` (keep at root)
- `package.json` (keep at root)
- `.npmrc` (keep at root)
- `.prettierrc.json` (keep at root)

**Health/checks (`scripts/checks/`):**
- `get-token.js` — token retrieval utility
- `SERVER_STATUS.txt` — server status artifact

**Search utilities (DELETE, already covered above):**
- The `search-*.mjs` files are one-off and can be deleted

---

## What to Keep at Root (No Change)

- `AGENTS.md` — project agent rules (required)
- `DEVELOPMENT_DISCIPLINE.md` — working agreement (required)
- `DEVELOPMENT_RITUAL.md` — workflow commands (required)
- `REF_DOCS/` — single source of truth (created in X1-17)
- `TASKS.md` — actively used by tasks-sync if in use (verify before any move/delete)
- `CODE_ATLAS.md` — active living code dictionary (required)
- `kilo.json` — Kilo configuration (root-level config)
- `.kilo/` — Kilo command/agent directory (active)
- `.git/`, `.github/` — git metadata (obviously kept)
- `.husky/` — git hooks
- `src/`, `api/`, `packages/` — source trees
- `public/` — static assets
- `dist/`, `node_modules/` — build/dependencies (generated)
- `remotion/` — Phase 9 code (never touch per user directive)
- `.brain/`, `.ctxo/`, `.planning/` — system directories
- `prompts/` — prompt templates
- `index.html`, `vercel.json` — app entry/config
- `api-server.pid` — DELETE (stale)

---

## Verification Steps

1. **Confirm TASKS.md is in use:**
   - `grep -r "tasks-sync" . | grep -i TASKS.md` or check `package.json` scripts
   - If referenced, keep at root; do NOT move

2. **Ensure CODE_ATLAS.md stays at root:**
   - Referenced by DEVELOPMENT_RITUAL.md and `.kilo/` plans — verify after reorg

3. **Post-cleanup checks:**
   - Run build: `npm run build` — ensure scripts moved but functionality preserved
   - Run tests: `npm test` — ensure paths updated in any script references
   - Verify `DEV.md` / DEVELOPER_GUIDE references to scripts are updated (if any)

4. **Update DEVELOPMENT_DISCIPLINE.md if needed:**
   - Add section noting new `scripts/{db,maintenance,dev,checks}/` structure
   - Reference that utility scripts live there, not in root

---

## Acceptance Criteria

- [ ] Root folder contains only canonical docs (AGENTS.md, DEVELOPMENT_*.md, CODE_ATLAS.md, TASKS.md, REF_DOCS/), source (`src/`, `api/`, etc.), configs, and `ARCHIVE/`
- [ ] `scripts/` directory exists with subfolders: `db/`, `maintenance/`, `dev/`, `checks/`
- [ ] All utility scripts from root have been moved to appropriate `scripts/` subfolder OR deleted (one-offs)
- [ ] `ARCHIVE/root-docs/` created with all obsolete root documentation files moved there
- [ ] Logs, pids, server artifacts (*.log, *.pid, session-token.txt, the-brain.db) deleted
- [ ] `TASKS.md` verified as actively used and preserved at root
- [ ] `CODE_ATLAS.md` confirmed staying at root
- [ ] `DEVELOPMENT_DISCIPLINE.md` updated to document new scripts organization (if necessary)
- [ ] All changes committed to S2-00-complete with clear, descriptive commit message
- [ ] Build and tests pass after cleanup (script path adjustments complete)

---

## Notes

- This is a **cleanup/organization** ticket: no functionality changes, only file movement and deletion
- Scripts that might be referenced from CI/CD or npm scripts will need path updates; verify all `package.json` scripts after moving
- Minimize disruption: batch moves/deletes logically, commit atomically per category (e.g., "chore: archive obsolete docs", "chore: reorganize scripts", "chore: delete runtime artifacts")
- The `remotion/` directory is explicitly excluded from cleanup per user directive
