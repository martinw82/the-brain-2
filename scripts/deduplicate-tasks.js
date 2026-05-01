/**
 * Deduplicate tasks in a project by title (case-insensitive)
 * Keeps the earliest created task for each unique title, deletes others.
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

const PROJECT_ID = process.argv[2];

if (!PROJECT_ID) {
  console.error('Usage: node scripts/deduplicate-tasks.js <projectId>');
  process.exit(1);
}

async function run() {
  const db = await mysql.createConnection(DB_CONFIG);

  try {
    // Find all tasks for project, ordered by created_at
    const [rows] = await db.execute(`
      SELECT id, title, created_at FROM tasks
      WHERE project_id = ?
      ORDER BY created_at ASC
    `, [PROJECT_ID]);

    if (rows.length === 0) {
      console.log('No tasks found.');
      await db.end();
      process.exit(0);
    }

    // Group by lowercase title
    const groups = new Map();
    for (const t of rows) {
      const key = t.title.toLowerCase().trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }

    let totalDeleted = 0;
    for (const [title, tasks] of groups.entries()) {
      if (tasks.length <= 1) continue;

      // Keep first (earliest), delete rest
      const [keep, ...toDelete] = tasks;
      for (const t of toDelete) {
        // Delete from rel_entities
        const uri = `task:${t.id}`;
        await db.execute('DELETE FROM rel_entity_links WHERE source_uri = ? OR target_uri = ?', [uri, uri]);
        await db.execute('DELETE FROM rel_entities WHERE uri = ?', [uri]);
        // Delete from tasks
        await db.execute('DELETE FROM tasks WHERE id = ?', [t.id]);
        totalDeleted++;
        console.log(`  Deleted duplicate: "${t.title}" (${t.id})`);
      }
    }

    console.log(`\n🎉 Deduplication complete. Deleted ${totalDeleted} duplicate task(s).`);
    await db.end();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    await db.end();
    process.exit(1);
  }
}

run();
