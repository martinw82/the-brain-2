# ROADMAP.md

> ⚠️ **NOTE (2026-04-13):** This file is maintained for historical reference. 
> **For current roadmap, see:** `.planning/ROADMAP.md` (phase-based, up-to-date)

**Last updated:** 2026-04-06 — Sprint 1.5 COMPLETE  
**Alignment to Anchor + Contract:** All sprints keep workflow definitions and relational linking in the Brain. Workers execute, report, and remain subordinate. **Smart Worker architecture proven in production.**

---

## Goal

Make Spine a reliable, observable, and genuinely useful personal AI orchestration OS — starting with a stable Brain → Worker pipeline, a generic lego-block workflow engine, and the Smart Dump feature — before any public release or broader contributor involvement.

---

## Sprint Overview

| Sprint | Name | Status | File |
|---|---|---|---|
| 0 | Documentation Lock | ✅ ARCHIVED | `/sprints/SPRINT_0_DOCUMENTATION_LOCK.md` |
| 1 | Stabilisation + Generic Workflow Engine | ✅ ARCHIVED | `/sprints/SPRINT_1_STABILISATION.md` |
| 1.5 | Worker Integration & E2E Validation | ✅ **ARCHIVED** | `/sprints/SPRINT_1_5_WORKER_COMPLETION.md` |
| 2 | Pipeline Expansion + REL Graph Improvements | 🔨 **ACTIVE** | `/sprints/SPRINT_2_PIPELINE_EXPANSION.md` |
| 3 | State Management + Smart Dump | ⏳ WAITING | `/sprints/SPRINT_3_STATE_SMART_DUMP.md` |
| 4 | Dogfooding + Validation | ⏳ WAITING | `/sprints/SPRINT_4_DOGFOODING.md` |

---

## Sprint 1.5 Completion Summary (2026-04-05)

**Status:** ✅ ARCHIVED — Brain-Worker handshake complete and tested

**Delivered:**
- Smart Worker architecture (OpenClaw AI) proven with universal `*` capabilities
- Full 12-step YouTube workflow executed end-to-end (Brain ↔ Worker ↔ Brain)
- HTTP Async Callback pattern validated via real network test
- Resume token system for gate authority implemented
- Worker polling at 5-second intervals working

**Known Limitations Carried to Sprint 2:**
- Brain-side AI execution degraded (free provider exhaustion)
- SQL schema documentation incomplete (16/39+ tables documented)
- Workflow builder UI missing (Brain/Worker assignment requires JSON editing)

**See:** `/sprints/SPRINT_1_5_WORKER_COMPLETION.md` for full technical details.

---

## Current Blockers (Sprint 2)

### Blocker 1: Brain-Side AI Provider Exhaustion
**Status:** Active constraint  
**Impact:** Brain-side steps (research, script writing) fail after ~4 steps due to free tier limits  
**Workaround:** Move Brain-side steps to Worker execution where possible  
**Resolution:** Sprint 2 will test Worker-heavy workflow distribution

### Blocker 2: SQL Schema Documentation Gap
**Status:** 23+ tables undocumented  
**Risk:** Database changes in Sprint 2 are dangerous without full schema visibility  
**Action:** Complete `SQL_SCHEMA_STATE.md` as first Sprint 2 task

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

## Next Session Start Ritual (Sprint 2)

1. Read `DEVELOPMENT_DISCIPLINE.md` — follow session ritual exactly
2. Read `SPRINT_2_PIPELINE_EXPANSION.md` — confirm current ticket
3. Read `CURRENT_PAIN_LOG.md` — check for unresolved issues
4. State alignment: *"Working on Sprint 2 [Ticket ID]. Alignment to Anchor + Contract: yes — [one sentence]."*