/**
 * Delete all tasks for a project (both tasks table and corresponding rel_entities)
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

async function run(projectId) {
  if (!projectId) {
    console.error('Usage: node scripts/delete-project-tasks.js <projectId>');
    process.exit(1);
  }

  const db = await mysql.createConnection(DB_CONFIG);

  try {
    console.log(`🗑️  Deleting tasks for project ${projectId}...`);

    // Find task IDs for this project
    const [rows] = await db.execute(
      'SELECT id FROM tasks WHERE project_id = ?',
      [projectId]
    );
    const taskIds = rows.map(r => r.id);
    console.log(`  Found ${taskIds.length} task records`);

    if (taskIds.length > 0) {
      // Delete corresponding rel_entities
      const placeholders = taskIds.map(() => '?').join(',');
      await db.execute(
        `DELETE FROM rel_entities WHERE uri IN (${placeholders})`,
        taskIds.map(id => `task:${id}`)
      );
      console.log(`  ✅ Deleted ${taskIds.length} rel_entities`);
    }

    // Delete tasks
    const [result] = await db.execute(
      'DELETE FROM tasks WHERE project_id = ?',
      [projectId]
    );
    console.log(`  ✅ Deleted ${result.affectedRows} task rows`);

    await db.end();
    console.log('🎉 Cleanup complete.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    await db.end();
    process.exit(1);
  }
}

const projectIdArg = process.argv[2];
run(projectIdArg);
