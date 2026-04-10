# Project: The Brain 2.0

**Last updated:** 2026-04-08 after Phase 6 completion

## What This Is

A React productivity/brainstorming app (The Brain) with Vercel serverless backend + MySQL (TiDB), featuring:

- REL entity graph system for linking project assets
- AI agents with Brain-Worker architecture
- Generic workflow engine for task automation
- Trust ladder system for human-in-the-loop gates

This is a **brownfield project** — code already exists and has been actively developed through multiple sprints.

## Context

### Existing Sprints (from ROADMAP.md)

| Sprint | Name                                        | Status      |
| ------ | ------------------------------------------- | ----------- |
| 0      | Documentation Lock                          | ✅ ARCHIVED |
| 1      | Stabilisation + Generic Workflow Engine     | ✅ ARCHIVED |
| 1.5    | Worker Integration & E2E Validation         | ✅ ARCHIVED |
| 1.6    | Foundation Hardening                        | 🔨 ACTIVE   |
| 2      | Pipeline Expansion + REL Graph Improvements | ⏳ WAITING  |
| 3      | State Management + Smart Dump               | ⏳ WAITING  |
| 4      | Dogfooding + Validation                     | ⏳ WAITING  |

### Current Sprint Focus (1.6)

- Ticket 1.6-01: AI Provider Forensics ✅ COMPLETE
- Ticket 1.6-02: SQL Schema Audit ✅ COMPLETE
- Ticket 1.6-03: REL Foundation Audit ⚠️ IN PROGRESS (Phase 2 - REL System Unification)
- Ticket 1.6-04: Execution Strategy Documentation Lock 🔴 NOT STARTED

### Key Pain Points (from CURRENT_PAIN_LOG.md)

1. **Feature gaps** — missing functionality users need
2. **Complex memory retrieval** — nuanced system hard to navigate
3. **Maintainability** — code organization concerns
4. **AI provider stability** — free tier exhaustion, unreliable responses

### Known Blockers

- Brain-side AI execution fails after ~4 steps (free provider exhaustion)
- SQL schema documentation gap (23+ tables undocumented)
- Workflow builder UI missing

## Requirements

### Validated (Existing Capabilities)

- ✅ React SPA with Vercel serverless backend
- ✅ MySQL (TiDB) database with migrations
- ✅ JWT-based authentication
- ✅ REL entity graph (`rel_entities`, `rel_entity_links`, `rel_entity_tags`)
- ✅ Brain-Worker handshake via HTTP async callbacks
- ✅ Generic workflow engine (JSON-defined)
- ✅ Trust ladder system with gates
- ✅ Provider cascade system (multiple AI providers)
- ✅ Provider Test UI with per-model cards
- ✅ Workflow retry with exponential backoff (Phase 3)
- ✅ Dead letter queue for failed steps (Phase 3)
- ✅ Timeout handling for long-running steps (Phase 3)

### Active

- [ ] REL System Unification — bridge user tags/metadata to REL graph
- [ ] Workflow Builder UI — visual workflow definition
- [ ] Full SQL schema documentation
- [ ] Performance improvements for memory retrieval

### Validated (Phase 6)

- ✅ AI Provider Stability — permanent fix for free tier exhaustion (2026-04-08)

### Out of Scope

- [New pipelines] — wait until foundation is solid
- [Public release] — per ROADMAP.md, requires stable Brain-Worker pipeline first

## Key Decisions

| Decision                     | Rationale                                                      | Outcome              |
| ---------------------------- | -------------------------------------------------------------- | -------------------- |
| Hybrid GSD+sprints           | User wants GSD phases integrated with existing sprint workflow | — Pending            |
| REL System Unification       | Found two disconnected tagging systems; must bridge them       | Phase 2 of 1.6-03    |
| Brain/Worker execution split | Free-tier Brain AI exhausts quickly; Worker more reliable      | Documented in 1.6-04 |

## Architecture Summary

- **Frontend:** React 18 + Vite, component-based UI with hooks
- **Backend:** Vercel serverless functions (api/\*)
- **Database:** TiDB MySQL, mysql2/promise
- **Auth:** JWT with Bearer tokens, localStorage cache
- **AI:** Provider cascade system with fallback chain

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition:**

1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone:**

1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state
