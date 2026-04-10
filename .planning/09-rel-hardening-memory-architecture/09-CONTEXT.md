# Phase 9: REL Hardening & Memory Architecture - Context

**Gathered:** 2026-04-10
**Status:** Ready for sequential planning (ticket-by-ticket)

<overview>

## Phase Overview

7 tickets for hardening the REL system with smart data ingestion, synthesis workers, temporal governance, and visualization.

**Tech Stack:** TiDB (MySQL-compatible) + JSONB
**Architecture:** Recursive CTEs for graph traversals; rel_entities is Source of Truth
**UX Model:** Centaur (AI proposes, Human disposes)

</overview>

<decisions>

## Implementation Decisions (cumulative)

### 09-01: L0/L1/L2 Foundation

- **D-01:** Hybrid storage - dedicated `l0_summary`, `l1_operational`, `l2_full` columns for fast queries + `metadata JSONB` for flexible data
- **D-02:** Document types: Core enums (Asset, Guideline, Decision, Outcome, Note, Conversation) + Tags for sub-typing
- **D-03:** Fast Capture API: POST /api/rel/capture - auto-analyze → if confident: complete, if uncertain: pending_synthesis
- **D-04:** ensureEntity() handles missing metadata gracefully

### 09-02: Smart Dump

- **D-05:** Structural: Project folders → part_of + Default folders → standard REL nodes
- **D-06:** Distiller: Hybrid (entity extraction + sliding window summarization)
- **D-07:** Cost Guard: Force confirm before LLM call (pre-flight estimate)
- **D-08:** Default Project Templates: System-wide defaults stored in config

### 09-03: Synthesis Worker

- **D-09:** Worker: periodic (configurable interval)
- **D-10:** Logic: Hybrid (simple = light extraction, complex = LLM)
- **D-11:** Trusted: Manual entry = auto-approve; Smart Dump = review
- **D-12:** Types: Core enums + Tags (no DB change) - extends folders approach

### 09-04: Temporal Governance

- **D-13:** valid_from, valid_until nullable in rel_entity_links (NULL = always)
- **D-14:** Stale: type-based (time-sensitive vs eternal)
- **D-15:** Conflict: Hybrid (rule-based + LLM optional)
- **D-16:** Check at ingestion time (Smart Dump + Fast Capture)

### 09-05: Vector Depth

- **D-17:** Separate table for embeddings (upgradeable)
- **D-18:** Hybrid query: vector → SQL fallback
- **D-19:** ENABLE_VECTOR=false default

### 09-06: Verification (pending discuss)

### 09-07: REL Explorer

- **D-20:** react-force-graph integration
- **D-21:** Depth: configurable (default 2)
- **D-22:** Filters: stale toggle + visual states (green/yellow/orange/red)
- **D-23:** Visual states: active, stale, no-summary, low-importance

</decisions>

<canonical_refs>

## Canonical References

- `src/entityGraph.js` - REL functions (createNode, queryGraph, getLineage, ensureEntity)
- `src/database.js` - Database connection and queries
- `.planning/REQUIREMENTS.md` - REL-06 through REL-12

</canonical_refs>

<deferred>

## Deferred Ideas

None yet.

</deferred>

---

_Phase: 09-REL Hardening_
_Context gathered: 2026-04-10_
