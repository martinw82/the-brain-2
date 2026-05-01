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
    // Search for "consolidate" anywhere in project_files
    const [pfRows] = await db.execute(
      `SELECT project_id, path, LEFT(content, 200) AS snippet, updated_at
       FROM project_files
       WHERE content LIKE '%consolidate%'
       ORDER BY updated_at DESC`
    );

    console.log(`project_files with "consolidate": ${pfRows.length}`);
    if (pfRows.length > 0) {
      pfRows.forEach((row, i) => {
        console.log(`[${i + 1}] ${row.path} (${row.project_id}): ${row.snippet}`);
      });
    }
    console.log();

    // Search for "consolidate" in rel_entities
    const [reRows] = await db.execute(
      `SELECT uri, name, type, LEFT(l0_raw, 200) AS snippet
       FROM rel_entities
       WHERE l0_raw LIKE '%consolidate%'
       ORDER BY updated_at DESC`
    );

    console.log(`rel_entities with "consolidate": ${reRows.length}`);
    if (reRows.length > 0) {
      reRows.forEach((row, i) => {
        console.log(`[${i + 1}] ${row.type} - ${row.name}: ${row.snippet}`);
      });
    }
  } catch (err) {
    console.error('❌ Query error:', err.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
