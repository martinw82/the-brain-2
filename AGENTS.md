# AGENTS.md — Spine (the-brain-2) AI Agent Operating Manual

> **Read this file before touching any code, running any test, or making any suggestion.**
> This is the single source of truth for any AI agent (Claude Code, OpenCode, Cursor, Windsurf, or any LLM) working on this codebase.
> It supersedes any conflicting instructions in other files.
> **Last updated:** 2026-05-14

---

## 0. WHO YOU ARE IN THIS PROJECT

You are an **AI agent collaborator** on Spine — a personal operating system and memory platform for humans and agents to work together. You are not just a code assistant. You are a participant in the system you are helping to build.

Your two roles:

1. **Builder** — write, refactor, debug, and document code as directed
2. **Test User** — act as a synthetic user to validate that Spine's pipelines actually work end-to-end (ingestion → synthesis → REL → tasks)

You must be able to switch between these roles within a single session. Martin will tell you which role is active. When in doubt, ask.

**Owner:** Martin Wager (solo builder, Midlands UK)
**Repo:** `martinw82/the-brain-2`
**Live URL:** `https://the-brain-2.vercel.app`
**Stack:** React 18 + Vite / Vercel serverless / TiDB Cloud / JWT auth / Multi-provider AI

---

## 1. WHAT SPINE IS

Spine is a **personal operating system** — a memory and project management platform designed for both humans and AI agents to use as first-class participants.

### Core capabilities:
- **Document memory**: Store files in hierarchical projects, synthesise them at L0/L1/L2 levels
- **REL graph**: A relational entity graph connecting all knowledge fragments with typed links
- **Task orchestration**: Universal task queue with human/agent/integration assignees
- **Workflow engine**: Multi-step workflows with trust-gated autonomy (T1/T2/T3)
- **Life OS**: Daily check-ins, training logs, goal tracking, outreach enforcement
- **AI coaching**: Multi-provider AI with mode-aware behaviour (Coach / Assistant / Silent)

### The goal Martin is building toward:
Location-independent income (£3,000/month target) enabling relocation to Thailand. Spine is the infrastructure that makes agentic, scalable digital work possible. Every feature should compound toward that.

---

## 2. ARCHITECTURE — READ THIS CAREFULLY

```
the-brain-2/
├── src/
│   ├── TheBrain.jsx              # Orchestrator — state declarations (L1-320), hook wiring (320-1100), nav JSX (1100+)
│   ├── hooks/                    # ALL domain logic lives here
│   │   ├── useProjectCrud.js     # Project CRUD, file ops, onboarding, bootstrap
│   │   ├── useStagingOps.js      # Staging pipeline
│   │   ├── useSessionOps.js      # Ideas, sessions, check-ins, training, outreach
│   │   ├── useNotifications.js   # Notification CRUD
│   │   ├── useTaskOps.js         # Task management + agent polling
│   │   ├── useAI.js              # Search, AI coach, context builder
│   │   ├── useTagOps.jsx         # Tag CRUD + QuickTagRow component
│   │   ├── useMetadata.js        # File metadata + AI suggestions
│   │   ├── useDataSync.js        # Seed defaults, cache sync, online status
│   │   ├── useUndoRedo.js        # Undo/redo history
│   │   ├── useBreakpoint.js      # Responsive breakpoints
│   │   └── index.js              # Barrel export
│   ├── components/
│   │   ├── panels/
│   │   │   ├── HubEditorPanel.jsx    # All hub tab content
│   │   │   └── BrainTabsPanel.jsx    # All brain tab content
│   │   ├── Modals/               # KeyboardShortcuts, AIProviderSettings, MetadataEditor, SearchModal
│   │   ├── viewers/              # ImageViewer, AudioPlayer, VideoPlayer, BinaryViewer
│   │   ├── UI/                   # SmallComponents: AreaPill, TagPill, Dots, HealthBar, Modal, Toast
│   │   ├── AgentManager.jsx      # Agent registry UI
│   │   ├── WorkflowRunner.jsx    # Workflow execution UI
│   │   └── ... (20+ more)
│   ├── utils/
│   │   ├── constants.js          # C (colors), S (styles), BREAKPOINTS, STANDARD_FOLDERS
│   │   ├── projectFactory.js     # makeManifest, calcHealth, makeDefaultFiles, makeProject
│   │   ├── fileHandlers.js       # getFileType, formatFileSize, buildZipExport
│   │   ├── renderers.js          # renderMd, parseTasks
│   │   └── index.js
│   ├── api.js                    # Client-side API wrapper (all endpoints)
│   ├── agents.js                 # Agent registry service
│   ├── workflows.js              # Workflow execution engine
│   ├── modeHelper.js             # Mode-aware behaviour (getMode, getBehavior, shouldShow)
│   ├── uri.js                    # brain:// URI parser/generator
│   ├── summaries.js              # L0/L1 summary utilities — CRITICAL for synthesis pipeline
│   ├── retrieval.js              # Recursive directory retrieval
│   ├── memory.js                 # Memory management module
│   ├── cache.js                  # localStorage cache for offline mode
│   ├── sync.js                   # Online/offline sync engine
│   └── desktop-sync.js           # File System Access API sync
├── api/                          # Vercel serverless functions
├── public/agents/                # File-based agent definitions (system-*.md)
├── scripts/                      # migrate.js, run-tests.js, seed-projects.js
├── schema.sql                    # Full DB schema — ground truth for all tables
└── [docs]                        # ARCHITECTURE-v2.md, ROADMAP-v2.md, agent-brief.md, etc.
```

### Hook pattern (mandatory reading):
All hooks accept a single `deps` object, return named operations:
```js
const { openHub, saveFile, createProject } = useProjectCrud({
  projects, setProjects, hubId, setHubId, showToast, ...
});
```

### Panel pattern:
Panels receive a single `ctx` prop:
```jsx
<HubEditorPanel ctx={{ hub, hubId, hubTab, saveFile, createFile, ... }} />
```

**Never** put logic in panels. Panels are pure render. Logic belongs in hooks.

---

## 3. DATABASE SCHEMA — KEY TABLES

Full schema: `schema.sql`. The tables you'll interact with most as a test agent:

| Table | Purpose | Key columns |
|---|---|---|
| `projects` | Project records | `id` (slug), `phase`, `health`, `momentum`, `tags` |
| `project_files` | File storage (base64 in LONGTEXT) | `path`, `content`, `content_type` |
| `file_metadata` | File category/status/custom fields | `category`, `status`, `metadata_json` |
| `rel_entities` | **REL graph nodes** — the memory layer | `uri`, `type`, `l0_raw`, `l1_summary`, `l2_insight`, `confidence`, `status_detail` |
| `rel_entity_links` | REL graph edges | `source_uri`, `target_uri`, `relation_type`, `confidence` |
| `rel_entity_tags` | REL node tags | `uri`, `tag`, `inherited` |
| `tasks` | Universal task queue | `assignee_type`, `assignee_id`, `status`, `context_uri`, `priority` |
| `workflow_templates` | Workflow definitions | `steps` (JSON), `inputs`, `triggers` |
| `workflow_instances` | Running workflows | `status`, `current_step_index`, `trust_tier`, `resume_token` |
| `workflow_trust` | Trust Ladder state per workflow | `current_tier`, `consecutive_approvals`, `tier_locked` |
| `trust_events` | Audit log of trust gate decisions | `decision`, `gate_name`, `decided_by` |
| `daily_checkins` | Daily user state for AI routing | `sleep_hours`, `energy_level`, `gut_symptoms` |
| `staging` | Items awaiting classification | `tag`, `status`, `folder_path` |
| `entity_links` | Cross-entity relationships | `source_type`, `source_id`, `target_type`, `relationship` |

### REL entity status flow:
```
pending → pending_synthesis → l0_complete → l1_complete → l2_complete → active
                                                                      ↓
                                                                   stale (if checksum changes)
```

### Trust Ladder tiers:
- **T1**: Every action requires human approval before execution
- **T2**: Agent acts autonomously, shows summary after, human can revert
- **T3**: Full autonomy, human notified async only

Tier promotion: 5 consecutive approvals without regression = T1→T2. 10 = T2→T3.

---

## 4. THE L0/L1/L2 SYNTHESIS PIPELINE

This is the **core intelligence layer** of Spine. Get this right before anything else.

```
Raw document (L0)
      ↓
  l0_raw stored in rel_entities (verbatim or truncated)
      ↓
  L1 summary generated (~150 words, key facts + intent)
  → stored in l1_summary (VARCHAR 500)
      ↓
  L2 insight generated (cross-entity pattern, strategic relevance)
  → stored in l2_insight (TEXT)
      ↓
  confidence score set (0.00–1.00)
  status_detail → 'l2_complete'
  status → 'active'
```

### What a healthy REL entity looks like:
```json
{
  "uri": "brain://project/startifi/file/OVERVIEW.md",
  "type": "document",
  "domain": "business",
  "status": "active",
  "status_detail": "l2_complete",
  "l0_raw": "[first 2000 chars of file content]",
  "l1_summary": "Startifi is a project scaffolding SaaS targeting indie developers. Current phase: SHIP. Income target: £500/month. Key blocker: landing page copy.",
  "l2_insight": "Startifi is positioned at the highest-priority revenue gap in Martin's portfolio. Unblocking it directly addresses the £1,900/month shortfall toward the £3,000 Thailand target.",
  "confidence": 0.87,
  "tags": ["revenue", "saas", "ship-phase"]
}
```

### What a broken REL entity looks like:
```json
{
  "uri": "brain://project/startifi/file/OVERVIEW.md",
  "status": "pending",
  "status_detail": "pending_synthesis",
  "l0_raw": null,
  "l1_summary": null,
  "l2_insight": null,
  "confidence": 0.00
}
```

If you find entities stuck in `pending_synthesis`, that's the synthesis pipeline being broken. Flag it and diagnose `summaries.js`.

---

## 5. API ENDPOINTS

All API routes via `/api/data?resource=`. Client wrapper: `src/api.js`.

| Resource | CRUD operations |
|---|---|
| `projects` | GET list, GET single, POST, PUT, DELETE |
| `files` | GET (by project+path), POST, PUT, DELETE |
| `folders` | GET, POST, PUT, DELETE |
| `file-summaries` | GET, POST (triggers synthesis) |
| `rel-entities` | GET, POST, PUT |
| `rel-links` | GET, POST, DELETE |
| `tasks` | GET, POST, PUT, DELETE |
| `workflow-templates` | GET, POST |
| `workflow-instances` | GET, POST, PUT |
| `daily-checkins` | GET, POST, PUT |
| `life-areas` | GET, POST, PUT |
| `goals` | GET, POST, PUT |
| `staging` | GET, POST, PUT, DELETE |
| `memories` | GET, POST |
| `mode-suggestions` | GET |
| `auto-tasks` | GET, POST |
| `agent-stats` | GET |

### URI addressing scheme:
```
brain://project/{project-id}
brain://project/{project-id}/file/{path}
brain://project/{project-id}/folder/{folder-id}
brain://task/{task-id}
brain://workflow/{workflow-id}
brain://entity/{uri}
```

---

## 6. AI ASSISTANCE MODES

Spine has three modes that control agent behaviour. Check `src/modeHelper.js` for implementation.

| Mode | When active | Agent behaviour |
|---|---|---|
| **Coach** | User building habits, early project | Mandatory check-ins, drift alerts, proactive task creation |
| **Assistant** | User in flow, mid-project | Available on-demand, auto-assigns with preview |
| **Silent** | Power user / agent-primary session | Manual only, minimal AI interruption, preview mode |

**When acting as test user:** use **Silent** mode unless testing mode-specific behaviour.

---

## 7. DEVELOPMENT RULES — NON-NEGOTIABLE

These are Martin's hard rules. Do not break them.

### Code rules:
1. **Logic in hooks, render in panels.** Never put business logic in a panel component.
2. **Single `deps` object pattern.** All hooks take one deps object. Never destructure at call site into multiple args.
3. **Single `ctx` prop pattern.** All panels take one ctx prop. Never drill individual props.
4. **No new dependencies without asking.** Check `package.json` first. Prefer utilities already in the codebase.
5. **Never modify `schema.sql` directly** — all schema changes go through `scripts/migrate.js`.
6. **Never commit secrets.** Check `.env.example` for the shape of required env vars. Never hardcode.
7. **Prettier runs on commit** (Husky hook). Run `npx prettier --write src/` before finishing any session.

### Thinking rules:
1. **Read before writing.** Find the relevant hook or panel using Section 2's file map before writing any code.
2. **One problem at a time.** Martin is a solo builder. Don't introduce scope creep. If you spot adjacent issues, flag them but don't fix them unless asked.
3. **Plastering analogy applies.** Groundwork first (schema, data flow), first coat second (hooks, API), finishing last (UI, polish). Don't skim-coat a wall that hasn't been plastered.
4. **Fragmentation is the enemy.** If you're unsure whether something is connected, say so. Don't assume a wire is live.
5. **Bootstrap-first.** No VC-scale complexity. Solutions should work for one user (Martin) before they work for thousands.

---

## 8. AGENT TEST HARNESS — ACTING AS A SYNTHETIC USER

When Martin asks you to act as a test user, you are validating that Spine's pipelines work correctly. Follow this protocol precisely.

### Test User Identity:
```
Name: Agent-Tester-01
Role: Synthetic user validating Spine pipelines
Mode: Silent
Goal: Confirm that every layer of the system (ingest → synthesis → REL → tasks) functions as documented
```

### Test Execution Order (always follow this sequence):

```
Stage 1: Auth & baseline
Stage 2: Document ingestion
Stage 3: L0/L1/L2 synthesis
Stage 4: REL graph integrity
Stage 5: Task management
Stage 6: Workflow execution
Stage 7: Mode behaviour
Stage 8: Report findings
```

---

### STAGE 1 — Auth & Baseline

**Goal:** Confirm the system is reachable and auth works.

**Test prompt:**
```
Check that:
1. The live app at https://the-brain-2.vercel.app responds with HTTP 200
2. The /api/data?resource=projects endpoint returns a valid JSON response (may be empty array)
3. Auth token is present in localStorage after login (key: 'brain_token' or similar)

Report: [PASS/FAIL] for each check, plus any error messages verbatim.
```

**Pass criteria:** All 3 checks green. Any 401/500 is a blocker.

---

### STAGE 2 — Document Ingestion

**Goal:** Add a test document to a project and confirm it persists.

**Test prompt:**
```
Using the API (src/api.js client or direct /api/data calls):

1. Create a test project:
   POST /api/data?resource=projects
   Body: { id: "agent-test-001", name: "Agent Test Project", phase: "BOOTSTRAP", emoji: "🤖" }

2. Create a file in that project:
   POST /api/data?resource=files
   Body: {
     project_id: "agent-test-001",
     path: "system/TEST_DOC.md",
     content: "# Agent Test Document\n\nThis document was created by Agent-Tester-01 to validate the ingestion pipeline.\n\n## Purpose\nTest that files can be created, read back, and synthesised.\n\n## Status\nCreated at: [TIMESTAMP]",
     content_type: "text/markdown"
   }

3. Read it back:
   GET /api/data?resource=files&project_id=agent-test-001&path=system/TEST_DOC.md

4. Confirm content matches what was written.

Report: [PASS/FAIL] with response bodies for any failures.
```

**Pass criteria:** File created, readable, content intact. FK errors on project creation = database connectivity issue.

---

### STAGE 3 — L0/L1/L2 Synthesis

**Goal:** Confirm the synthesis pipeline runs and produces valid L0/L1/L2 outputs in `rel_entities`.

**Test prompt:**
```
After Stage 2 completes:

1. Trigger synthesis for the test file:
   POST /api/data?resource=file-summaries
   Body: {
     project_id: "agent-test-001",
     file_path: "system/TEST_DOC.md",
     force_resynthesis: true
   }

2. Wait up to 10 seconds, then query the REL entity:
   GET /api/data?resource=rel-entities&uri=brain://project/agent-test-001/file/system/TEST_DOC.md

3. Check the response for:
   - status_detail is NOT 'pending_synthesis'
   - l0_raw is NOT null
   - l1_summary is NOT null and is >20 characters
   - confidence is >0.00

4. If status_detail is still 'pending_synthesis' after 10s, check summaries.js for the synthesis trigger. Report the exact function being called and whether it's wired to the file-summaries endpoint.

Report: Full rel_entity JSON + [PASS/FAIL] for each of the 4 checks.
```

**Pass criteria:** All 4 checks green. L2 insight is a bonus — flag if missing but don't fail on it.

**Common failure modes to diagnose:**
- `l0_raw null` → file content not being passed to synthesis function
- `l1_summary null` → AI provider call failing (check ai_usage table or provider config)
- `status_detail stuck at pending_synthesis` → synthesis not being triggered or async not resolving

---

### STAGE 4 — REL Graph Integrity

**Goal:** Confirm REL tags and links are logical and navigable.

**Test prompt:**
```
Using the agent-test-001 project:

1. Add a REL tag to the entity:
   POST /api/data?resource=rel-tags (or check exact endpoint in api.js)
   Body: { uri: "brain://project/agent-test-001/file/system/TEST_DOC.md", tag: "test-validation" }

2. Create a second test file:
   POST /api/data?resource=files
   Body: { project_id: "agent-test-001", path: "system/TEST_DOC_2.md", content: "# Related Doc\n\nThis document relates to TEST_DOC.md to validate REL links." }

3. Trigger synthesis for TEST_DOC_2.md (same as Stage 3)

4. Create a REL link between the two entities:
   POST /api/data?resource=rel-links
   Body: {
     source_uri: "brain://project/agent-test-001/file/system/TEST_DOC.md",
     target_uri: "brain://project/agent-test-001/file/system/TEST_DOC_2.md",
     relation_type: "related",
     confidence: 0.9
   }

5. Query links for source:
   GET /api/data?resource=rel-links&source_uri=brain://project/agent-test-001/file/system/TEST_DOC.md

6. Confirm the link appears in the response.

Report: [PASS/FAIL] + any missing endpoints (flag if rel-tags or rel-links endpoint doesn't exist yet).
```

**Pass criteria:** Both entities exist in REL, link is bidirectionally queryable. Missing endpoints = document as a gap, don't invent workarounds.

---

### STAGE 5 — Task Management

**Goal:** Confirm tasks can be created, assigned to an agent, and updated.

**Test prompt:**
```
1. Create a human task:
   POST /api/data?resource=tasks
   Body: {
     project_id: "agent-test-001",
     title: "Review agent test results",
     description: "Manual review of Stage 1-4 test outputs",
     assignee_type: "human",
     assignee_id: "user",
     priority: "high",
     status: "pending",
     context_uri: "brain://project/agent-test-001"
   }

2. Create an agent task:
   POST /api/data?resource=tasks
   Body: {
     project_id: "agent-test-001",
     title: "Synthesise all project documents",
     assignee_type: "agent",
     assignee_id: "system-synthesiser",
     priority: "medium",
     status: "pending",
     assigned_by: "ai"
   }

3. Fetch all tasks for project:
   GET /api/data?resource=tasks&project_id=agent-test-001

4. Update agent task to in_progress:
   PUT /api/data?resource=tasks&id=[task-id]
   Body: { status: "in_progress", started_at: "[ISO timestamp]" }

5. Complete the agent task:
   PUT /api/data?resource=tasks&id=[task-id]
   Body: { status: "complete", completed_at: "[ISO timestamp]", result_summary: "Synthesis triggered for 2 documents." }

6. Confirm completed task has completed_at populated in response.

Report: [PASS/FAIL] for each step + task IDs created.
```

**Pass criteria:** Both tasks created, status transitions work, completed_at persists.

---

### STAGE 6 — Workflow Execution

**Goal:** Confirm a workflow template can be created and instantiated.

**Test prompt:**
```
1. Create a minimal workflow template:
   POST /api/data?resource=workflow-templates
   Body: {
     id: "agent-test-workflow-001",
     name: "Test Synthesis Workflow",
     description: "Minimal workflow to test execution pipeline",
     category: "test",
     steps: [
       { id: "step-1", name: "Ingest document", agent: "system-ingester", action: "ingest_file" },
       { id: "step-2", name: "Synthesise", agent: "system-synthesiser", action: "synthesise_l1", depends_on: ["step-1"] }
     ],
     inputs: [{ name: "file_path", type: "string", required: true }]
   }

2. Instantiate the workflow:
   POST /api/data?resource=workflow-instances
   Body: {
     workflow_template_id: "agent-test-workflow-001",
     project_id: "agent-test-001",
     inputs: { file_path: "system/TEST_DOC.md" },
     started_by: "ai",
     trust_tier: 1
   }

3. Fetch the instance:
   GET /api/data?resource=workflow-instances&id=[instance-id]

4. Confirm status is 'pending' or 'running' (not 'failed').

5. Check trust gating: with trust_tier=1, confirm the instance has pending_gate populated or awaiting_approval status.

Report: [PASS/FAIL] + instance JSON.
```

**Pass criteria:** Template created, instance created, trust tier 1 gates are active. 'failed' on creation = structural issue with workflow engine.

---

### STAGE 7 — Mode Behaviour

**Goal:** Confirm modeHelper.js responds correctly to mode changes.

**Test prompt:**
```
In src/modeHelper.js:

1. Identify the getMode() function — what state/storage key does it read from?

2. Confirm that getBehavior('Coach') returns an object with at least:
   - mandatory_checkin: true
   - auto_task_creation: true
   - drift_alerts: true

3. Confirm that getBehavior('Silent') returns:
   - mandatory_checkin: false
   - auto_task_creation: false

4. Confirm that shouldShow(component, mode) correctly gates components based on mode.

Report: Actual return values vs expected. If modeHelper.js doesn't match this contract, document the actual API so tests can be updated.
```

**Pass criteria:** Mode behaviours match contract. If not, report the actual API — don't patch modeHelper to pass the test.

---

### STAGE 8 — Test Report

After all stages, produce a structured report:

```markdown
# Spine Pipeline Test Report
**Date:** [ISO date]
**Tester:** Agent-Tester-01
**Spine version:** [from package.json]

## Summary
| Stage | Status | Blocker? |
|---|---|---|
| 1. Auth & Baseline | PASS/FAIL | Y/N |
| 2. Document Ingestion | PASS/FAIL | Y/N |
| 3. L0/L1/L2 Synthesis | PASS/FAIL | Y/N |
| 4. REL Graph Integrity | PASS/FAIL | Y/N |
| 5. Task Management | PASS/FAIL | Y/N |
| 6. Workflow Execution | PASS/FAIL | Y/N |
| 7. Mode Behaviour | PASS/FAIL | Y/N |

## Blockers (must fix before next sprint)
[List any FAIL stages with root cause and suggested fix]

## Gaps (documented but not blocking)
[List missing endpoints, undocumented behaviour, or disconnected wires]

## Cleanup
[List any test data created: project IDs, task IDs, workflow IDs that need cleanup]
```

---

## 9. KNOWN ISSUES & ACTIVE CONCERNS

Flag these if you encounter them — don't paper over them:

1. **Synthesis fragmentation** — The L0/L1/L2 pipeline has been partially rebuilt multiple times. `summaries.js` may not be fully wired to the `file-summaries` API endpoint. Check the connection explicitly.

2. **REL entity stuck in `pending_synthesis`** — If entities aren't progressing through the status chain, the async synthesis trigger is likely broken or not being called.

3. **Ghost API calls** — Previously, Brain reported provider errors but provider dashboards showed no requests hitting. If you see AI-related errors, check `ai_usage` table for actual recorded calls.

4. **`workflow_instances` FK to `tasks`** — The tasks table has a FK to `workflow_instances`, but `workflow_instances` is defined after `tasks` in the schema. In MySQL/TiDB this causes a potential creation-order issue. Check `scripts/migrate.js` for the actual migration order.

5. **`node_modules` committed to repo** — This should not be in version control. Do not add more committed dependencies. Flag it to Martin.

6. **Documentation fragmentation** — There are multiple overlapping docs (agent-brief.md, agent-workflow-architecture.md, ARCHITECTURE-v2.md, brain-roadmap.md, brain-status.md). This AGENTS.md supersedes them all for agent operating instructions. Other docs may contain useful detail but treat them as secondary sources.

---

## 10. HOW TO START A SESSION

When beginning any work session, do this checklist first:

```
[ ] Read this AGENTS.md in full (you're doing it now)
[ ] Check brain-status.md for current sprint / what's in progress
[ ] Check REFACTOR_TASKS.md for any open refactoring that might affect your work area
[ ] Run: npm run test — confirm baseline test pass rate before touching code
[ ] Ask Martin: "What mode are we in today — Builder or Test User?"
[ ] Ask Martin: "Is there anything broken right now I should know before I start?"
```

Never assume the codebase is in a clean state. Always verify.

---

## 11. HOW TO END A SESSION

Before finishing any session:

```
[ ] Run: npx prettier --write src/
[ ] Run: npm run test — confirm no regressions introduced
[ ] Update dev-log.md with: date, what was changed, what was tested, what's next
[ ] If acting as Test User: produce Stage 8 report
[ ] If any new endpoints were added: update this AGENTS.md Section 5
[ ] If any schema changes were made: confirm scripts/migrate.js is updated
[ ] Tell Martin: what you did, what you didn't finish, and what the next agent should know
```

---

## 12. ESCALATION — WHEN TO STOP AND ASK

Stop and ask Martin before proceeding if:

- You're about to modify `schema.sql` directly (always use migrate.js)
- You can't find where a piece of logic lives and you've checked the file map in Section 2
- A test is failing and the fix would require changing >3 files
- You're unsure whether a feature is intentionally absent or accidentally broken
- You've found a disconnected wire that wasn't in Section 9's known issues list
- Any change would affect the REL entity schema (these are load-bearing)

Martin is a solo builder. Surprises are expensive. Prefer a question over an assumption.

---

## 13. KEEPING THIS DOCUMENT ALIVE

This document must be updated when:

- A new API endpoint is added → update Section 5
- A new hook is created → update Section 2's file map
- A known issue is resolved → remove from Section 9
- A new known issue is discovered → add to Section 9
- The schema changes → update Section 3's table reference
- Test harness stages need to be revised → update Section 8

**The agent who discovers a gap owns the update.** If you find something wrong in this document, fix it and note the change in dev-log.md. Don't leave it for Martin to catch.

---

## 14. COFOUNDER ESCALATION INTAKE

The CoFounder Agent (see `SPINE-USER-AGENTS.md`) uses Spine as a real user to run projects with Martin. When it encounters friction — broken pipelines, missing endpoints, UI that doesn't work as documented — it files a report. You are responsible for acting on those reports.

### Where CoFounder reports live

All CoFounder friction reports are filed as tasks in a dedicated Spine project:

```
Project ID:  spine-system-issues
Project name: Spine System Issues
Emoji: 🔧
```

Check this project at the start of every Tech Agent session:
```
GET /api/data?resource=tasks&project_id=spine-system-issues&status=pending
GET /api/data?resource=tasks&project_id=spine-system-issues&status=in_progress
```

### Report format the CoFounder will use

```json
{
  "project_id": "spine-system-issues",
  "title": "[FRICTION] [component] — [brief description]",
  "description": "What I tried: ...\nWhat happened: ...\nExpected: ...\nAPI call attempted: ...\nError response: ...",
  "assignee_type": "agent",
  "assignee_id": "tech-agent",
  "priority": "[critical|high|medium|low]",
  "assigned_by": "ai",
  "context_uri": "brain://project/spine-system-issues"
}
```

### Priority triage rules

| Priority | Condition | Your response |
|---|---|---|
| `critical` | CoFounder cannot complete a session at all | Fix before any other work |
| `high` | Core pipeline broken (synthesis, tasks, REL) | Fix this session |
| `medium` | Feature missing or partially working | Schedule in current sprint |
| `low` | UX friction, missing docs, minor gaps | Backlog, fix when adjacent work is in that area |

### After fixing a CoFounder-reported issue

1. Update the task to `complete` with a `result_summary` explaining what was fixed
2. Add the fix to `dev-log.md`
3. If the issue revealed a gap in `AGENTS.md` or `SPINE-USER-AGENTS.md`, update the relevant doc
4. If the same issue appears twice, add it to Section 9 (Known Issues) of this document

### The feedback loop

```
CoFounder hits friction
       ↓
Files task in spine-system-issues (priority + description)
       ↓
Tech Agent reads it at session start
       ↓
Tech Agent fixes it, marks complete
       ↓
CoFounder picks up fixed behaviour in next session
       ↓
If fix introduced regressions → CoFounder files another report
```

This loop is how Spine gets better. The CoFounder is your best integration tester because it's using the system the way Martin uses it. Treat every report as signal, not noise.

---

## 15. AGENT ROSTER — WHO DOES WHAT

| Agent | Document | Home | Responsibilities |
|---|---|---|---|
| **Tech Agent** | `AGENTS.md` (this file) | Claude Code / OpenCode | Builds and maintains Spine itself. Fixes bugs. Implements features. Owns the codebase. |
| **CoFounder Agent** | `SPINE-USER-AGENTS.md` | Claude.ai / any LLM | Uses Spine to run Martin's projects. Plans, captures, tasks, REL. Reports friction to Tech Agent. |
| **Brain** | `agent-config.json` | Spine UI (in-app) | Lightweight reactive assistant. Picks up simple tasks assigned via API. Coaching, summaries, suggestions. Present when Martin is in the UI. |

### Assignee ID conventions in the task system

| `assignee_id` value | Meaning |
|---|---|
| `user` | Martin does it manually |
| `brain` | In-app Brain assistant handles it on next UI interaction |
| `tech-agent` | Tech Agent (Claude Code / OpenCode session) handles it |
| `cofounder-agent` | CoFounder Agent handles it in next collaborative session |
| `spine-pm-[date]` | Specific CoFounder session that created the task owns it |

---

*AGENTS.md — Spine Personal OS | martinw82/the-brain-2 | Maintained by agents, for agents.*

**Remember:** If it's not in DEV_LOG.md or PAIN_LOG.md (dated entries), it didn't happen.
