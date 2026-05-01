/**
 * Two-way Tasks Sync Daemon for a single project
 *
 * Maintains bidirectional sync between DB tasks table + TASKS.md file.
 * DB → file: every 30s (if changed)
 * File → DB: poll DB every 5s, debounce 2s, parse and update
 *
 * Supports both full format:
 *   - [ ] **P2** Title — @user — #task-uuid
 *   and lightweight:
 *   - [ ] X1-01 — Title
 *
 * Usage: node tasks-sync-daemon.js <projectId>
 */

import { randomUUID } from 'crypto';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const DB_CONFIG = { host: process.env.DB_HOST, port: parseInt(process.env.DB_PORT), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, ssl: { rejectUnauthorized: true } };
const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d';
const PROJECT_ID = process.argv[2];
const POLL_MS = 30000;
const FILE_POLL_MS = 5000;
const DEBOUNCE_MS = 2000;
const TASKS_PATH = 'TASKS.md';

if (!PROJECT_ID) { console.error('Usage: node tasks-sync-daemon.js <projectId>'); process.exit(1); }

let db = null, lastFileHash = null, fileChangeScheduled = false;
const DB_TO_PRIORITY = { critical: 'P0', high: 'P0', medium: 'P1', low: 'P2' };
const PRIORITY_TO_DB = { P0: 'critical', P1: 'medium', P2: 'low' };

function formatTaskLine(t) {
  const cb = t.status === 'complete' ? 'x' : t.status === 'in_progress' ? '~' : ' ';
  const pri = DB_TO_PRIORITY[t.priority] || 'P2';
  let line = `- [${cb}] **${pri}** ${t.title}`;
  if (t.assignee_type === 'brain') line += ' — 🧠';
  else if (t.assignee_type === 'agent') line += ` — 🤖${t.assignee_id}`;
  else if (t.assignee_type === 'human' && t.assignee_id) line += ` — @${t.assignee_id}`;
  line += ` — #task-${t.id}`;
  return line;
}

// Helper: check if a line is a task (full or lightweight format)
function isTaskLine(line) {
  const trimmed = line.trim();
  const fullRegex = /^- \[([ x~])\]\s+\*\*(P[0-3])\*\*\s+(.+?)\s+(?:--|—)\s+(@\S+|🤖\S+|🧠)\s+(?:--|—)\s+#task-([a-f0-9-]+)$/;
  if (fullRegex.test(trimmed)) return true;
  const lightRegex = /^- \[([ x~])\]\s+(.+)$/;
  return lightRegex.test(trimmed);
}

// Build section arrays from DB rows
function buildSections(rows) {
  const sec = { pending: [], active: [], complete: [] };
  for (const t of rows) {
    const line = formatTaskLine(t);
    if (t.status === 'complete') sec.complete.push(line);
    else if (t.status === 'in_progress') sec.active.push(line);
    else sec.pending.push(line);
  }
  return sec;
}

// Parse markdown file structure: prefix, per-section non-task lines, header preservation
function parseTasksMarkdownStructure(md) {
  const lines = md.split('\n');
  const sections = {
    pending: { header: '## Pending', nonTaskLines: [] },
    active: { header: '## Active', nonTaskLines: [] },
    complete: { header: '## Completed', nonTaskLines: [] }
  };
  const headerIndices = {};
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === '## Pending') {
      headerIndices.pending = i;
      sections.pending.header = lines[i];
    } else if (trimmed === '## Active') {
      headerIndices.active = i;
      sections.active.header = lines[i];
    } else if (trimmed === '## Completed' || trimmed === '## Complete') {
      headerIndices.complete = i;
      sections.complete.header = lines[i];
    }
  }
  const ordered = Object.entries(headerIndices).sort((a, b) => a[1] - b[1]);
  const prefixLines = ordered.length ? lines.slice(0, ordered[0][1]) : lines;
  const prefix = prefixLines.join('\n');
  for (let i = 0; i < ordered.length; i++) {
    const [secKey, startIdx] = ordered[i];
    const nextIdx = ordered[i + 1] ? ordered[i + 1][1] : lines.length;
    const bodyLines = lines.slice(startIdx + 1, nextIdx);
    sections[secKey].nonTaskLines = bodyLines.filter(l => !isTaskLine(l));
  }
  const orderedKeys = ordered.map(entry => entry[0]);
  return { prefix, sections, orderedKeys };
}

async function generateMarkdown() {
  const [rows] = await db.execute(`SELECT id, title, status, priority, assignee_type, assignee_id FROM tasks WHERE project_id = ? ORDER BY FIELD(priority, 'critical','high','medium','low'), created_at DESC`, [PROJECT_ID]);
  const sec = buildSections(rows);
  const now = new Date().toISOString();
  return `# Tasks — Auto-synced with Brain database

> ⚠️ Generated — use Tasks panel to manage.

## Pending
${sec.pending.join('\n')}

## Active
${sec.active.join('\n')}

## Completed
${sec.complete.join('\n')}
`;
}

function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i); h |= 0; return h; }

async function dbToFile() {
  if (!db) return;
  try {
    // Fetch current file content to preserve manual edits
    const [files] = await db.execute(`SELECT content FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL`, [PROJECT_ID, TASKS_PATH]);
    const currentMd = files[0]?.content || '';
    const structure = parseTasksMarkdownStructure(currentMd);

    // Fetch fresh task data from DB
    const [rows] = await db.execute(`SELECT id, title, status, priority, assignee_type, assignee_id FROM tasks WHERE project_id = ? ORDER BY FIELD(priority, 'critical','high','medium','low'), created_at DESC`, [PROJECT_ID]);
    const newSec = buildSections(rows);

    // Build merged markdown
    const header = `# Tasks — Auto-synced with Brain database

> ⚠️ Generated — use Tasks panel to manage.

`;
    let newMd = header;

    // Determine section order from original if present, else default
    const order = structure.orderedKeys.length ? structure.orderedKeys : ['pending', 'active', 'complete'];

    for (const secName of order) {
      // Use original header line if available to preserve spelling (Completed vs Complete)
      const originalHeader = structure.sections[secName]?.header;
      if (originalHeader) {
        newMd += originalHeader + '\n';
      } else {
        newMd += `## ${secName.charAt(0).toUpperCase() + secName.slice(1)}\n`;
      }
      const taskLines = newSec[secName] || [];
      const manualLines = structure.sections[secName]?.nonTaskLines || [];
      const combined = [...taskLines, ...manualLines];
      if (combined.length) {
        newMd += combined.join('\n') + '\n';
      }
      newMd += '\n'; // blank line after section
    }

    // Trim trailing whitespace and ensure single trailing newline
    newMd = newMd.trimEnd() + '\n';

    const h = hash(newMd);
    if (h === lastFileHash) return;
    await db.execute(`REPLACE INTO project_files (project_id, user_id, path, content, updated_at) VALUES (?, ?, ?, ?, NOW())`, [PROJECT_ID, USER_ID, TASKS_PATH, newMd]);
    lastFileHash = h;
    console.log(`[DB→File] TASKS.md updated (${newMd.split('\n').length} lines)`);
  } catch (e) {
    console.error('[DB→File]', e.message);
  }
}

function parseMarkdown(md) {
  const sec = { pending: [], active: [], complete: [] };
  let cur = null;
  for (const lineRaw of md.split('\n')) {
    const line = lineRaw.trim();
    if (line === '## Pending') cur = 'pending';
    else if (line === '## Active') cur = 'active';
    else if (line === '## Completed' || line === '## Complete') cur = 'complete';
    else if (cur && line.startsWith('- [')) {
      // Full: - [ ] **P2** Title — @user — #task-uuid
      const mFull = line.match(/^- \[([ x~])\]\s+\*\*(P[0-3])\*\*\s+(.+?)\s+(?:--|—)\s+(@\S+|🤖\S+|🧠)\s+(?:--|—)\s+#task-([a-f0-9-]+)$/);
      if (mFull) {
        const [, cb, pri, title, assigneeToken, taskId] = mFull;
        let status = cb === 'x' ? 'complete' : cb === '~' ? 'in_progress' : 'pending';
        let atType = 'human', atId = USER_ID;
        if (assigneeToken) {
          if (assigneeToken === '🧠') { atType = 'brain'; atId = 'brain'; }
          else if (assigneeToken.startsWith('🤖')) { atType = 'agent'; atId = assigneeToken.slice(1); }
          else if (assigneeToken.startsWith('@')) { atType = 'human'; atId = assigneeToken.slice(1); }
        }
        sec[cur].push({ taskId, title: title.trim(), status, priority: PRIORITY_TO_DB[pri] || 'medium', assignee_type: atType, assignee_id: atId });
        continue;
      }
      // Lightweight: - [ ] Title  OR  - [ ] **P1** Title
      const mLight = line.match(/^- \[([ x~])\]\s+(.+)$/);
      if (mLight) {
        const [, cb, rest] = mLight;
        let title = rest.trim();
        let priority = 'medium';

        // Extract priority from **P1** prefix if present
        const priMatch = title.match(/^\*\*(P[0-3])\*\*\s+/);
        if (priMatch) {
          priority = PRIORITY_TO_DB[priMatch[1]] || 'medium';
          title = title.substring(priMatch[0].length).trim();
        }

        // Extract assignee from trailing — @user or 🤖... (if present)
        let assignee = null;
        const parts = title.split(/ — | -- /);
        if (parts.length > 1) {
          const last = parts[parts.length - 1];
          if (/^@|^🤖|^🧠/.test(last)) {
            assignee = last;
            title = parts.slice(0, -1).join(' — ').trim();
          }
        }

        // Strip trailing UUID suffix: — #task-xxxx or -- #task-xxxx
        title = title.replace(/\s+--\s+#task-[a-f0-9-]+$/, '').replace(/\s+—\s+#task-[a-f0-9-]+$/, '').trim();

        let status = cb === 'x' ? 'complete' : cb === '~' ? 'in_progress' : 'pending';
        let atType = 'human', atId = USER_ID;
        if (assignee) {
          if (assignee === '🧠') { atType = 'brain'; atId = 'brain'; }
          else if (assignee.startsWith('🤖')) { atType = 'agent'; atId = assignee.slice(1); }
          else if (assignee.startsWith('@')) atId = assignee.slice(1);
        }
        sec[cur].push({ taskId: null, title, status, priority, assignee_type: atType, assignee_id: atId });
        continue;
      }
      console.warn(`[Parser] Skipped: ${line}`);
    }
  }
  return sec;
}

async function fileToDb() {
  if (!db) return;
  try {
    const [files] = await db.execute(`SELECT content FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL`, [PROJECT_ID, TASKS_PATH]);
    if (!files.length) return;
    const parsed = parseMarkdown(files[0].content);
    const all = [...parsed.pending, ...parsed.active, ...parsed.complete];

    const [existing] = await db.execute(`SELECT id, title FROM tasks WHERE project_id = ?`, [PROJECT_ID]);
    const byId = new Map(existing.map(t => [t.id, t.title]));
    const byTitle = new Map();
    existing.forEach(t => byTitle.set(t.title.toLowerCase().trim(), t.id));

    let updated = 0, created = 0;
    for (const t of all) {
      let taskId = t.taskId;
      if (!taskId) {
        const key = t.title.toLowerCase().trim();
        if (byTitle.has(key)) continue;
        taskId = randomUUID();
      } else if (!byId.has(taskId)) {
        const key = t.title.toLowerCase().trim();
        if (byTitle.has(key)) continue;
      }

      try {
        if (byId.has(taskId)) {
          await db.execute(`UPDATE tasks SET title = ?, status = ?, priority = ?, assignee_type = ?, assignee_id = ? WHERE id = ?`, [t.title, t.status, t.priority, t.assignee_type, t.assignee_id, taskId]);
          updated++;
          byId.delete(taskId);
          byTitle.delete(t.title.toLowerCase().trim());
        } else {
          await db.execute(`INSERT INTO tasks (id, user_id, project_id, title, description, priority, status, assignee_type, assignee_id, created_at) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, NOW())`, [taskId, USER_ID, PROJECT_ID, t.title, t.priority, t.status, t.assignee_type, t.assignee_id]);
          created++;
        }

        const uri = `task:${taskId}`;
        try {
          await db.execute(`
            INSERT INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
            VALUES (?, ?, 'Task', ?, ?, ?, ?, ?, NOW(), NOW())
            ON DUPLICATE KEY UPDATE name = VALUES(name), status = VALUES(status), domain = VALUES(domain), l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary), metadata = VALUES(metadata), updated_at = NOW()
          `, [uri, t.title, t.status, PROJECT_ID, t.title, t.title, JSON.stringify({ source: 'daemon', project_id: PROJECT_ID, priority: t.priority, assignee_type: t.assignee_type, assignee_id: t.assignee_id })]);
          try { await db.execute(`INSERT IGNORE INTO rel_entity_links (source_uri, target_uri, relation_type, created_at) VALUES (?, ?, ?, NOW())`, [uri, `brain://project/${PROJECT_ID}`, 'part_of']); } catch (e) {}
        } catch (e) { if (!e.message.includes('Duplicate')) console.error('[DB]', e.message); }
      } catch (e) { if (!e.message.includes('Duplicate')) console.error('[DB]', e.message); }
    }

    if (updated || created) {
      console.log(`[File→DB] Created: ${created}, Updated: ${updated}`);
      setTimeout(dbToFile, 1000);
    } else {
      console.log(`[File→DB] No changes.`);
    }
  } catch (e) { console.error('[File→DB]', e.message); }
}

async function pollFile() {
  if (!db) return;
  try {
    const [files] = await db.execute(`SELECT content FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL`, [PROJECT_ID, TASKS_PATH]);
    if (!files.length) return;
    const h = hash(files[0].content);
    if (lastFileHash === null) { lastFileHash = h; console.log('[Watcher] Initial TASKS.md loaded'); return; }
    if (h !== lastFileHash) {
      console.log('[Watcher] TASKS.md changed');
      lastFileHash = h;
      if (!fileChangeScheduled) {
        fileChangeScheduled = true;
        setTimeout(async () => { fileChangeScheduled = false; await fileToDb(); }, DEBOUNCE_MS);
      }
    }
  } catch (e) { console.error('[Watcher]', e.message); }
}

async function main() {
  db = await mysql.createConnection(DB_CONFIG);
  console.log(`🔄 Starting tasks sync daemon for project ${PROJECT_ID}`);
  const [p] = await db.execute(`SELECT name FROM projects WHERE id = ?`, [PROJECT_ID]);
  if (!p.length) { console.error('❌ Project not found'); process.exit(1); }
  console.log(`📂 Project: ${p[0].name}`);

  await dbToFile();
  setInterval(pollFile, FILE_POLL_MS);
  setInterval(dbToFile, POLL_MS);
  console.log('✅ Daemon running... (Ctrl+C to stop)');
}

main().catch(e => { console.error('Fatal:', e); if (db) db.end(); process.exit(1); });

process.on('SIGINT', async () => { console.log('\n🛑 Stopping...'); if (db) await db.end(); process.exit(0); });
process.on('SIGTERM', async () => { if (db) await db.end(); process.exit(0); });