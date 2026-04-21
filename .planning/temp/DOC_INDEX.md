# DOCUMENTATION INDEX — Full Catalog

> **Created:** 2026-04-21
> **Purpose:** Map ALL documentation files in the project to understand what exists where and the current state

---

## Active Root Documentation

| File                       | Location | Lines | Purpose                         | Last Updated |
| -------------------------- | -------- | ----- | ------------------------------- | ------------ |
| `CHANGELOG.md`             | root/    | 62    | Active change log, V3 synthesis | 2026-04-20   |
| `CURRENT_PAIN_LOG.md`      | root/    | 487   | Active pain/issue tracker       | 2026-04-20   |
| `ROADMAP.md`               | root/    | 155   | High-level roadmap              | 2026-04-16   |
| `SYSTEM_REFERENCE_V2.md`   | root/    | ~500  | System reference                | 2026-04-13   |
| `SQL_SCHEMA_STATE.md`      | root/    | ~400  | 46 tables documented            | 2026-04-06   |
| `USER_GUIDE.md`            | root/    | ~200  | User documentation              | Various      |
| `BRAIN_WORKER_CONTRACT.md` | root/    | ~150  | Worker contract v1.2            | Various      |
| `PROVIDER_CONFIG.md`       | root/    | ~100  | Provider configs                | Various      |

---

## docs/ Directory — Canonical Reference

| File                              | Lines | Purpose                   |
| --------------------------------- | ----- | ------------------------- |
| `THE_BRAIN_ROADMAP.md`            | 151   | Roadmap per 2026-04-19    |
| `REL_INDEX.md`                    | 247   | Entity Type Registry v2.1 |
| `REL_DICTIONARY.md`               | 247   | REL system explanation    |
| `ARCHITECTURE_BRAIN_WORKER.md`    | 6115  | Worker architecture docs  |
| `WORKER_SETUP.md`                 | 5093  | Worker setup guide        |
| `WORKER_SETUP_QUICK_REFERENCE.md` | 4233  | Quick start               |
| `SECURITY-SANITIZATION.md`        | 3015  | Security notes            |

**Note:** These are the canonical reference docs. Some overlap with .planning/temp/docs-current/

---

## .planning/ Directory — Planning State

### Root .planning/

| File                       | Purpose                  | Issue                                       |
| -------------------------- | ------------------------ | ------------------------------------------- |
| `STATE.md`                 | Current project state    | Says "Phase 9 pending" but phases show DONE |
| `PHASE_INDEX.md`           | Phase 1-9 consolidated   | Shows all phases DONE                       |
| `NEXT_PLAN.md`             | Workflow REL Integration | Has task list for next work                 |
| `ROADMAP.md`               | Phase-based roadmap      | Aligned with PHASE_INDEX                    |
| `MANUAL_TEST_CHECKLIST.md` | Test items               | Various test items                          |

### .planning/phases/

Phase summaries organized by phase number:

| Phase | Path                                                    | Status  | Notes                                              |
| ----- | ------------------------------------------------------- | ------- | -------------------------------------------------- |
| 01    | `01-rel-system-unification/01-01-SUMMARY.md`            | ✅ DONE |                                                    |
| 02    | `02-workflow-state-persistence/02-01-04-SUMMARY.md`     | ✅ DONE |                                                    |
| 03    | `03-workflow-retry-timeout/03-01-03-SUMMARY.md`         | ✅ DONE |                                                    |
| 04    | `04-dag-execution-engine/04-01-02-SUMMARY.md`           | ✅ DONE |                                                    |
| 05    | `05-workflow-builder-ui/05-01-02-SUMMARY.md`            | ✅ DONE |                                                    |
| 06    | `06-ai-provider-stability/06-01-03-SUMMARY.md`          | ✅ DONE |                                                    |
| 07    | `07-entity-context-injection/07-01-SUMMARY.md`          | ✅ DONE |                                                    |
| 08    | `08-provider-diagnostics-ui/08-01-SUMMARY.md`           | ✅ DONE |                                                    |
| 09    | `09-rel-hardening-memory-architecture/09-01-SUMMARY.md` | ✅ DONE | Shows DONE in PHASE_INDEX but STATE says "pending" |

**Inconsistency:** STATE.md says "Phase 9 pending" but PHASE_INDEX.md shows "Phase 9 DONE (all 7 sub-plans)"

---

### .planning/temp/ — Holding Area

**Note:** This was created as a "temp" folder to hold docs before consolidation. Now has consolidated files.

| Path               | Purpose                                          |
| ------------------ | ------------------------------------------------ |
| `CHRONOLOGICAL.md` | **NEW** - Consolidated timeline from all sources |
| `DOC_INDEX.md`     | **NEW** - This file                              |
| `docs-current/`    | Mirrors docs/ with potential updates             |
| `codebase-docs/`   | Old codebase docs (need refresh)                 |

### .planning/debug/

| File                          | Purpose        |
| ----------------------------- | -------------- |
| `workflow-builder-ui-bugs.md` | Bug tracking   |
| `workflow-execution-error.md` | Error tracking |

---

## sprints/ Directory — Sprint Work

| File                                       | Status      | Summary                   |
| ------------------------------------------ | ----------- | ------------------------- |
| `SPRINT_0_DOCUMENTATION_LOCK.md`           | ARCHIVED    | Initial docs              |
| `SPRINT_1_STABILISATION.md`                | ARCHIVED    | Sprint 1 (04-01 to 04-04) |
| `SPRINT_1_5_WORKER_INTEGRATION.md`         | PARTIAL     | Worker integration        |
| `SPRINT_1_5_WORKER_COMPLETION.md`          | COMPLETE    | Worker integration        |
| `SPRINT_1_5_SESSION_SUMMARY_2026-04-04.md` | ARCHIVED    | Session summary           |
| `SPRINT_1_6_FOUNDATION_HARDENING.md`       | IN PROGRESS | Foundation work           |
| `SPRINT_2_PIPELINE_EXPANSION.md`           | WAITING     | Pipeline expansion        |

**Note:** Sprints aren't fully aligned with phases. Sprint 1 covers work that maps to phases 1-4.

---

## archive/ Directory — Historical

### Key Files

| File                     | Period        | Purpose                                          |
| ------------------------ | ------------- | ------------------------------------------------ |
| `dev-log.md`             | 2026-03 to 04 | Session-by-session development log (2090 lines!) |
| `dev-log-append.md`      | Various       | Appends to dev-log                               |
| `SYSTEM_REFERENCE_V1.md` | Pre-04-04     | Old system reference                             |
| `brain-status.md`        | Various       | Status snapshots                                 |
| `TESTING-PLAN.md`        | Pre-04-04     | Testing plan                                     |
| `NEXT_SESSION_PROMPT.md` | Various       | Session prompts                                  |

### Archive Sub-Directory Files

26 markdown files in archive/. Includes:

- `MERGED_ARCHITECTURE_AUDIT.md`
- `ROADMAP.md` (old versions)
- `CHANGELOG.md` (old)
- `WORKFLOWS-AND-AGENTS.md`
- `SESSION-SUMMARY-2026-03-31.md`
- `v2-new-tickets.md`
- `SCHEMA-REFERENCE.md`

---

## Document Relationship Map

```
                         ┌─────────────────────────────────────┐
                         │          ACTIVE TRACKING            │
                         │  CHANGELOG.md ──────────────────────┼──→ CURRENT_PAIN_LOG.md
                         │  ROADMAP.md ───────────────────────┤
                         └─────────────────────────────────────┘
                                      │
                                      │ (mirrors/aligns with)
                                      ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                         CANONICAL REFERENCE                                  │
│  docs/*.md ─────────────────┬───────────────── .planning/temp/docs-current/│
│  (canonical)              │ (may have updates)                              │
│  REL_INDEX.md              │═ THE_BRAIN_ROADMAP.md                            │
│  REL_DICTIONARY.md        ─│═ WORKER_SETUP.md                                │
│  ARCHITECTURE...          ─│═ etc.                                           │
└──────────────────────────────────────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          │                   PHASE/SPRINT TRACKING                  │
          ▼                                                        ▼
┌─────────────────────────────┐                    ┌─────────────────────────────┐
│    .planning/phases/       │                    │       sprints/                │
│    (18 SUMMARY files)     │                    │   (7 sprint files)          │
│    Phase 01-09 DONE       │                    │   Sprint 1, 1.5, 2...    │
│    (but STATE says pending)  │                    │   (not aligned with phases)     │
└─────────────────────────────┘                    └─────────────────────────────┘
          │
          ▼ (compiled from)
┌─────────────────────────────┐
│    .planning/              │
│    PHASE_INDEX.md          │
│    STATE.md               │
│    (inconsistent)        │
└─────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│                          ARCHIVE                                       │
│  archive/ — 26 files (dev-log.md is 2090 lines!)                         │
│  OLD STATE: Previous versions, sessions before organizational shift         │
└──────────────────────────────────────────────────────────────────────────────┘

NEW CONSOLIDATION (2026-04-21):
┌─────────────────────────────┐
│    .planning/temp/        │
│    CHRONOLOGICAL.md ───────┼─── New consolidated timeline
│    DOC_INDEX.md  ────────┘│─── New document catalog
└─────────────────────────────┘
```

---

## Key Issues to Fix

### 1. STATE vs PHASE_INDEX Mismatch

- **STATE.md (line 31):** "Phase: 9 (Pending) - REL Hardening & Memory Architecture"
- **PHASE_INDEX.md (line 188):** "Phase 09: ✅ DONE (all 7 sub-plans)"

**Resolution needed:** Update STATE.md to match PHASE_INDEX or vice versa

### 2. Sprints vs Phases Not Aligned

- Sprint 1 (2026-04-01 to 04-04) has detailed work but isn't mapped to phases 1-4
- Phases show DONE but sprints have the execution details

**Resolution:** CHRONOLOGICAL.md now maps them together

### 3. Duplicate Reference Docs

- `docs/` and `.planning/temp/docs-current/` have overlapping content

**Resolution:** Use docs/ as canonical, temp is staging

### 4. archive/dev-log.md Is 2090 Lines

- Session-by-session log is very detailed but hard to navigate
- Should be split into smaller files

**Note:** This is useful for historical context but hard to use

---

## Consolidated Files Created (2026-04-21)

| File             | Location        | Purpose                   |
| ---------------- | --------------- | ------------------------- |
| CHRONOLOGICAL.md | .planning/temp/ | Timeline from all sources |
| DOC_INDEX.md     | .planning/temp/ | Document catalog          |

---

## What Should Stay vs Go

### Stay (Canonical)

- `docs/` — Reference docs
- `root/CHANGELOG.md` — Active changes
- `root/CURRENT_PAIN_LOG.md` — Active issues
- `.planning/phases/` — Phase summaries

### Consider Archiving

- `.planning/temp/docs-current/` — Duplicates docs/
- `archive/dev-log.md` — Very long, can be split
- Root `ROADMAP.md` — Points to .planning/ROADMAP.md anyway

### Needs Cleanup

- `.planning/temp/codebase-docs/` — Old codebase docs, needs refresh
- `.planning/STATE.md` — Needs alignment with PHASE_INDEX
- `archive/` — Many files are old versions

---

_Last updated: 2026-04-21_
