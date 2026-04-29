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

// Parse TASKS.md content into task objects (supports both full and lightweight formats)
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
      // Full format: - [ ] **P2** Title — @user — #task-uuid
      // Accept both -- and — as separators
      const fullM = trimmed.match(/^- \[([ x~])\]\s+\*\*(P[0-3])\*\*\s+(.+?)(?:\s+(?:--|—)\s+(@|🤖|🧠)?\S+)?\s+(?:--|—)\s+#task-([a-f0-9-]+)$/);
      if (fullM) {
        const checkbox = fullM[1];
        const priority = PRIORITY_TO_DB[fullM[2]] || 'medium';
        const title = fullM[3].trim();
        const assignee = fullM[4] || null;
        const taskId = fullM[5];

        let status;
        if (checkbox === 'x') status = 'complete';
        else if (checkbox === '~') status = 'in_progress';
        else status = 'pending';

        let assignee_type = 'human';
        let assignee_id = USER_ID;
        if (assignee) {
          if (assignee === '🧠') { assignee_type = 'brain'; assignee_id = 'brain'; }
          else if (assignee === '🤖') { assignee_type = 'agent'; assignee_id = ''; }
          else if (assignee.startsWith('@')) { assignee_id = assignee.slice(1); }
        }

        sections[current].push({ taskId, title, status, priority, assignee_type, assignee_id });
        continue;
      }

      // Lightweight format: - [ ] X1-01 — Title   OR   - [ ] Title
      // Also accept optional assignee at end after separator
      const lightM = trimmed.match(/^- \[([ x~])\]\s+(.+)$/);
      if (lightM) {
        const checkbox = lightM[1];
        let rest = lightM[2].trim();

        // Split off assignee if present after separator (— or --)
        let assignee = null;
        const parts = rest.split(/ — | -- /);
        if (parts.length > 1) {
          const last = parts[parts.length - 1];
          if (/^@|^🤖|^🧠/.test(last)) {
            assignee = last;
            rest = parts.slice(0, -1).join(' — ').trim();
          }
        }
        const title = rest;

        let status;
        if (checkbox === 'x') status = 'complete';
        else if (checkbox === '~') status = 'in_progress';
        else status = 'pending';

        let assignee_type = 'human';
        let assignee_id = USER_ID;
        if (assignee) {
          if (assignee === '🧠') { assignee_type = 'brain'; assignee_id = 'brain'; }
          else if (assignee.startsWith('🤖')) { assignee_type = 'agent'; assignee_id = assignee.slice(1); }
          else if (assignee.startsWith('@')) { assignee_id = assignee.slice(1); }
        }

        sections[current].push({ taskId: null, title, status, priority: 'medium', assignee_type, assignee_id });
        continue;
      }

      console.warn(`  [Parser] Skipped unparsable: ${trimmed}`);
    }
  }
  return sections;
}

        sections[current].push({ taskId, title, status, priority, assignee_type, assignee_id });
        continue;
      }

      // Lightweight format: - [ ] X1-01 — Title   OR   - [ ] Title
      const lightM = trimmed.match(/^- \[([ x~])\]\s+(.+)$/);
      if (lightM) {
        const checkbox = lightM[1];
        const rest = lightM[2].trim();

        // Split off assignee if present at end (e.g., " — @user" or " — 🤖bot")
        let assignee = null;
        let title = rest;
        const parts = rest.split(' — ');
        if (parts.length > 1) {
          const last = parts[parts.length - 1];
          if (/^@|^🤖|^🧠/.test(last)) {
            assignee = last;
            title = parts.slice(0, -1).join(' — ').trim();
          }
        }

        let status;
        if (checkbox === 'x') status = 'complete';
        else if (checkbox === '~') status = 'in_progress';
        else status = 'pending';

        let assignee_type = 'human';
        let assignee_id = USER_ID;
        if (assignee) {
          if (assignee === '🧠') { assignee_type = 'brain'; assignee_id = 'brain'; }
          else if (assignee.startsWith('🤖')) { assignee_type = 'agent'; assignee_id = assignee.slice(1); }
          else if (assignee.startsWith('@')) { assignee_id = assignee.slice(1); }
        }

        sections[current].push({ taskId: null, title, status, priority: 'medium', assignee_type, assignee_id });
        continue;
      }

      console.warn(`  [Parser] Skipped unparsable: ${trimmed}`);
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

    // Load existing tasks by ID and by title (for dedup)
    const [existing] = await db.execute('SELECT id, title FROM tasks WHERE project_id = ?', [PROJECT_ID]);
    const existingById = new Map(existing.map(t => [t.id, t.title]));
    const existingByTitle = new Map();
    existing.forEach(t => existingByTitle.set(t.title.toLowerCase(), t.id));

    let updatedCount = 0;
    let createdCount = 0;

    for (const t of allTasks) {
      // Determine the canonical task ID: either existing, or generate new for lightweight
      let taskId = t.taskId;
      if (!taskId) {
        // Lightweight entry: generate new task ID, but first check if title already exists (duplicate within file)
        const titleKey = t.title.toLowerCase();
        if (existingByTitle.has(titleKey)) {
          // Duplicate title already in DB or earlier in file — skip
          continue;
        }
        taskId = randomUUID();
      } else {
        // Full format with explicit taskId: check if exists in DB
        const existingTitle = existingById.get(taskId);
        if (existingTitle) {
          // Remove from map so we don't consider it for deletion later
          existingById.delete(taskId);
          existingByTitle.delete(existingTitle.toLowerCase());
        } else {
          // taskId not in DB -> treat as new even though ID present (could be copy-paste of old ID)
          // But we should not trust user-provided taskId if it's new? We'll treat as new; might cause duplicates if same ID reused across different tasks. Safer: if ID not in DB, treat as new, but also check title duplicate.
          const titleKey = t.title.toLowerCase();
          if (existingByTitle.has(titleKey)) {
            continue; // duplicate title, skip
          }
        }
      }

      // Check if this taskId already exists in DB (from earlier loop iteration with different title)? 
      // We'll just try insert; if duplicate key, ignore.
      try {
        if (existingById.has(taskId)) {
          // Update existing
          await db.execute(
            `UPDATE tasks SET title = ?, status = ?, priority = ?, assignee_type = ?, assignee_id = ?, updated_at = NOW() WHERE id = ?`,
            [t.title, t.status, t.priority, t.assignee_type, t.assignee_id, taskId]
          );
          updatedCount++;
          existingById.delete(taskId);
        } else {
          // Insert new
          await db.execute(`
            INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
          `, [taskId, USER_ID, PROJECT_ID, t.title, '', t.priority, t.status, t.assignee_type, t.assignee_id]);
          createdCount++;
        }
        // Also update rel_entity (insert or update)
        const uri = `task:${taskId}`;
        await db.execute(`
          INSERT INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
          VALUES (?, ?, 'Task', ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE name = VALUES(name), status = VALUES(status), domain = VALUES(domain), l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary), metadata = VALUES(metadata), updated_at = VALUES(updated_at)
        `, [
          uri,
          t.title,
          t.status,
          PROJECT_ID,
          t.title,
          t.title,
          JSON.stringify({
            source: 'tasks_md_daemon',
            project_id: PROJECT_ID,
            priority: t.priority,
            assignee_type: t.assignee_type,
            assignee_id: t.assignee_id,
          }),
          NOW,
          NOW,
        ]);
        // Link to project if not exists
        try {
          await db.execute(`
            INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type, created_at)
            VALUES (?, ?, ?, NOW())
          `, [uri, `brain://project/${PROJECT_ID}`, 'part_of']);
        } catch (e) {}
      } catch (err) {
        if (err.message.includes('Duplicate entry')) {
          // ignore duplicate
        } else {
          console.error('  [DB] Error saving task:', err.message);
        }
      }
    }

    // Any IDs left in existingById were deleted from file; we could mark as cancelled
    // For now, ignore. They remain in DB but not in file.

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
