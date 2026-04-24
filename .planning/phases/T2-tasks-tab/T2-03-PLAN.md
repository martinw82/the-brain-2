<!-- generated-by: gsd-doc-writer -->

---

phase: T2-tasks-tab
plan: 03
type: execute
wave: 1
depends_on:

- T2-02
files_created:
  - scripts/migrations/0004_add_task_metadata.sql
files_modified:
- api/\_lib/handlers/tasks.js
  - src/TheBrain.jsx
  - src/components/panels/TasksPanel.jsx
autonomous: false
requirements:
  - TASK-UI-03

---

<objective>
Enhance task metadata by adding optional `on_hold` and `blocked_by` fields, and improve the task creation/editing modal to expose these new fields. Additionally, ensure the backend accepts and persists these attributes for both UI tasks (tasks table) and updates via the API.
</objective>

<context>
@schema.sql (tasks table definition – currently lacks on_hold, blocked_by)
@api/_lib/handlers/tasks.js (POST create and PUT update handlers; INSERT column list and allowed fields need extension)
@src/TheBrain.jsx (taskForm state; modal UI elements)
@src/components/panels/TasksPanel.jsx (handleEdit needs to copy new fields into taskForm)
@src/hooks/useTaskOps.js (acts as pass-through; unchanged)

## Key Context

- The `tasks` table currently includes core fields (title, description, priority, due_date, assignee_type, assignee_id, status). New optional fields `on_hold` (boolean) and `blocked_by` (string) will give users lightweight blocking/status control.
- The backend task handler supports a whitelist (`allowed` array) for regular `PUT` updates; this whitelist must be extended.
- The `POST` create handler explicitly lists columns; those must also be updated to accept new fields.
- Client-side `taskForm` state must initialize the new fields, and the modal UI should include:
  - A checkbox for “On Hold”
  - A text input for “Blocked By” (free-text reason or blocking task reference)
- `TasksPanel.handleEdit` must propagate these fields when editing existing tasks.
- For full consistency, the REL entity metadata could include these attributes, but that is optional for now; the minimal viable change persists them only in the tasks table.
  </context>

<threat_model>

## Trust Boundaries

| Boundary      | Description                                   |
| ------------- | --------------------------------------------- |
| API input     | Ensure new fields are sanitized and type‑safe |
| client→server | Extended attack surface via new form fields   |

## STRIDE Threat Register

| Threat ID | Category  | Component          | Disposition | Mitigation Plan                                  |
| --------- | --------- | ------------------ | ----------- | ------------------------------------------------ |
| T-T2-04   | Tampering | Malicious on_hold  | mitigate    | Boolean handled as TINYINT(1); backend validates |
| T-T2-05   | Injection | blocked_by content | mitigate    | Database parameterized queries (already in use)  |
| T-T2-06   | Denial    | Oversized strings  | accept      | Length limited by VARCHAR(255); reasonable bound |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Add DB migration for new task metadata columns</name>
  <files>scripts/migrations/0004_add_task_metadata.sql</files>
  <action>
  Create a new migration file `scripts/migrations/0004_add_task_metadata.sql` with:
  ```sql
  -- Add optional task metadata fields
  ALTER TABLE tasks ADD COLUMN on_hold BOOLEAN DEFAULT FALSE;
  ALTER TABLE tasks ADD COLUMN blocked_by VARCHAR(255) NULL;
  ```
  Ensure the file is named to sort after `0003_worker_system.sql`. No down‑migration required for this forward‑only phase.
  </action>
  <verify>
  <automated>test -f scripts/migrations/0004_add_task_metadata.sql && wc -l scripts/migrations/0004_add_task_metadata.sql</automated>
  </verify>
  <done>
  Migration file created with two ALTER TABLE statements
  </done>
</task>

<task type="auto">
  <name>Task 2: Extend tasks API – POST create handler</name>
  <files>api/_lib/handlers/tasks.js</files>
  <action>
  1. Open `api/_lib/handlers/tasks.js` at the `POST` handler for `resource==='tasks'` (lines ~56–172).
  2. Update destructuring to include new fields:
     ```javascript
     const {
       id,
       project_id: pid,
       title,
       description,
       priority,
       assignee_type,
       assignee_id,
       due_date,
       workflow_instance_id,
       workflow_step_id,
       assigned_by,
       assignment_reason,
       on_hold,
       blocked_by,
     } = req.body || {};
     ```
  3. Modify the `INSERT INTO tasks` statement (line ~74) to include `on_hold, blocked_by`:
     Add `` on_hold, blocked_by `` to column list and `?, ?,` to VALUES placeholders, then append `on_hold || false, blocked_by || null` to the values array.
  4. Update the `metadata` object built for the REL write (around line 95–104) to include `on_hold` and `blocked_by`:
     ```javascript
     const metadata = {
       source_table: 'tasks',
       source_id: newId,
       assignee_type,
       assignee_id,
       priority,
       due_date,
       workflow_instance_id,
       workflow_step_id,
       on_hold: on_hold || false,
       blocked_by: blocked_by || null,
     };
     ```
  5. Save the file.
  </action>
  <verify>
  <automated>grep -A12 "INSERT INTO tasks" api/_lib/handlers/tasks.js | grep -q "on_hold" && grep -A5 "metadata = {" api/_lib/handlers/tasks.js | grep -q "on_hold"</automated>
  </verify>
  <done>
  Create handler accepts and persists new metadata fields; includes them in REL metadata
  </done>
</task>

<task type="auto">
  <name>Task 3: Extend tasks API – PUT update handler</name>
  <files>api/_lib/handlers/tasks.js</files>
  <action>
  1. In same file, locate the `allowed` array inside the regular `PUT` update block (lines ~294–300).
  2. Add `'on_hold'` and `'blocked_by'` to the array:
     ```javascript
     const allowed = [
       'title',
       'description',
       'status',
       'priority',
       'due_date',
       'on_hold',
       'blocked_by',
     ];
     ```
  3. The existing dynamic UPDATE builder will automatically include these fields if present in `req.body`.
  4. (Optional) Since the task metadata in `rel_entities` also needs to reflect changes to these fields when they originate from the UI, we extend the sync‑to‑REL block added in T2‑02 to also copy them. Open the previous sync block (Task 2 of T2‑02) and extend the `metadata` object assignment:
     ```javascript
     const metadata = {
       source_table: 'tasks',
       source_id: task.id,
       assignee_type: task.assignee_type,
       assignee_id: task.assignee_id,
       priority: task.priority,
       due_date: task.due_date,
       workflow_instance_id: task.workflow_instance_id,
       workflow_step_id: task.workflow_step_id,
       on_hold: task.on_hold || false,
       blocked_by: task.blocked_by || null,
     };
     ```
  5. Save the file.
  </action>
  <verify>
  <automated>grep -A8 "const allowed = \[" api/_lib/handlers/tasks.js | grep -q "on_hold" && grep -A12 "metadata = {" api/_lib/handlers/tasks.js | grep -q "blocked_by"</automated>
  </verify>
  <done>
  Update handler whitelist updated; REL sync preserves new metadata fields
  </done>
</task>

<task type="auto">
  <name>Task 4: Extend taskForm state in TheBrain.jsx</name>
  <files>src/TheBrain.jsx</files>
  <action>
  1. Open `src/TheBrain.jsx`.
  2. Find the `taskForm` state declaration (around line 282):
     ```javascript
     const [taskForm, setTaskForm] = useState({
       title: '',
       description: '',
       priority: 'medium',
       due_date: '',
       project_id: '',
       assignee_type: 'human',
       assignee_id: 'user',
     });
     ```
  3. Add the new fields with appropriate defaults:
     ```javascript
     const [taskForm, setTaskForm] = useState({
       title: '',
       description: '',
       priority: 'medium',
       due_date: '',
       project_id: '',
       assignee_type: 'human',
       assignee_id: 'user',
       on_hold: false,
       blocked_by: '',
     });
     ```
  4. Save.
  </action>
  <verify>
  <automated>grep -A10 "const [taskForm" src/TheBrain.jsx | grep -q "on_hold"</automated>
  </verify>
  <done>
  taskForm now includes on_hold and blocked_by
  </done>
</task>

<task type="auto">
  <name>Task 5: Add metadata controls to the task modal</name>
  <files>src/TheBrain.jsx</files>
  <action>
  1. Still in `src/TheBrain.jsx`, locate the end of the modal’s assignee section (after the closing `</div>` around line ~3440).
  2. Insert a new block for the metadata fields:
     ```jsx
     {/* ── METADATA ─────────────────────────────────────── */}
     <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
       <div style={{ flex: 1 }}>
         <label style={labelStyle}>On Hold</label>
         <input
           type="checkbox"
           checked={taskForm.on_hold}
           onChange={(e) =>
             setTaskForm((f) => ({ ...f, on_hold: e.target.checked }))
           }
         />
       </div>
       <div style={{ flex: 2 }}>
         <label style={labelStyle}>Blocked By</label>
         <input
           style={S.input}
           placeholder="What is blocking this task?"
           value={taskForm.blocked_by}
           onChange={(e) =>
             setTaskForm((f) => ({ ...f, blocked_by: e.target.value }))
           }
         />
       </div>
     </div>
     ```
     (Reuse the existing `labelStyle` variable defined earlier in the file for label styling — it exists around the modal.)
  3. Ensure proper spacing and style consistency.
  4. Save.
  </action>
  <verify>
  <automated>grep -n "Blocked By" src/TheBrain.jsx && grep -n "on_hold" src/TheBrain.jsx | head -3</automated>
  </verify>
  <done>
  Modal now exposes on_hold checkbox and blocked_by text input
  </done>
</task>

<task type="auto">
  <name>Task 6: Propagate new fields in TasksPanel edit handler</name>
  <files>src/components/panels/TasksPanel.jsx</files>
  <action>
  1. Open `src/components/panels/TasksPanel.jsx`.
  2. In `handleEdit` (lines ~77–89), extend the object passed to `setTaskForm` to include the new fields:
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
       on_hold: task.on_hold || false,
       blocked_by: task.blocked_by || '',
     });
     ```
  3. Save.
  </action>
  <verify>
  <automated>grep -A10 "handleEdit = (" src/components/panels/TasksPanel.jsx | grep -q "on_hold"</automated>
  </verify>
  <done>
  Edit handler now passes on_hold and blocked_by to the modal
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 7: Verify metadata persistence end‑to‑end</name>
  <action>
  1. Restart the dev server (if needed).
  2. Open the Tasks tab, click **+ New Task**.
  3. Fill required fields, enable the **On Hold** checkbox and enter a value in **Blocked By**.
  4. Submit the task. It should appear in the list.
  5. Edit the same task, change the on‑hold state and blocked reason, save.
  6. Refresh the page to ensure the values persist.
  7. Inspect the database if needed:
     ```sql
     SELECT on_hold, blocked_by FROM tasks WHERE title = '...';
     ```
  8. No console errors should appear.
  </action>
  <verification>
  <manual>
  - Created task retains on_hold/blocked_by after reload.
  - Edited task updates these fields.
  - MySQL shows correct values in tasks table.
  - No frontend or network errors.
  </manual>
  </verification>
  <done>
  New metadata fields fully functional
  </done>
</task>

</tasks>

<success_criteria>

1. ✅ Migration `0004_add_task_metadata.sql` applies without error and adds `on_hold` and `blocked_by`.
2. ✅ `tasks` API create (`POST`) accepts and stores `on_hold` and `blocked_by`.
3. ✅ `tasks` API update (`PUT`) updates `on_hold` and `blocked_by` via whitelist.
4. ✅ Backend keeps `rel_entities` metadata in sync (T2‑02 sync block updated).
5. ✅ Modal exposes checkbox and text input for these fields.
6. ✅ `TasksPanel.handleEdit` pre‑populates the new fields when editing.
7. ✅ Values persist in the `tasks` table and round‑trip correctly.

</success_criteria>

<key_links>

- from: schema.sql
  to: tasks table
  via: ALTER TABLE migration
- from: api/\_lib/handlers/tasks.js
  to: tasks table + rel_entities
  via: create and update handlers
- from: TheBrain.jsx
  to: taskForm
  via: on_hold, blocked_by properties
- from: TasksPanel.jsx
  to: setTaskForm
  via: propagate metadata on edit

</key_links>

</objective>

<output>
After completion, create `.planning/phases/T2-tasks-tab/T2-03-SUMMARY.md`
</output>
