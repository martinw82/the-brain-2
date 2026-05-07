<!-- generated-by: gsd-doc-writer -->

---

phase: T2-tasks-tab
plan: 05
type: execute
wave: 1
depends_on:

- T2-04
files_created: []
files_modified:
  - src/components/panels/TasksPanel.jsx
autonomous: false
requirements:
  - TASK-UI-05

---

<objective>
Polish the Tasks tab: integrate tag‑based filtering, enhance search, display new metadata fields, and perform final integration testing. This final plan tightens the user experience and ensures all T2 features work together seamlessly.
</objective>

<context>
@src/components/panels/TasksPanel.jsx (filtering, search, row rendering)
@src/TheBrain.jsx (provides selectedTagId in context)
@src/hooks/useTagOps.jsx (QuickTagRow, relEntityTags)
@src/api.js (tagsApi.listRelEntityTags provides tag data)

## Key Context

- The `TasksPanel` already implements basic filters (status, project, assignee) and sorting.
- Global tag filtering is driven by `selectedTagId` state in `TheBrain.jsx` and passed through `ctx`, but the panel does not consume it yet.
- Search currently matches only the task title; we will extend it to description and project name.
- New metadata fields (`on_hold`, `blocked_by`) were added in T2‑03 but are not yet displayed in the task list. Showing them improves visibility.
- Tag support (QuickTagRow) is functional; still need to wire filtering by tag.
- Final polish includes UI consistency, error‑free operation, and a short QA checklist.
  </context>

<threat_model>

## Trust Boundaries

| Boundary    | Description                                                         |
| ----------- | ------------------------------------------------------------------- |
| client‑side | Filtering and search are purely front‑end; no data leakage expected |
| performance | Large task lists could lag if filters are unoptimized               |

## STRIDE Threat Register

| Threat ID | Category        | Component           | Disposition | Mitigation Plan                              |
| --------- | --------------- | ------------------- | ----------- | -------------------------------------------- |
| T-T2-09   | Performance     | Filtering recompute | accept      | useMemo already used; datasets are modest    |
| T-T2-10   | Information Dis | Search bypass       | accept      | Frontend filtering; full data already loaded |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Wire tag-based filtering via selectedTagId</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. Open `src/components/panels/TasksPanel.jsx`.
  2. Update the destructuring to receive `selectedTagId` from `ctx`:
     ```javascript
     const {
       tasks,
       setTasks,
       tasksLoading,
       loadTasks,
       createTask,
       completeTask,
       deleteTask,
       projects,
       showToast,
       setShowTaskModal,
       setTaskForm,
       setTaskAgents,
       QuickTagRow,
       selectedTagId,           // add
       relEntityTags,           // may already be present? add if not
     } = ctx;
     ```
  3. Inside the `filteredTasks` useMemo, after the existing filter clauses and before sorting, insert:
     ```javascript
     // Tag filter — if a tag is selected globally, keep only tasks tagged with it
     if (selectedTagId) {
       // Build set of URIs that have the selected tag from relEntityTags
       const taggedUris = new Set(
         relEntityTags
           .filter((et) => et.tag_id === selectedTagId)
           .map((et) => et.uri)
       );
       result = result.filter((t) => taggedUris.has(t.uri));
     }
     ```
  4. Ensure `relEntityTags` is available in `ctx` (it already is in `BrainTabsPanel` and passed to `TasksPanel`).
  5. Save and verify.
  </action>
  <verify>
  <automated>grep -n "selectedTagId" src/components/panels/TasksPanel.jsx && grep -n "taggedUris" src/components/panels/TasksPanel.jsx</automated>
  </verify>
  <done>
  Tasks now filter to show only those with the currently selected global tag
  </done>
</task>

<task type="auto">
  <name>Task 2: Extend search to description and project name</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. In the same `filteredTasks` memo, locate the search block:
   ```javascript
   if (searchQuery.trim()) {
     const q = searchQuery.toLowerCase();
     result = result.filter((t) => t.title.toLowerCase().includes(q));
   }
   ```
  2. Replace with a multi‑field check:
   ```javascript
   if (searchQuery.trim()) {
     const q = searchQuery.toLowerCase();
     result = result.filter((t) => {
       if (t.title.toLowerCase().includes(q)) return true;
       if (t.description && t.description.toLowerCase().includes(q)) return true;
       const proj = projects.find((p) => p.id === t.project_id);
       if (proj && proj.name.toLowerCase().includes(q)) return true;
       return false;
     });
   }
   ```
  3. Save.
  </action>
  <verify>
  <automated>grep -A12 "searchQuery.trim()" src/components/panels/TasksPanel.jsx | grep -q "description"</automated>
  </verify>
  <done>
  Search now covers title, description, and project name
  </done>
</task>

<task type="auto">
  <name>Task 3: Display on_hold and blocked_by in task rows</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. In the task row rendering JSX (around line 220–294), after the existing status badge and before the assignee block, insert:
     ```jsx
     {task.on_hold && (
       <span style={{ fontSize: 8, padding: '1px 6px', borderRadius: 6, background: C.yellow, color: '#000' }}>
         ⏸️ On Hold
       </span>
     )}
     {task.blocked_by && (
       <span style={{ fontSize: 8, color: C.dim }}>
         Blocked: {task.blocked_by}
       </span>
     )}
     ```
  2. Use existing `C` colour constants for styling. Spacing: use `gap: 6` on the flex container already present.
  3. Save.
  </action>
  <verify>
  <automated>grep -n "On Hold" src/components/panels/TasksPanel.jsx && grep -n "Blocked:" src/components/panels/TasksPanel.jsx</automated>
  </verify>
  <done>
  Task rows now show on‑hold badge and blocked_by text when present
  </done>
</task>

<task type="auto">
  <name>Task 4: Minor UI polish and consistency</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. Review the task row layout for consistency:
     - Ensure all badges use the same padding/radius (`1px 6px`, `borderRadius: 6`).
     - Make overdue tasks visually distinct by keeping the left red border (already present) and perhaps adding a red “Overdue” badge if `status !== 'complete' && due_date < today`.
  2. Optionally add a computed `isOverdue` variable (already present) and render an extra indicator:
     ```jsx
     {isOverdue && (
       <span style={{ fontSize: 8, color: C.red, fontWeight: 'bold' }}>
         Overdue
       </span>
     )}
     ```
     Place near due date.
  3. Verify that the filter bar wraps cleanly on narrow screens; adjust `flexWrap` if necessary.
  4. Ensure all colours use constants (`C.red`, `C.green`, etc.) for theme consistency.
  5. Save.
  </action>
  <verify>
  <automated>grep -n "Overdue" src/components/panels/TasksPanel.jsx || true</automated>
  <done>
  UI polish applied; visual consistency improved
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 5: Final integration QA and regression check</name>
  <action>
  Execute a comprehensive manual test plan:

1. **Task CRUD** – Create, read, update, delete, complete.
2. **Assignees** – Human, Agent (with project selection), Brain.
3. **Metadata** – Set on_hold and blocked_by, verify they appear in the row and persist after refresh.
4. **Tags** – Attach a tag to a task, remove it, verify persistence.
5. **Tag filtering** – Select a tag from the Tags panel (or simulate `selectedTagId`), verify only tasks with that tag show.
6. **Search** – Try keywords that match title, description, and project name; all should return correct rows.
7. **Filters** – Combine status, project, assignee, and tag filters; results should intersect correctly.
8. **Sorting** – Switch between due date, priority, created, alpha; verify order.
9. **Overdue highlighting** – Past‑due tasks show left red border (and “Overdue” badge if added).
10. Console – No errors or warnings.
11. Across two browsers (Chrome/Firefox) to catch CSS quirks.
    </action>
    <verification>
    <manual>

- All core flows work smoothly.
- No visual glitches.
- New features (tag filter, extended search, metadata display) behave as expected.
- No regression in earlier T2 functionality.
  </manual>
  </verification>
  <done>
  Final integration complete; Tasks tab polished and fully featured
  </done>
  </task>

</tasks>

<success_criteria>

1. ✅ Tag filtering via global `selectedTagId` works — task list changes when a tag is selected.
2. ✅ Search matches title, description, and project name.
3. ✅ `on_hold` and `blocked_by` fields are visible in task rows (with clear styling).
4. ✅ UI polish enhancements applied (badge consistency, overdue indicator).
5. ✅ All filters (status, project, assignee, tag) and sorting work together without conflict.
6. ✅ No console errors; smooth performance with moderate task counts.
7. ✅ Full create → edit → delete lifecycle validated for all assignee types.

</success_criteria>

<key_links>

- from: TasksPanel.jsx
  to: selectedTagId
  via: tag‑based filtering
- from: TasksPanel.jsx
  to: search block
  via: multi‑field search
- from: TasksPanel.jsx
  to: row rendering
  via: on_hold / blocked_by display
- from: TasksPanel.jsx
  to: UI constants
  via: styling consistency

</key_links>

</objective>

<output>
After completion, create `.planning/phases/T2-tasks-tab/T2-05-SUMMARY.md`
</output>
