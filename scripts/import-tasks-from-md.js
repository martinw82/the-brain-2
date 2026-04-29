/**
 * Import tasks from a project's TASKS.md into the tasks table and REL graph.
 *
 * Parses lightweight format:
 *   - [ ] X1-01 — Task title (optional: — @assignee)
 *   - [x] Completed task
 *   - [~] In-progress task
 *
 * Creates:
 *   - tasks table entry
 *   - rel_entities Task entity
 *   - rel_entity_links: Task part_of project
 *
 * Usage: node scripts/import-tasks-from-md.js <projectId>
 */

import mysql from 'mysql2/promise';
import { randomUUID } from 'crypto';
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

const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d'; // morepiemedia

// Parse a markdown task line into components
function parseTaskLine(line) {
  // Match: "- [ ] X1-01 — Title" or with assignee at end
  const m = line.trim().match(/^- \[([ x~])\]\s+([A-Za-z0-9_-]+)\s+(.*)$/);
  if (!m) return null;
  const checkbox = m[1];
  const prefix = m[2];
  let rest = m[3].trim();

  // Remove leading em-dash or hyphen that separates prefix from title
  if (rest.startsWith('— ') || rest.startsWith('- ')) {
    rest = rest.substring(2).trim();
  }

  // Split off trailing assignee if present
  let assignee = null;
  const parts = rest.split(' — ');
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (/^@|^🤖|^🧠/.test(last)) {
      assignee = last;
      rest = parts.slice(0, -1).join(' — ');
    }
  }
  const title = rest.trim();

  // Determine status from checkbox
  let status;
  switch (checkbox) {
    case 'x': status = 'complete'; break;
    case '~': status = 'in_progress'; break;
    default: status = 'pending';
  }

  // Priority default medium; can extend later
  const priority = 'medium';

  return { prefix, title, assignee, status, priority };
}

async function run(projectId) {
  if (!projectId) {
    console.error('Usage: node scripts/import-tasks-from-md.js <projectId>');
    process.exit(1);
  }

  const db = await mysql.createConnection(DB_CONFIG);

  try {
    // Fetch project
    const [projects] = await db.execute('SELECT name FROM projects WHERE id = ?', [projectId]);
    if (!projects.length) throw new Error('Project not found');
    const projectName = projects[0].name;
    console.log(`🎯 Importing tasks for project: ${projectName} (${projectId})`);

    // Fetch TASKS.md
    const [files] = await db.execute(`
      SELECT content FROM project_files
      WHERE project_id = ? AND path = 'TASKS.md' AND deleted_at IS NULL
    `, [projectId]);
    if (!files.length) {
      console.error('❌ TASKS.md not found in project.');
      process.exit(1);
    }
    const content = files[0].content;

    // Parse lines
    const lines = content.split('\n');
    const taskLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('- [')) continue;
      const parsed = parseTaskLine(trimmed);
      if (!parsed) {
        console.warn(`  ⚠️  Could not parse: ${trimmed}`);
        continue;
      }
      taskLines.push(parsed);
    }

    console.log(`📋 Found ${taskLines.length} task lines in TASKS.md`);

    // Load existing tasks by title (dedup)
    const [existing] = await db.execute(
      'SELECT id, title FROM tasks WHERE project_id = ?',
      [projectId]
    );
    const existingByTitle = new Map();
    existing.forEach(t => existingByTitle.set(t.title.toLowerCase(), t.id));

    const NOW = new Date().toISOString();
    let createdCount = 0;
    let skippedCount = 0;

    for (const t of taskLines) {
      const titleKey = t.title.toLowerCase();
      if (existingByTitle.has(titleKey)) {
        skippedCount++;
        continue; // skip duplicate
      }

      const taskId = randomUUID();

      // Determine assignee
      let assignee_type = 'human';
      let assignee_id = USER_ID;
      if (t.assignee) {
        if (t.assignee === '🧠') {
          assignee_type = 'brain';
          assignee_id = 'brain';
        } else if (t.assignee.startsWith('🤖')) {
          assignee_type = 'agent';
          assignee_id = t.assignee.slice(1);
        } else if (t.assignee.startsWith('@')) {
          assignee_id = t.assignee.slice(1);
        }
      }

      // Insert into tasks table
      await db.execute(`
        INSERT INTO tasks (
          id, user_id, project_id, title, description, priority, status,
          assignee_type, assignee_id, created_at, started_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)
      `, [
        taskId,
        USER_ID,
        projectId,
        t.title,
        '',
        t.priority,
        t.status,
        assignee_type,
        assignee_id,
        NOW,
      ]);

      // Create corresponding rel_entity (Task)
      const uri = `task:${taskId}`;
      const meta = {
        source: 'tasks_md_import',
        project_id: projectId,
        priority: t.priority,
        assignee_type,
        assignee_id,
      };
      await db.execute(`
        INSERT IGNORE INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
        VALUES (?, ?, 'Task', ?, ?, ?, ?, ?, ?, ?)
      `, [
        uri,
        t.title,
        t.status,
        projectId,
        t.title,
        t.title,
        JSON.stringify(meta),
        NOW,
        NOW,
      ]);

      // Link task to project via part_of
      try {
        await db.execute(`
          INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type, created_at)
          VALUES (?, ?, ?, ?)
        `, [uri, `brain://project/${projectId}`, 'part_of', NOW]);
      } catch (e) {
        // ignore duplicate
      }

      createdCount++;
      console.log(`  ✅ Created task: ${t.title} (${taskId})`);
    }

    console.log(`\n🎉 Import complete: ${createdCount} created, ${skippedCount} skipped (duplicates).`);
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
