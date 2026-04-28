#!/usr/bin/env node
// Sync Tasks from REL to TASKS.md file
// Usage: node scripts/sync-tasks-to-file.js

import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const API_URL = 'http://localhost:3100/api/data';

async function main() {
  // Fetch tasks from REL
  const res = await fetch(`${API_URL}?resource=rel&type=Task`);
  const data = await res.json();
  const tasks = data.entities || [];

  // Build markdown
  let md = `# TASKS - Project

> Auto-generated from REL - Do not edit manually

## Active Tasks

`;

  const activeTasks = tasks.filter(
    (t) => t.status !== 'complete' && t.status !== 'done'
  );
  if (activeTasks.length === 0) {
    md += '*No active tasks*\n\n';
  } else {
    for (const task of activeTasks) {
      const meta = task.metadata || {};
      md += `- [ ] **${task.l1_summary}** (${task.domain})\n`;
      md += `  - URI: ${task.uri}\n`;
      md += `  - Priority: ${meta.priority || 'medium'}\n`;
      md += `  - Assignee: ${meta.assignee_type || 'human'}:${meta.assignee_id || 'user'}\n`;
      if (meta.due_date) md += `  - Due: ${meta.due_date}\n`;
      md += '\n';
    }
  }

  md += `## Completed Tasks

`;
  const doneTasks = tasks.filter(
    (t) => t.status === 'complete' || t.status === 'done'
  );
  if (doneTasks.length === 0) {
    md += '*No completed tasks*\n\n';
  } else {
    for (const task of doneTasks) {
      md += `- [x] ${task.l1_summary} (${task.domain})\n`;
    }
    md += '\n';
  }

  md += `---
*Last synced: ${new Date().toISOString()}*
*Total tasks: ${tasks.length}*
`;

  // Write to brain folder (disk)
   const tasksPath = join(__dirname, '..', 'brain://default-tasks-project', 'TASKS.md');
  const folder = dirname(tasksPath);
  if (!existsSync(folder)) mkdirSync(folder, { recursive: true });

  writeFileSync(tasksPath, md);
  console.log(`✓ Synced ${tasks.length} tasks to ${tasksPath}`);

  // Also sync to hub.files in database (for Editor view)
  try {
    const saveRes = await fetch(
      `${API_URL}?action=save-file&id=default-tasks-project`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: 'TASKS.md',
          content: md,
        }),
      }
    );
    const saveData = await saveRes.json();
    if (saveData.success) {
      console.log('✓ Synced to hub.files (database)');
    } else {
      console.log('⚠ DB sync:', saveData.error || 'unknown');
    }
  } catch (e) {
    console.log('⚠ DB sync failed:', e.message);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
