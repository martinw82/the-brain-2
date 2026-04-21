# Phase 9 Discussion Log: REL Hardening & Memory Architecture

**Phase:** 09-rel-hardening-memory-architecture
**Status:** In Progress
**Last Updated:** 2026-04-10

---

## Discussion 1: Summaries Architecture (2026-04-10)

### Participants

- User + Assistant

### Topic

How to store hierarchical entity summaries (L0/L1/L2)

### Options Discussed

| Option                   | Pros                       | Cons                     |
| ------------------------ | -------------------------- | ------------------------ |
| Separate tables          | Normalized, queryable      | JOINs expensive          |
| JSONB column             | Flexible, schema-less      | Can't index individually |
| Hybrid (columns + JSONB) | Fast queries + flexibility | Slight complexity        |

### Decision

**Hybrid storage** - `l0_summary`, `l1_operational`, `l2_full` as dedicated TEXT columns + `metadata JSONB` for additional fields.

### Rationale

- L0/L1/L2 are the primary way we'll query ("what happened last week?")
- Dedicated columns enable efficient index usage
- metadata JSONB for extensibility

---

## Discussion 2: Document Types (2026-04-10)

### Topic

Defining document/entity types for REL system

### Decision

Core enums: **Asset, Guideline, Decision, Outcome, Note, Conversation**

- Tags for sub-typing (e.g., Asset→Video, Guideline→SOP)

### Rationale

- Minimal core set reduces complexity
- Tags provide flexibility without schema changes

---

## Discussion 3: Fast Capture API (2026-04-10)

### Topic

Quick entity capture without full synthesis

### Decision

POST /api/rel/capture with auto-analysis:

- Confident → status = complete
- Uncertain → status = pending_synthesis

### Rationale

- Users want to capture "just a note" quickly
- Full synthesis is async/higher cost

---

## Discussion 4: Smart Dump Modes (2026-04-10)

### Topic

Dual-mode data ingestion (Structural + Distiller)

### Decision

- **Structural**: Project folders → part_of links
- **Distiller**: Hybrid (entity extraction + sliding window)
- **Cost Guard**: Force confirm before LLM call

---

## Outstanding Questions

| Question                          | Status | Priority |
| --------------------------------- | ------ | -------- |
| How to batch update L0 summaries? | Open   | High     |
| L2 retention policy?              | Open   | Medium   |
| Cost reporting UI?                | Open   | Medium   |

---

## Action Items

- [ ] Complete ensureEntity() update for L0/L1/L2
- [ ] Verify entityGraph.js exports new fields
- [ ] Add UI for cost estimate display

---
