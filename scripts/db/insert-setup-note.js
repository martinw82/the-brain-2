// insert-note.js — Create a setup session note in Brain Management project

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const PROJECT_ID = '7741b175-9f38-42f8-b515-bdeb1a7f4023';
const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d'; // morepiemedia@googlemail.com
const NOW = new Date().toISOString();

const content = `---
rel.type: Note
rel.domain: session
rel.tags: [session, setup, brain-management, 2026-04-29]
rel.status: active
---

# Brain Management Project — Setup Session

**Date:** 2026-04-29  
**User:** Kilo (AI agent)  
**Project:** Brain Management System (Learning + BUIDL)

---

## Actions Performed

1. Seeded system templates (8 total) into cloud DB via \`scripts/seed-templates.js\`
2. Added migration columns to \`projects\` table: \`project_template_id\`, \`framework_template_id\`, \`framework\`
3. Created project via script using ProjectFactory:
   - Learning project type + BUIDL framework
   - Auto-generated 14 files (9 folder INDEX.md + root PROJECT_REL_INDEX.md + 4 template seed files)
   - Auto-created 14 REL entities
4. Added supplementary documentation (10 files) via \`add-brain-docs.js\`:
   - Framework checklists: UNLEASH_CHECKLIST.md, INNOVATE_CHECKLIST.md, DECENTRALIZE_CHECKLIST.md, LEARN_CHECKLIST.md
   - System docs: SQL_SCHEMA.md, API_REFERENCE.md, ARCHITECTURE.md, DEBUGGING.md, REL_REFERENCE.md
   - Root TASKS.md with all 16 X1 tickets as markdown task list

## Files Created

Total: 24 files across folders:
- system/ (SQL_SCHEMA, API_REFERENCE, ARCHITECTURE, DEBUGGING, REL_REFERENCE, PROJECT_GUIDE, LEARNING_PLAN, INDEX.md)
- framework/ (BUIDL_GUIDE, BOOTSTRAP_CHECKLIST, UNLEASH_CHECKLIST, INNOVATE_CHECKLIST, DECENTRALIZE_CHECKLIST, LEARN_CHECKLIST, INDEX.md)
- code-modules/INDEX.md, content-assets/INDEX.md, tools/INDEX.md, research/INDEX.md, design-assets/INDEX.md, project-artifacts/INDEX.md, analytics/INDEX.md
- PROJECT_REL_INDEX.md (root)
- TASKS.md (root)

## Decisions

- Use Learning + BUIDL for Brain Management project (fits "learning" project type for system docs)
- Add missing framework phase checklists as separate files in /framework folder (BUIDL template only includes BOOTSTRAP)
- Store all system operational docs (SQL, API, Architecture, Debugging, REL) in /system folder
- Use TASKS.md as canonical task backlog (X1 tickets) and keep it in root for easy access
- REL frontmatter applied to all new docs; relationships auto-wired by ProjectFactory for standard folders; manual files get explicit domain tags

## Next Steps

1. Verify project appears in UI (Hub → Projects)
2. Open TASKS.md and confirm X1 tickets visible
3. Test task flow: check off a ticket → should sync back via tasksMdSync
4. Brain capture this note and conversation for completeness
5. Consider adding additional system docs as needed (deployment runbooks, ADRs, etc.)

---

**Setup complete.** Ready to begin managing the Brain using its own system.
`;

async function insertNote() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  try {
    const path = 'SETUP_SESSION_2026-04-29.md';
    const filename = 'SETUP_SESSION_2026-04-29.md';

    // Insert file
    await db.execute(`
      INSERT IGNORE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [PROJECT_ID, USER_ID, path, content, NOW, NOW]);
    console.log('✅ File inserted:', path);

    // Insert REL entity (Note)
    const uri = `brain://project/${PROJECT_ID}/${path}`;
    await db.execute(`
      INSERT IGNORE INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
      VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
    `, [
      uri,
      filename,
      'Note',
      'session',
      content,
      content.substring(0, 180),
      JSON.stringify({ tags: ['session','setup','brain-management','2026-04-29'], source: 'manual-setup' }),
      NOW,
      NOW,
    ]);
    console.log('✅ REL entity created:', uri);

    await db.end();
    console.log('🎉 Setup note saved.');
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

insertNote();
