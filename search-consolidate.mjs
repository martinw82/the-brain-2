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
    // Search for files containing "Consolidate documentation"
    const [rows] = await db.execute(
      `SELECT project_id, path, LEFT(content, 200) AS snippet, updated_at
       FROM project_files
       WHERE content LIKE '%Consolidate documentation%'
       ORDER BY updated_at DESC`
    );

    console.log(`Found ${rows.length} file(s) containing "Consolidate documentation":`);
    console.log('─'.repeat(80));

    if (rows.length > 0) {
      rows.forEach((row, i) => {
        console.log(`[${i + 1}] Project ID : ${row.project_id}`);
        console.log(`    Path       : ${row.path}`);
        console.log(`    Snippet    : ${row.snippet}`);
        console.log(`    Updated At : ${row.updated_at}`);
        console.log();
      });
    } else {
      console.log('No files found containing "Consolidate documentation".');
    }
  } catch (err) {
    console.error('❌ Query error:', err.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
