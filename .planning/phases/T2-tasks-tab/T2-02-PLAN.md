<!-- generated-by: gsd-doc-writer -->

---

phase: T2-tasks-tab
plan: 02
type: execute
wave: 1
depends_on:

- T2-01
files_created: []
files_modified:
  - src/hooks/useTaskOps.js
  - src/TheBrain.jsx
  - src/components/panels/TasksPanel.jsx
- api/\_lib/handlers/tasks.js
autonomous: false
requirements:
  - TASK-UI-02

---

<objective>
Upgrade task data model: unify UI tasks and REL tasks, and add support for tags on tasks (including viewing tags on task rows, and adding/removing tags). This plan implements task editing via the existing modal and ensures updates propagate to both `tasks` and `rel_entities` tables.
</objective>

<context>
@src/hooks/useTaskOps.js (merge UI + REL tasks in fetchAllTasks; currently no updateTask)
@src/TheBrain.jsx (task modal UI and integration point for useTaskOps)
@src/components/panels/TasksPanel.jsx (handleEdit currently does not send task id)
@src/hooks/useTagOps.jsx (QuickTagRow already supports URI-based tagging for tasks)
@src/api.js (tasksApi.update exists and points to PUT /api/data?resource=tasks&id=...)

## Key Context

- `useTaskOps` hook already merges UI tasks (`tasksApi.myTasks()`) and REL tasks (`/api/data?resource=rel&type=Task`) via `fetchAllTasks`.
- Each merged task includes a `uri` field (`task:${id}` for UI tasks, already present for REL).
- Tags are managed through `QuickTagRow` (from `useTagOps`) using `entityType="task"` and `uri={task.uri}` — this is already wired in `TasksPanel.jsx`.
- The task modal in `TheBrain.jsx` currently only creates tasks via `createTask`; editing is not implemented.
- `TasksPanel.handleEdit` pre-fills `taskForm` but omits the `id` field, preventing updates.
- The backend `tasks.js` handler for task updates (`PUT /api/data?resource=tasks&id=...`) updates only the `tasks` table and does **not** sync changes to `rel_entities`. This must be fixed to keep the REL graph consistent.

## Merge & Edit Strategy

- UI tasks originate from `tasks` table; REL tasks live in `rel_entities` with metadata. UI updates must reflect in both.
- Editing a UI task should update the `tasks` row and the corresponding `rel_entities` entry (`uri = task:${id}`).
- `useTaskOps.updateTask` will call `tasksApi.update(id, updates)` and then refresh the list.
  </context>

<threat_model>

## Trust Boundaries

| Boundary       | Description                                    |
| -------------- | ---------------------------------------------- |
| client→API     | Task updates via authenticated endpoints       |
| DB consistency | Must keep tasks table and rel_entities in sync |

## STRIDE Threat Register

| Threat ID | Category        | Component                   | Disposition | Mitigation Plan                                  |
| --------- | --------------- | --------------------------- | ----------- | ------------------------------------------------ |
| T-T2-01   | Tampering       | Task update payload         | mitigate    | Server-side validation; whitelist allowed fields |
| T-T2-02   | Information Dis | Stale REL after update      | mitigate    | Atomic dual-write in handler: update both tables |
| T-T2-03   | Repudiation     | No audit trail on task edit | accept      | Edits update `updated_at` automatically in DB    |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Add updateTask method to useTaskOps hook</name>
  <files>src/hooks/useTaskOps.js</files>
  <action>
  1. Open `src/hooks/useTaskOps.js`.
  2. After the `deleteTask` function, add:
     ```javascript
     const updateTask = async (updatedTask) => {
       try {
         const { id, ...updates } = updatedTask;
         await tasksApi.update(id, updates);
         showToast('Task updated');
         loadTasks();
         setShowTaskModal(false);
         // Reset form to defaults
         setTaskForm({
           title: '',
           description: '',
           priority: 'medium',
           due_date: '',
           project_id: '',
           assignee_type: 'human',
           assignee_id: 'user',
         });
         setTaskAgents([]);
       } catch (e) {
         console.error('Update task error:', e);
         showToast('Failed to update task');
       }
     };
     ```
  3. Extend the returned object to include `updateTask`:
     ```javascript
     return { loadTasks, createTask, completeTask, deleteTask, updateTask };
     ```
  4. Save file.
  </action>
  <verify>
  <automated>grep -q "updateTask" src/hooks/useTaskOps.js && grep -A5 "const updateTask" src/hooks/useTaskOps.js | head -6</automated>
  </verify>
  <done>
  updateTask method available and exported
  </done>
</task>

<task type="auto">
  <name>Task 2: Sync task updates to rel_entities in backend</name>
  <files>api/_lib/handlers/tasks.js</files>
  <action>
  1. Open `api/_lib/handlers/tasks.js`.
  2. Locate the block handling regular `PUT` requests without an `action` (around line 292–316).
  3. After the existing `UPDATE tasks SET ...` section (line ~314), add logic to also update the corresponding `rel_entities` row:
     ```javascript
     // Sync to REL: update task entity
     const relUri = `task:${resourceId}`;
     // Fetch the updated task row to get current full state
     const [taskRows] = await db.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [resourceId, userId]);
     const task = taskRows[0];
     if (task) {
       const metadata = {
         source_table: 'tasks',
         source_id: task.id,
         assignee_type: task.assignee_type,
         assignee_id: task.assignee_id,
         priority: task.priority,
         due_date: task.due_date,
         workflow_instance_id: task.workflow_instance_id,
         workflow_step_id: task.workflow_step_id,
       };
       await db.execute(
         `UPDATE rel_entities SET l1_summary = ?, metadata = ?, status = ?, updated_at = NOW() WHERE uri = ?`,
         [
           (task.title || '').substring(0, 200),
           JSON.stringify(metadata),
           task.status,
           relUri
         ]
       );
     }
     ```
  4. Ensure the above runs only after tasks table update succeeds.
  5. Save the file.
  </action>
  <verify>
  <automated>grep -A20 "regular update" api/_lib/handlers/tasks.js | grep -q "UPDATE rel_entities"</automated>
  </verify>
  <done>
  Task updates propagate to both tasks table and rel_entities
  </done>
</task>

<task type="auto">
  <name>Task 3: Wire task modal in TheBrain.jsx for edit mode</name>
  <files>src/TheBrain.jsx</files>
  <action>
  1. Add `updateTask` to the destructuring of `useTaskOps` (around line 807):
     Change `const { loadTasks, createTask, completeTask, deleteTask } = useTaskOps({` to include `updateTask`.
  2. Update the Modal title to reflect edit mode:
     Find `<Modal title="✓ New Task"` (line ~3159) and change to:
     `<Modal title={taskForm.id ? "✏️ Edit Task" : "✓ New Task"}`
  3. Change the Save button `onClick` (line ~3466) to conditionally call `updateTask` when `taskForm.id` exists:
     ```javascript
     onClick={() => {
       if (taskForm.id) {
         updateTask(taskForm);
       } else {
         createTask(taskForm);
       }
     }}
     ```
  4. No change to the `disabled` condition is needed; it applies to both modes.
  5. Save and verify syntax.
  </action>
  <verify>
  <automated>grep -n "updateTask" src/TheBrain.jsx | head -3 && grep -n "taskForm.id" src/TheBrain.jsx | head -3</automated>
  </verify>
  <done>
  TheBrain task modal supports both create and update flows
  </done>
</task>

<task type="auto">
  <name>Task 4: Include task id in TasksPanel edit handler</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. Open `src/components/panels/TasksPanel.jsx`.
  2. In the `handleEdit` function (around lines 77–89), modify the `setTaskForm` call to include `id: task.id` as the first property:
     ```javascript
     setTaskForm({
       id: task.id,
       title: task.title,
       description: task.description || '',
       priority: task.priority,
       due_date: task.due_date || '',
       project_id: task.project_id || '',
       assignee_type: task.assignee_type || 'human',
       assignee_id: task.assignee_id || 'user',
     });
     ```
  3. Save the file.
  </action>
  <verify>
  <automated>grep -A9 "handleEdit = (" src/components/panels/TasksPanel.jsx | grep -q "id: task.id"</automated>
  </verify>
  <done>
  Edit handler passes the task id to the modal
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 5: Manual validation of create and edit flows</name>
  <action>
  Perform an end-to-end test in the running application:

1. Open the Tasks tab.
2. Click **+ New Task**, fill all fields (title, description, project, priority, due date, assignee as human), submit. Verify the new task appears in the list.
3. Click the **Edit** button on a task, modify title and priority, save. Verify the changes are reflected immediately.
4. Edit a task, change assignee to an Agent (requires a project with agents); verify the agent selection list appears and the agent can be selected. Save and confirm.
5. Check browser console for any errors or warnings.
   </action>
   <verification>
   <manual>
6. New task appears with correct data.
7. Edited task updates in place without page reload.
8. Agent-assigned tasks display and persist.
9. No console errors.
   </manual>
   </verification>
   <done>
   Task creation and editing fully functional
   </done>
   </task>

</tasks>

<success_criteria>

1. ✅ `useTaskOps.js` exports `updateTask` and handles server sync.
2. ✅ TheBrain.jsx modal title switches dynamically; Save button calls `updateTask` when editing.
3. ✅ TasksPanel’s `handleEdit` includes the task `id`.
4. ✅ Backend updates both `tasks` and `rel_entities` atomically.
5. ✅ Tags can be attached/detached on tasks via QuickTagRow during both create and edit (no regression).
6. ✅ No duplicate tasks appear after merge; unified task list works (unchanged from prior phase).
7. ✅ Zero console errors during normal task operations.

</success_criteria>

<key_links>

- from: useTaskOps.js
  to: tasksApi.update
  via: updateTask implementation
- from: TheBrain.jsx
  to: updateTask
  via: modal submit button
- from: TasksPanel.jsx
  to: setTaskForm
  via: passing task id for edit
- from: api/\_lib/handlers/tasks.js
  to: rel_entities
  via: dual-write on update
- from: TasksPanel.jsx
  to: QuickTagRow
  via: task tagging UI

</key_links>

</objective>

<output>
After completion, create `.planning/phases/T2-tasks-tab/T2-02-SUMMARY.md`
</output>
