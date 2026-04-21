# DEVELOPMENT_DISCIPLINE.md

**Version:** 1.0 — April 2026  
**Status:** Mandatory operating manual for anyone touching the Spine codebase.

---

## Read This First (in order, every session)

1. `BRAIN_ARCHITECTURE_ANCHOR.md` — what the Brain is and must remain
2. `BRAIN_WORKER_CONTRACT.md` — how Brain and Worker communicate
3. `.planning/ROADMAP.md` — what sprint is active and what the current ticket is
4. `CURRENT_PAIN_LOG.md` — known issues and observations from previous runs
5. `.planning/STATE.md` — current project state (synced with PHASE_INDEX.md)

Do not start any work without reading these five documents in this session. No exceptions.

**State Sync Rule:** If STATE.md and PHASE_INDEX.md conflict, PHASE_INDEX.md takes precedence. Update STATE.md when this happens.

---

## Mandatory Discovery Rule (Critical Anti-Drift Guard)

During **any** coding, debugging, or exploration session:

- If you discover any **undocumented code, feature, addition, removal, schema change, or discrepancy** (e.g. table count mismatch, new hook, changed behaviour, missing migration, unexpected file, etc.)
- You must **immediately stop** and document it in `CURRENT_PAIN_LOG.md` with:
  - Exact location (file + line number if possible)
  - What was found vs what was expected
  - Potential impact on Anchor / Contract / relational model
- **Assess the impact before continuing work.**
- Only after documenting and assessing may you proceed.

This rule applies to every human developer, coding agent, and AI assistant working on this codebase. Skipping it is considered drift and must be corrected immediately. There are no exceptions — not even for "minor" discrepancies. Minor undocumented changes compound into major drift.

---

## Our Canonical Documents

These are the only living documentation files that matter:

| File                           | Purpose                                                 |
| ------------------------------ | ------------------------------------------------------- |
| `BRAIN_ARCHITECTURE_ANCHOR.md` | Immutable vision and guardrails                         |
| `BRAIN_WORKER_CONTRACT.md`     | Brain/Worker handshake protocol                         |
| `DEVELOPMENT_DISCIPLINE.md`    | This file — how to work                                 |
| `.planning/ROADMAP.md`         | Sprint overview — one-pager with links to sprint files  |
| `CURRENT_PAIN_LOG.md`          | Observations, failures, known issues (append-only)      |
| `SYSTEM_REFERENCE_V2.md`       | Factual codebase handbook — schema, files, agents, APIs |
| `/sprints/SPRINT_N_*.md`       | Active and archived sprint detail                       |

**Everything else is archived.** If you need historical context, check `/archive`. Do not create new `.md` files unless content genuinely belongs in one of the canonical documents above. If you think a new file is needed, it probably isn't — add a section to the appropriate canonical doc instead.

---

## How to Use the Roadmap and Sprint Files

`.planning/ROADMAP.md` is a one-pager only. It shows the sprint table, current blockers, and overall success criteria. Nothing else lives there.

Each sprint has its own file in `/sprints/`:

- **ARCHIVED** — complete and read-only. Do not edit under any circumstances. It is a permanent record of what was done and why.
- **ACTIVE** — the current sprint. Contains full granular tickets, steps, and the validation checkpoint. This is what coding agents work from.
- **WAITING** — a stub only. Contains the sprint name, rough goal, and dependencies. **Do not write detailed tickets for a waiting sprint** — they get written at the start of that sprint, based on what the previous sprint revealed.

### Transitioning a Sprint

When the active sprint's validation checkpoint passes:

1. Update the sprint file header to `✅ ARCHIVED`
2. Update `.planning/ROADMAP.md` sprint table — set the completed sprint to ARCHIVED, next sprint to ACTIVE
3. Open the next sprint's stub file and write the full detailed tickets based on current state
4. Update `CURRENT_PAIN_LOG.md` with the transition note
5. Commit with: `[Sprint-N complete] Transitioning to Sprint-N+1 — [one sentence summary]`

---

## Session Start Ritual (mandatory)

Every new session — whether you're a human developer, a coding agent, or Martin starting a fresh conversation — must begin with:

1. Read or reference the four canonical documents listed above.
2. Check `CURRENT_PAIN_LOG.md` for any unresolved issues from the previous session.
3. Open the **ACTIVE** sprint file in `/sprints/` — confirm which ticket is currently in progress.
4. State the alignment: _"Working on [Ticket ID] in [Sprint file]. Alignment to Anchor + Contract: yes/no — [one sentence]."_

If you're a coding agent starting a new session, paste the canonical documents and the active sprint file into your context. Do not rely on memory of previous sessions.

---

## Session End Ritual (mandatory)

At the end of every session or PR:

1. Update `CURRENT_PAIN_LOG.md` with any new observations, failures, unexpected behaviour, or unresolved questions. Append only — never edit existing entries.
2. Confirm the ticket is still aligned to `BRAIN_ARCHITECTURE_ANCHOR.md` and `BRAIN_WORKER_CONTRACT.md`.
3. Commit with the message format: `[Ticket-ID] Alignment to Anchor+Contract: yes — [one sentence summary]`
4. If anything was unclear or felt like potential drift, note it explicitly in `CURRENT_PAIN_LOG.md`.

---

## How to Handle Documentation

- **Never create new markdown files** for active guidance. Add sections to the canonical docs.
- **Archive old files** rather than delete them — they go in `/archive` with a date prefix.
- **Update canonical docs** by adding a one-line change note at the top with date and reason, then making the change.
- **CURRENT_PAIN_LOG.md** is append-only. Date-stamp each entry. Never edit previous entries.

---

## How to Handle Ticket Work

Every ticket must:

1. Open with the alignment statement (Anchor + Contract: yes/no + one sentence)
2. State clearly what files will be touched and what the risk level is
3. Be implemented in the smallest possible increment
4. Have the test suite passing before the ticket is considered done
5. End with a note in `CURRENT_PAIN_LOG.md`

If a ticket feels like it's growing beyond its original scope during implementation — stop, document what you found in `CURRENT_PAIN_LOG.md`, and raise it before continuing. Do not absorb scope drift silently.

---

## What "Additive Only" Means in Practice

- Wrap existing functions — don't rewrite them
- Add new files and modules — don't reorganise existing ones unless the ticket explicitly calls for it
- Extend database schemas with new tables/columns — don't modify existing table structures without explicit migration
- Add new React components — don't refactor existing ones unless the ticket is specifically about that
- When in doubt: add, don't change

---

## Anti-Drift Checklist (run before every code change)

Copy this into every ticket description:

```
[ ] Does this keep workflow definitions and relational linking in the Brain?
[ ] Does the worker remain subordinate (limited sub-orchestration OK, Brain retains veto)?
[ ] Is this making workflows more dynamic/lego-style rather than more domain-specific?
[ ] Does it serve high-level organisation of any project type?
[ ] Is the change additive (not rewriting working systems)?
[ ] Will the test suite still pass after this change?
[ ] Is the Cost Guard still respected?
```

If any box can't be checked: stop and redesign.

---

## For Coding Agents Specifically

You are working on a system where the Brain is the boss. The Brain must stay the boss. If any part of your implementation would move decision-making, relational linking, or permanent state out of the Brain layer and into a worker — that is drift and you must flag it immediately rather than proceeding.

When in doubt: make the Brain do it. Make the Worker report it.

Your commit messages matter. Use the format: `[Ticket-ID] Alignment to Anchor+Contract: yes — [one sentence]`

If you encounter something in the codebase that conflicts with the canonical documents, do not work around it silently. Add an entry to `CURRENT_PAIN_LOG.md` and flag it for review before proceeding.

---

## Documentation Rituals (Post-Sprint 1)

After ANY coding session, follow this update chain:

1. **PHASE_INDEX.md** (.planning/) - Add any new work
   - New features → Add to relevant phase section
   - New files → Add to key-files section
   - New patterns → Add to patterns section

2. **SYSTEM_REFERENCE_V2.md** (root) - Update reference docs
   - Schema changes → Update SQL_SCHEMA_STATE
   - New API endpoints → Update API section
   - New patterns → Add to Architecture Patterns

3. **.planning/codebase/ARCHITECTURE.md** - If architectural
   - New patterns → Add to Pattern Overview
   - New layers → Update Layers section

4. **CURRENT_PAIN_LOG.md** - Log any issues discovered

5. **VERIFICATION_INDEX.md** - If new phase completed

**Tip:** If it's not documented, it doesn't exist. Document first, code second.
