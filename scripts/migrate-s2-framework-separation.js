/**
 * ============================================================
 * MIGRATION: S2 Framework Separation
 * ============================================================
 * Run: node scripts/migrate-s2-framework-separation.js
 *
 * 1. Adds project_template_id, framework_template_id, framework columns
 * 2. Reclassifies existing templates into project_type / framework categories
 * ============================================================
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

async function migrate() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
  });

  console.log('🔧 Running S2 Framework Separation migration...\n');

  const columns = [
    { name: 'project_template_id', type: 'VARCHAR(36)' },
    { name: 'framework_template_id', type: 'VARCHAR(36)' },
    { name: 'framework', type: 'VARCHAR(64)' },
  ];

  for (const col of columns) {
    try {
      const [check] = await db.execute(
        `SELECT 1 FROM pragma_table_info('projects') WHERE name = ?`,
        [col.name]
      );
      if (check.length === 0) {
        await db.execute(`ALTER TABLE projects ADD COLUMN ${col.name} ${col.type}`);
        console.log(`  ✅ Added column: projects.${col.name}`);
      } else {
        console.log(`  ⏭️  Column exists: projects.${col.name}`);
      }
    } catch (err) {
      console.error(`  ❌ Failed ${col.name}: ${err.message}`);
    }
  }

  try {
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_projects_template ON projects(project_template_id)`);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_projects_framework ON projects(framework)`);
    console.log('  ✅ Created indexes');
  } catch (err) {
    console.error('  ❌ Indexes:', err.message);
  }

  const frameworkNames = ['BUIDL', 'Agile', 'Scrum', 'BUIDL Framework', 'Agile Framework', 'Scrum Framework'];
  for (const name of frameworkNames) {
    await db.execute(
      `UPDATE templates SET category = 'framework' WHERE name = ? AND (category IS NULL OR category = 'custom')`,
      [name]
    );
  }
  await db.execute(`UPDATE templates SET category = 'project_type' WHERE category IS NULL OR category = 'custom'`);
  console.log('  ✅ Reclassified existing templates');

  console.log('\n🎉 Migration complete.');
  await db.end();
  process.exit(0);
}

migrate().catch(err => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
