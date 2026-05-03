import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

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
    // Check all TASKS.md entries
    const [allTasks] = await db.execute(
      `SELECT project_id, LEFT(content, 200) AS snippet, updated_at
       FROM project_files
       WHERE path = 'TASKS.md'
       ORDER BY updated_at DESC`
    );

    console.log(`Total TASKS.md files in database: ${allTasks.length}`);
    console.log('─'.repeat(80));

    if (allTasks.length > 0) {
      allTasks.forEach((row, i) => {
        console.log(`[${i + 1}] Project ID : ${row.project_id}`);
        console.log(`    Snippet    : ${row.snippet}`);
        console.log(`    Updated At : ${row.updated_at}`);
        console.log();
      });
    } else {
      console.log('No TASKS.md files found in project_files table.');
    }

    // Check if the table even has the expected content
    const [[{ count }]] = await db.execute(
      `SELECT COUNT(*) as count FROM project_files WHERE path = 'TASKS.md'`
    );
    console.log(`\nTotal TASKS.md records: ${count}`);
  } catch (err) {
    console.error('❌ Query error:', err.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
