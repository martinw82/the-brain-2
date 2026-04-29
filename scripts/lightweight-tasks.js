/**
 * Replace TASKS.md with lightweight version linking to X1-TICKETS folder
 *
 * The current TASKS.md has full ticket content embedded.
 * This script replaces it with a concise checklist that references
 * the detailed spec files in code-modules/wip/X1-TICKETS/X1-XX.md
 *
 * Usage: node scripts/lightweight-tasks.js [projectId]
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: true },
};

const TASKS_PATH = 'TASKS.md';
const TICKETS_REF = 'code-modules/wip/X1-TICKETS/X1-INDEX.md';

const lightweightTasks = `---
rel.type: Note
rel.domain: backlog
rel.tags: [backlog, x1-tickets, brain-management, lightweight]
rel.status: active
---

# Brain Management System — Task Backlog

**Framework:** BUIDL  
**Phase:** UNLEASH → Various

> For full ticket details, see: [\`${TICKETS_REF}\`](${TICKETS_REF})

---

## Sprint 1.5 Legacy (Target: Sprint 2/3)

- [ ] X1-01 — Pre-flight provider health check
- [ ] X1-02 — Video render step — Remotion pipeline
- [ ] X1-03 — Dumb Worker validation

## Sprint 2 Planned

- [ ] X1-07 — Trust Ladder T2/T3 escalation
- [ ] X1-08 — TrustApprovalPanel full UI test
- [ ] X1-09 — Competition Hunter → generic format
- [ ] X1-10 — Orphan pruning UI

## Sprint 3 Planned

- [ ] X1-04 — Workflow Builder visual editor
- [ ] X1-05 — Stable worker access
- [ ] X1-06 — Worker callback retry

## Provider Additions

- [ ] X1-11 — Moonshot AI provider
- [ ] X1-12 — Together AI provider

## UX Enhancements

- [ ] X1-13 — Brain Dump limits + multi-entity
- [ ] X1-14 — New Project dialog simplification
- [ ] X1-15 — Graph Explorer UX polish

## Cleanup

- [ ] X1-16 — Remove AICoach.jsx

---

**Total:** 16 | **Completed:** 0

*Last sync: 2026-04-29 | Source: X1 cleanup phase*
`;

async function run(projectId) {
  if (!projectId) {
    console.error('Usage: node scripts/lightweight-tasks.js <projectId>');
    process.exit(1);
  }

  const db = await mysql.createConnection(DB_CONFIG);

  try {
    const [projects] = await db.execute('SELECT name FROM projects WHERE id = ?', [projectId]);
    if (!projects.length) throw new Error('Project not found');
    console.log(`🎯 Updating TASKS.md for: ${projects[0].name}`);

    const NOW = new Date().toISOString();

    // Replace TASKS.md file
    await db.execute(`
      REPLACE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [projectId, '6dbda56a-0fa5-4e4f-a31e-48db3048a23d', TASKS_PATH, lightweightTasks, NOW, NOW]);

    // Update REL entity
    const uri = `brain://project/${projectId}/${TASKS_PATH}`;
    await db.execute(`
      REPLACE INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
      VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
    `, [
      uri,
      'TASKS',
      'Note',
      'backlog',
      lightweightTasks,
      lightweightTasks.substring(0, 180),
      JSON.stringify({ tags: ['backlog','lightweight','x1-tickets'], source: 'lightweight-script' }),
      NOW,
      NOW,
    ]);

    console.log('✅ TASKS.md replaced with lightweight version');
    await db.end();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    await db.end();
    process.exit(1);
  }
}

const projectIdArg = process.argv[2];
run(projectIdArg);
