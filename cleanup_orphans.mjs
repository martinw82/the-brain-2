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

const projectId = '7741b175-9f38-42f8-b515-bdeb1a7f4023';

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

    // Step 1: Find orphan Task URIs
    console.log(`🔍 STEP 1: Finding orphan Task URIs for project ${projectId}...`);
    const [orphans] = await db.execute(
      `SELECT uri 
       FROM rel_entities r 
       WHERE type='Task' 
         AND domain = ? 
         AND NOT EXISTS (
           SELECT 1 FROM tasks t 
           WHERE t.id = REPLACE(r.uri, 'task:', '')
         )`,
      [projectId]
    );

    if (orphans.length === 0) {
      console.log('   No orphaned Task entities found.');
    } else {
      console.log(`   Found ${orphans.length} orphaned Task entity(ies):`);
      orphans.forEach((row, idx) => {
        console.log(`   [${idx + 1}] ${row.uri}`);
      });
    }

    // Step 2: Delete orphans if any
    if (orphans.length > 0) {
      console.log();
      console.log(`🗑️  STEP 2: Deleting ${orphans.length} orphaned Task entity(ies)...`);

      for (const orphan of orphans) {
        const uri = orphan.uri;

        // Delete from rel_entity_links first (foreign key dependency)
        const [linksDeleted] = await db.execute(
          'DELETE FROM rel_entity_links WHERE entity_uri = ?',
          [uri]
        );

        // Delete from rel_entities
        const [entitiesDeleted] = await db.execute(
          'DELETE FROM rel_entities WHERE uri = ?',
          [uri]
        );

        console.log(`   Deleted ${uri}: ${entitiesDeleted.affectedRows} rel_entity row(s), ${linksDeleted.affectedRows} rel_entity_link row(s)`);
      }
    }

    // Step 3: Confirm counts
    console.log();
    console.log('📊 STEP 3: Final counts confirmation...');

    const [tasksResult] = await db.execute(
      'SELECT COUNT(*) as count FROM tasks WHERE project_id = ?',
      [projectId]
    );
    const tasksCount = tasksResult[0].count;

    const [relEntitiesResult] = await db.execute(
      'SELECT COUNT(*) as count FROM rel_entities WHERE type = ? AND domain = ?',
      ['Task', projectId]
    );
    const relEntitiesCount = relEntitiesResult[0].count;

    console.log(`   Tasks table count       : ${tasksCount}`);
    console.log(`   rel_entities Task count : ${relEntitiesCount}`);

    if (tasksCount === relEntitiesCount) {
      console.log('   ✅ Counts match! Orphan cleanup complete.');
    } else {
      console.log(`   ⚠️  Count mismatch: abs diff = ${Math.abs(tasksCount - relEntitiesCount)}`);
    }

    console.log();
    console.log('━'.repeat(80));
    console.log('Summary:');
    console.log(`  - Orphan URIs found: ${orphans.length}`);
    orphans.forEach(row => console.log(`    ${row.uri}`));
    console.log(`  - Final counts — tasks: ${tasksCount}, rel_entities Task: ${relEntitiesCount}`);

  } finally {
    await db.end();
  }
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
