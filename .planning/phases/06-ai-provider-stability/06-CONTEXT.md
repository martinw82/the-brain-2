# Phase 6: AI Provider Stability - Context

**Gathered:** 2026-04-08
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase delivers reliable AI execution with retry logic, health checks, cost visibility, and granular provider tracking. It covers:

- Provider selection (Brain steps: default or specific model)
- Cost estimation formula and actual cost tracking
- Worker provider reporting for accountability
- DAG branch enhancement: step assignment to specific branches
- Trust gate integration with branching (edge + step type, multiple scenarios)

</domain>

<decisions>
## Implementation Decisions

### Cost Estimation

- **D-01:** Use per-provider rate table with defaults (not custom rates per-step)
- Rate table stored in config, includes: provider name, input rate ($/1M tokens), output rate ($/1M tokens)
- Default rates for common models (GPT-4, Claude, etc.)
- Estimated cost = (input_tokens × input_rate) + (output_tokens × output_rate)
- Display estimated cost in workflow builder UI before execution

### Provider Selection (Brain Steps)

- **D-02:** Dropdown in step properties panel appears when execution_location = "brain"
- Dropdown shows: "Default Provider" (system default) + all active providers from site/user settings
- Selected provider stored in step config as `preferred_provider`
- existing "provider-cascading" system must not be intefered with or changed, any changes are to be built on top of the existing system.

### Worker Provider Tracking

- **D-03:** Worker task response includes `provider_used` field
- Stored in execution log for analytics and REL tagging
- UI displays which provider was used after worker completes with graceful fallback if no provider reported

### Trust Gate Integration

- **D-04:** Trustgate appears as both:
  - Edge type in Edge Editor (for branch flow control)
  - Step type (for human approval at specific step)
- **D-05:** Support all trust gate scenarios:
  - Mid-branch approval (branch step 2 of 3 → trustgate → continue step 3 → merge)
  - Final approval (after all branch steps complete → trustgate → merge)
  - Multi-stage (multiple trustgates across branch lifecycle)
- **D-06:** Failed trustgate branch: log attempt, retry option, or nuke branch, this should be an otion within the UI if the step is a trustgate, then select "retry X times or nuke", this can be a field for a json no need for drop down menu or whatever.

### DAG Branch Enhancement

- **D-07:** Add branch path selector in step properties panel when workflow uses DAG
- Branch selector shows: "Main flow" + all defined branch paths
- Steps can be assigned to specific branch paths for clarity
- Branch paths defined in Edge Editor when creating parallel_branch edge

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 5 Context (recently completed)

- `.planning/phases/05-workflow-builder-ui/05-CONTEXT.md` — Workflow builder UI decisions
- `.planning/phases/05-workflow-builder-ui/05-02-PLAN.md` — Edge editor implementation

### Project Files

- `.planning/PROJECT.md` — Project vision and requirements
- `.planning/REQUIREMENTS.md` — Acceptance criteria (AI-01, AI-02, AI-03, AI-05)
- `.planning/ROADMAP.md` — Phase 6 goals and success criteria

### UI Components (to extend)

- `src/components/StepPropertiesPanel.jsx` — Add provider dropdown
- `src/components/EdgeEditor.jsx` — Add trustgate edge type

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- StepPropertiesPanel.jsx - Already has execution_location selector, extend for provider dropdown
- EdgeEditor.jsx - Already has edge type selector, extend for trustgate types
- TrustApprovalPanel.jsx - Existing trust gate UI component to reuse

### Established Patterns

- Step config stored in workflow template JSON
- execution_location already uses radio buttons (brain/worker/human)
- Provider config stored in site settings or user preferences

### Integration Points

- Step properties panel (right side of workflow builder)
- Edge editor (modal from canvas)
- Workflow execution runtime (genericWorkflowRunner.js)
- Worker task response format

</code_context>

<specifics>
## Specific Ideas

- Provider dropdown should only show active providers from settings
- Cost estimation shows before workflow runs (preview mode)
- Worker responses store provider_used in workflow_step_executions table
- Trustgate retry logging needed for audit trail

</specifics>

<deferred>
## Deferred Ideas

### Future Sprint

- Visual DAG canvas (drawing edge lines between nodes) — noted in ROADMAP.md Phase 5 limitations
- Branch step assignment UI enhancement beyond selector — future phase

</deferred>

---

_Phase: 06-ai-provider-stability_
_Context gathered: 2026-04-08_
