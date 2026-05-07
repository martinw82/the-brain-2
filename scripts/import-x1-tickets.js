/**
 * Populate X1-TICKETS folder inside a project with full ticket content
 *
 * Copies all X1-XX.md files from .planning/phases/X1-cleanup-deferred-work/
 * into the project's code-modules/wip/X1-TICKETS/ folder as markdown files.
 * Also creates X1-INDEX.md master index and folder INDEX.md.
 *
 * Usage: node scripts/import-x1-tickets.js [projectId]
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const DB_CONFIG = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: true },
};

const X1_PLAN_DIR = path.join(PROJECT_ROOT, '.planning/phases/X1-cleanup-deferred-work');
const TARGET_FOLDER = 'code-modules/wip/X1-TICKETS';

async function run(projectId) {
  if (!projectId) {
    console.error('Usage: node scripts/import-x1-tickets.js <projectId>');
    process.exit(1);
  }

  // Verify source files exist
  const ticketFiles = [];
  for (let i = 1; i <= 16; i++) {
    const filePath = path.join(X1_PLAN_DIR, `X1-${i.toString().padStart(2, '0')}.md`);
    if (fs.existsSync(filePath)) {
      ticketFiles.push({ num: i, path: filePath });
    } else {
      console.warn(`  ⚠️  Missing: X1-${i.toString().padStart(2, '0')}.md`);
    }
  }
  console.log(`📋 Found ${ticketFiles.length} X1 ticket files`);

  // Read all ticket content
  const tickets = await Promise.all(
    ticketFiles.map(async ({ num, path }) => {
      const content = fs.readFileSync(path, 'utf-8');
      return { num, content };
    })
  );

  const db = await mysql.createConnection(DB_CONFIG);

  try {
    // Verify project exists
    const [projects] = await db.execute('SELECT name FROM projects WHERE id = ?', [projectId]);
    if (projects.length === 0) throw new Error('Project not found');
    const projectName = projects[0].name;
    console.log(`🎯 Target project: ${projectName} (${projectId})`);

    const NOW = new Date().toISOString();
    let fileCount = 0;

    // Build X1-INDEX.md content with proper relationships using actual projectId
    const relLinks = tickets.map(t => `- inputs_to::brain://project/${projectId}/${TARGET_FOLDER}/X1-${t.num.toString().padStart(2,'0')}.md`).join('\n');

    const indexContent = `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, backlog, x1-tickets, index]
rel.status: active
---

# X1 Ticket Master Index

**Project:** Brain Management System  
**Tickets:** 16 (Sprint 1.5 legacy → Sprint 3 → Providers → UX → Cleanup)

This folder contains full specification for all deferred X1 tickets.
Root TASKS.md references this index.

---

## Ticket List

| ID | Title |
|----|-------|
${tickets.map(t => `| [X1-${t.num.toString().padStart(2,'0')}](X1-${t.num.toString().padStart(2,'0')}.md) | ${extractTitle(t.content).replace(/\|/g, '&#124;')} |`).join('\n')}

## Relationships

${relLinks}

---
*Generated automatically by import-x1-tickets.js*
`;
    await db.execute(`
      INSERT IGNORE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [projectId, '6dbda56a-0fa5-4e4f-a31e-48db3048a23d', `${TARGET_FOLDER}/X1-INDEX.md`, indexContent, NOW, NOW]);
    await ensureRelEntity(db, projectId, TARGET_FOLDER, 'X1-INDEX.md', 'Asset', 'guide', ['guide','backlog','x1-tickets'], indexContent, NOW);
    await ensureRelEntity(db, projectId, TARGET_FOLDER, 'X1-INDEX.md', 'Asset', 'guide', ['guide','backlog','x1-tickets','index'], indexContent, NOW);
    fileCount++;

    // Insert each ticket file
    for (const { num, content } of tickets) {
      const filename = `X1-${num.toString().padStart(2,'0')}.md`;
      const pathInProject = `${TARGET_FOLDER}/${filename}`;
      await db.execute(`
        INSERT IGNORE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [projectId, '6dbda56a-0fa5-4e4f-a31e-48db3048a23d', pathInProject, content, NOW, NOW]);
      await ensureRelEntity(db, projectId, TARGET_FOLDER, filename, 'Asset', 'guide', ['guide','ticket','x1'], content, NOW);
      fileCount++;
    }

    // Create folder INDEX.md for code-modules/wip/X1-TICKETS/
    const folderIndexContent = `---
rel.type: Index
rel.domain: workspace
rel.tags: [folder-index, wip, x1-tickets]
rel.status: active
---

# X1-TICKETS Folder Index

> **URI:** brain://project/${projectId}/${TARGET_FOLDER}/
> **Purpose:** Work-in-progress ticket specifications for Brain Management System
> **Parent:** [code-modules](../INDEX.md) → [wip](../wip/INDEX.md)

## Contents

| File | Type | Description |
|------|------|-------------|
| [X1-INDEX.md](X1-INDEX.md) | Index | Master ticket cross-reference |
${tickets.map(t => `| [X1-${t.num.toString().padStart(2,'0')}.md](X1-${t.num.toString().padStart(2,'0')}.md) | Ticket | X1-${t.num}: ${extractTitle(t.content)}`).join('\n')}

---
*Generated automatically by import-x1-tickets.js*
`;
    await db.execute(`
      INSERT IGNORE INTO project_files (project_id, user_id, path, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [projectId, '6dbda56a-0fa5-4e4f-a31e-48db3048a23d', `${TARGET_FOLDER}/INDEX.md`, folderIndexContent, NOW, NOW]);
    await ensureRelEntity(db, projectId, TARGET_FOLDER, 'INDEX.md', 'Index', 'workspace', ['folder-index','wip','x1-tickets'], folderIndexContent, NOW);
    fileCount++;

    console.log(`✅ Inserted ${fileCount} files into project`);

    await db.end();
    console.log('🎉 X1-TICKETS folder imported successfully.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    await db.end();
    process.exit(1);
  }
}

async function ensureRelEntity(db, projectId, folder, filename, type, domain, tags, content, now) {
  const uri = `brain://project/${projectId}/${folder}/${filename}`;
  const name = filename.replace('.md', '');
  // Upsert rel_entity (ignore duplicate uri)
  try {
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
      JSON.stringify({ tags, source: 'x1-tickets-import' }),
      now,
      now,
    ]);
  } catch (e) {
    console.warn(`  ⚠️  Failed to create REL entity for ${uri}: ${e.message}`);
  }
}

function extractTitle(content) {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : 'Untitled';
}

const projectIdArg = process.argv[2];
run(projectIdArg);
