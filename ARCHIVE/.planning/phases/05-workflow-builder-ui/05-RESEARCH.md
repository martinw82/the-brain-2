# Phase 5 Research: Workflow Builder UI

## Background

Phase 5 implements a visual workflow builder that allows non-technical users to create and modify workflow templates. This builds on the DAG execution engine completed in Phase 4.

## What Exists

### Frontend

- WorkflowRunner.jsx: Execution UI with step display, status, progress
- WorkflowsPage.jsx: List view of workflow instances
- WorkflowList.jsx, WorkflowStatusBadge.jsx: Supporting components

### Backend

- api/\_lib/handlers/workflows.js: CRUD for workflow templates
- workflow_templates table: Stores template data
- GET/POST/PUT/DELETE endpoints already work

### Phase 4 Additions

- workflow_edges table: DAG edges with conditions
- genericWorkflowRunner.js: DAG execution logic

## Research Findings

### R-01: Template CRUD Already Works

Verified through code review:

- GET /api/data?resource=workflows returns templates with steps
- POST creates new template
- PUT updates existing
- DELETE removes

No backend changes needed for basic step editing.

### R-02: Existing UI Patterns

WorkflowRunner.jsx provides good reference:

- Dark theme with specific color constants
- Inline styles with S object pattern
- Modal for "Start Workflow" flow
- Card-based layout

### R-03: Drag-Drop Approaches

Evaluated:

1. **Native HTML5**: No deps, requires more code for visuals
2. **react-dnd**: Popular, but adds dependency
3. **dnd-kit**: Modern, accessible, but adds dependency

Selected: Native HTML5 - sufficient for vertical list reordering, no new deps.

### R-04: Import/Export Patterns

src/communityWorkflows.js has JSON structure reference:

```javascript
{
  id: 'community-workflow-id',
  name: 'Workflow Name',
  description: '...',
  icon: '🔄',
  steps: [...],
  // etc.
}
```

Will follow similar structure for import/export.

## Implementation Notes

### Step Schema (from workflow_templates)

```javascript
{
  id: 'step-1',
  label: 'Step Name',
  description: 'What this step does',
  agent: 'brain|worker|human',
  capability: 'optional requirement',
  auto_assign: false,
  worker_required: false,
  trust_gate: false,
  sop: 'Instructions...'
}
```

### Canvas Implementation

- Vertical list of StepNode components
- Drag handle on each node
- Drop indicator between items
- Reorder steps array on drop

### Property Panel

- Form fields for all step properties
- Save updates to parent state
- Delete step with confirmation
- Empty state when nothing selected

## Verification Checklist

- [x] API endpoints exist for CRUD
- [x] Template schema understood
- [x] UI patterns identified in existing code
- [x] Drag-drop approach selected
- [x] Import/export format defined

## Next Steps

1. Create WorkflowBuilder container
2. Implement WorkflowCanvas with drag-drop
3. Build StepPropertiesPanel
4. Add import/export functionality
5. Wire into app navigation
