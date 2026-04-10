# Phase 5: Workflow Builder UI - Context

**Gathered:** 2026-04-07
**Status:** Ready for planning (expanded scope)

<domain>
## Phase Boundary

Build a comprehensive visual drag-drop workflow builder UI that allows non-technical users to create, edit, and manage workflow templates with full DAG support, workflow inputs, step outputs, capability management, and version history.

This phase supersedes the previous Phase 5 context with expanded scope based on Phase 4 DAG execution completion and user requirements for a robust, forward-compatible system.

</domain>

<decisions>
## Implementation Decisions

### D-01: Execution Location

- **D-01a:** Step execution_location field: `brain` | `worker` | `human`
- `brain` = AI execution in Brain
- `worker` = Background worker execution (for video rendering, etc.)
- `human` = Manual task requiring human completion
- **Migration:** Deprecate `worker_required` boolean in favor of `execution_location`

### D-02: Step Outputs

- Each step can define expected outputs
- Output schema per step:
  ```json
  {
    "name": "output file name",
    "path": "{project}/outputs/{run_id}/...",
    "format": "json|markdown|pdf|mp4|...",
    "required": true|false
  }
  ```
- Outputs stored in step as `outputs: [{name, path, format, required}]`

### D-03: Workflow Inputs

- Workflows can define input parameters that users provide at start
- Input types supported:
  - `text` - Single line text input
  - `textarea` - Multi-line text
  - `select` - Single option from list
  - `multiselect` - Multiple options
  - `checkbox` - Boolean toggle
  - `date` - Date picker
- Inputs can be referenced in steps via `{inputs.field_name}`
- **Conditional flow:** Step execution can depend on input values (e.g., "if generate_video=true, run video step")

### D-04: Capabilities System

- Capabilities extracted from all agent `.md` files in `public/agents/`
- Current capability list (70+): code.write, content.write, web.search, design.ui, etc.
- **Step properties panel:** Dropdown populated from capability list
- **"Add new capability" modal:** Creates new capability entry that can be used immediately
- Capability validation: If step uses capability with no matching agent, show warning

### D-05: Edge/DAG Editor

- Visual edge editor for workflow steps
- Edge types:
  - `sequential` - Default, go to next step
  - `conditional` - Go to step X if condition is true
  - `parallel_branch` - Start multiple steps concurrently
  - `parallel_merge` - Wait for all parallel branches to complete
- Condition builder UI:
  - Source: step output field (JSONPath)
  - Operator: ==, !=, >, <, contains, exists
  - Value: static value or `{inputs.field_name}`
- Edge editor modal or inline editing

### D-06: Version History

- Track workflow template changes
- Store version history in `workflow_versions` table
- Each save creates new version with:
  - Version number
  - Timestamp
  - Change summary (auto-generated or user-provided)
- UI to view version history, compare versions, rollback
- Rollback: Replace current template with historical version

### D-07: UI Architecture (unchanged from previous)

- 3-panel layout: sidebar (templates) + canvas (steps) + properties (editing)
- Native HTML5 drag-drop for step reordering
- Parent component holds state, children receive via props

### D-08: Import/Export Format (expanded)

```json
{
  "version": "1.0",
  "name": "Workflow Name",
  "description": "...",
  "icon": "🔄",
  "inputs": [...],
  "steps": [...],
  "edges": [...],
  "outputs": [...]
}
```

</decisions>

<canonical_refs>

## Canonical References

### Core Files

- `src/components/WorkflowBuilder.jsx` — Main builder component (exists, needs expansion)
- `src/components/WorkflowCanvas.jsx` — Canvas with drag-drop (exists)
- `src/components/StepPropertiesPanel.jsx` — Step editor (exists)
- `src/workflows.js` — Workflow execution engine
- `src/agents.js` — Agent registry with capabilities

### Agent Files (capability source)

- `public/agents/system/*.md` — System agent definitions
- `public/agents/youtube/*.md` — YouTube pipeline agents
- `public/agents/b2b/*.md` — B2B agents
- `public/agents/pipelines/*.md` — Pipeline agents

### Database

- `workflow_templates` table — Template storage
- `workflow_edges` table — DAG edges (from Phase 4)
- `workflow_versions` table — Version history (new, needs migration)

### API

- `api/_lib/handlers/workflows.js` — CRUD endpoints
- `src/api.js` — Frontend API client

### Phase 4 Context

- `.planning/phases/04-dag-execution-engine/04-02-SUMMARY.md` — DAG execution details

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `WorkflowBuilder.jsx` - Already has 3-panel layout, needs expansion
- `WorkflowCanvas.jsx` - Has drag-drop, needs edge visualization
- `StepPropertiesPanel.jsx` - Has form fields, needs new fields added
- 70+ capabilities extracted from agent files

### Established Patterns

- Dark theme with color constants (C object)
- Inline styles as objects (S pattern)
- 8-12px fonts, monospace for technical elements

### Integration Points

- `workflows.js` uses `selectAgent(capability)` to find agents
- `workflow_templates` table already has `steps`, `edges`, `inputs` JSON columns
- Phase 4 added `workflow_edges` table with condition support

</code_context>

<specifics>
## Specific Ideas

### Example: YouTube Research Workflow

```
Workflow: YouTube Research
Inputs:
  - topic (text, required)
  - video_count (select: 5/10/20, default: 10)
  - include_analytics (checkbox, default: false)

Steps:
1. "Search YouTube" - capability: web.search, execution_location: brain
2. "Analyze videos" - capability: multimodal.analysis, execution_location: worker (if include_analytics)
3. "Save report" - outputs: [{name: "research.md", format: "markdown"}]
```

### Capability Addition Flow

1. User tries to select "multimodal.analysis" in dropdown
2. System shows: "No agents have this capability. Create new capability?"
3. User clicks "Create" → modal with:
   - Capability name
   - Description
   - Associated agent(s) to create
4. On save: capability added to list, available immediately

</specifics>

<deferred>
## Deferred Ideas

None — all requirements addressed in this expanded scope

</deferred>

---

_Phase: 05-workflow-builder-ui_
_Context gathered: 2026-04-07_
_Scope: Full-featured workflow builder with DAG, inputs, outputs, capabilities, version history_
