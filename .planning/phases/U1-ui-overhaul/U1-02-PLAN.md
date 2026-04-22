---
phase: U1-ui-overhaul
plan: 02
type: execute
wave: 1
depends_on:
  - U1-01
files_created:
  - src/components/WidgetRegistry.jsx
  - src/hooks/useWidgetState.js
  - src/components/WidgetDragHandle.jsx
files_modified:
  - src/components/Dashboard.jsx
  - src/components/widgets/NotificationWidget.jsx
  - src/components/widgets/TodoSummaryWidget.jsx
  - src/components/widgets/QuickActionsWidget.jsx
autonomous: true
requirements:
  - UI-03
  - UI-04
---

<objective>
Create modular widget system with drag-and-drop reordering and persistent layout.
</objective>

<context>
@U1-01-PLAN.md (WidgetContainer and base widgets)
@src/components/Dashboard.jsx (from U1-01)

## Key Context

- U1-01 created base widgets with WidgetContainer
- Now add: drag-and-drop reordering, widget registry for extensibility
- User vision: "components that can be rearranged" - modular/widget-based
- System should support adding new widgets without modifying Dashboard

## Widget Registry Design

```javascript
// Widget registration pattern
const WIDGET_REGISTRY = {
  notifications: {
    component: NotificationWidget,
    label: 'Notifications',
    icon: '🔔',
    defaultVisible: true,
    minUserRole: 'user',
  },
  todoSummary: {
    component: TodoSummaryWidget,
    label: 'Tasks',
    icon: '✅',
    defaultVisible: true,
  },
  // Future: add widgets here without modifying Dashboard
};
```

## Widget State Persistence

Store in localStorage:

```json
{
  "widgetOrder": ["quickActions", "notifications", "todoSummary"],
  "widgetStates": {
    "notifications": { "collapsed": false },
    "todoSummary": { "collapsed": true }
  }
}
```

</context>

<context>
@src/utils/constants.js (C, S style tokens)
</context>

<threat_model>

## Trust Boundaries

| Boundary            | Description                                 |
| ------------------- | ------------------------------------------- |
| client→localStorage | Widget state stored in browser localStorage |

## STRIDE Threat Register

| Threat ID | Category          | Component        | Disposition | Mitigation Plan                                            |
| --------- | ----------------- | ---------------- | ----------- | ---------------------------------------------------------- |
| T-U1-04   | Tampering         | WidgetDragHandle | accept      | localStorage can be modified by user - not a security risk |
| T-U1-05   | Denial of Service | WidgetRegistry   | mitigate    | Limit max widgets to 10, validate widget IDs before render |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Create useWidgetState hook</name>
  <files>src/hooks/useWidgetState.js</files>
  <action>
Create useWidgetState.js hook:

1. State management for widget layout:
   - widgetOrder: array of widget IDs
   - widgetStates: object of { [widgetId]: { collapsed: boolean } }

2. Methods:
   - reorderWidget(fromIndex, toIndex): move widget in order
   - toggleWidget(widgetId): toggle collapsed state
   - setWidgetOrder(order): set new order from array
   - resetToDefaults(): restore default widget layout

3. Persistence:
   - Load from localStorage on mount
   - Save to localStorage on every change
   - Handle migration if widget schema changes

4. Export: useWidgetState hook
   </action>
   <verify>
   <automated>grep -l "useWidgetState" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   Hook loads/saves widget state to localStorage with reorder support
   </done>
   </task>

<task type="auto">
  <name>Task 2: Create WidgetRegistry component</name>
  <files>src/components/WidgetRegistry.jsx</files>
  <action>
Create WidgetRegistry.jsx:

1. Central widget registration:
   - Export WIDGET_REGISTRY constant with all available widgets
   - Each entry: { component, label, icon, defaultVisible }
   - Components lazy-loaded for performance

2. Helper functions:
   - getVisibleWidgets(order, states): filter to enabled widgets
   - getDefaultOrder(): return default widget order
   - isValidWidget(id): check if widget exists in registry

3. Export registry for use by Dashboard

4. Include type checking for widget config validation
   </action>
   <verify>
   <automated>grep -l "WidgetRegistry" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   WidgetRegistry exports all widgets with metadata
   </done>
   </task>

<task type="auto">
  <name>Task 3: Create WidgetDragHandle component</name>
  <files>src/components/WidgetDragHandle.jsx</files>
  <action>
Create WidgetDragHandle.jsx:

1. Drag handle for widget reordering:
   - Visual: 6-dot grip icon (⋮⋮)
   - Cursor: grab/grabbing
   - Hover state: slight highlight

2. Interactions:
   - onMouseDown: start drag
   - onDragStart: set drag data
   - onDragOver: show drop indicator
   - onDrop: complete reorder

3. Use HTML5 drag-drop API (no external library)
4. Visual feedback during drag: opacity, border highlight
   </action>
   <verify>
   <automated>grep -l "WidgetDragHandle" src/components/WidgetContainer.jsx</automated>
   </verify>
   <done>
   DragHandle provides visual reorder capability
   </done>
   </task>

<task type="auto">
  <name>Task 4: Integrate drag-drop into Dashboard</name>
  <files>src/components/Dashboard.jsx</files>
  <read_first>
    - src/components/Dashboard.jsx (from U1-01)
  </read_first>
  <action>
Modify Dashboard.jsx:

1. Import useWidgetState hook and WidgetRegistry
2. Replace static widget rendering with dynamic loop:

   ```javascript
   const { widgetOrder, widgetStates, reorderWidget, toggleWidget } =
     useWidgetState();
   const visibleWidgets = getVisibleWidgets(widgetOrder, widgetStates);
   ```

3. Add drag-drop to WidgetContainer:
   - Pass drag handle to each widget
   - onDrop: call reorderWidget with from/to indices

4. Add "Reset Layout" button in dashboard header

5. Wire up toggleWidget to WidgetContainer header click
   </action>
   <verify>
   <automated>npm test -- --grep "Dashboard" --passWithNoTests 2>/dev/null || echo "No tests yet"</automated>
   </verify>
   <done>
   Dashboard widgets can be reordered via drag-drop
   </done>
   </task>

<task type="auto">
  <name>Task 5: Add widget enable/disable toggle</name>
  <files>src/components/Dashboard.jsx</files>
  <action>
Add widget customization to Dashboard:

1. Add "⚙️" settings button in dashboard header
2. On click, show widget visibility panel:
   - List all registered widgets with toggle switches
   - Reorder via drag-drop
   - "Reset to Defaults" button

3. Use same useWidgetState hook for enabled/disabled state

4. Persist enabled widgets in localStorage alongside order
   </action>
   <verify>
   <automated>grep -l "widgetSettings" src/components/Dashboard.jsx</automated>
   </verify>
   <done>
   Users can show/hide widgets via settings panel
   </done>
   </task>

</tasks>

<success_criteria>

1. ✅ Widgets can be reordered via drag-drop
2. ✅ Widget order persists across page refresh
3. ✅ Widget collapse states persist
4. ✅ Settings panel allows enabling/disabling widgets
5. ✅ Reset to defaults restores original layout
6. ✅ New widgets can be added via WidgetRegistry without modifying Dashboard

</success_criteria>

<key_links>

- from: Dashboard.jsx
  to: useWidgetState.js
  via: widget state management
- from: Dashboard.jsx
  to: WidgetRegistry.jsx
  via: widget config lookup
- from: WidgetContainer.jsx
  to: WidgetDragHandle.jsx
  via: drag handle for reordering
- from: useWidgetState.js
  to: localStorage
  via: state persistence

</key_links>

</object>

<output>
After completion, create `.planning/phases/U1-ui-overhaul/U1-02-SUMMARY.md`
</output>
