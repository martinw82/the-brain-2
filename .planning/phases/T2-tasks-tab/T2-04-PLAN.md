<!-- generated-by: gsd-doc-writer -->

---

phase: T2-tasks-tab
plan: 04
type: execute
wave: 1
depends_on:

- T2-03
files_created:
  - scripts/migrations/0005_add_brain_assignee.sql
files_modified:
  - src/TheBrain.jsx
autonomous: false
requirements:
  - TASK-UI-04

---

<objective>
Introduce the third assignee type — **Brain** — completing the 3‑way assignee model (Human / Agent / Brain). This enables tasks to be assigned to the central AI Brain entity, a placeholder for future autonomous reasoning. The UI already shows a Brain option in the assignee filter; this plan implements the database change and modal controls to actually create and display Brain‑assigned tasks.
</objective>

<context>
@schema.sql (tasks table `assignee_type` ENUM currently: 'human', 'agent', 'integration')
@src/TheBrain.jsx (task modal assignee buttons; currently only Human and Agent)
@src/components/panels/TasksPanel.jsx (assignee column already renders 🧠 icon for non‑human/agent types)
@api/_lib/handlers/tasks.js (create and update handlers accept any assignee_type; no code change required beyond ENUM)

## Key Context

- The `assignee_type` column in `tasks` is an `ENUM('human','agent','integration')`. We must add `'brain'`.
- The modal’s assignee toggle is two buttons (Human 👤, Agent 🤖). A third **Brain 🧠** button will be added.
- When Brain is selected, `assignee_type` becomes `'brain'` and `assignee_id` will be set to `'brain'` (constant).
- No additional lookup (agent list) is required for Brain; the button is always enabled.
- TasksPanel already displays a 🧠 icon for any `assignee_type` that is not `'human'` or `'agent'`, so Brain tasks will render correctly after the change.
- Filtering already includes a brain option (`<option value="brain">Brain</option>`); with the DB change this will become functional.
  </context>

<threat_model>

## Trust Boundaries

| Boundary  | Description                                   |
| --------- | --------------------------------------------- |
| DB schema | ENUM alteration must preserve existing rows   |
| client UI | Brain button should not reveal sensitive info |

## STRIDE Threat Register

| Threat ID | Category  | Component              | Disposition | Mitigation Plan                                        |
| --------- | --------- | ---------------------- | ----------- | ------------------------------------------------------ |
| T-T2-07   | Tampering | ENUM modification      | mitigate    | Migration uses safe ALTER; preserves data              |
| T-T2-08   | Elevation | Unauthorized brain use | accept      | Brain is a system identity; no access control in scope |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Add 'brain' to assignee_type ENUM via migration</name>
  <files>scripts/migrations/0005_add_brain_assignee.sql</files>
  <action>
  Create `scripts/migrations/0005_add_brain_assignee.sql`:
  ```sql
  -- Extend assignee_type ENUM to include 'brain'
  ALTER TABLE tasks MODIFY COLUMN assignee_type ENUM('human','agent','integration','brain') DEFAULT 'human';
  ```
  Note: The column already has a default; we keep it. This change is additive and safe for existing rows (they keep their current value).
  </action>
  <verify>
  <automated>test -f scripts/migrations/0005_add_brain_assignee.sql && grep -q "brain" scripts/migrations/0005_add_brain_assignee.sql</automated>
  </verify>
  <done>
  Migration adds 'brain' to assignee_type ENUM
  </done>
</task>

<task type="auto">
  <name>Task 2: Add Brain button to the task modal</name>
  <files>src/TheBrain.jsx</files>
  <action>
  1. Open `src/TheBrain.jsx` and find the assignee button group (around line 3308–3348). The current two buttons are Human and Agent.
  2. Insert a third button immediately after the Agent button:
     ```jsx
     <button
       style={{
         ...S.btn(
           taskForm.assignee_type === 'brain' ? 'primary' : 'ghost'
         ),
         flex: 1,
       }}
       onClick={() =>
         setTaskForm((f) => ({
           ...f,
           assignee_type: 'brain',
           assignee_id: 'brain',
         }))
       }
     >
       🧠 Brain
     </button>
     ```
  3. Ensure the button's styling follows the same pattern (primary when selected, ghost otherwise).
  4. Since Brain does not require an agent list, no additional conditional rendering is needed.
  5. Save.
  </action>
  <verify>
  <automated>grep -n "🧠 Brain" src/TheBrain.jsx && grep -c "assignee_type === 'brain'" src/TheBrain.jsx</automated>
  </verify>
  <done>
  Modal now offers Brain as an assignee option
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 3: Validate Brain‑assigned task lifecycle</name>
  <action>
  1. Open the Tasks tab and create a new task.
  2. Select the **🧠 Brain** assignee button. The Agent dropdown should not appear.
  3. Fill the required fields and submit.
  4. Verify the new task appears in the list with the 🧠 Brain icon (🧠 brain).
  5. Edit the task, change assignee back to Human or Agent, verify update.
  6. Use the assignee filter dropdown to select **Brain** and ensure the list shows only brain‑assigned tasks.
  7. Check console for errors.
  </action>
  <verification>
  <manual>
  - Brain‑assigned task displays 🧠 indicator.
  - Filtering by Brain works.
  - Editing changes persist.
  - No runtime errors.
  </manual>
  </verification>
  <done>
  Three‑way assignee model fully functional
  </done>
</task>

</tasks>

<success_criteria>

1. ✅ Database ENUM updated to include `'brain'` without affecting existing tasks.
2. ✅ Task modal includes a selectable **🧠 Brain** button that sets `assignee_type='brain'` and `assignee_id='brain'`.
3. ✅ Tasks created with Brain assignee appear in the list with the 🧠 icon.
4. ✅ Assignee filter dropdown correctly filters Brain tasks.
5. ✅ No regression: Human and Agent tasks continue to work.
6. ✅ Backend accepts `assignee_type='brain'` in create/update payloads (no changes required beyond ENUM).

</success_criteria>

<key_links>

- from: scripts/migrations/0005_add_brain_assignee.sql
  to: tasks.assignee_type
  via: ENUM extension
- from: TheBrain.jsx
  to: setTaskForm
  via: brain assignee selection
- from: TasksPanel.jsx
  to: assignee_type rendering
  via: 🧠 icon for non‑human/agent

</key_links>

</objective>

<output>
After completion, create `.planning/phases/T2-tasks-tab/T2-04-SUMMARY.md`
</output>
