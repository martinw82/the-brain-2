# Phase 7: Entity Context Injection - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-08
**Phase:** 7-Entity Context Injection
**Areas discussed:** Query strategy, Context format, Provenance tracking, "What worked before" logic

---

## Query Strategy

| Option           | Description                                                                                    | Selected |
| ---------------- | ---------------------------------------------------------------------------------------------- | -------- |
| Manual           | User configures queries per step in workflow editor — more control but requires setup per step |          |
| Automatic        | System analyzes step capability/topic and auto-generates REL queries at runtime                |          |
| Hybrid templates | User defines query templates with placeholders, system fills params at runtime                 | ✓        |

**User's choice:** Hybrid templates with tooltip/guidance so user understands what needs to go there, like have a default JSON template with some standard REL entries (create new tables if required) and a "free-form" REL tag with user generated options

**Notes:** User wants UI guidance — default JSON template provided, with tooltip explaining structure

---

## Context Format

| Option           | Description                                                               | Selected |
| ---------------- | ------------------------------------------------------------------------- | -------- |
| JSON             | Structured JSON with entity type, metadata, relationships — most flexible |          |
| Natural language | Natural language summary — easier for AI to parse but may lose nuance     |          |
| Both             | JSON + natural language summary — best of both                            | ✓        |

**User's choice:** Both

**Notes:** Structured JSON for flexibility + NL summary for readability

---

## Provenance Tracking

| Option          | Description                                                         | Selected |
| --------------- | ------------------------------------------------------------------- | -------- |
| Entity IDs only | Store entity IDs that contributed to each AI step — minimal storage |          |
| Full trail      | Store full entity data + query path taken — complete audit trail    | ✓        |
| Configurable    | User configures per-step how much provenance to capture             |          |

**User's choice:** Full trail

**Notes:** Complete audit trail for "why this recommendation" queries

---

## "What Worked Before" Logic

| Option        | Description                                                                                 | Selected |
| ------------- | ------------------------------------------------------------------------------------------- | -------- |
| By capability | Query past workflows with same capability, check their success, surface successful patterns | ✓        |
| By topic      | Match on workflow purpose/topic similarity                                                  |          |
| Hybrid        | Combine capability match + topic similarity for best results                                |          |
| Manual only   | Don't automatically include — let user ask explicitly                                       |          |

**User's choice:** By capability (recommended)

**Notes:** Match on capability to surface patterns from similar workflow types

---

## Deferred Ideas

None — discussion stayed within phase scope.
