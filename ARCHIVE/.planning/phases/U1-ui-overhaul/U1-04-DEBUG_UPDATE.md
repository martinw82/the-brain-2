# U1-04: Debug & Polish Sprint — Ticket Queue

> **Sprint Goal:** Stabilize the U1-03 UI overhaul, fix orphaned/fragmented features, complete Phase 10 tag migration, and bring all critical features to fully working state.
>
> **Approach:** Work through one ticket at a time. Each ticket is testable end-to-end. Verify before moving to next.
>
> **Last updated:** 2026-04-25 (session: user testing revealed 7 new issues)

---

## 📋 Ticket Queue (Ordered by Severity → User Impact → Dependencies)

### Category A: Critical Fixes (Blocking / Broken)

| #   | Ticket ID       | Title                                    | Description                                                                                               | Acceptance Criteria                                                                                                                                                  | Test Steps                                                                                                                                  |
| --- | --------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | ✅ **U1-04-01** | Fix Brain Dump Panel styling             | `BrainDumpPanel.jsx` uses Tailwind classes; app uses inline `S.*` styles → panel renders unstyled/broken. | Panel matches app design system (dark BG, consistent fonts, buttons styled with `S.btn()`). Extract → Confirm → Clear all show styled correctly.                     | 1. Open Command → Brain Dump 2. Paste sample text 3. Click Extract 4. Verify styled buttons, cards, text                                    |
| A2  | ✅ **U1-04-02** | Complete Phase 10 Tag Migration          | Migrate legacy `entity-tags` to REL-only; remove deprecated APIs.                                         | 1. Run migration script against DB 2. Remove `tagsApi.attachByName` usage 3. Remove `entity-tags` handler (if safe) 4. All tag operations use `rel_entity_tags` only | 1. Tag a file in editor 2. Verify tag appears in Tags tab 3. Check DB: `rel_entity_tags` row exists 4. No legacy `entity_tags` rows created |
| A3  | ✅ **U1-04-03** | Add `filed_at` column to `staging`       | Weekly Review staging metric inaccurate without `filed_at`.                                               | Migration adds `filed_at DATETIME` nullable to `staging`; backfill from `updated_at` where `status != 'in-review'`                                                   | 1. Check Weekly Review Staging count matches staging items marked approved/rejected 2. SQL: `DESCRIBE staging` shows `filed_at`             |
| A4  | ✅ **U1-04-04** | Fix Bootstrap Wizard framework inference | Hardcoded to `'buidl'`; should use framework registry.                                                    | Selecting a template pre-selects correct framework; wizard steps match framework phase                                                                               | 1. Create project → pick "Content Project" template 2. Wizard shows Content phases (CONCEPT → PRODUCTION…)                                  |
| A5  | ✅ **U1-04-05** | Verify file viewers registration         | Audio/Video/Image/Binary viewers may not be wired in `fileHandlers.js`.                                   | All supported MIME types registered and testable via Hub file tree                                                                                                   | 1. Upload .mp3/.mp4/.png/.pdf in hub 2. Click file → correct viewer opens                                                                   |

### Category B: Current Sprint — User-Reported Fixes (2026-04-25)

| #   | Ticket ID       | Title                                                          | Description                                                                                                                                                                                                                          | Acceptance Criteria                                                                                                                                                                | Test Steps                                                                                                                                                                                           |
| --- | --------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | ✅ **U1-04-22** | Fix tag input in editor (Enter key + clear on navigate)        | Typing tag in MetadataEditor and hitting Enter does nothing; tag persists in input after navigating away.                                                                                                                            | - Press Enter in tag input → tag gets attached to file and input clears<br>- Navigate to another file → tag input is empty                                                         | 1. Open Hub → Editor tab 2. Type new tag in metadata tag box 3. Press Enter 4. Tag appears in tag list 5. Switch to another file → tag input cleared                                                 |
| B2  | ✅ **U1-04-23** | Rename Weekly Review "shipped" → "processed" for staging       | Approved staging items appear as "shipped" semantically wrong; staging items are intake, not shipped tasks.                                                                                                                          | Weekly Review stats label: "Staging Processed" (not "Shipped"); count matches items with `status != 'in-review'` and `filed_at` in week                                            | 1. Approve a staging item 2. Go to Work → Weekly Review 3. See "Staging Processed" count increment                                                                                                   |
| B3  | ✅ **U1-04-24** | Staging approval: require project if none; auto-move to folder | Staging items can be created with no `project_id`. On approval: if no project, show modal to pick project + folder; then move file to correct folder (content/system/design/marketing/project-artifacts).                            | - Approved item with project → auto-moved to appropriate folder based on tag/type<br>- Approved item with no project → modal asks for project + folder → then moves                | 1. Create staging item with no project 2. Approve it → modal appears 3. Pick project + folder 4. Item appears in that project's correct folder 5. Item removed from staging list                     |
| B4  | ✅ **U1-04-26** | Add file upload button to Hub Editor                           | Editor tab has file tree and "New File" but no Upload button.                                                                                                                                                                        | "Upload File" button in Hub Editor top bar; opens file picker; uploads via `projectsApi.saveFile`; file tree refreshes                                                             | 1. Open Hub → Editor 2. Click "Upload File" 3. Choose .md/.txt file 4. File appears in tree 5. Click to open                                                                                         |
| B5  | ✅ **U1-04-27** | Clarify Staging vs Review separation / flows                   | Hub has separate "Staging" and "Review" tabs — confusing overlap. Should show: Staging (all items) vs Review (this project's items). Ensure Review only shows items for current project; approval in Review removes from both lists. | - Staging tab: all user's staging items across projects<br>- Review tab: only this project's items<br>- Approving in Review removes from both<br>- Clear UI labels explain purpose | 1. Create staging item with Project A 2. Staging tab shows it 3. Go to Project A → Review tab shows it 4. Approve → disappears from both 5. Staging item with no project appears only in Staging tab |
| B6  | ✅ **U1-04-06** | Integrate REL Explorer graph view                              | `relExplorer.js` exists but not in UI. Add to Brain tab as new inner tab or modal.                                                                                                                                                   | Interactive force-graph of entity relationships, filter by entity type, click to navigate                                                                                          | 1. Open Brain → click "Graph" or "Explore" 2. See nodes/edges for project + related entities 3. Click node → opens Hub or file                                                                       |
| B7  | ✅ **U1-04-07** | Add bulk tag/link operations                                   | Multi-select entities to apply tags or create relationships in batch.                                                                                                                                                                | Checkbox list in staging/ideas/dashboard; bulk action toolbar; success toast with count                                                                                            | 1. Go to Staging 2. Shift-click 3+ items 3. Click "Add Tag" → tag applied to all 4. Undo works                                                                                                       |

### Category C: Cleanup & Orphaned Code

| #   | Ticket ID       | Title                                          | Description                                                                    | Acceptance Criteria                                                                                                | Test Steps                                                                                                                                                   |
| --- | --------------- | ---------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | ~~U1-04-11~~    | ~~Remove orphaned `AICoach.jsx`~~              | **DEFERRED** — AICoach integration planned for later phase; keep file for now.  
  **Deferred to:** X1-16 (AICoach.jsx removal) | —                                                                                                                  | —                                                                                                                                                            |
| C2  | **U1-04-12**    | Delete unused `dumpParser.js` + tests          | Superseded by `smartDump.js` + API `notes-extract`. Verify no imports first.   | Remove file and associated tests; build passes                                                                     | 1. `grep -r "dumpParser" src` → no hits 2. Delete 3. Build                                                                                                   |
| C3  | **U1-04-13**    | Audit `EdgeEditor.jsx`, `CapabilitySelect.jsx` | Check if used; if orphaned, remove.                                            | Both are actively used (EdgeEditor in WorkflowBuilder, CapabilitySelect in StepPropertiesPanel) — no action needed | Verified: imports exist in WorkflowBuilder.jsx and StepPropertiesPanel.jsx; components render in Workflow tab                                                |
| C4  | ✅ **U1-04-14** | Clean up unused imports in `TheBrain.jsx`      | Many `no-unused-vars` warnings (sync, constants, etc.).                        | Remove dead imports; lint passes for TheBrain.jsx (or add eslint disable if intentional)                           | 1. Run `npm run lint --fix` 2. Verify no new errors 3. Build                                                                                                 |
| C5  | ✅ **U1-04-15** | Remove orphaned test files from bundle         | Many `*.test.js` not in CI; ensure they don't get bundled.                     | Excluded via ESLint ignore; verified no test code in dist build                                                    | 1. Added `ignores` to `eslint.config.js` for `**/*.test.js`, `**/*.test.jsx`, `**/tests/**` 2. Verified `dist/` contains no test code 3. Dist size unchanged |

### Category D: Infrastructure & Hardening

| #   | Ticket ID       | Title                                     | Description                                                                    | Acceptance Criteria                                                                           | Test Steps                                                                                        |
| --- | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| D1  | ✅ **U1-04-16** | Add `filed_at` migration to production    | Run migration on real DB after backup.                                         | Migration file exists (`migrations/xxxx_add_filed_at.js`); applied successfully; no data loss | 1. Backup DB 2. `npm run migrate` 3. Verify column exists 4. Check Weekly Review count accuracy   |
| D2  | ✅ **U1-04-17** | Wire Bootstrap Wizard framework inference | Use `FRAMEWORKS` registry to infer from project phase.                         | Template selection determines framework; correct steps render                                 | 1. New project → pick "Content Project" → framework locked to Content 2. Verify phase names match |
| D3  | ✅ **U1-04-18** | Add error boundary around BrainDumpPanel  | Prevents crash if extract fails.                                               | ErrorBoundary catches; user sees retry button; logs error                                     | 1. Simulate API failure 2. Panel shows error UI, not blank page                                   |
| D4  | ✅ **U1-04-19**    | Standardize all entity URI builders       | Ensure all handlers use `brain://` format consistently.                        | Single source of truth `buildEntityUri(type, id)`; all calls reviewed                         | 1. Code review: grep for `brain://` construction 2. All use helper 3. No `project:slug-` patterns |
| D5  | ✅ **U1-04-20**    | Add integration test for tag flow         | End-to-end: create entity → tag → filter by tag → delete tag → verify cleanup. | Cypress/Playwright test passes                                                                | 1. Write test 2. Run in CI 3. Green                                                                  |

---

## 🆕 Deferred to Dedicated Sessions

| Ticket   | Title                                                       | Reason                                                                                                                                                                                                                                                                                                       |
| -------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| U1-04-21 | Brain Dump: increase char limit + multi-entity extraction  
  **Deferred to:** X1-13 (Brain Dump char limit + multi-entity extraction)   | Requires deep backend planning (cost guard, chunking, synthesis strategy). Defer to dedicated design session.                                                                                                                                                                                                |
| U1-04-25 | Simplify New Project dialog (merge template + framework)  
  **Deferred to:** X1-14 (New Project dialog simplification)    | Requires resolving: what is "template" vs "framework"? How to map folder structures? Needs design doc + discussion. Defer to Phase U1-05.                                                                                                                                                                    |
| U1-04-28 | Graph Explorer UX: live entity links + intuitive navigation  
  **Deferred to:** X1-15 (Graph Explorer UX enhancements) | Current graph shows nodes but lacks clickable links to entity brain URLs, hover previews, and intuitive visual cues. Needs UX research: how should users explore the graph? What interactions (click, double-click, context menu) open entities? Should edges be draggable? Add design doc → implementation. | Defer to dedicated UX refinement session after core U1-04 complete. |

---

## ✅ Completed (U1-04 so far)

| Ticket   | Title                                                                       | Date       |
| -------- | --------------------------------------------------------------------------- | ---------- |
| U1-04-01 | Fix Brain Dump Panel styling                                                | 2026-04-25 |
| U1-04-02 | Complete Phase 10 Tag Migration                                             | 2026-04-25 |
| U1-04-03 | Add `filed_at` to staging + backfill                                        | 2026-04-25 |
| U1-04-04 | Fix Bootstrap Wizard framework inference                                    | 2026-04-25 |
| U1-04-05 | Verify file viewers registration                                            | 2026-04-25 |
| U1-04-16 | Run `filed_at` migrations on production DB                                  | 2026-04-25 |
| U1-04-17 | Bootstrap Wizard framework inference wired                                  | 2026-04-25 |
| U1-04-06 | Integrate & fix REL Explorer graph view                                     | 2026-04-25 |
| U1-04-07 | Add bulk tag/link operations                                                | 2026-04-26 |
| U1-04-22 | Fix tag input in editor (Enter key + clear on navigate)                     | 2026-04-25 |
| U1-04-23 | Rename Weekly Review "shipped" → "processed" for staging                    | 2026-04-25 |
| U1-04-24 | Staging approval: require project if none; auto-move to folder              | 2026-04-25 |
| U1-04-26 | Add file upload button to Hub Editor                                        | 2026-04-25 |
| U1-04-27 | Clarify Staging vs Review separation / flows                                | 2026-04-25 |
| U1-04-12 | Delete unused `dumpParser.js` + tests                                       | 2026-04-26 |
| U1-04-13 | Audit `EdgeEditor.jsx`, `CapabilitySelect.jsx` — both in active use         | 2026-04-26 |
| U1-04-14 | Clean up unused imports in TheBrain.jsx                                     | 2026-04-26 |
| U1-04-15 | Remove orphaned test files from bundle (ESLint ignore; verified dist clean) | 2026-04-26 |
| U1-04-18 | Add error boundary around BrainDumpPanel                                    | 2026-04-26 |
| U1-04-19 | Standardize all entity URI builders                                         | 2026-04-26 |
| U1-04-20 | Add integration test for tag flow                                           | 2026-04-26 |

---

## 📊 Next Up (U1-04 Sprint — in order)

All Category B tickets complete. Category C complete except C1 (deferred). Category D complete. Next:

1. **U1-04-11** — Remove orphaned `AICoach.jsx` (deferred — integration planned for later phase)

---

## 📚 Documentation Updates

- `USER_GUIDE.md` — updated for U1-03 UI, 6-tab nav, inner tabs
- `docs/THE_BRAIN_ROADMAP.md` — expanded with full phase history, U1-03 summary, feature matrix, orphaned items, migration status
- `.planning/phases/U1-ui-overhaul/U1-04-DEBUG_UPDATE.md` — this ticket queue (updated 2026-04-25 with user-reported issues)

---

**Session start:** Ready to implement U1-04-22 (tag input fix). Proceed?
