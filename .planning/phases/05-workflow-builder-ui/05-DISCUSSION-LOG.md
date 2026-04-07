# Phase 5: Workflow Builder UI - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-07
**Phase:** 05-workflow-builder-ui
**Areas discussed:** Scope expansion, gaps analysis, capability system, execution location

---

## 2026-04-07: Scope Expansion Discussion

### Context

User requested re-discussion of Phase 5 because they didn't remember the original decisions. They wanted to ensure this phase builds a robust, forward-compatible workflow builder system - not just working with what exists, but laying foundations for full capability.

### Initial Question: Gaps vs Full Build

**Options Presented:**

1. Option A: Full featured now — Add edge editing, inputs, outputs, validation now
2. Option B: Lay foundations — Keep simple, add foundations for future phases
3. Show me the gaps — See what gaps exist first

**User's choice:** Show me the gaps

### Gap Analysis:

| Gap                          | Impact                                                          |
| ---------------------------- | --------------------------------------------------------------- |
| No edge editing              | Can't visualize/edit DAG edges (Phase 4 built engine but no UI) |
| No execution_location        | Only worker_required boolean, no brain/worker/human distinction |
| No outputs field             | Can't define expected output files per step                     |
| No workflow inputs           | Can't define workflow parameters (text/select/checkbox/date)    |
| No version history           | Can't track changes or rollback                                 |
| Capability = freeform string | No validation, no autocomplete from existing list               |

---

### User's Detailed Requirements

User clarified their vision:

> execution_location needs to account for "humanworker/worker/brain" in our current system do we account for that? is the "worker" able to define "dumb/smart/HUMAN" and then if human has to complete then perhaps the task has a "save output here" option in a modal on the UI somewhere? again we need flexible robust "workflow inputs" option, as a workflow might require 1 field, or several fields including text/multi option/tick/yes now and then sometimes a workflow next step is determined by this workflow input, can we allow for that is the system capable? and yes we need outputs field per step, output expected save it where which format etc, version history too. Capabilities need tightening up, they need to directly relate to the list of capabilities we have, if we need a new capability for a new workflow it should trigger a "capability definier/editor/creator" we haven't quite got to that distinction yet, for now the capabilities need to be pulled from our list of capabilities, and option to add new, and figure out how we add new.

#### Workflow/Steps/Capabilities Distinction (clarified):

- **Whole Workflow** = collection of steps (e.g., "YouTube Research")
- **Individual tasks** = each step with a capability (e.g., "Search YouTube", "Analyze videos")
- **Instructions** for each task entered in workflow builder via SOP field
- **Example:**
  - Step 1: "Search [user input keyword] and save all videos with over XXX views" → capability: web.search
  - Step 2: "View these videos and analyze the format" → capability: multimodal.analysis
  - Step 3: Needs capability not in list? → User needs to add "multimodal" to capability list

#### Capability Discovery:

- Scanned all agent files in `public/agents/`
- Found **70+ capabilities** across system, youtube, b2b, pipeline agents
- Examples: code.write, content.write, web.search, design.ui, research.market, etc.

---

## Final Question: Build Scope

**Options Presented:**

1. **Build it all now (Recommended)** — Add all features: edge editor, inputs, outputs, version history, capability picker, execution_location
2. Just edge editor for now — Focus only on edge editing to link Phase 4 DAG engine
3. Edges + inputs/outputs only — Edge editor + inputs + outputs, defer version/capabilities

**User's choice:** Build it all now (Recommended)

---

## Decisions Made (Updated 05-CONTEXT.md)

### D-01: Execution Location

- Step execution_location field: `brain` | `worker` | `human`
- brain = AI execution in Brain
- worker = Background worker execution (video rendering, etc.)
- human = Manual task requiring human completion
- Migration: Deprecate `worker_required` boolean in favor of `execution_location`

### D-02: Step Outputs

- Each step can define expected outputs
- Output schema: {name, path, format, required}
- Stored in step as `outputs: [{...}]`

### D-03: Workflow Inputs

- Workflows can define input parameters users provide at start
- Input types: text, textarea, select, multiselect, checkbox, date
- Conditional flow: Step execution can depend on input values
- Reference in steps via `{inputs.field_name}`

### D-04: Capabilities System

- Dropdown populated from 70+ capabilities extracted from agent files
- "Add new capability" modal creates new capability that can be used immediately
- Capability validation: Warning if no agents have the required capability

### D-05: Edge/DAG Editor

- Visual edge editor for workflow steps
- Edge types: sequential, conditional, parallel_branch, parallel_merge
- Condition builder UI with JSONPath support

### D-06: Version History

- Track workflow template changes
- Store in workflow_versions table
- View history, compare versions, rollback

### D-07: UI Architecture

- 3-panel layout (unchanged): sidebar + canvas + properties

### D-08: Import/Export Format

- Expanded JSON schema with version field

---

## Previous Decisions (Superseded)

The original Phase 5 discussion (2026-04-07 earlier) had these decisions which are now expanded:

| Date       | Decision               | New Status                     |
| ---------- | ---------------------- | ------------------------------ |
| 2026-04-07 | 3-panel layout         | KEEP                           |
| 2026-04-07 | Native HTML5 drag-drop | KEEP                           |
| 2026-04-07 | Steps only (no edges)  | SUPERSEDED - now include edges |
| 2026-04-07 | JSON import/export     | EXPANDED                       |

---

## Deferred Ideas

None — all requirements addressed in expanded scope

---

_Discussion date: 2026-04-07_
_Recorder: gsd-discuss-phase_
_Scope: Full-featured workflow builder with DAG, inputs, outputs, capabilities, version history_
