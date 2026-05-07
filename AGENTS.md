# AGENTS.md — How AI Agents Work This Project

> **Status:** This file overrides standard protocol
> **Read this first** — before any gsd or planning commands
> **Last updated:** 2026-04-23

---

## Project Purpose (The North Star)

This system is being built as a **super AI agent and project management harness** that:

- Maintains **full context awareness** across all your projects, data, and lifecycles
- **Learns new insights** via the REL (Relational Entity Graph) — "things rely on other things"
- Keeps **every component aligned** to central intelligence (the Brain) and relational linking

**Core principle:** The Brain is the persistent, relational source of truth. Workers are transient executors. The REL graph is how everything connects.

**Alignment test for every change:** *"Does this make the system more context-aware, more relational, and more intelligent about managing work?"* If not, it's drift.

For the full immutable vision, read `BRAIN_ARCHITECTURE_ANCHOR.md`. For the operational contract, read `BRAIN_WORKER_CONTRACT.md`. Every ticket and commit must state alignment to these documents.

---

## Start Here

When you (any AI agent) join this project:

### Step 1: Read These (in order, mandatory)

```
1. AGENTS.md (this file) — includes Project Purpose and your mandate
2. DEVELOPMENT_RITUAL.md — exact before/during/after workflow with ctxo commands
3. CODE_ATLAS.md — scan only top "SESSION CONTEXT" section, then module map as needed
4. CURRENT_STATE.md — the single source of truth for "what just happened / what now"
```

**Do not read any other planning files until after these four.** If CURRENT_STATE indicates an active ticket, read `TICKET_ACTIVE.md` next.

### Step 2: Check Current State

```bash
cat .planning/SESSION.md     # Last session summary (1-liner)
cat .planning/STATE.md      # Current phase/ticket
cat REF_DOCS/TICKETLIST_V3.md  # Active deferred backlog (X1)
git log --oneline -10        # Recent commits (ground truth)
```

---

## Find Active Work

### Check Where We Are

| Need to know...     | Read this                                           |
| ------------------- | --------------------------------------------------- |
| What just happened? | `.planning/SESSION.md`                              |
| What's active?      | `.planning/STATE.md` or `REF_DOCS/TICKETLIST_V3.md` |
| What's been done?   | `.planning/CHRONOLOGICAL.md` (last 50 lines)        |
| What's broken?      | `.planning/PAIN_LOG.md`                             |
| What's next?        | `REF_DOCS/TICKETLIST_V3.md`                          |
| Phase details?      | `.planning/phases/X1-cleanup-deferred-work/`        |

### Next Ticket

Work tickets in sequence from `REF_DOCS/TICKETLIST_V3.md` — X1 cleanup phase currently active. Detailed acceptance criteria live in `.planning/phases/X1-cleanup-deferred-work/X1-*.md`.

---

## During Work

### Before Change

```
ctxo_get_changed_symbols              # See what recently changed
ctxo_get_blast_radius --symbolId X    # Check impact before change
```

### After Change

```
ctxo_find_dead_code                 # Verify no dead code
npm test                           # Run tests
```

---

## End Every Session

**Must do (in order):**

```
1. Update .planning/PAIN_LOG.md — what you found/fixed/didn't finish
2. Update .planning/CHRONOLOGICAL.md — session summary
3. Update .planning/SESSION.md — next session pickup
4. Commit: [Ticket-ID] Summary �� Alignment: yes
```

---

## Critical Rules

| Rule                             | Why                                  |
| -------------------------------- | ------------------------------------ |
| Read AGENTS.md first             | Overrides default protocol           |
| Read DEV_DISCIPLINE sections 1-4 | Mandatory context                    |
| Update PAIN_LOG.md               | If it's not logged, it didn't happen |
| Work tickets in sequence         | Don't skip ahead                     |
| Brain stays boss                 | Per BRAIN_ARCHITECTURE_ANCHOR.md     |

---

## Files That Matter

| File | Purpose | When to read |
|------|---------|--------------|
| `AGENTS.md` | This file — agent protocol + project purpose | **Session start (1)** |
| `DEVELOPMENT_RITUAL.md` | Exact workflow steps | **Session start (2)** |
| `CODE_ATLAS.md` | Code map + session context header | **Session start (3)** |
| `CURRENT_STATE.md` | Current mission directive | **Session start (4)** |
| `TICKET_ACTIVE.md` | Current ticket spec (if working) | **When ticket active** |
| `X1-TICKETS.md` | Master backlog table (planning) | **When picking next ticket** |
| `DEV_LOG.md` | Full session history (write-only) | **Write at session end** |
| `PAIN_LOG.md` | Active issues log (write + weekly review) | **Write when issues found** |
| `TICKET_ARCHIVE/` | Completed ticket archives (reference) | **Never during work** |
| `REF_DOCS/` | Stable reference docs (API, system, developer) | **As needed** |

**Remember:** If it's not in DEV_LOG.md or PAIN_LOG.md (dated entries), it didn't happen.
