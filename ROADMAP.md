# ROADMAP.md
**Last updated:** April 2026  
**Alignment to Anchor + Contract:** All sprints keep workflow definitions and relational linking in the Brain. Workers execute, report, and remain subordinate.

---

## Goal

Make Spine a reliable, observable, and genuinely useful personal AI orchestration OS — starting with a stable Brain → Worker pipeline, a generic lego-block workflow engine, and the Smart Dump feature — before any public release or broader contributor involvement.

---

## Sprint Overview

| Sprint | Name | Status | File |
|---|---|---|---|
| 0 | Documentation Lock | ✅ ARCHIVED | `/sprints/SPRINT_0_DOCUMENTATION_LOCK.md` |
| 1 | Stabilisation + Generic Workflow Engine | 🔴 ACTIVE | `/sprints/SPRINT_1_STABILISATION.md` |
| 2 | Pipeline Expansion + REL Graph Improvements | ⏳ WAITING | `/sprints/SPRINT_2_PIPELINE_EXPANSION.md` |
| 3 | State Management + Smart Dump | ⏳ WAITING | `/sprints/SPRINT_3_STATE_SMART_DUMP.md` |
| 4 | Dogfooding + Validation | ⏳ WAITING | `/sprints/SPRINT_4_DOGFOODING.md` |

---

## Current Blockers

- `CURRENT_PAIN_LOG.md` does not yet exist — Sprint 1 cannot officially begin until S-01 smoke test is run and this file is populated.
- AI provider selection failing ("All providers failed") — confirmed issue from Session 058 debugging. Likely Vercel env vars. Must be resolved as part of S-01.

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
