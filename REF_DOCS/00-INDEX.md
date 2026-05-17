# REF_DOCS — Single Source of Truth

> **Current system state** — generated from live codebase (2026-05-03)
> For orientation, read this file first (≤10 min). It links to all reference docs.

---

## Quick Orientation (5 min)

1. **You are here:** Brain 2.0 — REL-first knowledge graph with synthesis worker, smart dump intake, transactional entity writes.
2. **Current milestone:** v1.1 COMPLETE; U1-05 consistency audit finished (B4 batch committed).
3. **Active session state:** See `.planning/CURRENT_STATE.md` — single-file mission directive
4. **All deferred work:** See `TICKETLIST_V3.md` — 12 pending X1 tickets; read only if planning v1.2+.
5. **Development rules:** Read `DEVELOPER_GUIDE_V3.md` (run, migrate, test, commit).
6. **Architecture deep-dive:** Read `SYSTEM_REFERENCE_V3.md` (tech stack, patterns, data flow).
7. **API endpoints:** Read `API_REFERENCE_V3.md` (grouped by resource).
8. **REL model:** Read `REL_DICTIONARY_V3.md` (entity types, domains, URI scheme, status values).

---

## File Guide

| File | Purpose | When to read |
|------|---------|--------------|
| `00-INDEX.md` | This file — navigation hub | First read |
| `SYSTEM_REFERENCE_V3.md` | Complete system overview: stack, architecture, patterns, schema, REL model | To understand system design |
| `SYNTHESIS_PIPELINE_V4.md` | Synthesis worker + LLM cascade: architecture, provider order, entity flow, debugging | When working on synthesis, cascade, or brain-capture |
| `API_REFERENCE_V3.md` | All API endpoints with descriptions, request/response shapes | When working on backend or frontend API calls |
| `REL_DICTIONARY_V3.md` | REL entity types, domains, status_detail values, relationship types, URI conventions | When working with entity graph |
| `DEVELOPER_GUIDE_V3.md` | How to run, migrate, test, commit, deploy; pre-flight checklist | When setting up environment or releasing |
| `TICKETLIST_V3.md` | Current deferred backlog (X1 tickets), active work, next priorities | When planning work or picking tasks |
| `CTXO_AUDIT_SUMMARY.md` | Results of codebase audit: symbol index, blast radius hotspots, dead code, transaction coverage | After CTXO tools run (periodic) |
| `CTXO_DEAD_EXPORT_CATEGORIZATION.md` | Detailed breakdown of 49 "unused" exports — triaged into VERIFIED DEAD / DYNAMIC / NEEDS CHECK / PHASE 9 | Before any dead-code cleanup |
| `ARCHIVE/` | Old phase plans, pre-consolidation docs — kept for reference only | Never unless debugging history |
| `.planning/CURRENT_STATE.md` | Current session snapshot (last completed, active ticket, next, open issues) | First read after 00-INDEX |

---

## How This Folder Is Maintained

- **Source of truth:** Live codebase (not old meeting notes). All content derived from current `main`/`S2-00-complete` via grep/CTXO + manual verification.
- **Update triggers:** After any substantial change (new endpoint, entity type, migration), update the relevant `REF_DOCS/*.md` file and commit together.
- **Archiving policy:** When a doc becomes obsolete, move it to `ARCHIVE/` and update `00-INDEX.md`. Never delete history.
- **One-file rule:** Root contains only `AGENTS.md`, `DEVELOPMENT_DISCIPLINE.md`, `SESSION.md`, `CHRONOLOGICAL.md`, `REF_DOCS/`. All other docs belong in `REF_DOCS/` or `ARCHIVE/`.

---

## Current System Snapshot (2026-05-17)

**Database:**
- 46 tables; REL active: `rel_entities` (108 rows), `rel_entity_links` (364), `rel_entity_tags` (many)
- Legacy tables (`entities`, `entity_links`, `entity_tags`) empty — superseded

**Key APIs:**
- `/api/data` — unified handler with resource routing (projects, tasks, staging, ideas, goals, notes, tags, links, etc.)
- `/api/brain-capture` — smart dump intake (Chat → synthesis worker)
- `/api/synthesis` — worker run endpoint
- `/api/rel-approve` — entity review/approval
- `/api/dedup-check`, `/api/resolve-contradiction` — deduplication engine

**Entity Types (REL):**
- Project, File, Task, Staging, Idea, Goal, Note, Chat, Area, Template, Metric, Campaign, Asset, Workflow, Link

**Transaction Coverage:**
- All multi-entity writes (POST/PUT/DELETE affecting ≥2 tables) wrapped in BEGIN/COMMIT/ROLLBACK
- Verified: Projects, Tasks, Staging, Ideas, Goals, Goal Contributions, Files, Areas

**Synthesis:**
- Worker: `src/synthesisWorker.js` — orchestrates capture→chunk→LLM→dedup→entity creation
- Cascade: `src/lib/llmCaller.js` — user gateway → FREE_CASCADE (50+ models, 6 providers, round-robin)
- Chunking: `src/lib/chunking.js` (6k max, 500 overlap)
- Prompt: `prompts/synthesis_v4.md` (explicit JSON schema for entity/relationship/contradiction fields)
- Handler: `api/_lib/handlers/runSynthesis.js` — async (fires worker in background, own DB conn)
- Debug script: `scripts/debug-synthesis.js` — standalone runner with test user support
- Logs: `logs/synthesis-steps.log` (step-level), `logs/synthesis-llm.jsonl` (per-call)
- Output levels: L0 (raw), L1 (summary), L2 (insight), merged → REL entities

---

## Navigation by Role

**New developer:**
1. Read `DEVELOPER_GUIDE_V3.md` → get running
2. Read `SYSTEM_REFERENCE_V3.md` → understand architecture
3. Skim `API_REFERENCE_V3.md` → know the endpoints
4. Keep `REL_DICTIONARY_V3.md` handy while coding

**Agent (AI):**
1. Read `AGENTS.md` (root) — how agents work this project
2. Read `SESSION.md` (root) — current state and next
3. Consult `REF_DOCS/` for specific technical details as needed

**Product/PM:**
1. Read `TICKETLIST_V3.md` — backlog and priorities
2. Check `SYSTEM_REFERENCE_V3.md` → feature coverage
3. Review `ARCHIVE/` for historical context if needed

---

## Cross-Reference Map

| Topic | Primary Doc | Secondary |
|-------|-------------|-----------|
| Running locally | `DEVELOPER_GUIDE_V3.md` | `SYSTEM_REFERENCE_V3.md` (stack) |
| Database schema | `SYSTEM_REFERENCE_V3.md` (Section 3) | `SQL_SCHEMA_STATE.md` (detailed) |
| REL entity model | `REL_DICTIONARY_V3.md` | `SYSTEM_REFERENCE_V3.md` (Section 9) |
| API design | `API_REFERENCE_V3.md` | `SYSTEM_REFERENCE_V3.md` (Section 4) |
| Transaction rules | `DEVELOPER_GUIDE_V3.md` (Coding Standards) | `SYSTEM_REFERENCE_V3.md` (Patterns) |
| Deferred work | `TICKETLIST_V3.md` | `.planning/phases/X1-cleanup-deferred-work/` |
| Past sessions | `.planning/CHRONOLOGICAL.md` | `ARCHIVE/sessions/` |

---

## Archive Policy

- `ARCHIVE/` contains pre-2026-05-03 docs: old phase plans (`S2-*`, `U1-*`, etc.), `docs/archive/`, early roadmaps.
- Do **not** edit archived files; they are frozen historical reference.
- Active docs live only in `REF_DOCS/`. If you need to change something, change it here and commit.

---

**Maintainer:** Brain-1 + Martin  
**Last regenerated:** 2026-05-17 (synthesis pipeline debug session)  
**Next review:** After synthesis pipeline stabilises
