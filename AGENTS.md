# AGENTS.md — How AI Agents Work This Project

> **Status:** This file overrides standard protocol
> **Read this first** — before any gsd or planning commands

---

## Start Here

When you (any AI agent) join this project:

### Step 1: Read These (in order)

```
1. AGENTS.md (this file) — overrides everything
2. DEVELOPMENT_DISCIPLINE.md — how work happens
3. DEVELOPMENT_RITUAL.md — Ctxo commands
4. CURRENT_PAIN_LOG.md — known issues
```

Do not start any ticket until you've read these 4 files.

---

## Find Active Work

### Check Where We Are

```bash
# Either:
cat .planning/STATE.md                # Current phase/ticket
# Or:
cat sprints/SPRINT_*-COMPLETE.md       # Most recent archived sprint
```

### Next Ticket

Work tickets in sequence from `.planning/phases/` or `/sprints/` — whichever shows as ACTIVE.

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
npm test                        # Run tests
```

---

## End Every Session

**Must do (in order):**

```
1. Update CURRENT_PAIN_LOG.md — what you found/fixed/didn't finish
2. Update .planning/temp/CHRONOLOGICAL.md — brief timeline entry
3. Commit: [Ticket-ID] Summary — Alignment: yes
```

---

## Critical Rules

| Rule                             | Why                                  |
| -------------------------------- | ------------------------------------ |
| Read AGENTS.md first             | Overrides default protocol           |
| Read DEV_DISCIPLINE sections 1-4 | Mandatory context                    |
| Update CURRENT_PAIN_LOG.md       | If it's not logged, it didn't happen |
| Work tickets in sequence         | Don't skip ahead                     |
| Brain stays boss                 | Per BRAIN_ARCHITECTURE_ANCHOR.md     |

---

## Files That Matter

| File                        | Purpose                    |
| --------------------------- | -------------------------- |
| `AGENTS.md`                 | This file — read first     |
| `DEVELOPMENT_DISCIPLINE.md` | Operating rules            |
| `DEVELOPMENT_RITUAL.md`     | Ctxo commands              |
| `CURRENT_PAIN_LOG.md`       | Issue tracker              |
| `CHRONOLOGICAL.md`          | Timeline (.planning/temp/) |

---

**Remember:** If it's not in CURRENT_PAIN_LOG.md + CHRONOLOGICAL.md, it didn't happen.

_Last updated: 2026-04-21_
