<!-- generated-by: gsd-doc-writer -->

# U1-01 Summary — Dashboard Widgets

**Phase:** U1: UI Overhaul  
**Status:** ✅ COMPLETE

---

## What Was Built

### U1-01-01: WidgetContainer Component

- Collapsible widget wrapper with header (icon + title + optional count badge)
- Click header to toggle expanded/collapsed state
- Smooth transitions, localStorage persistence per widget title
- Accessible: keyboard support (role/button) for collapsible regions

**Files:** `src/components/WidgetContainer.jsx` (new)

### U1-01-02: NotificationWidget

- Fetches notifications via `notificationsApi.list(false, 20)`
- Collapsed: 🔔 icon + unread count badge
- Expanded: list with type icons (task_due, workflow_complete, approval_needed, staging_ready)
- "Mark all read" bulk action → `PUT /api/data?resource=notifications&action=mark-all-read`
- "View all" link to full notifications view (placeholder)
- Empty state handling

**Files:** `src/components/widgets/NotificationWidget.jsx` (new)

### U1-01-03: TodoSummaryWidget

- Fetches tasks via `tasksApi.list({ limit: 50 })` (all statuses)
- Client-side filter: `status !== 'complete'` for incomplete tasks
- Overdue detection (`due_date` < today) with warning banner
- Quick-complete checkbox per task → `tasksApi.complete(id)`
- Shows up to 7 tasks with "+N more" link to Tasks tab
- Project ID truncation for context

**Files:** `src/components/widgets/TodoSummaryWidget.jsx` (new)

### U1-01-04: QuickActionsWidget

- 5 action buttons per U1-01 plan:
  1. **New Task** — opens task creation modal
  2. **Quick Dump** — opens BrainDumpPanel modal (Smart Dump)
  3. **Run Workflow** — switches to Workflows tab
  4. **New Idea** — opens idea creation modal
  5. **New Project** — opens new project modal
- Grid layout (2 columns), hover effects, color-coded by action

**Files:** `src/components/widgets/QuickActionsWidget.jsx` (new)

### U1-01-05: Dashboard Integration

- `src/components/Dashboard.jsx` — main dashboard grid layout
- Replaced `BrainTabsPanel` 'command' tab content with `<Dashboard onQuickAction={...} />`
- Responsive grid (auto-fit, minmax 300px)
- Smart Dump placeholder section (link to future S2 phase)

**Files Modified:** `src/components/panels/BrainTabsPanel.jsx` (command tab replaced)

### Backend Support

- Added bulk mark-all-read endpoint in `api/_lib/handlers/notifications.js`:
  - `PUT /api/data?resource=notifications&action=mark-all-read`
  - Updates all notifications for current user to `read = 1`

**Files Modified:** `api/_lib/handlers/notifications.js`

---

## Bug Fixes (Critical — blocking UI)

During U1-01 deployment, 8 fatal bugs discovered and fixed:

| #   | Bug                                                                 | Fix                                                                 |
|-----|---------------------------------------------------------------------|---------------------------------------------------------------------|
| 1   | Duplicate `Dashboard` import in BrainTabsPanel                     | Removed duplicate line                                               |
| 2   | WidgetContainer constants import path (`../../` too deep)          | Changed to `../utils/constants.js`                                  |
| 3   | Widget files constants import path (`../` too shallow)             | Changed to `../../utils/constants.js`                               |
| 4   | Widget files api.js import path (`../` too shallow)                | Changed to `../../api.js`                                           |
| 5   | QuickActionsWidget missing `WidgetContainer` import                | Added `import WidgetContainer from '../WidgetContainer.jsx'`        |
| 6   | QuickTagRow missing `inputVal` state (ReferenceError)              | Added `const [inputVal, setInputVal] = useState('')`                |
| 7   | NotificationWidget API call signature mismatch (object vs args)    | Changed to `notificationsApi.list(false, 20)`                       |
| 8   | TodoSummaryWidget invalid status filter (`'active'` not in ENUM)   | Removed status filter, fetch all → filter client-side              |
| 9   | QuickTagRow S import removed inadvertently (breaks S.input)        | Restored `{ C, S }` import                                          |
| 10  | QuickActionsWidget unused S import                                 | Removed unused `S` from import                                      |

Additionally, aligned QuickActionsWidget actions to U1-01 plan (removed Capture File/Start Session/Parse Dump/Quick Note/Settings; added Quick Dump/Run Workflow/New Idea/New Project). Added BrainDumpPanel modal to TheBrain.jsx for 'quick-dump' action.

**Files Fixed:** BrainTabsPanel.jsx, WidgetContainer.jsx, QuickActionsWidget.jsx, NotificationWidget.jsx, TodoSummaryWidget.jsx, QuickTagRow.jsx, TheBrain.jsx

---

## Key Decisions

| Decision                                                                 | Rationale                                                              |
|-------------------------------------------------------------------------|------------------------------------------------------------------------|
| WidgetContainer uses localStorage for collapse state per title          | User preference persistence across sessions                           |
| NotificationWidget fetches limited set (20)                             | Avoids performance issues; pagination not needed for dashboard        |
| TodoSummaryWidget fetches all tasks (no status filter)                  | Tasks ENUM has no 'active' status; client-side filter is simpler      |
| Quick Actions follow U1-01 plan (5 actions) over previous ad-hoc set   | Plan alignment; removes non-existent tab destinations                 |
| BrainDumpPanel integrated as modal (not tab)                            | Lightweight access; full S2 phase will provide deeper integration     |
| Bulk mark-all-read implemented as custom action                        | Standard REST pattern; avoids N individual PUTs                       |

---

## Files Created / Modified

### New Files

- `src/components/WidgetContainer.jsx`
- `src/components/Dashboard.jsx`
- `src/components/widgets/NotificationWidget.jsx`
- `src/components/widgets/TodoSummaryWidget.jsx`
- `src/components/widgets/QuickActionsWidget.jsx`

### Modified Files

| File                                            | Changes                                                                 |
| ----------------------------------------------- | ----------------------------------------------------------------------- |
| `src/components/panels/BrainTabsPanel.jsx`      | Replaced command tab; added Dashboard import; updated handlers         |
| `src/TheBrain.jsx`                              | Added BrainDumpPanel import; added 'brain-dump' modal case            |
| `api/_lib/handlers/notifications.js`            | Added `action=mark-all-read` bulk handler                              |

---

## Verification

- **Build:** `npm run build` ✓ — no errors
- **Format:** Prettier ✓
- **Dev server:** Vite starts clean, no import or runtime errors
- **Manual QA:**
  - Dashboard loads under Command tab
  - NotificationWidget renders (empty state if no notifications)
  - TodoSummaryWidget renders incomplete tasks
  - QuickActions all open correct modals/tabs:
    - New Task → modal ✓
    - Quick Dump → BrainDumpPanel modal ✓
    - Run Workflow → Workflows tab ✓
    - New Idea → idea modal ✓
    - New Project → new project modal ✓
  - Task modal no longer throws `inputVal is not defined` ✓
  - Tag inputs (QuickTagRow) work across all modals ✓

---

## Metrics

- **New components:** 5
- **New API endpoints:** 1 (bulk mark-all-read)
- **Bug fixes:** 10
- **Commits:** 12 (Phase 10 → U1-01)
- **Files changed:** ~25

---

## Open Items / Known Issues

| Item                                                                 | Status   |
| -------------------------------------------------------------------- | -------- |
| Notifications may appear empty if no system events generated yet      | Expected |
| TodoSummaryWidget shows UI tasks only; REL tasks excluded (by design) | Note     |
| Settings tab referenced in early plan but not in U1-01 final spec    | Deferred |
| Widget accessibility improvements (ARIA roles) needed               | Future   |

---

## Next Phase

**U1-02: Widget Registry & State Management**
- Create `WidgetRegistry.jsx` — central registry of available widgets
- Add `useWidgetState.js` hook — per-widget collapsed/visible state with persistence
- Make Dashboard widgets draggable/reorderable (stretch goal)

**Dependencies:** U1-01 complete

---

**Last updated:** 2026-04-25
