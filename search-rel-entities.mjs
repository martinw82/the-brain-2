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
    // Search rel_entities for "Consolidate documentation" in l0_raw
    const [rows] = await db.execute(
      `SELECT uri, name, type, LEFT(l0_raw, 200) AS snippet, domain, updated_at
       FROM rel_entities
       WHERE l0_raw LIKE '%Consolidate documentation%'
       ORDER BY updated_at DESC`
    );

    console.log(`Found ${rows.length} rel_entities containing "Consolidate documentation":`);
    console.log('─'.repeat(80));

    if (rows.length > 0) {
      rows.forEach((row, i) => {
        console.log(`[${i + 1}] URI        : ${row.uri}`);
        console.log(`    Name       : ${row.name}`);
        console.log(`    Type       : ${row.type}`);
        console.log(`    Domain     : ${row.domain}`);
        console.log(`    Snippet    : ${row.snippet}`);
        console.log(`    Updated At : ${row.updated_at}`);
        console.log();
      });
    } else {
      console.log('No rel_entities found containing "Consolidate documentation".');
    }
  } catch (err) {
    console.error('❌ Query error:', err.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
