// add-brain-docs.js — Populate Brain Management project with additional docs
// Run after project creation

import mysql from 'mysql2/promise';
import { randomUUID } from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

const PROJECT_ID = '7741b175-9f38-42f8-b515-bdeb1a7f4023'; // from previous step
const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d'; // morepiemedia@googlemail.com
const NOW = new Date().toISOString();

// All files to create: { path: content }
const files = {
  // Framework checklists
  'framework/UNLEASH_CHECKLIST.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, checklist, unleash]
rel.status: active
---

# UNLEASH Phase Checklist

> **Framework:** BUIDL | **Phase:** UNLEASH

## Active Development Sprint
- [ ] Core features implementation started
- [ ] CI/CD pipeline active
- [ ] First user feedback collected
- [ ] Daily stand-ups running
- [ ] Bugs triaged and prioritized

## Shipping Criteria
- [ ] At least one feature shipped to users
- [ ] Analytics/telemetry in place
- [ ] Error monitoring configured
- [ ] User onboarding flow functional

## AI Pattern Prompts
- Flag if no commits in >2 days
- Suggest automation for repetitive steps in code-modules/
- Alert when merge conflicts >5 per week
`,
  'framework/INNOVATE_CHECKLIST.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, checklist, innovate]
rel.status: active
---

# INNOVATE Phase Checklist

> **Framework:** BUIDL | **Phase:** INNOVATE

## Iteration & Learning
- [ ] User feedback analyzed from UNLEASH
- [ ] Feature prioritization based on data
- [ ] A/B tests or experiments defined
- [ ] Codebase refactored as needed
- [ ] Technical debt inventory created

## Growth & Optimization
- [ ] Conversion metrics improving
- [ ] Retention metrics stable or improving
- [ ] Performance benchmarks established
- [ ] Scaling plan documented

## AI Pattern Prompts
- Highlight features with low usage (<5% of users)
- Suggest removals for unused code-modules/
- Recommend optimizations based on analytics/ trends
`,
  'framework/DECENTRALIZE_CHECKLIST.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, checklist, decentralize]
rel.status: active
---

# DECENTRALIZE Phase Checklist

> **Framework:** BUIDL | **Phase:** DECENTRALIZE

## Automation & Handoff
- [ ] Repetitive manual tasks automated
- [ ] Deployment fully automated
- [ ] Documentation complete (README, setup, runbooks)
- [ ] Onboarding new person possible in <1 day
- [ ] No single points of failure identified

## Reliability & Monitoring
- [ ] Alerts configured for critical paths
- [ ] Log aggregation in place
- [ ] Backup & restore procedures tested
- [ ] Disaster recovery plan documented

## AI Pattern Prompts
- Detect "bus factor" 1 individuals in code-modules/
- Flag processes still requiring manual intervention
- Suggest missing runbook sections
`,
  'framework/LEARN_CHECKLIST.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, checklist, learn]
rel.status: active
---

# LEARN Phase Checklist

> **Framework:** BUIDL | **Phase:** LEARN

## Retrospective & Knowledge Capture
- [ ] Sprint/phase retro conducted
- [ ] Lessons documented in LEARN/LESSONS_LEARNED.md
- [ ] Architecture decision records (ADRs) updated
- [ ] Metrics compared against goals
- [ ] Team skills assessment completed

## Future Planning
- [ ] Next project ideas captured
- [ ] Reusable components extracted to tools/
- [ ] Research insights compiled
- [ ] Replication guide written

## AI Pattern Prompts
- Summarize decisions across system/ and framework/ weekly
- Link related ADRs (common themes)
- Identify skill gaps from code-modules/ complexity analysis
`,

  // System documentation
  'system/SQL_SCHEMA.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, reference, schema, database]
rel.status: active
---

# SQL Schema Reference

> **Scope:** Core database tables for The Brain
> **Last updated:** 2026-04-29

## Key Tables

### projects
- Core project metadata
- Columns: id, user_id, name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched (YYYY-MM), description, next_action, blockers (JSON), tags (JSON), skills (JSON), created_at, updated_at, project_template_id, framework_template_id, framework
- Indexes: idx_projects_template, idx_projects_framework

### project_files
- Project file contents (key-value by path)
- Columns: id, project_id, user_id, path, content (LONGTEXT), deleted_at, created_at, updated_at, content_type, storage_ref (JSON)

### rel_entities
- Knowledge graph entities (files, tasks, notes, goals, etc.)
- Columns: uri, name, type, status, domain, l0_raw, l1_summary, metadata (JSON), created_at, updated_at, confidence, user_id, stale_since

### rel_entity_links
- Relationships between entities
- Columns: source_uri, target_uri, relation_type, metadata, created_at

### templates
- Project and framework templates
- Columns: id, name, category (project_type/framework/custom), icon, description, config (JSON), is_system, user_id, created_at, updated_at

... (other tables omitted for brevity) ...
`,
  'system/API_REFERENCE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, reference, api]
rel.status: active
---

# API Reference

## Project Management
- GET /api/projects?action=list — List projects for user
- GET /api/projects?action=get&id=<id> — Get project with files
- POST /api/projects?action=create — Create project
- PUT /api/projects?action=update&id=<id> — Update project metadata
- DELETE /api/projects?action=delete&id=<id> — Delete project

## File Operations
- GET /api/data?resource=files&project_id=<id> — List files
- POST /api/data?resource=files — Save file (with path, content)
- DELETE /api/data?resource=files — Delete file

## Smart Dump & Intake
- POST /api/data?resource=brain-capture — Raw text capture → synthesis
- GET /api/data?resource=smart-dump-preview — Preview entities before commit
- POST /api/data?resource=run-synthesis — Trigger synthesis manually

## Tasks & Sync
- POST /api/data?resource=tasks — Create task
- PUT /api/data?resource=tasks&id=<id>/complete — Complete task
- POST /api/data?resource=tasks-sync-file — Sync TASKS.md → DB

## REL & Graph
- GET /api/data?resource=rel&status=<status> — List REL entities
- POST /api/data?resource=rel-approve — Approve entity
- GET /api/data?resource=rel-explorer — Graph data
`,
  'system/ARCHITECTURE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, reference, architecture]
rel.status: active
---

# System Architecture

## Overview
The Brain is a local-first knowledge management system with AI synthesis.

## Core Components

1. **Frontend (React)** — Single-page app; state via contexts; file editor; Hub; Workflows
2. **Local Server (Express)** — Wraps Vercel API handlers for local dev; connects to TiDB Cloud
3. **Database (TiDB Cloud)** — MySQL-compatible; stores projects, files, REL graph, workflow state
4. **Synthesis Worker** — Background job processor that calls AI providers to extract entities from raw capture
5. **Agent Functions** — Tool-calling AI assistants for specific tasks

## Data Flow
User input → Brain Capture → Synthesis → Review → Approve → Tasks & Files sync

## Key Design Principles
- Local-first: all data lives in DB; server is stateless
- REL-first: everything is an entity in graph
- Permanent log: all changes tracked; no destructive updates without archive

## Deployment
- Frontend: Vercel static
- Backend: Vercel serverless functions
- DB: TiDB Cloud (MySQL)
- Worker: Fly.io (or local process)
`,
  'system/DEBUGGING.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, reference, debugging, ops]
rel.status: active
---

# Debugging & Troubleshooting

## Common Issues

### Synthesis not running
- Check synthesisWorker logs: \`logs/synthesis-llm.jsonl\`
- Verify AI provider keys in .env (KILO_API_KEY, MISTRAL_API_KEY, etc.)
- Check worker process is running: \`ps aux | grep synthesis\`

### File sync stuck
- Verify \`tasksMdSync\` debounce window (2s minimum)
- Check for duplicate task titles (dedupe may block)
- Review \`rel_entities\` status (pending_approval vs complete)

### Project files not showing in Hub
- Confirm \`project_files\` rows exist for that project_id
- Check \`active_file\` setting in projects record
- Verify REL entity exists for file (should auto-create via ensureFileEntity)

### Database connection errors
- Confirm TiDB Cloud connection details in .env
- Check SSL config (rejectUnauthorized=true)
- Verify Vercel/TiDB network allowlist includes your IP

## Logs
- Synthesis: \`logs/synthesis-llm.jsonl\`
- API: local-server console output
- Frontend: browser devtools console
`,
  'system/REL_REFERENCE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, reference, rel, knowledge-graph]
rel.status: active
---

# REL Reference

## Entity Types
- **Note** — informational snippets, excerpts
- **Task** — actionable items with status
- **Goal** — objectives with success criteria
- **Asset** — project files (guides, plans, specifications)
- **Person** — human or AI participants
- **Decision** — recorded choices with rationale

## Relationship Types
- part_of — child belongs to parent container
- inputs_to — output of A feeds into B
- outputs — B is produced by A
- informs — A provides information to B
- guides — A is a methodology for B
- tracks — A monitors B over time
- supports — A enables B's existence
- relates_to — generic catch-all

## URI Format
brain://project/{projectId}/{folder}/{filename.md}
brain://task/{taskId}
brain://note/{noteId}

## Frontmatter (REL seed card)
Every INDEX.md and asset should include:

---
rel.type: Asset|Note|Task|Goal
rel.domain: guide|code|design|...
rel.tags: [tag1, tag2]
rel.status: active|pending|archived
---
Content...
`,

  // Root TASKS.md — all X1 tickets as markdown task list
  'TASKS.md': `---
rel.type: Note
rel.domain: backlog
rel.tags: [backlog, x1-tickets, brain-management]
rel.status: active
---

# Brain Management System — Task Backlog

**Project:** Brain Management System  
**Framework:** BUIDL  
**Phase:** UNLEASH (current) / Various (see tickets)

This TASKS.md is the canonical task list for managing the Brain system itself. It includes all deferred technical debt and planned enhancements, tracked via X1 ticket IDs.

---

## Sprint 1.5 Legacy (Target: Sprint 2/3)

- [ ] **X1-01:** Pre-flight provider health check before workflow start
  - Implement pre-flight in executeWorkflow; reject with 409 if zero healthy providers; UI disables Start button
- [ ] **X1-02:** Video render step — Remotion pipeline integration
  - Render step added to YouTube pipeline after storyboard; outputs .mp4; fallback to Smart Worker if GPU worker unavailable
- [ ] **X1-03:** Dumb Worker architecture production validation
  - Deploy Dumb Worker; execute non-AI steps; verify polling/callback; document differences from Smart Worker

## Sprint 2 Planned

- [ ] **X1-07:** Trust Ladder T2/T3 escalation validation
  - Validate T1→T2 after 20 runs with ≥90% approval; test T3 if implemented; verification in worker logs
- [ ] **X1-08:** TrustApprovalPanel full UI integration test
  - End-to-end: workflow reaches gate → UI shows TrustApprovalPanel → approve → resume; document any bugs
- [ ] **X1-09:** Competition Hunter pipeline → generic format
  - Convert to generic schema (execution_location, relational_constraints, gates, success_criteria); test end-to-end
- [ ] **X1-10:** REL entity pruning UI — orphan detection & review
  - Admin panel for orphaned entities; batch deletion; safe.archive option; audit log; unit test pruneOrphans

## Sprint 3 Planned

- [ ] **X1-04:** Workflow Builder UI — visual drag-drop editor
  - Canvas; step palette; property panel; gate config; save/load to workflow_templates; import/export
- [ ] **X1-05:** Stable worker access — Cloudflare tunnel / static IP
  - Evaluate and implement stable endpoint; update worker client config; docs; fallback from localtunnel
- [ ] **X1-06:** Worker callback retry mechanism
  - Exponential backoff retry (3 attempts) in worker client; track callback_attempts in job_queue; admin retry UI

## Provider Additions (Independent)

- [ ] **X1-11:** Moonshot AI (Kimi) provider implementation
  - Add to providers.js and data.js; test via Provider Test UI; handle 429; update .env.example
- [ ] **X1-12:** Together AI dedicated endpoint support
  - Research endpoints; implement provider; add models to catalog; test connectivity

## U1-04 Deferred UX Enhancements

- [ ] **X1-13:** Brain Dump char limit + multi-entity extraction
  - Increase payload limit (≥100KB); validate chunking; multi-entity test (3+ Tasks/Notes); UI progress indicator
- [ ] **X1-14:** New Project dialog simplification (template+framework merge)
  - Design single dropdown (combined templates) or wizard; update factory; backwards compatibility; user testing
- [ ] **X1-15:** Graph Explorer UX — live entity links + intuitive navigation
  - Click node to open entity; hover preview; edge labels; search filter; center-on-node; performance ensure 30fps @100 nodes

## Final Cleanup

- [ ] **X1-16:** Remove orphaned AICoach.jsx component
  - Confirm zero imports; delete file; verify build passes; update docs

---

**Total tickets:** 16  
**Completed:** 0 (this is the master backlog)

*Last synchronized:* 2026-04-29 (Brain Management Project creation)
*Source:* X1 cleanup phase tickets (.planning/phases/X1-cleanup-deferred-work/)

---

## Completion Notes

When a ticket is done, move it to the "Completed" section below with completion date.

### Completed

(Empty — waiting for work to begin)
`,
};

async function addFiles() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  try {
    console.log('🔧 Adding supplementary documentation to Brain Management project...');
    let count = 0;
    for (const [path, content] of Object.entries(files)) {
      await db.execute(`
        INSERT IGNORE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [PROJECT_ID, USER_ID, path, content, NOW, NOW]);
      // Also ensure REL entity exists
      const type = 'Asset';
      const domain = path.split('/')[0]; // folder
      const name = path.split('/').pop().replace('.md', '');
      const uri = `brain://project/${PROJECT_ID}/${path}`;
      const tags = [type.toLowerCase(), domain, 'project-file', 'brain-doc'];

      await db.execute(`
        INSERT IGNORE INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
        VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
      `, [
        uri,
        name,
        type,
        domain,
        content,
        content.substring(0, 180),
        JSON.stringify({ tags, source: 'brain-management-init' }),
        NOW,
        NOW,
      ]);
      count++;
    }
    console.log(`✅ Added ${count} files + REL entities`);

    // Also create root-level INDEX.md? Already has PROJECT_REL_INDEX. Good.

    await db.end();
    console.log('🎉 Brain Management project fully provisioned.');
    console.log('Next: Brain capture this conversation as a Note to document the setup.');
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

addFiles();
