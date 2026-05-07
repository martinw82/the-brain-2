# DEVELOPMENT RITUAL — Codebase Synchronization Protocol

> **Version:** 1.0 — 2026-04-21
> **Purpose:** Ensure ALL changes are synchronized regardless of which coding agent assists
> **Integrates:** Ctxo (codebase intelligence) + manual discipline

---

## Before Any Work (Pre-Flight)

### Step 1: Read Cannonicals (5 min)

```
1. AGENTS.md → DEVELOPMENT_RITUAL.md → CODE_ATLAS.md (Session Context only) → CURRENT_STATE.md
```

Do not start any ticket until you've read these 4 files.

### Step 2: Check Alignment

Confirm project alignment: Does the active ticket serve the Project Purpose (super-agent harness, context-aware, relational)? If unclear, note in PAIN_LOG and pause.

### Step 3: Run Ctxo Index (2 min)

```bash
# Always run these at session start to understand current state:

ctxo_get_symbol_importance --limit 5    # Top 5 critical symbols
ctxo_get_changed_symbols                # What recently changed
```

### Step 4: Check Active Sprint

- Open `.planning/X1-TICKETS.md` — confirm active ticket
- State alignment: _"Working on [Ticket] — Alignment: yes"_

---

## During Work (Per-Change)

### Step 4: Use Ctxo for Impact Analysis

Before changing ANY symbol:

```bash
# What will break if I change this?
ctxo_get_blast_radius --symbolId "src/file.js::functionName"

# Find all importers (reverse dependencies)
ctxo_find_importers --symbolId "src/file.js::functionName"

# Check if this creates dead code
ctxo_find_dead_code --includeTests false

# Get context for complex changes
ctxo_get_context_for_task --symbolId "src/file.js::functionName" --taskType "fix"
```

**CODE_ATLAS.md Reference:** Check CODE_ATLAS.md to understand current feature mappings and dependencies. If your change alters the feature→implementation mapping, add a PAIN_LOG item: "Feature map needs update: [description] — discuss with user." Do not edit CODE_ATLAS body directly.

### Step 5: Anti-Drift Checklist

```
[ ] Workflow definitions stay in Brain?
[ ] Worker remains subordinate?
[ ] Change is additive (not rewriting)?
[ ] Passes tests?
[ ] Ctxo shows no critical breakage?
[ ] Change documented in CODE_ATLAS.md?
[ ] No new dead code introduced?
```

---

## After Any Work (Post-Flight)

### Step 6: Document Changes

**Must update in order:**

1. **PAIN_LOG.md** — Log any issues (append-only)
   - What was changed
   - Files modified
   - Tests run + result

2. **DEV_LOG.md** — Add to session history
   - Date of change
   - Brief summary
   - Ticket reference

3. **CURRENT_STATE.md** — If position changed
   - Update last completed, active ticket, next, open issues snapshot

4. **X1-TICKETS.md** — If ticket status changed
   - Update status cell and add archive link when complete

### Step 7: Ctxo Re-Index

```bash
# Verify changes didn't break imports
ctxo_get_changed_symbols

# Check for dead code introduced
ctxo_find_dead_code
```

### Step 8: Update CODE_ATLAS.md

If you added/modified/removed features:

- Update CODE_ATLAS.md with new symbols/files/dependencies
- Include Ctxo query results for verification
- Delete entries for removed code
- Commit as: `[INFRA] Update CODE_ATLAS for [feature change]`

### Step 9: Commit with Format

```
[Ticket-ID] [Change summary] — Alignment: yes
```

---

## Ctxo Commands Reference

| When          | Command                                                            | Purpose                 |
| ------------- | ------------------------------------------------------------------ | ----------------------- |
| Session start | `ctxo_get_symbol_importance --limit 5`                             | Top symbols             |
| Session start | `ctxo_get_changed_symbols`                                         | Recent changes          |
| Before change | `ctxo_get_blast_radius --symbolId "file::fn"`                      | Impact analysis         |
| Debugging     | `ctxo_get_context_for_task --symbolId "file::fn" --taskType "fix"` | History + anti-patterns |
| Refactoring   | `ctxo_get_change_intelligence --symbolId "file::fn"`               | Complexity score        |
| Find usage    | `ctxo_find_importers --symbolId "file::fn"`                        | Who calls this?         |
| Clean up      | `ctxo_find_dead_code`                                              | Unused symbols          |

---

## Required Files to Keep Updated

| File                  | When                         | How               |
| --------------------- | ---------------------------- | ----------------- |
| `PAIN_LOG.md`         | After ANY session            | Append new issues |
| `DEV_LOG.md`          | After ANY significant change | Add to timeline   |
| `CURRENT_STATE.md`    | Phase/ticket changes         | Update snapshot   |
| `X1-TICKETS.md`       | Ticket status changes        | Update cell + link |

---

## Ticket Workflow

1. Pick next ticket from `CURRENT_STATE.md` or `X1-TICKETS.md`
2. Copy full description into `TICKET_ACTIVE.md` (non-empty signals active work)
3. Work the ticket using the During Work protocol (Ctxo impact → change → anti-drift)
4. On completion, follow Post-Flight steps in order: PAIN_LOG → DEV_LOG → CURRENT_STATE → X1-TICKETS
5. Archive completed ticket to `TICKET_ARCHIVE/X1-XX_YYYY-MM-DD_complete.md`
6. Clear `TICKET_ACTIVE.md` and commit with `[Ticket-ID] — Alignment: yes`

**Never work without an active TICKET_ACTIVE.md; never skip DEV_LOG or PAIN_LOG updates.**

```
=== SESSION START ===
Date: [YYYY-MM-DD]
Reading: [4 cannonicals read]
Ctxo: [commands run]
Active: [sprint/ticket]

=== CHANGES ===
- [file]: [change]
- [file]: [change]

=== POST-FLIGHT ===
Ctxo re-index: [passed/failed]
Tests: [passed/failed]
Next: [next ticket or wait]
```

---

## Common Issues + Fixes

| Issue                 | Ctxo Check                 | Fix                    |
| --------------------- | -------------------------- | ---------------------- |
| Forgot recent changes | `ctxo_get_changed_symbols` | Review before starting |
| Breaking dependencies | `ctxo_get_blast_radius`    | Run before change      |
| Adding dead code      | `ctxo_find_dead_code`      | Run after change       |
| Anti-patterns         | `ctxo_get_why_context`     | Check history          |

---

**Rule:** If it's not in DEV_LOG.md or PAIN_LOG.md (dated entries), it didn't happen.

_Last updated: 2026-04-21_
