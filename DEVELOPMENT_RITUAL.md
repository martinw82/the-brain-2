# DEVELOPMENT RITUAL — Codebase Synchronization Protocol

> **Version:** 1.0 — 2026-04-21
> **Purpose:** Ensure ALL changes are synchronized regardless of which coding agent assists
> **Integrates:** Ctxo (codebase intelligence) + manual discipline

---

## Before Any Work (Pre-Flight)

### Step 1: Read Cannonicals (5 min)

```
1. BRAIN_ARCHITECTURE_ANCHOR.md — immutable vision
2. BRAIN_WORKER_CONTRACT.md — Brain/Worker protocol
3. .planning/ROADMAP.md — current sprint
4. CURRENT_PAIN_LOG.md — known issues
5. DEVELOPMENT_DISCIPLINE.md — this file
```

### Step 2: Run Ctxo Index (2 min)

```bash
# Always run these at session start to understand current state:

ctxo_get_symbol_importance --limit 5    # Top 5 critical symbols
ctxo_get_changed_symbols                # What recently changed
```

### Step 3: Check Active Sprint

- Open `.planning/phases/` or `/sprints/` — confirm active ticket
- State alignment: _"Working on [Ticket] — Alignment: yes/no"_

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

**CODE_ATLAS.md Reference:** Check CODE_ATLAS.md to understand current feature mappings and dependencies.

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

1. **CURRENT_PAIN_LOG.md** — Log any issues (append-only)
   - What was changed
   - Files modified
   - Tests run + result

2. **CHRONOLOGICAL.md** — Add to timeline (.planning/temp/)
   - Date of change
   - Brief summary
   - Ticket reference

3. **.planning/PHASE_INDEX.md** — If phase-related
   - Add to relevant phase section
   - Update files modified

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

### Step 8: Commit with Format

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
| `CURRENT_PAIN_LOG.md` | After ANY session            | Append new issues |
| `CHRONOLOGICAL.md`    | After ANY significant change | Add to timeline   |
| `PHASE_INDEX.md`      | Phase-related work           | Update section    |
| `.planning/STATE.md`  | Phase changes                | Update status     |

---

## Session Template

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

**Rule:** If it's not in CHRONOLOGICAL.md + CURRENT_PAIN_LOG.md, it didn't happen.

_Last updated: 2026-04-21_
