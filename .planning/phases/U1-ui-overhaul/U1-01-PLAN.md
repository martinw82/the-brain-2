---
phase: U1-ui-overhaul
plan: 01
type: execute
wave: 1
depends_on: []
files_created:
  - src/components/Dashboard.jsx
  - src/components/WidgetContainer.jsx
  - src/components/widgets/NotificationWidget.jsx
  - src/components/widgets/TodoSummaryWidget.jsx
  - src/components/widgets/QuickActionsWidget.jsx
files_modified:
  - src/TheBrain.jsx
  - src/components/panels/BrainTabsPanel.jsx
  - src/utils/constants.js
autonomous: false
requirements:
  - UI-01
  - UI-02
---

<objective>
Redesign main dashboard with layered complexity - simple default view with expandable detail sections.
</objective>

<context>
@.planning/ROADMAP.md (Phase U1: UI Overhaul)
@src/TheBrain.jsx (existing main component, lines 880-940 for tab definitions)
@src/components/panels/BrainTabsPanel.jsx (existing tab content patterns)
@src/utils/constants.js (existing C, S style tokens)

## Key Context

- Current "command" tab (BrainTabsPanel) shows area cards + task list in dense layout
- User vision: Simple surface with power underneath - start minimal, expand on click
- Main dashboard should show: notifications, todolist summaries, quick actions
- Need layered complexity: minimal default, detail on interaction

## Current Tab Structure

From TheBrain.jsx lines 889-916:

```javascript
const BRAIN_TABS_ALL = [
  { id: 'command', label: '⚡ Command' },
  { id: 'projects', label: '🗂 Projects' },
  { id: 'staging', label: '🌀 Staging' },
  { id: 'skills', label: '🤖 Skills' },
  { id: 'workflows', label: '⚙️ Workflows' },
  // ... more tabs
];
```

## Widget System Design

Each widget should support:

- `collapsed` / `expanded` state
- Minimal render in collapsed (icon + count)
- Full render in expanded (detailed view)
- Drag handle for reordering (future proofing)
  </context>

<context>
@src/components/UI/SmallComponents.jsx (existing UI primitives)
</context>

<threat_model>

## Trust Boundaries

| Boundary   | Description                                         |
| ---------- | --------------------------------------------------- |
| client→API | Widgets fetch notifications, tasks via existing API |

## STRIDE Threat Register

| Threat ID | Category               | Component          | Disposition | Mitigation Plan                                           |
| --------- | ---------------------- | ------------------ | ----------- | --------------------------------------------------------- |
| T-U1-01   | Denial of Service      | NotificationWidget | mitigate    | Limit notification fetch to 50 items, pagination for more |
| T-U1-02   | Information Disclosure | TodoSummaryWidget  | mitigate    | Filter by user_id, never expose others' tasks             |
| T-U1-03   | XSS                    | WidgetContainer    | mitigate    | Sanitize any user-generated content in widget titles      |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Create WidgetContainer component</name>
  <files>src/components/WidgetContainer.jsx</files>
  <read_first>
    - src/components/UI/SmallComponents.jsx (lines 1-50 for style patterns)
  </read_first>
  <action>
Create WidgetContainer.jsx - reusable wrapper for dashboard widgets:

1. Props:
   - `title`: string (widget title)
   - `icon`: string (emoji icon)
   - `collapsed`: boolean (initial state)
   - `children`: React node (expanded content)

2. Behavior:
   - Click header to toggle collapsed/expanded
   - Smooth transition animation
   - Minimal indicator in collapsed state (icon + badge)
   - Store collapse preference in localStorage

3. Styling: Use existing S.card() pattern with slight modifications for widget look
   </action>
   <verify>
   <automated>grep -l "WidgetContainer" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   WidgetContainer exists with toggle behavior and smooth transitions
   </done>
   </task>

<task type="auto">
  <name>Task 2: Create NotificationWidget</name>
  <files>src/components/widgets/NotificationWidget.jsx</files>
  <read_first>
    - src/api.js (existing API patterns for notifications)
  </read_first>
  <action>
Create NotificationWidget.jsx:

1. Fetch notifications on mount (limited to 20 most recent)
2. Display in collapsed state: 🔔 icon + unread count badge
3. Display in expanded state:
   - List of notification items with timestamp
   - Click to mark as read
   - "Mark all read" button
   - "View all" link to full notifications view

4. Notification types: task_due, workflow_complete, approval_needed, staging_ready

5. Styling: Match existing app dark theme with C colors
   </action>
   <verify>
   <automated>grep -l "NotificationWidget" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   NotificationWidget shows unread count collapsed, list expanded
   </done>
   </task>

<task type="auto">
  <name>Task 3: Create TodoSummaryWidget</name>
  <files>src/components/widgets/TodoSummaryWidget.jsx</files>
  <read_first>
    - src/hooks/useTaskOps.js (existing task loading patterns)
  </read_first>
  <action>
Create TodoSummaryWidget.jsx:

1. Fetch user's active tasks (filter by user_id or project)
2. Display in collapsed state: ✅ icon + task count + overdue count
3. Display in expanded state:
   - Grouped by: Overdue, Today, This Week, Later
   - Each task shows: title, project name, due date
   - Click task → opens task modal (existing behavior)
   - Quick complete checkbox

4. Summary stats: Total active, completed today, overdue

5. Use existing task loading from useTaskOps hook
   </action>
   <verify>
   <automated>grep -l "TodoSummaryWidget" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   TodoSummaryWidget shows task counts collapsed, grouped list expanded
   </done>
   </task>

<task type="auto">
  <name>Task 4: Create QuickActionsWidget</name>
  <files>src/components/widgets/QuickActionsWidget.jsx</files>
  <action>
Create QuickActionsWidget.jsx:

1. Quick action buttons for common tasks:
   - "➕ New Task" - opens task modal
   - "📝 Quick Dump" - opens BrainDumpPanel
   - "🚀 Run Workflow" - opens workflow selector
   - "💡 New Idea" - opens idea modal
   - "🆕 New Project" - opens project creation

2. Collapsed state: Grid of icon buttons (4-6)
3. Expanded state: Same buttons with labels and brief descriptions

4. Actions trigger existing modals via context/setState
   </action>
   <verify>
   <automated>grep -l "QuickActionsWidget" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   QuickActionsWidget displays common actions in compact grid
   </done>
   </task>

<task type="auto">
  <name>Task 5: Create main Dashboard component</name>
  <files>src/components/Dashboard.jsx</files>
  <read_first>
    - src/components/panels/BrainTabsPanel.jsx (lines 108-170 for area card patterns)
  </read_first>
  <action>
Create Dashboard.jsx:

1. Container for all dashboard widgets
2. Layout: Responsive grid - 2 columns on desktop, 1 on mobile
3. Load widgets with WidgetContainer wrapper
4. Order: QuickActions (always visible), Notifications, TodoSummary, [future widgets]
5. Persist widget collapse states to localStorage

6. Wire into app:
   - Add "dashboard" to BRAIN_TABS_ALL in TheBrain.jsx
   - Render Dashboard component when mainTab === 'dashboard'
   - Pass necessary context (setModal, tasks, etc.) via props
     </action>
     <verify>
     <automated>grep -l "Dashboard" src/TheBrain.jsx</automated>
     </verify>
     <done>
     Dashboard renders all widgets in responsive grid layout
     </done>
     </task>

<task type="checkpoint:human-verify">
  <name>Task 6: Verify dashboard functionality</name>
  <action>
Manual verification:

1. Navigate to new Dashboard tab
2. Verify all 3 widgets render in collapsed state
3. Click each widget header to expand - verify smooth transition
4. Test notifications: check unread count displays
5. Test todos: check grouped list shows tasks
6. Test quick actions: click each button - verify modal opens
7. Refresh page - verify collapse states persist
8. Test mobile view - verify single column layout
   </action>
   <verification>
   <manual>
   Visit Dashboard tab in browser: 1. Check all widgets render 2. Click to expand/collapse 3. Test quick action buttons 4. Verify mobile responsiveness
   </manual>
   </verification>
   <done>
   Dashboard fully functional with all widgets working
   </done>
   </task>

</tasks>

<success_criteria>

1. ✅ Dashboard tab appears in navigation
2. ✅ Three widgets render in collapsed state by default
3. ✅ Click widget header expands/collapses with animation
4. ✅ NotificationWidget shows unread count, expands to list
5. ✅ TodoSummaryWidget shows task counts, expands to grouped list
6. ✅ QuickActionsWidget shows action buttons that trigger modals
7. ✅ Widget states persist across page refresh
8. ✅ Mobile view shows single column layout

</success_criteria>

<key_links>

- from: Dashboard.jsx
  to: WidgetContainer.jsx
  via: widget wrapper
- from: Dashboard.jsx
  to: TheBrain.jsx
  via: mainTab === 'dashboard' render
- from: NotificationWidget.jsx
  to: api.js
  via: notification fetch
- from: TodoSummaryWidget.jsx
  to: useTaskOps hook
  via: task loading

</key_links>

</object>

<output>
After completion, create `.planning/phases/U1-ui-overhaul/U1-01-SUMMARY.md`
</output>
