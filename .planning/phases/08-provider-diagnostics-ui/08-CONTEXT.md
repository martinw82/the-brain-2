# Phase 8: Provider Diagnostics UI - Context

**Gathered:** 2026-04-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can monitor AI provider health and diagnose issues — expanded from existing Provider Test page with dashboard, full analytics, and quick actions.

</domain>

<decisions>
## Implementation Decisions

### Dashboard Layout

- **D-01:** New dedicated diagnostics page with tabs for overview, test, history
- **D-02:** Tabs: Overview (provider status + health), Test (live API validation), History (usage stats)
- **D-03:** Leverages existing ProviderTest.jsx as foundation, extends with analytics

### Usage Metrics (Full Analytics)

- **D-04:** Track total calls per provider
- **D-05:** Track success/failure count and error rate trends
- **D-06:** Track total cost (GBP) per provider
- **D-07:** Track response times and latency percentiles
- **D-08:** Charts showing trends over time
- **D-09:** Detailed breakdowns by model within each provider
- **D-10:** Data stored in new `provider_usage_stats` table or extended existing tracking

### Quick Actions

- **D-11:** Test button — triggers live API validation, shows result immediately
- **D-12:** Disable toggle — enables/disables provider, affects cascade but preserves config
- **D-13:** Reorder cascade — drag-drop or up/down arrows to change provider priority order

### Integration Points

- **D-14:** Extends existing ProviderTest.jsx component
- **D-15:** Uses AI_PROVIDERS from api/\_lib/providers.js
- **D-16:** Provider cascade order stored in user settings or config
- **D-17:** Historical stats stored in database for querying

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing Code

- `src/components/ProviderTest.jsx` — Existing provider test page (foundation to extend)
- `src/api.js` — providerTest API function
- `api/provider-test.js` — Provider test endpoint
- `api/_lib/providers.js` — AI_PROVIDERS configuration
- `api/_lib/costGuard.js` — Provider cost tracking

### Phase Dependencies

- `.planning/ROADMAP.md` — Phase 8 goals and success criteria
- `.planning/REQUIREMENTS.md` — AI-04 requirement

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- ProviderTest.jsx has ModelCard component, StatusBadge, status colors
- providerTest API function for live testing
- AI_PROVIDERS config with models, pricing, status

### Established Patterns

- Provider test page already shows status badges per model
- Provider cascade from Phase 6

### Integration Points

- New page added to existing page routing
- Stats stored alongside existing provider config

</code_context>

<specifics>
## Specific Ideas

- Tab structure: Overview | Test | History
- Provider cards show: status, last test result, usage stats summary
- Test tab: same as existing ProviderTest but integrated
- History tab: charts + detailed metrics table
- Disable shows visual indicator (grayed out, excluded from cascade)
- Reorder via drag handle or arrows on provider cards

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

_Phase: 08-provider-diagnostics-ui_
_Context gathered: 2026-04-08_
