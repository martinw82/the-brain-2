/**
 * Two-way Tasks Sync Daemon for a single project
 *
 * Maintains bidirectional synchronization between:
 *   - Database: tasks table + rel_entities (type Task)
 *   - File: TASKS.md (in project root)
 *
 * Direction 1 (DB → file): Every 30s, generate markdown from DB and write if changed
 * Direction 2 (file → DB): Watch TASKS.md for changes (debounced 2s), parse and update DB
 *
 * Format used in TASKS.md:
 *   - [ ] **P2** Title — @assignee — #task-uuid
 *   - [x] **P0** Completed title — 🤖agent123
 *
 * Usage: node scripts/tasks-sync-daemon.js <projectId>
 */

import fs from 'fs';
import { randomUUID } from 'crypto';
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

const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d'; // morepiemedia
const PROJECT_ID = process.argv[2];
const POLL_INTERVAL_MS = 30_000; // DB → file every 30s
const FILE_DEBOUNCE_MS = 2000; // wait after file change before reading
const TASKS_PATH = 'TASKS.md';

if (!PROJECT_ID) {
  console.error('Usage: node scripts/tasks-sync-daemon.js <projectId>');
  process.exit(1);
}

// In-memory state
let lastFileHash = null;
let lastDbTimestamp = null; // tasks.updated_at max
let fileChangeTimer = null;
let db = null;

// Map priority from DB enum to P-string
const DB_TO_PRIORITY = { critical: 'P0', high: 'P0', medium: 'P1', low: 'P2' };
// Reverse map
const PRIORITY_TO_DB = { P0: 'critical', P1: 'medium', P2: 'low' };

// Format a task line for TASKS.md
function formatTaskLine(task) {
  const checkbox = task.status === 'complete' ? 'x' : task.status === 'in_progress' ? '~' : ' ';
  const priDisplay = DB_TO_PRIORITY[task.priority] || 'P2';
  let line = `- [${checkbox}] **${priDisplay}** ${task.title}`;
  if (task.assignee_type === 'brain') {
    line += ' — 🧠';
  } else if (task.assignee_type === 'agent') {
    line += ` — 🤖${task.assignee_id}`;
  } else if (task.assignee_type === 'human' && task.assignee_id) {
    line += ` — @${task.assignee_id}`;
  }
  line += ` — #task-${task.id}`;
  return line;
}

// Generate full TASKS.md content from current tasks in DB
async function generateTasksMarkdown(db) {
  const [rows] = await db.execute(`
    SELECT id, title, status, priority, assignee_type, assignee_id
    FROM tasks
    WHERE project_id = ?
    ORDER BY FIELD(priority, 'critical','high','medium','low'), created_at DESC
  `, [PROJECT_ID]);

  const sections = { pending: [], active: [], complete: [] };
  for (const t of rows) {
    const line = formatTaskLine(t);
    if (t.status === 'complete') sections.complete.push(line);
    else if (t.status === 'in_progress') sections.active.push(line);
    else sections.pending.push(line);
  }

  const now = new Date().toISOString();
  return `# Tasks — Auto-synced with Brain database
<!-- sync_id: ${now} -->
<!-- pending: ${sections.pending.length} | active: ${sections.active.length} | complete: ${sections.complete.length} -->

> ⚠️ Generated file — edits may be overwritten.
> Use Tasks panel in UI to manage tasks.

## Pending
${sections.pending.length ? sections.pending.join('\n') : ''}

## Active
${sections.active.length ? sections.active.join('\n') : ''}

## Completed
${sections.complete.length ? sections.complete.join('\n') : ''}
`;
}

// Compute simple hash of a string
function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i);
    h |= 0;
  }
  return h;
}

// Direction: DB → file
async function syncDbToFile() {
  if (!db) return;
  try {
    const md = await generateTasksMarkdown(db);
    const currentHash = hash(md);
    if (currentHash === lastFileHash) {
      // No change
      return;
    }

    // Write file
    await db.execute(`
      REPLACE INTO project_files (project_id, user_id, path, content, updated_at)
      VALUES (?, ?, ?, ?, NOW())
    `, [PROJECT_ID, USER_ID, TASKS_PATH, md]);
    lastFileHash = currentHash;
    console.log(`[DB→File] Updated TASKS.md (${md.split('\n').length} lines)`);
  } catch (err) {
    console.error('[DB→File] Error:', err.message);
  }
}

// Parse TASKS.md content into task objects (full format)
function parseTasksMarkdown(md) {
  const sections = { pending: [], active: [], complete: [] };
  let current = null;
  const lines = md.split('\n');
  for (let line of lines) {
    const trimmed = line.trim();
    if (trimmed === '## Pending') current = 'pending';
    else if (trimmed === '## Active') current = 'active';
    else if (trimmed === '## Completed' || trimmed === '## Complete') current = 'complete';
    else if (current && trimmed.startsWith('- [')) {
      // Expected: - [ ] **P2** Title — @user — #task-uuid
      const m = trimmed.match(/^- \[([ x~])\]\s+\*\*(P[0-3])\*\*\s+(.+?)(?:\s+—\s+(@|🤖|🧠)?\S+)?\s+--\s+#task-([a-f0-9-]+)$/);
      if (!m) {
        console.warn(`  [Parser] Skipped unparsable: ${trimmed}`);
        continue;
      }
      const checkbox = m[1];
      const priority = PRIORITY_TO_DB[m[2]] || 'medium';
      const title = m[3].trim();
      const assignee = m[4] || null;
      const taskId = m[5];

      let status;
      if (checkbox === 'x') status = 'complete';
      else if (checkbox === '~') status = 'in_progress';
      else status = 'pending';

      // Determine assignee fields
      let assignee_type = 'human';
      let assignee_id = USER_ID;
      if (assignee) {
        if (assignee === '🧠') { assignee_type = 'brain'; assignee_id = 'brain'; }
        else if (assignee === '🤖') { assignee_type = 'agent'; assignee_id = ''; } // need actual ID; keep from DB later
        else if (assignee.startsWith('@')) { assignee_id = assignee.slice(1); }
      }

      sections[current].push({ taskId, title, status, priority, assignee_type, assignee_id });
    }
  }
  return sections;
}

// Direction: File → DB (on file change, debounced)
let fileChangeScheduled = false;
async function scheduleFileSync() {
  if (fileChangeScheduled) return;
  fileChangeScheduled = true;
  await new Promise(resolve => setTimeout(resolve, FILE_DEBOUNCE_MS));
  fileChangeScheduled = false;
  await syncFileToDb();
}

async function syncFileToDb() {
  if (!db) return;
  try {
    // Read file from DB
    const [files] = await db.execute(`
      SELECT content FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL
    `, [PROJECT_ID, TASKS_PATH]);
    if (!files.length) {
      console.log('[File→DB] TASKS.md not found in DB; will be created by DB→File cycle.');
      return;
    }
    const md = files[0].content;
    const parsed = parseTasksMarkdown(md);
    const allTasks = [...parsed.pending, ...parsed.active, ...parsed.complete];

    // Load existing tasks by ID
    const [existing] = await db.execute('SELECT id, title FROM tasks WHERE project_id = ?', [PROJECT_ID]);
    const existingMap = new Map(existing.map(t => [t.id, t.title]));

    let updatedCount = 0;
    let createdCount = 0;

    for (const t of allTasks) {
      const existingTitle = existingMap.get(t.taskId);
      if (existingTitle) {
        // Update if changed
        if (existingTitle !== t.title) {
          await db.execute(
            `UPDATE tasks SET title = ?, status = ?, priority = ?, assignee_type = ?, assignee_id = ?, updated_at = NOW() WHERE id = ?`,
            [t.title, t.status, t.priority, t.assignee_type, t.assignee_id, t.taskId]
          );
          updatedCount++;
        }
        // Remove from map to track leftovers for deletion later (optional)
        existingMap.delete(t.taskId);
      } else {
        // New task: insert
        await db.execute(`
          INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [t.taskId, USER_ID, PROJECT_ID, t.title, '', t.priority, t.status, t.assignee_type, t.assignee_id]);
        createdCount++;
      }
    }

    // Any IDs left in existingMap were deleted from file; we could mark them as 'cancelled' or just ignore
    // For now, ignore.

    if (updatedCount || createdCount) {
      console.log(`[File→DB] Synced: ${createdCount} created, ${updatedCount} updated.`);
      // After DB changes, schedule DB→File to re-sync (to ensure formatting consistency)
      setTimeout(syncDbToFile, 1000);
    } else {
      console.log(`[File→DB] No changes.`);
    }
  } catch (err) {
    console.error('[File→DB] Error:', err.message);
  }
}

// Watch TASKS.md in database (polling since file is in DB, not filesystem!)
// We'll poll the file content from DB every few seconds, compare hash.
async function pollFileForChanges() {
  if (!db) return;
  try {
    const [files] = await db.execute(`
      SELECT content FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL
    `, [PROJECT_ID, TASKS_PATH]);
    if (!files.length) return; // file not present yet
    const md = files[0].content;
    const h = hash(md);
    if (lastFileHash === null) {
      lastFileHash = h;
      console.log('[Watcher] Initial TASKS.md loaded from DB.');
      return;
    }
    if (h !== lastFileHash) {
      console.log('[Watcher] TASKS.md changed in DB (hash diff)');
      lastFileHash = h;
      scheduleFileSync();
    }
  } catch (err) {
    console.error('[Watcher] Error:', err.message);
  }
}

async function main() {
  // Connect to DB
  db = await mysql.createConnection(DB_CONFIG);
  console.log(`🔄 Starting two-way sync for project ${PROJECT_ID}`);

  // Ensure project exists
  const [projects] = await db.execute('SELECT name FROM projects WHERE id = ?', [PROJECT_ID]);
  if (!projects.length) {
    console.error('❌ Project not found');
    process.exit(1);
  }
  console.log(`📂 Project: ${projects[0].name}`);

  // Initial: ensure TASKS.md exists from DB side
  await syncDbToFile();

  // Start polling for file changes (from DB)
  setInterval(pollFileForChanges, 5000); // every 5s check DB file content

  // Start periodic DB→File sync
  setInterval(syncDbToFile, POLL_INTERVAL_MS);

  console.log('✅ Sync daemon running... (Ctrl+C to stop)');
}

main().catch(err => {
  console.error('Fatal:', err);
  if (db) db.end();
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down...');
  if (db) await db.end();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  if (db) await db.end();
  process.exit(0);
});
