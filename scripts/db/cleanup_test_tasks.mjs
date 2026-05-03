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

    // Query 1: Find all Task rel_entities with 'Test Task' in name OR title
    console.log('📋 Step 1: Finding rel_entities with name containing "Test Task" and type="Task"');
    const [taskEntities] = await db.execute(
      `SELECT uri, name, metadata
       FROM rel_entities
       WHERE type = 'Task' AND (name LIKE '%Test Task%' OR metadata LIKE '%Test Task%')
       ORDER BY created_at DESC`,
      []
    );
    console.log(`   Found ${taskEntities.length} matching rel_entity record(s)`);
    
    if (taskEntities.length === 0) {
      console.log('   No "Test Task" rel_entities found. Nothing to delete.');
      return;
    }

    console.log();
    console.log('📋 Step 2: Checking for matching tasks...');
    console.log();

    const orphans = [];
    const valid = [];

    for (const entity of taskEntities) {
      // Extract task ID from URI (format: 'task:xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx')
      const taskId = entity.uri.replace('task:', '');
      
      const [[{ exists }]] = await db.execute(
        `SELECT COUNT(*) as count FROM tasks WHERE id = ?`,
        [taskId]
      );
      
      const hasMatchingTask = exists > 0;
      
      if (hasMatchingTask) {
        valid.push({ uri: entity.uri, name: entity.name, taskId });
        console.log(`   ✅ MATCH: ${entity.uri} -> ${entity.name} (taskId: ${taskId})`);
      } else {
        orphans.push({ uri: entity.uri, name: entity.name, taskId });
        console.log(`   ❌ ORPHAN: ${entity.uri} -> ${entity.name} (taskId: ${taskId}) - NO MATCHING TASK`);
      }
    }

    console.log();
    console.log('━'.repeat(80));
    console.log();
    console.log(`📊 Summary:`);
    console.log(`   Total rel_entities found : ${taskEntities.length}`);
    console.log(`   Valid (have matching task): ${valid.length}`);
    console.log(`   Orphans (to delete)      : ${orphans.length}`);
    console.log();

    if (orphans.length === 0) {
      console.log('✅ No orphaned records found. Nothing to delete.');
      return;
    }

    console.log('📋 Step 3: Deleting orphaned records...');
    console.log();

    // Delete each orphan
    for (const orphan of orphans) {
      await db.execute(
        `DELETE FROM rel_entities WHERE uri = ?`,
        [orphan.uri]
      );
      console.log(`   🗑️  Deleted: ${orphan.uri} (${orphan.name})`);
    }

    console.log();
    console.log('━'.repeat(80));
    console.log();
    console.log('✅ Cleanup complete!');
    console.log();
    console.log('Deleted records:');
    orphans.forEach(o => {
      console.log(`   - URI: ${o.uri}`);
      console.log(`     Name: ${o.name}`);
      console.log(`     Extracted Task ID: ${o.taskId}`);
      console.log();
    });

  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await db.end();
  }
}

main();
