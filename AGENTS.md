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
4. REF_DOCS/00-INDEX.md — single source of truth for system reference
5. .planning/PAIN_LOG.md — known issues
```

Do not start any ticket until you've read these 5 files.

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

| File | Purpose |
|------|---------|
| `AGENTS.md` | This file — read first |
| `DEVELOPMENT_DISCIPLINE.md` | Operating rules |
| `DEVELOPMENT_RITUAL.md` | Ctxo commands |
| `REF_DOCS/00-INDEX.md` | Primary documentation hub |
| `REF_DOCS/SYSTEM_REFERENCE_V3.md` | System overview |
| `REF_DOCS/API_REFERENCE_V3.md` | API contracts |
| `REF_DOCS/REL_DICTIONARY_V3.md` + `REL_INDEX_V3.md` | Entity model |
| `REF_DOCS/DEVELOPER_GUIDE_V3.md` | How to run & release |
| `REF_DOCS/TICKETLIST_V3.md` | Current backlog |
| `REF_DOCS/CTXO_AUDIT_SUMMARY.md` | Codebase health |
| `.planning/SESSION.md` | Last session (1-liner) |
| `.planning/STATE.md` | Current phase/ticket |
| `.planning/PAIN_LOG.md` | Issue tracker |
| `.planning/CHRONOLOGICAL.md` | Session history |
| `.planning/phases/X1-cleanup-deferred-work/` | Active X1 tickets |

**Remember:** If it's not in PAIN_LOG.md + CHRONOLOGICAL.md + SESSION.md, it didn't happen.
