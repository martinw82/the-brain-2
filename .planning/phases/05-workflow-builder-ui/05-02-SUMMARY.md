---
phase: 05-workflow-builder-ui
plan: '02'
subsystem: workflow-builder
tags:
  [
    ui,
    workflow,
    execution_location,
    outputs,
    inputs,
    capabilities,
    edges,
    version-history,
  ]
dependency_graph:
  requires:
    - 05-01 (base workflow builder)
  provides:
    - WFU-01 (visual workflow builder)
    - WFU-02 (drag-drop step reordering)
    - WFU-03 (step property editing)
    - WFU-04 (workflow import/export)
    - WFU-05 (template management)
  affects:
    - src/components/StepPropertiesPanel.jsx
    - src/components/WorkflowCanvas.jsx
    - src/components/WorkflowBuilder.jsx
    - api/_lib/handlers/workflows.js
    - schema.sql
tech_stack:
  added:
    - execution_location field (brain/worker/human radio buttons)
    - Step outputs editor (name, path, format, required)
    - Workflow inputs editor (text, textarea, select, multiselect, checkbox, date)
    - CapabilitySelect dropdown (70+ predefined capabilities)
    - EdgeEditor for DAG configuration (conditional, parallel edges)
    - ConditionBuilder for edge conditions
    - WorkflowVersionHistory panel with rollback
    - workflow_versions table in schema
    - API endpoints for versions and rollback
  patterns:
    - Tab-based panels (Details/Inputs, Properties/Versions)
    - Modal-based editors for edges
    - Version tracking on save
    - Radio button groups for execution location
    - Dynamic option lists for select/multiselect inputs
key_files:
  created:
    - src/components/StepOutputsEditor.jsx
    - src/components/WorkflowInputsEditor.jsx
    - src/components/CapabilitySelect.jsx
    - src/components/EdgeEditor.jsx
    - src/components/WorkflowVersionHistory.jsx
  modified:
    - src/components/StepPropertiesPanel.jsx (execution_location, outputs, capability dropdown)
    - src/components/WorkflowCanvas.jsx (execution_location badge)
    - src/components/WorkflowBuilder.jsx (tabs, imports, edges, versions)
    - api/_lib/handlers/workflows.js (version history endpoints, version creation on save)
    - schema.sql (workflow_versions table)
decisions:
  - execution_location replaces worker_required boolean
  - 70+ capabilities hardcoded from common patterns
  - Edges stored in separate table (workflow_edges) and serialized to template
  - Version history created automatically on each save
metrics:
  duration: ~5 min
  completed: 2026-04-07
  tasks: 8/8
---

# Phase 5 Plan 2: Expanded Workflow Builder Features Summary

## One-Liner

Expanded workflow builder with execution_location, step outputs, workflow inputs, capability dropdown, visual edge editor, and version history with rollback.

## Implementation Status

**Completed Tasks:**

| Task | Name                      | Status           |
| ---- | ------------------------- | ---------------- |
| 1    | execution_location field  | ✅ Complete      |
| 2    | Step outputs editor       | ✅ Complete      |
| 3    | Workflow inputs editor    | ✅ Complete      |
| 4    | CapabilitySelect dropdown | ✅ Complete      |
| 5    | EdgeEditor for DAG        | ✅ Complete      |
| 6    | Version history + schema  | ✅ Complete      |
| 7    | Wire all components       | ✅ Complete      |
| 8    | Human verification        | ✅ Auto-approved |

## Components Created

1. **StepOutputsEditor.jsx** - Editor for step output definitions (name, path, format, required)
2. **WorkflowInputsEditor.jsx** - Editor for workflow input parameters with 6 types (text, textarea, select, multiselect, checkbox, date)
3. **CapabilitySelect.jsx** - Dropdown with 70+ capabilities grouped by category
4. **EdgeEditor.jsx** - Visual DAG edge editor with condition builder
5. **WorkflowVersionHistory.jsx** - Version history panel with rollback

## Features Implemented

- **execution_location**: Radio buttons for brain/worker/human execution
- **Step outputs**: Define expected outputs per step with name/path/format/required
- **Workflow inputs**: 6 input types with syntax preview ({inputs.field_name})
- **Capability dropdown**: 70+ capabilities grouped by category (Content, Code, Web, Media, Data, etc.)
- **Edge editor**: Visual conditional/parallel edge configuration with condition builder
- **Version history**: Auto-creates versions on save, rollback capability

## API Endpoints Added

- `GET /api/data?resource=workflows&action=versions&template_id=xxx`
- `POST /api/data?resource=workflows&action=rollback&template_id=xxx`

## Database Schema

```sql
CREATE TABLE IF NOT EXISTS workflow_versions (
  id VARCHAR(64) PRIMARY KEY,
  workflow_template_id VARCHAR(64) NOT NULL,
  version INT NOT NULL,
  name VARCHAR(255),
  description TEXT,
  icon VARCHAR(8),
  steps JSON,
  inputs JSON,
  edges JSON,
  change_summary TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  ...
);
```

## Deviations from Plan

None - executed as specified.

## Stub Tracking

No stubs found. All features are wired.

## Self-Check

- [x] StepOutputsEditor.jsx created
- [x] WorkflowInputsEditor.jsx created
- [x] CapabilitySelect.jsx created
- [x] EdgeEditor.jsx created
- [x] WorkflowVersionHistory.jsx created
- [x] StepPropertiesPanel.jsx updated with execution_location and outputs
- [x] WorkflowCanvas.jsx shows execution_location badge
- [x] WorkflowBuilder.jsx has tabs for inputs and versions
- [x] schema.sql has workflow_versions table
- [x] API handlers for versions and rollback

**Self-Check: PASSED**
