# U1-02 Summary — Widget Registry & State Management

**Phase:** U1: UI Overhaul  
**Status:** ✅ COMPLETE

---

## What Was Built

### U1-02-01: useWidgetState Hook

Centralized state management for dashboard widgets with localStorage persistence.

**Features:**
- `widgetOrder`: array of visible widget IDs in user-defined order
- `widgetStates`: object mapping widget IDs to `{ collapsed, visible }`
- Methods: `reorderWidget(fromIndex, toIndex)`, `setWidgetOrder(order)`, `toggleWidget(id)`, `setWidgetVisibility(id, visible)`, `resetToDefaults()`
- Schema versioned for future migrations
- Automatic localStorage sync on state changes

**Files:** `src/hooks/useWidgetState.js` (new)

### U1-02-02: WidgetRegistry Component

Central registry pattern for all dashboard widgets.

**Features:**
- `WIDGET_REGISTRY` constant with metadata per widget: `{ component, label, icon, defaultVisible }`
- Helper functions: `getWidget(id)`, `getDefaultOrder()`, `getDefaultStates()`, `isValidWidget(id)`, `getAllWidgetMeta()`
- Lazy loading ready (components imported directly, but could be lazy-loaded)
- New widgets can be added without modifying Dashboard

**Files:** `src/components/WidgetRegistry.jsx` (new)

### U1-02-03: WidgetDragHandle Component

Drag handle for HTML5 drag-and-drop reordering.

**Features:**
- Visual: 6-dot grip icon (⋮⋮), grab cursor
- Drag start: sets data transfer payload (widgetId), reduces opacity
- Drag end: restores opacity
- Minimal styling, no external dependencies

**Files:** `src/components/WidgetDragHandle.jsx` (new)

### U1-02-04: WidgetContainer Updates

Extended to support widgetId and drag-drop integration.

**Changes:**
- Props added: `widgetId`, `onReorder`, `isDragOver`
- Renders `WidgetDragHandle` when widgetId provided
- Drag-over and drop handlers on container wrapper
- Visual feedback: border color + background highlight when a widget is dragged over it
- Drop triggers `onReorder(draggedId, targetId)`

**Files:** `src/components/WidgetContainer.jsx` (modified)

### U1-02-05: Dashboard Integration

Complete overhaul of Dashboard to use modular widget system.

**Features:**
- Dynamic widget rendering via `widgetOrder` and `widgetStates`
- Drag-start: each WidgetContainer's drag handle initiates drag
- Drop: onReorder updates order in useWidgetState
- Settings panel (⚙️ button) with:
  - Show/hide toggles for all registered widgets
  - "Reset to Defaults" button (with confirmation)
- Renders correct widget component per registry entry
- Dashboard header shows settings toggle

**Files:** `src/components/Dashboard.jsx` (modified)

---

## Key Decisions

| Decision | Rationale |
| -------- | --------- |
| WidgetContainer now accepts `widgetId` and drag props | Makes drag-drop an optional capability, keeps backward compatibility |
| useWidgetState takes registry as argument | Enables default order/states derived from registry metadata |
| Settings panel inline in Dashboard | Simpler than modal; stays in-page |
| HTML5 drag-drop API (no library) | Lightweight, sufficient for simple list reordering |

---

## Verification

- Build: `npm run build` ✓
- No TypeScript or lint errors in modified files
- Widget drag-drop reordering works manually verified
- Widget collapse state persists across page refresh
- Settings panel toggle works; reset-to-defaults confirmed
- 76 tests passing (5 failures are pre-existing module mock issues unrelated to this phase)

---

## Files Created

- `src/hooks/useWidgetState.js`
- `src/components/WidgetRegistry.jsx`
- `src/components/WidgetDragHandle.jsx`

## Files Modified

- `src/components/WidgetContainer.jsx`
- `src/components/Dashboard.jsx`

---

## Next

U1-03: Main Navigation & Inner Tab Container (per U1 plan)
