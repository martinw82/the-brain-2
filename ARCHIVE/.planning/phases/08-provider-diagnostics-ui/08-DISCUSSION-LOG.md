# Phase 8: Provider Diagnostics UI - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-08
**Phase:** 8-Provider Diagnostics UI
**Areas discussed:** Dashboard layout, Usage metrics, Quick actions

---

## Dashboard Layout

| Option               | Description                                                          | Selected |
| -------------------- | -------------------------------------------------------------------- | -------- |
| New diagnostics page | New dedicated diagnostics page with tabs for overview, test, history | ✓        |
| Expand existing page | Expand existing ProviderTest.jsx with additional sections            |          |

**User's choice:** New diagnostics page (recommended)

**Notes:** Tabs for overview (provider status + health), test (live API validation), history (usage stats)

---

## Usage Metrics

| Option           | Description                                                       | Selected |
| ---------------- | ----------------------------------------------------------------- | -------- |
| Basic            | Track total calls, success/failure count, total cost per provider |          |
| Detailed metrics | Add response times, latency percentiles, error rate trends        |          |
| Full analytics   | Full analytics with charts, trends over time, detailed breakdowns | ✓        |

**User's choice:** Full analytics

**Notes:** Charts showing trends over time, detailed breakdowns by model

---

## Quick Actions

| Option          | Description                                                                  | Selected |
| --------------- | ---------------------------------------------------------------------------- | -------- |
| Test            | Test button triggers live API call, shows result immediately                 | ✓        |
| Disable         | Toggle to enable/disable provider, affects cascade but doesn't delete config | ✓        |
| Reorder cascade | Drag-drop or up/down arrows to reorder provider cascade priority             | ✓        |

**User's choice:** all 3 - test, disable, reorder

**Notes:** Test, disable, and reorder all implemented

---

## Deferred Ideas

None — discussion stayed within phase scope.
