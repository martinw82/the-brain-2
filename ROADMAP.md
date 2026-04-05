# ROADMAP.md
**Last updated:** 2026-04-05 — Sprint 1.5 architecture clarified (Dumb vs Smart workers)  
**Alignment to Anchor + Contract:** All sprints keep workflow definitions and relational linking in the Brain. Workers execute, report, and remain subordinate. **Worker Types clarified:** Both "Dumb" (external AI) and "Smart" (built-in AI) workers use same Contract.

---

## Goal

Make Spine a reliable, observable, and genuinely useful personal AI orchestration OS — starting with a stable Brain → Worker pipeline, a generic lego-block workflow engine, and the Smart Dump feature — before any public release or broader contributor involvement.

---

## Sprint Overview

| Sprint | Name | Status | File |
|---|---|---|---|
| 0 | Documentation Lock | ✅ ARCHIVED | `/sprints/SPRINT_0_DOCUMENTATION_LOCK.md` |
| 1 | Stabilisation + Generic Workflow Engine | ✅ ARCHIVED | `/sprints/SPRINT_1_STABILISATION.md` |
| 1.5 | Worker Integration & E2E Validation | 🔨 ACTIVE | `/sprints/SPRINT_1_5_WORKER_COMPLETION.md` |
| 2 | Pipeline Expansion + REL Graph Improvements | ⏳ WAITING | `/sprints/SPRINT_2_PIPELINE_EXPANSION.md` |
| 3 | State Management + Smart Dump | ⏳ WAITING | `/sprints/SPRINT_3_STATE_SMART_DUMP.md` |
| 4 | Dogfooding + Validation | ⏳ WAITING | `/sprints/SPRINT_4_DOGFOODING.md` |

---

## Why Sprint 1.5?

During Sprint 1 S1-04, discovered that **real worker integration is larger scope than anticipated**:

- Sprint 1 delivered: Architecture, patterns, dry-run validation
- Sprint 1 did NOT deliver: Actual HTTP calls from runner to workers, full gate pause/resume flow

**Sprint 1.5 bridges this gap** before Sprint 2 (which is independent pipeline work).

---

## Current Blockers

**Sprint 1.5 Status:** Architecture clarified, implementation 80% complete

### Blocker 1: Worker Type Confusion (RESOLVED)
- **Issue:** Unclear if worker should be "Dumb" (worker.js) or "Smart" (OpenClaw AI)
- **Resolution:** Documented both types. Fly.io box has OpenClaw = "Smart" worker
- **Action:** Reset worker registration, have OpenClaw poll directly

### Blocker 2: Stuck Job in Queue
- **Issue:** Worker shows "busy" with stuck job from testing
- **Impact:** New jobs may not be picked up
- **Action:** Click "🔄 Reset" in Worker UI or run SQL cleanup

### Next Steps to Complete Sprint 1.5
1. Reset fly-worker in Brain UI
2. Clear job_queue if needed
3. Have OpenClaw poll and execute one full workflow
4. Validate end-to-end: Brain → Queue → Poll → Execute → Report → Continue

See: `/sprints/SPRINT_1_5_SESSION_SUMMARY_2026-04-04.md` for full details

---

## Overall Success Criteria

| Criteria | Target |
|---|---|
| Existing pipelines | No regressions — function exactly as before |
| Generic workflow engine | Any workflow expressible as Brain-owned JSON and executable |
| Test suite | Green throughout all sprints |
| Cost Guard | Always respected and always visible before execution |
| Trust gates | Confidence score + cost estimate + plain-language reason at every gate |
| Brain authority | All permanent state and relational links created by Brain only |
| Worker compliance | Workers execute, report, pause at gates — never decide autonomously |
| User experience | Trainable apprentice, not a magic button |

---

## Sprint Rules

- **ARCHIVED** — complete and read-only. Do not edit. Acts as a permanent record.
- **ACTIVE** — current sprint. Full granular tickets with steps and verification checkpoints. This is what coding agents work from.
- **WAITING** — stub only. Contains sprint name, goal, and dependencies. Detailed tickets are written at the **start** of that sprint, not before — because earlier sprints will change what's needed.

Sprints are declared complete only when the sprint's validation checkpoint passes. Update this file and the sprint file status when transitioning.

---

## Sprint 1 Completion Summary

**Status:** ✅ ARCHIVED — 2026-04-04

**Delivered:**
- S1-00: Provider diagnostic layer with 9 error types
- S1-01: Generic workflow runner skeleton (mock execution)
- S1-02: YouTube Factory lego format with execution_location
- S1-03: Two-way sync code + HTTP async callback pattern (TCP validated)
- S1-04: Validation & dry-run E2E test (12 steps)
- S1-05: Documentation updates

**Deferred to Sprint 1.5:**
- Real worker HTTP integration (runner → UAB → worker)
- Full gate pause/approve/resume flow
- End-to-end test with actual worker execution

**See:** `/sprints/SPRINT_1_STABILISATION.md` for full details.
