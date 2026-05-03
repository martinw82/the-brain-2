import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load .env from project root
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '.env') });

const {
  DB_HOST,
  DB_PORT,
  DB_USER,
  DB_PASSWORD,
  DB_NAME = 'the_brain',
  DB_SSL = 'true'
} = process.env;

if (!DB_HOST || !DB_USER || !DB_PASSWORD) {
  console.error('❌ Missing required DB environment variables');
  process.exit(1);
}

async function main() {
  const db = await mysql.createConnection({
    host: DB_HOST,
    port: parseInt(DB_PORT, 10),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    ssl: DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });

  try {
    console.log('✅ Connected to database:', DB_NAME);
    console.log('━'.repeat(80));
    console.log();

    // ── Query 1: All Task entities in rel_entities for project 7741b175-9f38-42f8-b515-bdeb1a7f4023
    console.log('📋 Query 1: Task entities in rel_entities for project 7741b175-9f38-42f8-b515-bdeb1a7f4023');
    const projectId = '7741b175-9f38-42f8-b515-bdeb1a7f4023';
    const [taskEntities] = await db.execute(
      `SELECT uri, name, status, metadata
       FROM rel_entities
       WHERE type = 'Task' AND domain = ?
       ORDER BY created_at DESC`,
      [projectId]
    );
    console.log(`   Found ${taskEntities.length} task(s)`);
    if (taskEntities.length > 0) {
      taskEntities.forEach((t, i) => {
        console.log(`   [${i + 1}] URI: ${t.uri}`);
        console.log(`       Name: ${t.name}`);
        console.log(`       Status: ${t.status}`);
        console.log(`       Metadata: ${t.metadata ? JSON.stringify(t.metadata) : 'null'}`);
      });
    } else {
      console.log('   (no results)');
    }
    console.log();

    // ── Query 2: All Chat entities containing "TASKS" or "task" in l0_raw
    console.log('📋 Query 2: Chat entities containing "task" in l0_raw');
    const [chatEntities] = await db.execute(
      `SELECT uri, name, status, metadata, LEFT(l0_raw, 200) as l0_raw_preview
       FROM rel_entities
       WHERE type = 'Chat' AND (LOWER(l0_raw) LIKE '%task%')
       ORDER BY created_at DESC
       LIMIT 20`,
      []
    );
    console.log(`   Found ${chatEntities.length} chat(s)`);
    if (chatEntities.length > 0) {
      chatEntities.forEach((c, i) => {
        console.log(`   [${i + 1}] URI: ${c.uri}`);
        console.log(`       Name: ${c.name}`);
        console.log(`       Status: ${c.status}`);
        console.log(`       Metadata: ${c.metadata ? JSON.stringify(c.metadata) : 'null'}`);
        console.log(`       l0_raw (first 200): ${c.l0_raw_preview}`);
      });
    } else {
      console.log('   (no results)');
    }
    console.log();

    // ── Query 3: TASKS.md content from project_files
    console.log('📋 Query 3: TASKS.md content from project_files');
    const TASKS_PROJECT_ID = 'default-tasks-project';
    const [tasksFile] = await db.execute(
      `SELECT project_id, path, content, updated_at
       FROM project_files
       WHERE path = 'TASKS.md' AND deleted_at IS NULL
       ORDER BY updated_at DESC
       LIMIT 1`,
      []
    );
    if (tasksFile.length > 0) {
      const f = tasksFile[0];
      console.log(`   Project ID : ${f.project_id}`);
      console.log(`   Path       : ${f.path}`);
      console.log(`   Updated At : ${f.updated_at}`);
      console.log('   Content    :');
      console.log('   ──────────────────────────────────────────────────────────────');
      console.log(f.content || '(empty)');
      console.log('   ──────────────────────────────────────────────────────────────');
    } else {
      console.log('   TASKS.md not found in project_files (any project)');
    }
    console.log();

    // ── Query 4: Count of tasks in the tasks table
    console.log('📋 Query 4: Total count of tasks');
    const [[{ count }]] = await db.execute(
      `SELECT COUNT(*) as count FROM tasks`
    );
    console.log(`   Total tasks: ${count}`);
    console.log();

    console.log('✅ All queries completed');
  } catch (err) {
    console.error('❌ Database error:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
