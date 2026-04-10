# Phase 6: AI Provider Stability - Research

**Researched:** 2026-04-08
**Domain:** AI Provider Reliability, Cost Tracking, Trust Gate Integration, DAG Branch Assignment
**Confidence:** HIGH

## Summary

This phase builds on existing infrastructure in `api/_lib/providers.js` (rate tables, model pricing) and `api/_lib/costGuard.js` (budget enforcement). Key findings: rate tables with per-model pricing already exist but need to be exposed to the UI for estimated cost display; provider dropdown for brain steps requires new `preferred_provider` field in step config; trust gate already has runtime support but needs edge-type integration; branch path assignment requires new UI selector.

**Primary recommendation:** Extend existing StepPropertiesPanel with provider dropdown, add trustgate as edge type in EdgeEditor, create branch path selector, and ensure cost estimation formula uses existing provider pricing.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Use per-provider rate table with defaults (not custom rates per-step)
- **D-02:** Dropdown in step properties panel appears when execution_location = "brain"
- **D-03:** Worker task response includes `provider_used` field
- **D-04:** Trustgate appears as both edge type and step type
- **D-05:** Support all trust gate scenarios: mid-branch, final approval, multi-stage
- **D-06:** Failed trustgate branch: log attempt, retry option, or nuke branch
- **D-07:** Add branch path selector in step properties panel when workflow uses DAG

### Out of Scope

- Visual DAG canvas (drawing edge lines between nodes) — deferred to future phase
- Branch step assignment UI enhancement beyond selector

## Standard Stack

### Core Components

| Component                  | Location                                 | Purpose                                                           |
| -------------------------- | ---------------------------------------- | ----------------------------------------------------------------- |
| `providers.js`             | `api/_lib/providers.js`                  | Provider registry with model pricing (input/output per 1M tokens) |
| `costGuard.js`             | `api/_lib/costGuard.js`                  | Budget checking, cost recording, provider stats                   |
| `StepPropertiesPanel.jsx`  | `src/components/StepPropertiesPanel.jsx` | Step configuration UI (extend for provider dropdown)              |
| `EdgeEditor.jsx`           | `src/components/EdgeEditor.jsx`          | Edge type configuration (extend for trustgate)                    |
| `genericWorkflowRunner.js` | `src/genericWorkflowRunner.js`           | Workflow execution with retry logic                               |

### Rate Table Structure (from providers.js)

The existing provider registry already contains per-model pricing:

```javascript
// Source: api/_lib/providers.js (lines 14-37)
pricing: { input: 3.0, output: 15.0 }, // $/M tokens (Claude 3.5 Sonnet)
models: [
  {
    id: 'claude-3-5-sonnet-20241022',
    name: 'Claude 3.5 Sonnet',
    pricing: { input: 3.0, output: 15.0 },
  },
  // ...
]
```

**Cost estimation formula** (per D-01):

```
estimated_cost = (input_tokens × input_rate / 1,000,000) + (output_tokens × output_rate / 1,000,000)
```

### Existing Provider Cascade (agent-execute.js)

Source: `api/agent-execute.js` lines 661-673

The existing provider cascade order:

1. kilocode (free auto-router)
2. kilocode corethink:free
3. mistral-small-latest
4. gemini-2.5-flash-lite
5. groq llama-3.3-70b
6. gemini-2.5-flash
7. openrouter/free
8. meta-llama/llama-3.3-70b-instruct:free

### Trust Gate Runtime

Source: `src/genericWorkflowRunner.js` lines 809-835

Trust gates are checked at step execution:

```javascript
if (step.type === 'gate' || step.gate_type) {
  executionState.status = 'awaiting_approval';
  if (onGate) {
    const gateResult = await onGate({...});
    // Handle approval/rejection
  }
}
```

### Branch Path Storage

Source: `src/genericWorkflowRunner.js` lines 767, 973

Parallel branches defined via edge type `parallel_branch` in workflow edges array. Branch path names would be stored in edge metadata.

## Architecture Patterns

### Recommended Project Structure

```
src/
├── components/
│   ├── StepPropertiesPanel.jsx    # Add provider dropdown
│   ├── EdgeEditor.jsx             # Add trustgate edge type
│   └── BranchPathSelect.jsx       # NEW: Branch selector component
api/
├── _lib/
│   ├── providers.js               # Existing: rate tables
│   ├── costGuard.js               # Existing: budget checking
│   └── handlers/workflows.js      # Add: cost estimation endpoint
└── worker-callback.js             # Add: provider_used tracking
```

### Pattern 1: Provider Dropdown for Brain Steps

**When to use:** Step has `execution_location = "brain"`
**UI Extension:** Add dropdown after execution location in StepPropertiesPanel

```jsx
// Extension to StepPropertiesPanel.jsx (around line 260)
{
  localStep.execution_location === 'brain' && (
    <div>
      <label style={S.label()}>Preferred Provider</label>
      <select
        style={S.select()}
        value={localStep.preferred_provider || 'default'}
        onChange={(e) => handleChange('preferred_provider', e.target.value)}
      >
        <option value="default">Default (System)</option>
        {availableProviders.map((p) => (
          <option key={p.key} value={p.key}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  );
}
```

### Pattern 2: Trust Gate Edge Type

**When to use:** Add to EDGE_TYPES array in EdgeEditor.jsx

```javascript
// Extension to EdgeEditor.jsx (around line 66)
{
  value: 'trustgate',
  label: 'Trust Gate',
  icon: '🛡',
  description: 'Require human approval to continue',
}
```

### Pattern 3: Branch Path Selector

**When to use:** Workflow has parallel branches (edges with type `parallel_branch`)

```jsx
// NEW component: BranchPathSelect.jsx
// Extract unique branch paths from edges where edge_type === 'parallel_branch'
// Allow step assignment via step.branch_path field
```

### Pattern 4: Cost Estimation Display

**When to use:** Before workflow execution (preview mode)

Formula: `(input_tokens × input_rate + output_tokens × output_rate) / 1,000,000`

UI displays estimated cost per step and total workflow.

## Don'T Hand-Roll

| Problem            | Don't Build        | Use Instead                                     | Why                                        |
| ------------------ | ------------------ | ----------------------------------------------- | ------------------------------------------ |
| Cost calculation   | Custom rate tables | Extend `providers.js` pricing                   | Already has accurate model-specific rates  |
| Budget enforcement | New budget system  | `costGuard.js` functions                        | Already implements checkBudget, recordCost |
| Retry backoff      | Custom retry       | `genericWorkflowRunner.js` executeStepWithRetry | Already implements exponential backoff     |
| Trust gate runtime | New gate system    | Existing step.trust_gate + onGate callback      | Already in workflow runner                 |

## Runtime State Inventory

> This is not a rename/refactor phase — runtime state inventory is not required.

## Common Pitfalls

### Pitfall 1: Token Count Estimation Mismatch

**What goes wrong:** Estimated cost differs significantly from actual due to inaccurate token estimation
**Why it happens:** System prompt + context tokens not accounted for in estimation
**How to avoid:** Use conservative estimates (multiply by 1.5x) or query provider for pre-flight token count, ensure system prompt is properly accounted for
**Warning signs:** Cost alerts triggering unexpectedly, user complaints about cost overages

### Pitfall 2: Provider Cascade Bypass

**What goes wrong:** Preferred provider selected but fallback doesn't work when it fails
**Why it happens:** Code path only checks preferred_provider, doesn't integrate with cascade logic
**How to avoid:** Ensure agent-execute.js respects step.preferred_provider but falls back to cascade on failure
**Warning signs:** Workflows fail instead of falling back to alternative providers

### Pitfall 3: Trust Gate Branch Failures Not Logged

**What goes wrong:** Trust gate rejection on branch doesn't trigger retry or cleanup
**Why it happens:** Trust gate handling in genericWorkflowRunner.js doesn't track branch-specific failures
**How to avoid:** Add branch_trust_events table or extend trust_events with branch_context
**Warning signs:** Branches stuck in awaiting_approval with no visibility

## Code Examples

### Cost Estimation (per D-01)

```javascript
// Source: Extends api/_lib/providers.js model pricing
function estimateCost(providerKey, modelId, inputTokens, outputTokens) {
  const provider = AI_PROVIDERS[providerKey];
  const model = provider?.models?.find((m) => m.id === modelId);
  const rates = model?.pricing || provider?.pricing;

  const inputCost = (inputTokens / 1000000) * rates.input;
  const outputCost = (outputTokens / 1000000) * rates.output;

  return { inputCost, outputCost, totalCost: inputCost + outputCost };
}
```

### Provider Dropdown (per D-02)

```jsx
// Source: Extend StepPropertiesPanel.jsx
const [providers, setProviders] = useState([]);

useEffect(() => {
  // Load from api/data?resource=user-ai-settings&providers=true
  ai.getSettings().then((s) => setProviders(s.providers || []));
}, []);
```

### Worker Provider Tracking (per D-03)

```javascript
// Source: Extend worker-callback.js line 118
`INSERT INTO execution_log (run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, status)
// Add: provider_used field from step config or actual provider used
```

## State of the Art

| Old Approach            | Current Approach                      | When Changed | Impact                       |
| ----------------------- | ------------------------------------- | ------------ | ---------------------------- |
| Fixed cost estimates    | Per-model rate tables in providers.js | 2026-04      | More accurate cost tracking  |
| Single provider         | Provider cascade in agent-execute.js  | 2026-04      | Reliability through fallback |
| No budget enforcement   | costGuard.js with alert/hard-cap      | Phase 5      | Spending control             |
| Trust gate as step only | Trust gate as edge + step type        | This phase   | More flexible branching      |

**Deprecated/outdated:**

- Hardcoded retry counts (3) — now configurable per step via `max_retries`
- Sequential-only workflow execution — replaced by DAG in Phase 4

## Assumptions Log

| #   | Claim                                                                     | Section           | Risk if Wrong                                                      |
| --- | ------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------ |
| A1  | Provider dropdown only shows for brain steps                              | UI Implementation | Medium — other execution locations may need provider selection too |
| A2  | Branch path selector only needed for workflows with parallel_branch edges | DAG Enhancement   | Low — can extend to sequential workflows later                     |

## Open Questions

1. **Provider dropdown data source**
   - What we know: Available via `api/data?resource=user-ai-settings&providers=true`
   - What's unclear: Should it include disabled/unavailable providers or only active ones?
   - Recommendation: Only show available (has API key configured) providers

2. **Token estimation for cost preview**
   - What we know: Input comes from workflow inputs + system prompt + prior outputs
   - What's unclear: How to accurately estimate token count before execution
   - Recommendation: Use rough estimate (input length / 4) as starting point, show as "estimated"

3. **Trust gate retry behavior**
   - What we know: D-06 says "retry X times or nuke" with JSON field
   - What's unclear: How to handle partial branch retry vs full workflow retry
   - Recommendation: Per-branch retry count, track in trust_events table

## Environment Availability

> Step 2.6: SKIPPED — No external dependencies identified. All required tools (Node.js, database) are part of existing project infrastructure.

## Validation Architecture

> Section included as workflow.nyquist_validation is not explicitly false in .planning/config.json

### Test Framework

| Property           | Value                              |
| ------------------ | ---------------------------------- | -------- | ------ |
| Framework          | Jest (existing)                    |
| Config file        | jest.config.js (if exists)         |
| Quick run command  | `npm test -- --testPathPattern="ai | provider | cost"` |
| Full suite command | `npm test`                         |

### Phase Requirements → Test Map

| Req ID | Behavior                                               | Test Type   | Automated Command                                                    | File Exists?                |
| ------ | ------------------------------------------------------ | ----------- | -------------------------------------------------------------------- | --------------------------- |
| AI-01  | Retry logic for API failures (3 attempts with backoff) | unit        | `npm test -- --testPathPattern="workflow" --testNamePattern="retry"` | ✅ genericWorkflowRunner.js |
| AI-02  | Pre-flight health checks before workflow execution     | unit        | `npm test -- --testPathPattern="provider"`                           | ✅ providers.js             |
| AI-03  | Estimated cost calculation for workflow steps          | unit        | `npm test -- --testPathPattern="cost"`                               | ✅ costGuard.js             |
| AI-05  | Cost guardrails visible before execution               | integration | `npm test -- --testPathPattern="workflow.*cost\|costGuard"`          | ✅                          |

### Sampling Rate

- **Per task commit:** `npm test -- --testPathPattern="ai|provider|cost" --maxWorkers=1`
- **Per wave merge:** Full suite
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] Test file for cost estimation formula accuracy
- [ ] Test file for provider dropdown UI behavior
- [ ] Test file for trust gate edge type handling
- [ ] Test file for branch path selector

## Security Domain

> Security enforcement is enabled (key absent = enabled by default)

### Applicable ASVS Categories

| ASVS Category         | Applies | Standard Control                                          |
| --------------------- | ------- | --------------------------------------------------------- |
| V2 Authentication     | no      | N/A                                                       |
| V3 Session Management | no      | N/A                                                       |
| V4 Access Control     | yes     | Provider selection limited to user's configured providers |
| V5 Input Validation   | yes     | Step config JSON validated before storage                 |
| V6 Cryptography       | no      | N/A                                                       |

### Known Threat Patterns

| Pattern                   | STRIDE                 | Standard Mitigation                           |
| ------------------------- | ---------------------- | --------------------------------------------- |
| Provider API key exposure | Information Disclosure | Keys stored in ENV, not in step config        |
| Cost estimation bypass    | Tampering              | Server-side cost calculation before execution |
| Trust gate bypass         | Tampering              | Approval status verified in workflow runner   |

## Sources

### Primary (HIGH confidence)

- `api/_lib/providers.js` - Provider registry with model pricing (lines 1-400)
- `api/_lib/costGuard.js` - Budget enforcement implementation
- `src/genericWorkflowRunner.js` - Retry logic (lines 448-560), trust gate handling (lines 809-835)
- `src/components/StepPropertiesPanel.jsx` - Existing step config UI
- `src/components/EdgeEditor.jsx` - Existing edge type editor

### Secondary (MEDIUM confidence)

- WebSearch: "AI provider health check preflight" - General best practices (not provider-specific)
- Existing cascade implementation in `api/agent-execute.js` (lines 661-1084)

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH - Found existing implementations in codebase
- Architecture: HIGH - Follows existing patterns from Phase 5
- Pitfalls: MEDIUM - Identified via code analysis and project context

**Research date:** 2026-04-08
**Valid until:** 2026-05-08 (30 days for stable features)
