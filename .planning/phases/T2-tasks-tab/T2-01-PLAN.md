---
phase: T2-tasks-tab
plan: 01
type: execute
wave: 1
depends_on:
  - 10-tag-unification
files_created:
  - src/components/panels/TasksPanel.jsx
files_modified:
  - src/TheBrain.jsx
  - src/components/panels/BrainTabsPanel.jsx
  - src/api.js
autonomous: false
requirements:
  - TASK-UI-01
---

<objective>
Add a dedicated top-level Tasks tab that displays all user tasks (both UI tasks and REL tasks) with basic list view, filters, and task creation modal integration.
</objective>

<context>
@src/TheBrain.jsx (tab definitions and modal state)
@src/components/panels/BrainTabsPanel.jsx (existing tab rendering patterns)
@src/hooks/useTaskOps.js (task loading, create, complete, delete)
@src/api.js (tasksApi methods)
@src/hooks/useSessionOps.js (addIdea pattern for inspiration)

## Key Context

- Current: Tasks are shown as "My Tasks" summary (up to 5) in Command tab only
- We need: Full Tasks tab showing all tasks (pending, in_progress, complete) with filtering and full CRUD
- Task data comes from two sources merged in useTaskOps:
  1. `tasksApi.myTasks()` → UI tasks table (tasks)
  2. REL fetch `/api/data?resource=rel&type=Task` → REL tasks
- Both are already merged in `fetchAllTasks()` inside useTaskOps
- Task modal already exists (showTaskModal, taskForm state in TheBrain.jsx)
- We will reuse existing modal and useTaskOps hook; just render full list in new tab

## Data Model

UI Task shape (from tasks table):

```javascript
{
  id, title, description, priority, due_date, status,  // status: 'pending'|'in_progress'|'complete'
  project_id, assignee_type: 'human'|'agent', assignee_id,
  created_at, updated_at
}
```

REL Task shape (mapped in useTaskOps):

```javascript
{
  id, l1_summary, domain (project_id), status,  // status: 'pending'|'in_progress'|'complete'
  metadata: { priority, due_date, assignee_type, assignee_id },
  uri: 'task:{id}'
}
```

Unified shape used by UI (already mapped in useTaskOps):

```javascript
{
  id, title (l1_summary for REL), description? (not in REL yet — add later),
  priority, due_date, status,
  project_id (domain for REL), assignee_type, assignee_id,
  source: 'ui' | 'rel'  // not currently tracked; we may add
}
```

## Tasks Tab Structure

Add to BRAIN_TABS_ALL in TheBrain.jsx:

```javascript
{ id: 'tasks', label: '✅ Tasks' },
```

Insert near 'staging' or appropriate section.

## TasksPanel Component

Create `src/components/panels/TasksPanel.jsx`:

**Props (passed via ctx from BrainTabsPanel → TasksPanel):**

- `tasks` array (all tasks)
- `loading` boolean
- `loadTasks` function (from useTaskOps)
- `createTask`, `completeTask`, `deleteTask` functions
- `projects` array (for project name lookup)
- `showToast` function
- `setShowTaskModal`, `setTaskForm`, `setTaskAgents` (modal state control)

**State:**

- `filterStatus`: 'all' | 'pending' | 'in_progress' | 'complete'
- `filterProject`: '' (all) or project_id
- `filterAssignee`: 'all' | 'human' | 'agent' | 'brain' (brain not yet implemented but show option)
- `searchQuery`: string
- `sortBy`: 'due_date' | 'priority' | 'created' | 'alpha'

**Derived:**

- `filteredTasks` computed via useMemo from tasks + filters + sort

**UI Layout:**

Top bar:

- "New Task" button (calls `setShowTaskModal(true)`)
- Search input (icon, placeholder "Search tasks...")
- Filter dropdowns (status, project, assignee)
- Sort dropdown

Main content area:

- If loading: show spinner
- If empty: friendly "No tasks" state with button to create
- Otherwise: table or card list

Task Row (table style):
Columns: [ ] complete-checkbox | Title (bold) | Project | Priority | Due | Assignee | Status | Actions

- Complete checkbox: `completeTask(id)` on toggle, refresh list
- Title: click → opens edit modal (populate taskForm)
- Actions menu (⋮): Edit, Delete (with confirmation)
- Due date color: red if overdue (due_date < today and not complete)
- Priority badge: color-coded (critical=red, high=orange, medium=blue, low=gray)
- Assignee: 👤 Human or 🤖 Agent (or 🧠 Brain later)
- Status pill: pending/in_progress/complete with color

Pagination / Infinite scroll: not needed initially; simple list

**Integration with existing modal**

TheBrain.jsx already has:

- `showTaskModal`, `taskForm`, `setTaskForm`, `taskAgents`
- `createTask` from useTaskOps

TasksPanel should trigger modal open via `setShowTaskModal(true)` and optionally pre-fill project_id if from project context (not needed now).

When modal closes, tasks will refresh via `loadTasks()` called in `createTask`/`completeTask`/`deleteTask` already.

**Filtering Logic**

```javascript
const filtered = tasks
  .filter((t) => {
    if (filterStatus !== 'all' && t.status !== filterStatus) return false;
    if (filterProject && t.project_id !== filterProject) return false;
    if (filterAssignee !== 'all' && t.assignee_type !== filterAssignee)
      return false;
    if (
      searchQuery &&
      !t.title.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    return true;
  })
  .sort((a, b) => {
    // sortBy logic
  });
```

## TasksPanel File Structure

Create `src/components/panels/TasksPanel.jsx`:

```javascript
export default function TasksPanel({ ctx }) {
  const {
    tasks, setTasks, loadTasks, createTask, completeTask, deleteTask,
    projects, showToast, setShowTaskModal, setTaskForm, setTaskAgents,
    setTasksLoading, tasksLoading
  } = ctx;

  const [filterStatus, setFilterStatus] = useState('all');
  // ... other filters

  // computed
  const filteredTasks = useMemo(() => { ... }, [tasks, filters]);

  return (
    <div>
      {/* Filters bar */}
      {/* Task list */}
    </div>
  );
}
```

## Wire into BrainTabsPanel

In `BrainTabsPanel.jsx`:

1. Add case for tasks mainTab (existing BRAIN_TABS includes 'tasks' from TheBrain)
2. Render `<TasksPanel ctx={ctx} />` when `mainTab === 'tasks'`

TheBrain.jsx passes all needed values into ctx already (tasks, setTasks, loadTasks, etc.). Need to verify all are present.

Check TheBrain.jsx lines around 4000 where ctx is constructed:

- Should include: tasks, setTasks, loadTasks, createTask, completeTask, deleteTask, projects, showToast, setShowTaskModal, setTaskForm, setTaskAgents
  If any missing, add them.

</context>

<threat_model>

## Trust Boundaries

| Boundary   | Description                      |
| ---------- | -------------------------------- |
| client→API | Task CRUD via existing tasksApi  |
| filtering  | No data leaked; client-side only |

## STRIDE Threat Register

| Threat ID | Category        | Component  | Disposition | Mitigation Plan                                    |
| --------- | --------------- | ---------- | ----------- | -------------------------------------------------- |
| T-T2-01   | Information Dec | TasksPanel | accept      | Frontend filtering only; backend still returns all |
| T-T2-02   | Tampering       | Task edit  | accept      | User can modify client state — server validates    |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Add 'tasks' tab to BRAIN_TABS_ALL in TheBrain.jsx</name>
  <files>src/TheBrain.jsx</files>
<action>
1. Open TheBrain.jsx
2. Find BRAIN_TABS_ALL constant (around line 892)
3. Insert new tab entry: `{ id: 'tasks', label: '✅ Tasks' }`
   - Position: after 'staging' or as appropriate (e.g., before 'skills' or after 'ideas')
   - Suggested: after 'staging' to group work items
4. Save file
5. Verify no syntax error: `node -c src/TheBrain.jsx`
</action>
<verify>
<automated>grep -A2 "id: 'tasks'" src/TheBrain.jsx</automated>
</verify>
<done>
Tasks tab appears in navigation
</done>
</task>

<task type="auto">
  <name>Task 2: Create TasksPanel.jsx skeleton</name>
  <files>src/components/panels/TasksPanel.jsx</files>
<action>
Create new component file:

1. Import React (useState, useMemo, useEffect)
2. Import S, C from constants
3. Export default function TasksPanel({ ctx })
4. Destructure required props from ctx:
   ```javascript
   const {
     tasks,
     setTasks,
     tasksLoading,
     setTasksLoading,
     loadTasks,
     createTask,
     completeTask,
     deleteTask,
     projects,
     showToast,
     setShowTaskModal,
     setTaskForm,
     setTaskAgents,
   } = ctx;
   ```
5. Add state: filterStatus, filterProject, filterAssignee, searchQuery, sortBy
6. Add useEffect to loadTasks on mount (if not already loaded) — optional, caller may preload
7. Add placeholder UI: `<div style={{p:20}}>Tasks tab loading...</div>`
8. Export
   </action>
   <verify>
   <automated>test -f src/components/panels/TasksPanel.jsx && grep -q "export default" src/components/panels/TasksPanel.jsx</automated>
   </verify>
   <done>
   TasksPanel skeleton file created
   </done>
   </task>

<task type="auto">
  <name>Task 3: Implement filter and sort logic</name>
  <files>src/components/panels/TasksPanel.jsx</files>
<action>
1. Add useMemo for filteredTasks:
   - Apply filterStatus, filterProject (project_id), filterAssignee (assignee_type), searchQuery (title includes)
   - Sort by selected sortBy field
2. Build filter UI row:
   - Search input (styled S.input, width 200)
   - Status select: all/pending/in_progress/complete
   - Project select: options from projects + "All"
   - Assignee select: All/Human/Agent (Brain placeholder)
   - Sort select: Due Date/Priority/Created/Alpha
3. Style filter row: flex gap, margin bottom 10
4. Wire state setters to controls
</action>
<verify>
<automated>grep -q "useMemo" src/components/panels/TasksPanel.jsx && grep -q "filterStatus" src/components/panels/TasksPanel.jsx</automated>
</verify>
<done>
Filters and sorting implemented
</done>
</task>

<task type="auto">
  <name>Task 4: Render task list rows</name>
  <files>src/components/panels/TasksPanel.jsx</files>
<action>
1. Condition: if tasksLoading show spinner; if !tasksLoading && filteredTasks.length === 0 show empty state
2. Map filteredTasks to rows:
   ```javascript
   filteredTasks.map(task => (
     <div key={task.id} style={S.card(false, {marginBottom:6, display:'flex', alignItems:'center', gap:8, padding:'8px 12px'})}>
       <input type="checkbox" checked={task.status==='complete'} onChange={() => completeTask(task.id)} />
       <div style={{flex:1}}>
         <div style={{fontSize:11, fontWeight: task.status==='complete'? 'normal':'bold', textDecoration: task.status==='complete'? 'line-through':'none'}}>
           {task.title}
         </div>
         <div style={{fontSize:8,color:C.dim}}>
           {projects.find(p=>p.id===task.project_id)?.emoji+' '+'project name' || 'No project'} • Priority: {task.priority} • Due: {task.due_date || '-'}
         </div>
       </div>
       <span style={{fontSize:9, padding:'2px 8px', borderRadius:10, background: priorityColor(task.priority), color:'white'}}>
         {task.priority}
       </span>
       <span style={{fontSize:9, padding:'2px 8px', borderRadius:10, background:statusColor(task.status), color:'white'}}>
         {task.status}
       </span>
       <button onClick={() => { setTaskForm({title:task.title, description:task.description||'', priority:task.priority, due_date:task.due_date||'', project_id:task.project_id||'', assignee_type:task.assignee_type||'human', assignee_id:task.assignee_id||'user'}); setShowTaskModal(true); }}>Edit</button>
       <button onClick={() => { if (confirm('Delete?')) deleteTask(task.id); }}>Delete</button>
     </div>
   ))
   ```
3. Colors: priority: critical→red, high→orange, medium→blue, low→gray; status: complete→green, in_progress→yellow, pending→gray
4. Overdue highlight: if due_date < today and status !== 'complete', add red left border or background tint
5. Wrap list in a scrollable container with max-height
</action>
<verify>
<automated>grep -q "filteredTasks.map" src/components/panels/TasksPanel.jsx</automated>
</verify>
<done>
Task rows rendered with complete, edit, delete actions
</done>
</task>

<task type="auto">
  <name>Task 5: Integrate TasksPanel into BrainTabsPanel</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
<action>
1. Import TasksPanel at top: `import TasksPanel from './TasksPanel.jsx';`
2. In render section, add case:
   ```javascript
   {mainTab === 'tasks' && <TasksPanel ctx={ctx} />}
   ```
3. Ensure ctx passed from BrainTabsPanel's parent (TheBrain) includes all needed props
   - BrainTabsPanel already receives ctx from TheBrain
   - Verify ctx includes: tasks, setTasks, loadTasks, createTask, completeTask, deleteTask, projects, showToast, setShowTaskModal, setTaskForm, setTaskAgents
   - If any missing, edit TheBrain.jsx where ctx object is built (around line 4000) to include them
4. Test routing: click Tasks tab → renders TasksPanel
</action>
<verify>
<automated>grep -n "TasksPanel" src/components/panels/BrainTabsPanel.jsx</automated>
</verify>
<done>
TasksPanel rendered when tasks tab active
</done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 6: Validate Tasks tab functionality</name>
<action>
Manual verification:

1. Start dev servers
2. Login, navigate to Tasks tab
3. Verify task list loads (existing tasks if any; else empty)
4. Test filters:
   - Change status dropdown → list updates
   - Change project dropdown → filters by project
   - Change assignee → Human/Agent filter
   - Type in search → filters by title
   - Change sort → order changes
5. Click "New Task" → opens task modal
6. Fill form, submit → task appears in list with correct data
7. Click checkbox on task → marks complete, UI updates
8. Click Edit → modal opens with task data pre-filled, update → saves
9. Click Delete → confirmation, then removed
10. Verify that completed tasks show with strikethrough
11. Verify overdue tasks highlighted
12. Check browser console — no errors
    </action>
    <verification>
    <manual>
13. Open Tasks tab 2. Test each filter 3. Create task 4. Complete task 5. Edit task 6. Delete task 7. Check for errors
    </manual>
    </verification>
    <done>
    Tasks tab fully functional with CRUD and filters
    </done>
    </task>

</tasks>

<success_criteria>

1. ✅ Tasks tab appears in main navigation
2. ✅ Tasks tab displays all tasks (UI + REL) in a sortable/filterable list
3. ✅ Filters: status, project, assignee, search text all work
4. ✅ Task creation via modal works and adds to list
5. ✅ Task completion (checkbox) and deletion work
6. ✅ Task edit (via Edit button) pre-fills modal and updates
7. ✅ Overdue tasks visually indicated
8. ✅ Zero console errors during normal use

</success_criteria>

<key_links>

- from: TasksPanel.jsx
  to: useTaskOps hook
  via: task CRUD operations
- from: TheBrain.jsx
  to: TasksPanel via BrainTabsPanel
  via: mainTab === 'tasks' render
- from: TasksPanel.jsx
  to: task modal (existing in TheBrain)
  via: setShowTaskModal(true)
- from: TasksPanel.jsx
  to: projects list
  via: project name lookup

</key_links>

</objective>

<output>
After completion, create `.planning/phases/T2-tasks-tab/T2-01-SUMMARY.md`
</output>
