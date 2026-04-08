# Debug Session: workflow-builder-ui-bugs

**Created:** 2026-04-08
**Status:** partially_fixed
**Trigger:** Phase 5 completion - multiple UI bugs in workflow builder

---

## Root Cause Analysis & Fixes Applied

### Issue 1: No Visual Canvas

**Status:** NOT FIXED - requires significant development

**Finding:** The `WorkflowCanvas` component implements a linear vertical list with drag-drop reordering. It does NOT support:

- X/Y coordinate positioning
- Visual DAG branching
- Edge rendering between steps

**Root Cause:** The canvas was designed as a linear step list, not a visual DAG editor.

**Recommendation:** A future phase should implement a proper visual canvas (e.g., using React Flow) for DAG visualization.

---

### Issue 2: No "Add New Step" Button

**Status:** ALREADY EXISTS

**Finding:** The "+ Add Step" button exists in WorkflowCanvas (lines 346-359). It works correctly when:

1. A workflow is selected
2. User clicks the button to add a new step

**Root Cause (if issue reported):** May be confused with visual appearance or the button not being visible when scrolling.

**Verification:** Confirmed - this button exists and functions properly.

---

### Issue 3: Step Properties Panel Overflow

**Status:** FIXED ✅

**Root Cause:** Right panel container was missing overflow handling. The 300px wide panel had no scroll capability when content exceeded container height.

**Fix Applied in** `WorkflowBuilder.jsx`:

- Added `overflow: 'hidden'` to container
- Added scrollable inner div with `overflow: 'auto'`
- Made tab navigation `flexShrink: 0` to stay visible

---

### Issue 4: Workflow Steps Area Overflow

**Status:** FIXED ✅

**Root Cause:** The center panel could overflow but didn't have proper scroll boundaries.

**Fix Applied in** `WorkflowBuilder.jsx`:

- Added wrapper div with `overflow: 'hidden'`
- Added inner scrollable div with `overflow: 'auto'` and `minHeight: 0`
- Made EdgeEditor `flexShrink: 0` to stay visible at bottom

---

### Issue 5: No Workflow List/Dropdown

**Status:** FIXED ✅

**Finding:** A workflow list existed at the bottom when no template was selected, but there was no quick-access dropdown in the header.

**Root Cause:** Missing workflow selector in the header area.

**Fix Applied in** `WorkflowBuilder.jsx`:

- Added dropdown selector in the header next to "Workflow Builder" title
- Shows all available workflows with their icons
- Clicking a workflow selects it immediately

---

### Issue 6: DAG Branching

**Status:** PARTIALLY IMPLEMENTED

**Finding:** The `EdgeEditor` component DOES support DAG branching with these edge types:

- **Sequential** (→) - Go to next step
- **Conditional** (?) - Branch based on condition with operator/value
- **Parallel Branch** (⫷) - Start multiple steps
- **Parallel Merge** (⫸) - Wait for branches to complete

**Current Limitations:**

1. Edges are stored in the data model but NOT rendered visually
2. The visual canvas shows linear step list, not branching
3. EdgeEditor is a separate list section, not integrated visually

**Recommendation:** For full DAG visualization, a canvas library like React Flow would be needed. The current implementation supports DAG in the data model but not visually.

---

## Files Changed

1. **src/components/WorkflowBuilder.jsx**
   - Added workflow dropdown in header
   - Fixed overflow on center panel (WorkflowCanvas + EdgeEditor)
   - Fixed overflow on right panel (StepPropertiesPanel)

---

## Summary

| Issue                        | Status    | Notes                                     |
| ---------------------------- | --------- | ----------------------------------------- |
| 1. Visual Canvas             | Not Fixed | Needs significant new development         |
| 2. Add Step Button           | Works     | Button already exists and functions       |
| 3. Properties Panel Overflow | Fixed ✅  | Added scroll to right panel               |
| 4. Steps Area Overflow       | Fixed ✅  | Added scroll to center panel              |
| 5. Workflow Dropdown         | Fixed ✅  | Added dropdown in header                  |
| 6. DAG Branching             | Partial   | Data model supports it, visual needs work |

---

## Next Steps for Visual Canvas (Future Work)

To fully implement visual DAG canvas:

1. Add a library like `reactflow` or `xyflow`
2. Modify step data model to include x/y coordinates
3. Create visual node components for steps
4. Render edges as connecting lines
5. Enable drag-to-position functionality
6. Add parallel branch visualization

This is a significant feature addition beyond bug fixing.
