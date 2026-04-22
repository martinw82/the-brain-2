# AGENTS.md — How AI Agents Work This Project

> **Status:** This file overrides standard protocol
> **Read this first** — before any gsd or planning commands
> **Last updated:** 2026-04-23

---

## Start Here

When you (any AI agent) join this project:

### Step 1: Read These (in order)

```
1. AGENTS.md (this file) — overrides everything
2. DEVELOPMENT_DISCIPLINE.md — how work happens
3. DEVELOPMENT_RITUAL.md — Ctxo commands
4. .planning/PAIN_LOG.md — known issues
```

Do not start any ticket until you've read these 4 files.

### Step 2: Check Current State

```bash
cat .planning/SESSION.md     # Last session summary (1-liner)
cat .planning/STATE.md      # Current phase/ticket
git log --oneline -10        # Recent commits (ground truth)
```

---

## Find Active Work

### Check Where We Are

| Need to know...     | Read this                                           |
| ------------------- | --------------------------------------------------- |
| What just happened? | `.planning/SESSION.md`                              |
| What's active?      | `.planning/STATE.md` or `.planning/PHASE_INDEX.md`  |
| What's been done?   | `.planning/CHRONOLOGICAL.md` (last 50 lines)        |
| What's broken?      | `.planning/PAIN_LOG.md`                             |
| What's next?        | `.planning/ROADMAP.md` or `.planning/ROADMAP_V2.md` |
| Phase details?      | `.planning/phases/{phase}/`                         |

### Next Ticket

Work tickets in sequence from `.planning/phases/` — whichever phase shows as PENDING or ACTIVE.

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

| File                         | Purpose                |
| ---------------------------- | ---------------------- |
| `AGENTS.md`                  | This file — read first |
| `DEVELOPMENT_DISCIPLINE.md`  | Operating rules        |
| `DEVELOPMENT_RITUAL.md`      | Ctxo commands          |
| `.planning/SESSION.md`       | Last session (1-liner) |
| `.planning/PAIN_LOG.md`      | Issue tracker          |
| `.planning/CHRONOLOGICAL.md` | Session history        |
| `.planning/PHASE_INDEX.md`   | Phase registry & links |
| `.planning/ROADMAP.md`       | Active roadmap         |
| `.planning/STATE.md`         | Current position       |
| `.planning/phases/*/`        | Phase plans & tickets  |

**Remember:** If it's not in PAIN_LOG.md + CHRONOLOGICAL.md + SESSION.md, it didn't happen.
