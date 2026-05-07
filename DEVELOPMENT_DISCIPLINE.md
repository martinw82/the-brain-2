# DEVELOPMENT_DISCIPLINE.md

**Version:** 1.0 — April 2026  
**Status:** Mandatory operating manual for anyone touching the Spine codebase.

---

## Read This First (in order, every session)

1. `AGENTS.md` — agent protocol + project purpose
2. `DEVELOPMENT_DISCIPLINE.md` — this file, sections 1-5 (workflow rules)
3. `.planning/CURRENT_STATE.md` — single source for "what just happened / what now"
4. `.planning/PAIN_LOG.md` — scan only the top ≤5 active issues (ignore historical)
5. (Optional) `.planning/X1-TICKETS.md` — only when picking next ticket
6. `git log --oneline -10` — verify recent commits

Do NOT read CHRONOLOGICAL.md, STATE.md, PHASE_INDEX.md, or any file under `.planning/phases/` unless specifically debugging history.

---

## Starting the Development Environment

Two processes must be running for full-stack development:

| Process                                                 | Port | Command           |
| ------------------------------------------------------- | ---- | ----------------- |
| **API server** (Express wrapper around Vercel handlers) | 3100 | `./run-server.sh` |
| **Frontend dev server** (Vite)                          | 5173 | `npm run dev`     |

**Important:** Do NOT run `node api/data.js` directly — it's a serverless function handler, not a standalone HTTP server. Use `./run-server.sh` which loads environment variables from `.env` and starts `scripts/local-server.js`.

**If port 3100 is already in use:**

```bash
pkill -f "node scripts/local-server.js"
./run-server.sh
```

**One-terminal convenience (concurrent):**

```bash
npm run dev:all   # if available; otherwise use two terminals
```

**Verify API is up:**

```bash
curl http://localhost:3100/api/health
# Expected: {"status":"ok","mode":"local",...}

---

## Pre-commit Hooks

Husky enforces two checks on every `git commit`:

1. **Format check** — Runs `npm run format:check` (Prettier). Commit is rejected if code is not formatted. Fix with `npm run format`.
2. **Secret scanning** — `detect-secrets` scans staged files against the baseline (`.secrets.baseline`). False positives can be audited via `npx detect-secrets audit .secrets.baseline`.

Baseline whitelists safe files (`.env.example`, test fixtures, logs). CI/CD runs these same checks; commits that pass locally will not fail remotely.

---

## Read Before Every Session (continued)

During **any** coding, debugging, or exploration session:

- If you discover any **undocumented code, feature, addition, removal, schema change, or discrepancy** (e.g. table count mismatch, new hook, changed behaviour, missing migration, unexpected file, etc.)
- You must **immediately stop** and document it in `.planning/PAIN_LOG.md` with:
  - Exact location (file + line number if possible)
  - What was found vs what was expected
  - Potential impact on Anchor / Contract / relational model
- **Assess the impact before continuing work.**
- Only after documenting and assessing may you proceed.

This rule applies to every human developer, coding agent, and AI assistant working on this codebase. Skipping it is considered drift and must be corrected immediately. There are no exceptions — not even for "minor" discrepancies. Minor undocumented changes compound into major drift.

---

## Our Canonical Documents

These are the only living documentation files that matter:

| File | Purpose |
|------|---------|
| `AGENTS.md` | How AI agents work this project |
| `DEVELOPMENT_DISCIPLINE.md` | This file — how to work |
| `REF_DOCS/00-INDEX.md` | Primary documentation hub (links to all reference) |
| `REF_DOCS/SYSTEM_REFERENCE_V3.md` | System overview (stack, patterns, schema) |
| `REF_DOCS/API_REFERENCE_V3.md` | API endpoints and contracts |
| `REF_DOCS/REL_DICTIONARY_V3.md` | REL entity model and domains |
| `REF_DOCS/DEVELOPER_GUIDE_V3.md` | Run, migrate, test, release procedures |
| `REF_DOCS/TICKETLIST_V3.md` | Deferred backlog reference (historical) |
| `REF_DOCS/CTXO_AUDIT_SUMMARY.md` | Codebase health and symbol importance |
| `CODE_ATLAS.md` | Feature-to-implementation mapping (living dictionary) |
| `.planning/CURRENT_STATE.md` | Current mission snapshot (last completed, active ticket, next, open issues) |
| `.planning/PAIN_LOG.md` | Observations, failures, known issues (append-only) |
| `.planning/DEV_LOG.md` | Full session history (append-only) |
| `.planning/TICKET_ACTIVE.md` | Current working ticket (if present) |
| `.planning/X1-TICKETS.md` | Active X1 backlog table and status |
| `.planning/TICKET_ARCHIVE/` | Completed ticket archives (reference) |
| `BRAIN_ARCHITECTURE_ANCHOR.md` | Immutable vision and guardrails |
| `BRAIN_WORKER_CONTRACT.md` | Brain/Worker handshake protocol |

**Everything else is archived.** If you need historical context, check `ARCHIVE/` (preserved old docs). Do not create new `.md` files unless content genuinely belongs in one of the canonical documents above.

---

## How to Use the Roadmap and Phase Files

The active deferred backlog is now in `REF_DOCS/TICKETLIST_V3.md` (X1 tickets). Historical roadmaps (`ROADMAP.md`, `ROADMAP_V2.md`) are archived for reference; do not edit them.

Each X1 ticket lives in `.planning/phases/X1-cleanup-deferred-work/`. When a ticket is active, its file contains full acceptance criteria and scope. When completed, mark DONE in `REF_DOCS/TICKETLIST_V3.md` and update `.planning/STATE.md` accordingly.

---

## Session Start Ritual (mandatory)

Every new session — whether you're a human developer, a coding agent, or a developer starting a fresh conversation — must begin:

1. Read `AGENTS.md` (if you're an agent) or `REF_DOCS/00-INDEX.md` (if you're a developer) to understand current system state.
2. Read `.planning/SESSION.md` — last session summary.
3. Check `.planning/PAIN_LOG.md` for any unresolved issues.
4. Check `REF_DOCS/TICKETLIST_V3.md` — current active backlog.
5. Check `.planning/PHASE_INDEX.md` — phase registry.
6. Check `git log --oneline -10` — verify recent commits.

State the alignment: _"[Ticket-ID] Alignment to Anchor+Contract: yes — [one sentence summary]."_

If you're a coding agent starting a new session, paste the canonical documents into your context. Do not rely on memory of previous sessions.

---

## Session End Ritual (mandatory)

At the end of every session or PR:

1. Update `.planning/PAIN_LOG.md` with any new observations, failures, unexpected behaviour, or unresolved questions. Append only — never edit existing entries.
2. Update `.planning/CHRONOLOGICAL.md` with session summary:
   - Date and what was done
   - Files changed
   - Next steps
3. Update `.planning/SESSION.md` with 1-liner for next session
4. Update `.planning/STATE.md` if phase/ticket changed
5. Confirm the ticket is still aligned to `BRAIN_ARCHITECTURE_ANCHOR.md` and `BRAIN_WORKER_CONTRACT.md`.
6. Commit with the message format: `[Ticket-ID] Alignment to Anchor+Contract: yes — [one sentence summary]`
7. If anything was unclear or felt like potential drift, note it explicitly in `.planning/PAIN_LOG.md`.

---

## How to Handle Documentation

- **Never create new markdown files** for active guidance. Add sections to the canonical docs.
- **Archive old files** rather than delete them — they go in `.planning/temp/old/` with a date prefix.
- **Update canonical docs** by adding a one-line change note at the top with date and reason, then making the change.
- **`.planning/PAIN_LOG.md`** is append-only. Date-stamp each entry. Never edit previous entries.
- **`.planning/CHRONOLOGICAL.md`** is append-only. Date-stamp each entry. Never edit previous entries.

## How to Handle Ticket Work

Every ticket must:

1. Open with the alignment statement (Anchor + Contract: yes/no + one sentence)
2. State clearly what files will be touched and what the risk level is
3. Be implemented in the smallest possible increment
4. Have the test suite passing before the ticket is considered done
5. End with a note in `.planning/PAIN_LOG.md`

If a ticket feels like it's growing beyond its original scope during implementation — stop, document what you found in `.planning/PAIN_LOG.md`, and raise it before continuing. Do not absorb scope drift silently.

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

If you encounter something in the codebase that conflicts with the canonical documents, do not work around it silently. Add an entry to `.planning/PAIN_LOG.md` and flag it for review before proceeding.

---

## Documentation Update Chain (Post-Session)

After ANY coding session, follow this update chain in order:

1. **`.planning/PAIN_LOG.md`** - Log any issues discovered (append-only)
2. **`.planning/CHRONOLOGICAL.md`** - Add session summary (append-only)
3. **`.planning/SESSION.md`** - Update with next session pickup (1-liner)
4. **`.planning/STATE.md`** - Update if position changed
5. **`.planning/PHASE_INDEX.md`** - Add any new work
   - New features → Add to relevant phase section
   - New patterns → Add to patterns section
6. **`.planning/phases/{name}/`** - Create/update plan/summary files

**Tip:** If it's not documented, it doesn't exist. Document first, code second.

---

## Deprecated Imports Removed (U1-04-14)

During the cleanup of `src/TheBrain.jsx` under ticket U1-04-14, the following imports were removed because they are no longer used anywhere in the codebase. They are documented here for traceability and potential future restoration.

**From `./utils/constants.js`:**

- `BREAKPOINTS` — replaced by `useBreakpoint` hook responsive values
- `BUIDL_VERSION` — version constant no longer referenced
- `REVENUE_TARGET` — income target constant (default 3000)
- `BUIDL_PHASES` — phases data moved to `workflows.js`
- `STANDARD_FOLDER_IDS` — replaced by `STANDARD_FOLDERS` array of folder objects
- `ITEM_TAGS` — old tag category constants
- `REVIEW_STATUSES` — replaced by inline status checks
- `STATUS_MAP` — replaced by component logic

**From `./components/UI/SmallComponents.jsx`:**

- `AreaPill` — UI not used
- `TagPill` — superseded by tag components in panels
- `Dots` — loading indicator replaced
- `HealthBar` — health display now inline in project cards
- `BadgeStatus` — status badges replaced by other UI

**From `./components/Modals/KeyboardShortcutsModal.jsx`:**

- `SHORTCUTS` (named export) — shortcuts data now defined in modal component itself

**From `./sync.js`:**

- `sync` function — sync logic moved to `useDataSync` hook

**From `./components/BootstrapWizard.jsx`:**

- `BootstrapWizard` component — replaced by `OnboardingWizard`

These imports may be reinstated if future features require them. Any re-addition should be preceded by a review of current codebase patterns.

---

## Smart Dump Operations (S2)

### Running the Synthesis Worker Manually

Process all pending Chats:

```bash
node -e "require('./src/synthesisWorker').runSynthesisWorker(require('./src/db').getDb())"
```

Process a specific Chat:

```bash
node scripts/run-synthesis.js --uri=chat:uuid
```

The worker respects per-user settings and daily cost caps. Check `logs/synthesis.log` for detailed output.

### Schema Migration (S2-00)

The S2 Phase 0 migration adds required columns and tables. Run once (idempotent):

```bash
node scripts/migrate-s2-phase0.js
```

This creates:
- `estimated_cost_usd` on `synthesis_audit`
- Indexes on `rel_entities` (`confidence`, `user_id`)
- Tables: `synthesis_chunks`, `synthesis_audit`, `deduplication_log`, `entity_contradictions`

### Cost Cap Tuning

Each user can set daily spend limit via Smart Dump Settings (`smart-dump-settings` endpoint or UI). System-wide default is $5.00. When the day's accumulated `estimated_cost_usd` from `synthesis_audit` reaches the cap, the worker skips further batches until next day.

To adjust: edit user settings, or change `DEFAULT_SETTINGS.daily_cost_cap_usd` in `src/lib/settingsSchema.js`.

### Observability

- **Dashboard widget:** `SynthesisStatusWidget` shows pending count, review queue, last run, today's cost.
- **Logs:** `logs/synthesis-llm.jsonl` (LLM I/O), console logs for phases.
- **Database:** Query `synthesis_audit` for runs; `synthesis_logs` for per-Chat debug.

### Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Chat stuck in `processing` for >5 min | Worker crashed or network issue | Check logs; restart worker process; ensure LLM provider keys present |
| No entities extracted | LLM parse error → `parse_error` status; check `synthesis_llm.jsonl` for raw output | Adjust prompt or provider; verify JSON format |
| Duplicate entities appear | Dedup thresholds too high or data mismatch | Verify `deduplication_log`; adjust `dedup_window_days` or similarity thresholds in code |
| Cost cap exceeded unexpectedly | `estimated_cost_usd` per chunk $0.002 but actual provider cost higher | Lower batch size; reassess provider choice; update cost model |
| Contradictions not flagged | Contradiction detection disabled in settings | Toggle `enable_contradiction_detection` |

---

## Utility Scripts Organization (X1-18)

All command-line utilities and maintenance scripts are centralized under `scripts/`:

| Directory | Purpose |
|-----------|---------|
| `scripts/db/` | Database inspection, validation, cleanup, and query utilities |
| `scripts/maintenance/` | Project bootstrapping, backfills, migrations, seeding |
| `scripts/dev/` | Development and test utilities (`check-*`, `test-*.js`) |
| `scripts/checks/` | Health/status checks and token retrieval |

This replaces scattered one-off scripts previously found at the repository root. Runtime artifacts (`logs/`, `*.pid`, `session-token.txt`, `the-brain.db`) are gitignored and cleaned periodically.

---

_End of DEVELOPMENT_DISCIPLINE.md additions (S2-07)_

