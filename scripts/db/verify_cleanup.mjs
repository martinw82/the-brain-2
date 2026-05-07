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
    console.log('✅ Connected to database:', DB_NAME);
    console.log('━'.repeat(80));
    console.log();

    // Verify deletion - check for any remaining Test Task rel_entities
    console.log('📋 Verification: Checking for any remaining "Test Task" rel_entities...');
    const [remaining] = await db.execute(
      `SELECT uri, name, metadata
       FROM rel_entities
       WHERE type = 'Task' AND (name LIKE '%Test Task%' OR metadata LIKE '%Test Task%')`,
      []
    );
    
    console.log();
    if (remaining.length === 0) {
      console.log('✅ Verification PASSED: No "Test Task" rel_entities remain.');
    } else {
      console.log('⚠️  WARNING: Found remaining records:');
      remaining.forEach(r => {
        console.log(`   - URI: ${r.uri}, Name: ${r.name}`);
      });
    }
    
    console.log();
    console.log('📋 Final database state check:');
    const [[{ totalRelTasks }]] = await db.execute(
      `SELECT COUNT(*) as totalRelTasks FROM rel_entities WHERE type = 'Task'`
    );
    console.log(`   Total Task rel_entities in database: ${totalRelTasks}`);
    
    const [[{ totalTasks }]] = await db.execute(
      `SELECT COUNT(*) as totalTasks FROM tasks`
    );
    console.log(`   Total rows in tasks table: ${totalTasks}`);

  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
