# SPRINT_1_6_FOUNDATION_HARDENING.md
**Status:** 🔴 ACTIVE  
**Goal:** Make the platform actually trustworthy before building on it. Prove every API key hits the provider it is supposed to hit, with evidence from both sides. Confirm the end-to-end worker flow actually persists data correctly. Document the full schema. Audit the REL foundation.  
**Alignment to Anchor + Contract:** All work is diagnostic and hardening only. No new features. No new pipelines. Brain authority and worker subordination not touched.  
**Depends on:** Sprint 1.5 ARCHIVED. Brain-Worker handshake confirmed working end-to-end.  
**Duration:** 2–3 days  
**Output:** A platform you can actually rely on going into Sprint 2.

---

## Pre-Sprint Checklist

- [ ] Read all five canonical docs + this file
- [ ] Check CURRENT_PAIN_LOG.md for open items from Sprint 1.5
- [ ] State alignment: *"Starting Sprint 1.6. Alignment to Anchor + Contract v1.2: yes — diagnostic and hardening only, no new features."*

**Scope boundary:** No new pipelines. No new workflows. No Trust Ladder changes. No UI features. This sprint is purely: prove things work, fix where they don't, document what exists.

---

## Test-Confirm-Proceed Rule (applies to every ticket)

Any sub-step that produces runnable code or a query result is **not complete** until:
1. Martin runs it and pastes the output
2. Agent reviews the output and confirms it proves what it claims to prove
3. Only then does work proceed

Agent does not move forward on assumption. Logs are required.

---

## TICKET 1.6-01: AI Provider Forensics — The Ghost API Problem ✅ COMPLETE

**Priority: BLOCKER**  
**Touch:** `api/agent-execute.js`, `api/_lib/providers.js`  
**Risk:** Low — logging additions only, no logic changes  
**Alignment:** yes — execution reliability is a Brain-layer concern

### Context

Kilo CLI "free balancer" works fine. OpenClaw via Kilo works fine. Brain says "quota exhausted" or "rate limited" but provider dashboards show zero or very few hits. This is not a quota problem — it is a routing or configuration problem. Until we prove exactly what HTTP request Brain is making and what comes back, all provider errors are untrustworthy.

Known suspects:
- Brain might be calling OpenRouter or a gateway *thinking* it is calling Google/Kilo/DeepSeek directly
- The error message "Insufficient credits" from Kilo may be a gateway-level rejection, not a Kilo account problem
- DeepSeek appears in logs but the entry may be a cached or mocked response
- Vercel env vars are confirmed set, but the *values* may not match what is in the provider dashboards (wrong key for wrong env?)

### Steps

**Step 1 — Add forensic HTTP logging to `api/agent-execute.js`**

Add logging before and after every provider HTTP call. Format:

```
[Provider Forensic] Attempting: {provider} / {model}
[Provider Forensic] URL: {exact_url_being_called}
[Provider Forensic] Key prefix: {first_8_chars_of_key}...{last_4_chars}
[Provider Forensic] Response status: {http_status}
[Provider Forensic] Response body snippet: {first_300_chars_of_body}
[Provider Forensic] Classified as: {error_type}
```

Key prefix logging (first 8, last 4 chars) lets you cross-reference against your dashboard without exposing the full key.

> **TCP:** Martin deploys, triggers a workflow step, and pastes the full forensic log. Agent identifies which provider was actually called and what came back.

---

**Step 2 — Cross-reference Brain logs vs provider dashboards**

For each provider in the cascade, check:

| Provider | Brain says | Dashboard shows | Match? |
|---|---|---|---|
| Kilo (minimax:free) | ? | ? | ? |
| Kilo (kilo-auto:free) | ? | ? | ? |
| Mistral | ? | ? | ? |
| Gemini Flash Lite | ? | ? | ? |
| DeepSeek | ? | ? | ? |
| Groq | ? | ? | ? |

Martin fills this table from the forensic logs + provider dashboard screenshots or API usage pages.

> **TCP:** Table completed. Agent reviews — if any provider shows "Brain says it called X but dashboard shows zero hits", that provider's config is broken and must be fixed before proceeding.

---

**Step 3 — Identify the Kilo "free balancer" config**

The Kilo CLI uses a `--free-balancer` or equivalent that routes through Kilo's internal model selection. The Brain currently hits specific Kilo model strings (`minimax/minimax-m2.1:free`, `kilo-auto/free`). These may not be the same routing path as the CLI free balancer.

Check Kilo documentation or support: does the `kilo-auto/free` model string in the API reproduce the same routing as the CLI free balancer? If not, what is the correct API equivalent?

Document the answer in `PROVIDER_CONFIG.md` and update `api/_lib/providers.js` if the model string needs changing.

> **TCP:** Martin confirms the correct Kilo free balancer model string for API use and documents it. Agent reviews before any config changes are made.

---

**Step 4 — Fix any confirmed broken provider configs**

Based on Step 2 findings:
- Wrong API key → update Vercel env var, re-test
- Wrong endpoint → fix in `providers.js`, re-test
- Wrong model string → fix in `providers.js`, re-test
- IP-based blocking (Vercel IPs blocked by provider) → document, remove from cascade, replace with a provider that works from Vercel

> **TCP:** After fixes, re-run the forensic log from Step 1. Every provider in the cascade must either produce a confirmed working call or be documented as "removed — blocked from Vercel IPs" in PROVIDER_CONFIG.md.

---

**Step 5 — Document final working cascade in `PROVIDER_CONFIG.md`**

Update the cascade table with:
- Confirmed working providers (real hits in dashboard)
- Confirmed broken providers (and why)
- The correct Kilo free balancer config for Vercel environments
- Any IP-restriction findings

Add entry to `CURRENT_PAIN_LOG.md` with findings.

**Commit:** `[1.6-01] AI provider forensics — Alignment to Anchor+Contract: yes — every provider call now logged with URL, key prefix, and response body`

---

## TICKET 1.6-02: SQL Schema Audit — Complete Documentation ✅ COMPLETE

**Priority: HIGH**  
**Touch:** `SQL_SCHEMA_STATE.md` only  
**Risk:** Zero — read-only queries, no schema changes  
**Alignment:** yes — documentation discipline per DEVELOPMENT_DISCIPLINE.md

### Context

16 of 39+ tables are documented. Sprint 2 will touch the DB (competition entries, REL links, workflow state). Touching undocumented tables is how silent bugs happen.

### Steps

**Step 1 — Get the actual table list**

Run on live TiDB:
```sql
SHOW TABLES;
SELECT COUNT(*) FROM information_schema.tables 
WHERE table_schema = DATABASE();
```

Paste full output. This is the authoritative count, not the estimated 39+.

> **TCP:** Martin pastes full table list. Agent identifies which tables are undocumented.

---

**Step 2 — DESCRIBE every undocumented table**

For each table not in `SQL_SCHEMA_STATE.md`:
```sql
DESCRIBE table_name;
SHOW CREATE TABLE table_name;
SELECT COUNT(*) FROM table_name;
```

The row count tells us if a table is active (has data) or orphaned (always empty).

> **TCP:** Martin runs and pastes results for each undocumented table. Agent drafts the documentation entry for each.

---

**Step 3 — Document all tables in `SQL_SCHEMA_STATE.md`**

For each undocumented table, add:
- Purpose (one sentence)
- Column list with types
- JSON column structures if any
- Approximate row count (active vs orphaned)
- Foreign key relationships (even if not enforced)

Flag any tables that appear to be duplicates or unused as "CANDIDATE FOR ARCHIVE — no data, purpose unclear" — do NOT delete.

---

**Step 4 — Verify JSON column handling is correct throughout**

The TiDB JSON rule from existing docs: TiDB returns JSON columns as JavaScript objects, not strings. The `JSON.parse([object Object])` bug was fixed in Sprint 1.5 for `job_queue`. Verify no other tables with JSON columns have the same issue in the API layer.

```sql
-- Find all JSON columns
SELECT table_name, column_name 
FROM information_schema.columns 
WHERE table_schema = DATABASE() 
AND data_type = 'json';
```

Cross-reference with `api/data.js` and other handlers — confirm each JSON column is handled correctly (type-check before parsing).

> **TCP:** Martin pastes the JSON column list. Agent identifies any handlers that need the type-check fix.

**Commit:** `[1.6-02] SQL schema audit complete — all tables documented in SQL_SCHEMA_STATE.md`

---

## TICKET 1.6-03: REL Foundation Audit ⚠️ IN PROGRESS

**Priority: HIGH**  
**Touch:** `workflows.js`, `trustLadder.js`, then REL system unification  
**Risk:** Low  
**Alignment:** yes — Brain owns relational realisation per Anchor §4

### Context

The REL entity graph (`rel_entities`, `rel_entity_links`, `rel_entity_tags`) was built in Sprint 0 and exercised in Sprint 1.5. Audit confirmed entity creation works but found trust aggregation broken and TWO disconnected tagging systems.

### Phase 1 — SQL Baseline + Trust Fix ✅ COMPLETE (2026-04-06)

**SQL Baseline Results:**
- `rel_entities`: 108 file entities, ALL status='complete' ✅
- `rel_entity_links`: 364 links (129 generated_by, 127 output_from, 108 part_of) ✅
- Zero orphan entities ✅
- All tasks have `workflow_instance_id` + `workflow_step_id` populated ✅
- `trust_events`: 10 rows (gates approved/resumed) ✅
- `workflow_trust`: **0 rows** ❌ → FIXED

**Trust Ladder Fix (committed `af5e5f6`):**
- Root cause: `executeWorkflow()` in `workflows.js` never called `initWorkflowTrust()`
- Fix 1: `workflows.js` — added import + call to `initWorkflowTrust(db, template_id, project_id)`
- Fix 2: `trustLadder.js` — defensive auto-init in `recordGateDecision()` if row missing
- Verified: `workflow_trust` now returns row with run_count=1, approval_count=1

### Phase 2 — REL System Unification 🔴 NOT STARTED (Plan Ready)

**Critical Finding:** Codebase has TWO completely disconnected tagging/linking systems:

**System A — User-Facing Tags/Meta (built, NEVER USED — all 0 rows):**
- `tags` table — user-created tags with name, color, category → 0 rows
- `entity_tags` table — polymorphic: (entity_type, entity_id) → tag_id → 0 rows
- `entity_links` table — polymorphic: (source_type/id → target_type/id) → 0 rows
- `file_metadata` table — per-file: category, status, custom_fields → 0 rows
- Handler: `api/_lib/handlers/entities.js` — full CRUD for tags, entity-tags, links
- Handler: `api/_lib/handlers/files.js` — full CRUD for file_metadata
- UI Hook: `src/hooks/useMetadata.js` — metadata management + AI suggestions

**System B — REL Entity Graph (working, ONLY for workflow outputs):**
- `rel_entities` — URI-keyed entities → 108 rows
- `rel_entity_links` — directed edges → 364 rows
- `rel_entity_tags` — tags on URI entities → 0 rows
- Functions: `src/entityGraph.js` (8 graph functions), `api/_lib/relTracking.js`

**The Gap:** Nothing connects them. User tags → System A. Workflow outputs → System B.

**Plan — 3 Bridge Points:**

**Bridge 1: ALL project files → REL entities on creation**
- Create `ensureFileEntity(db, projectId, filePath)` helper in `relTracking.js`
- Call from: file upload, staging→fixed (`staging.js` moveToFolder), manual create
- Creates `rel_entities` row + `part_of` link to project
- Files: `api/_lib/relTracking.js`, `api/_lib/handlers/staging.js`, `api/_lib/handlers/files.js`

**Bridge 2: User tags ↔ REL entity tags (bidirectional)**
- When user tags via UI → also write to `rel_entity_tags`
- When workflow tags via `applyFileMetadata()` → also write to `entity_tags` + `tags`
- Files: `api/_lib/handlers/entities.js`, `api/_lib/relTracking.js`

**Bridge 3: file_metadata → REL entity metadata**
- When file_metadata saved → also update `rel_entities.metadata` with category/status
- Files: `api/_lib/handlers/files.js`

**What This Enables:**
- ALL project files visible in REL graph (brand docs, email lists, style guides, not just workflow outputs)
- Tags visible in both UI and graph queries
- Staging items enter REL when sorted into project folders
- Workflows can query REL for context ("give me all entities tagged brand-voice")
- `getLineage()`, `getDependencies()`, `queryGraph()` work across ALL project assets

### Phase 2 Verification

```sql
-- All project files should be REL entities
SELECT COUNT(*) FROM rel_entities WHERE type='file';
SELECT COUNT(*) FROM project_files WHERE deleted_at IS NULL;
-- These counts should match

-- Tags should appear in both systems
SELECT COUNT(*) FROM entity_tags;
SELECT COUNT(*) FROM rel_entity_tags;
```

**Commit:** `[1.6-03] REL unification — bridge user tags/metadata to REL graph, register all project files as entities`

---

### ORIGINAL Steps 1-4 (reference, completed/superseded)

**Step 1 — Query what the Sprint 1.5 workflow actually wrote**

```sql
-- How many entities were created?
SELECT COUNT(*), entity_type, status 
FROM rel_entities 
GROUP BY entity_type, status;

-- How many links were created?
SELECT COUNT(*), relation_type 
FROM rel_entity_links 
GROUP BY relation_type;

-- Any orphans (entities with no links)?
SELECT e.uri, e.entity_type, e.status, e.created_at
FROM rel_entities e
LEFT JOIN rel_entity_links l ON e.uri = l.source_uri OR e.uri = l.target_uri
WHERE l.id IS NULL;

-- Check the generated_by links (should exist for every worker output)
SELECT COUNT(*) FROM rel_entity_links WHERE relation_type = 'generated_by';
```

> **TCP:** Martin pastes full query results. Agent assesses whether the REL graph is being populated as designed.

---

**Step 2 — Verify `entityGraph.js` functions work correctly end-to-end**

From the Sprint 1.5 YouTube pipeline run (the one that completed all 12 steps):
- Was `createNode()` called for each step's proposed entities?
- Was `realizeNode()` called after worker confirmed success?
- Were `linkNodes()` calls made with correct relation types?

Cross-reference the worker callback logs from Sprint 1.5 with the REL entity query results from Step 1. If the 12-step workflow ran but `rel_entities` is empty or nearly empty, the UAB's `realiseProposedEntities()` function is not firing correctly.

> **TCP:** Martin cross-references logs vs query results. Agent identifies any gaps in the realisation chain.

---

**Step 3 — Verify task records are written to `tasks` table with correct metadata**

This covers the concern raised: *"ensure all tasks are added into the DB properly and tagged ready for REL data."*

```sql
-- Check tasks from Sprint 1.5 workflow run
SELECT id, title, assignee_type, assignee_id, status, 
       workflow_instance_id, workflow_step_id, created_at
FROM tasks 
WHERE created_at > '2026-04-05'
ORDER BY created_at DESC
LIMIT 20;

-- Check if workflow steps are creating tasks with correct linkage
SELECT wi.id, wi.status, wi.current_step_index,
       COUNT(t.id) as task_count
FROM workflow_instances wi
LEFT JOIN tasks t ON t.workflow_instance_id = wi.id
GROUP BY wi.id, wi.status, wi.current_step_index
ORDER BY wi.created_at DESC
LIMIT 10;
```

> **TCP:** Martin pastes results. Agent identifies if tasks are being created, linked to workflow instances, and tagged correctly.

---

**Step 4 — Fix any confirmed gaps in entity or task creation**

Based on Steps 1-3 findings, fix the specific function that is not writing data. Options:

- If `realiseProposedEntities()` is not firing: check UAB callback handler — the function call may be conditional and the condition is not being met
- If `tasks` records are missing `workflow_instance_id`: check the task creation call in the runner — the field may not be being passed
- If `rel_entity_links` is empty: check that `linkNodes()` is being called with valid URIs (both source and target must exist in `rel_entities` before a link can be created)

Every fix is targeted and minimal. No refactoring.

> **TCP:** After fixes, re-run queries from Steps 1 and 3. Confirm data is now being written. Paste new results.

**Commit:** `[1.6-03] REL foundation audit — Alignment to Anchor+Contract: yes — entity and task creation verified, gaps fixed`

---

## TICKET 1.6-04: Execution Strategy Documentation Lock

**Priority: MEDIUM**  
**Touch:** `BRAIN_ARCHITECTURE_ANCHOR.md` (addendum only), `SYSTEM_REFERENCE.md`  
**Risk:** Zero  
**Alignment:** yes — architecture clarity prevents drift in Sprint 2

### Context

The execution philosophy has emerged from Sprint 1.5 experience but is not formally documented:
- Brain does: orchestration, gates, simple text analysis, UI gates
- Worker does: research (heavy lifting), content generation, file operations, asset work
- Reason: free-tier Brain AI exhausts quickly on heavy steps; Worker via Kilo free balancer is more reliable for sustained generation

This needs to be locked in writing so Sprint 2 pipeline ports make consistent decisions.

### Steps

**Step 1 — Add execution philosophy section to `SYSTEM_REFERENCE.md`**

Add to §12 (Workflow Template Format) or as a new §13:

```
## Execution Philosophy (Locked Sprint 1.6)

Brain executes:
- Trust gates and human approval steps
- Simple classification or routing decisions (<500 tokens)  
- Workflow state management
- Any step that needs access to the REL graph or UI

Worker executes:
- Research and information gathering
- Content generation (scripts, storyboards, copy)
- Asset operations (downloading, file writing)
- Any step requiring sustained AI work (>1000 tokens typical)
- Any step requiring CLI tools, browser, or local file access

Rationale: Vercel serverless cold starts + free-tier AI quota exhaustion
make Brain unreliable for heavy steps. Worker runs sustained workloads
without these constraints.
```

**Step 2 — Add one anti-drift guardrail to `BRAIN_ARCHITECTURE_ANCHOR.md` §9**

Add to the anti-drift checklist:

```
5. Does this step assignment match the execution philosophy? 
   Heavy AI work → Worker. Gates and orchestration → Brain.
```

**Step 3 — Update Competition Hunter and B2B Outreach JSON stubs**

Before Sprint 2 ports these workflows, pre-classify each step as Brain or Worker using the philosophy above. Add this as a comment block at the top of each workflow file so Sprint 2 has a starting point.

**Commit:** `[1.6-04] Execution strategy locked — Alignment to Anchor+Contract: yes — Brain/Worker philosophy documented`

---

## Sprint 1.6 Validation Checkpoint

All of the following must be true before declaring Sprint 1.6 complete:

- [ ] Every provider in the cascade either has confirmed real hits in its dashboard, or is documented as "removed — broken from Vercel" with a reason
- [ ] The Kilo free balancer correct API config is documented in `PROVIDER_CONFIG.md`
- [ ] Every table in the live TiDB database is documented in `SQL_SCHEMA_STATE.md`
- [ ] REL entity creation is confirmed working (or fixed and confirmed) with query evidence
- [ ] Task records from workflow runs include correct `workflow_instance_id` and step linkage
- [ ] Brain/Worker execution philosophy is documented and locked
- [ ] `CURRENT_PAIN_LOG.md` updated with findings from every ticket
- [ ] Every commit has the alignment statement

**When complete:** Update `ROADMAP.md` — Sprint 1.6 → ARCHIVED, Sprint 2 → ACTIVE. Write the full Sprint 2 detailed tickets based on what 1.6 revealed.

---

## What Sprint 1.6 Is NOT

- Not fixing the provider exhaustion problem permanently (that is Sprint 2 + paid keys decision)
- Not building the Workflow Builder UI
- Not porting any pipelines
- Not adding any new database tables
- Not touching the Trust Ladder

One goal: prove the foundation is real, documented, and reliable.
