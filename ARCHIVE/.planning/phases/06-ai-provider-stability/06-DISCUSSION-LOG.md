# Phase 6: AI Provider Stability - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-08
**Phase:** 06-ai-provider-stability
**Areas discussed:** Cost estimation, Provider selection, Worker tracking, Trust gate integration, DAG branching

---

## Cost Estimation

| Option                   | Description                                        | Selected |
| ------------------------ | -------------------------------------------------- | -------- |
| Rate table with defaults | Use per-provider rate table with defaults          | ✓        |
| Step count estimate      | Simplified estimate based on step count            |          |
| Custom rates             | Exact formula: (tokens × rate), I'll provide rates |          |

**User's choice:** Rate table with defaults
**Notes:** User wants a per-provider rate table (input/output per 1M tokens), stored in config, with defaults for common models. Cost = (input_tokens × input_rate) + (output_tokens × output_rate). Display in UI before execution.

---

## Provider Selection (Brain Steps)

| Option           | Description                                            | Selected |
| ---------------- | ------------------------------------------------------ | -------- |
| Dropdown in UI   | Drop-down in step properties panel to override default | ✓        |
| Default only     | Only use default, no per-step override                 |          |
| JSON config only | Specify provider in workflow JSON directly             |          |

**User's choice:** Dropdown in UI - when user selects "brain" in step properties, a new dropdown appears with "default provider" and dropdown selection for others, only including active providers from the site or user settings
**Notes:** This is for Brain steps only - shows default + active providers, selected in step config as `preferred_provider`

---

## Worker Provider Tracking

| Option            | Description                                                          | Selected |
| ----------------- | -------------------------------------------------------------------- | -------- |
| Track in response | Worker task response includes provider_used, stored in execution log | ✓        |
| UI display only   | Show in workflow execution UI only                                   |          |
| Skip tracking     | Don't track worker provider                                          |          |

**User's choice:** Track in response
**Notes:** Worker task response should include `provider_used` field, stored in execution log for analytics and REL tagging

---

## Trust Gate Integration (Question 1)

| Option             | Description                                         | Selected |
| ------------------ | --------------------------------------------------- | -------- |
| Edge + Step (both) | Trustgate appears in both edge editor and step type | ✓        |
| Edge only          | Trustgate only as edge type                         |          |
| Step only          | Trustgate only as step type                         |          |

**User's choice:** Edge + Step (both)
**Notes:** User specified trustgate needs to be flexible - for example 10 branches, 3 steps each branch, at 2nd step is trustgate for each branch, approve then continue 3rd step and merge, fail then either retry or nuke that branch. This means trustgate should be both an edge type AND a step type.

---

## Trust Gate Integration (Question 2)

| Option          | Description                                                     | Selected |
| --------------- | --------------------------------------------------------------- | -------- |
| All of them     | All scenarios: mid-branch approval, final approval, multi-stage | ✓        |
| Two-stage only  | Only mid-branch + final approval                                |          |
| Mid-branch only | Just mid-branch for now                                         |          |

**User's choice:** All of them
**Notes:** Support all trust gate scenarios:

- Mid-branch approval (branch step 2 of 3 → trustgate → continue step 3 → merge)
- Final approval (after all branch steps complete → trustgate → merge)
- Multi-stage (multiple trustgates across branch lifecycle)

---

## DAG Branch Enhancement

| Option             | Description                                             | Selected |
| ------------------ | ------------------------------------------------------- | -------- |
| Branch selector UI | Add branch path selector in step properties when in DAG | ✓        |
| Edge-based only    | Create steps then connect via edge, assign branch there |          |
| Canvas drag-drop   | Drag steps onto specific branch in canvas               |          |

**User's choice:** Branch selector UI
**Notes:** Add branch path selector in step properties panel when workflow uses DAG. Shows "Main flow" + all defined branch paths. Steps can be assigned to specific branch paths for clarity.

---

## the agent's Discretion

- Exact rate values for providers - use standard defaults
- Trustgate retry/nuke logic details - implementation choice
- Cost display format in UI - standard currency format

---

## Deferred Ideas

- Visual DAG canvas (drawing edge lines between nodes) - noted in ROADMAP.md Phase 5 limitations, defer to future sprint
- Branch step assignment UI enhancement beyond selector - noted for future phase
