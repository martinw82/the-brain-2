import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true }
  });

  const tables = ['rel_entities', 'rel_entity_links', 'rel_entity_tags', 'project_files', 'file_summaries', 'ai_usage', 'workflow_templates', 'workflow_versions'];
  for (const tbl of tables) {
    try {
      const [cols] = await db.execute(`DESCRIBE ${tbl}`);
      console.log(`\n--- ${tbl} ---`);
      console.log(cols.map(c => `${c.Field} (${c.Type})`).join(', '));
    } catch (e) {
      console.log(`\n--- ${tbl} ---`);
      console.log('ERROR:', e.message);
    }
  }

  await db.end();
}
check().catch(console.error);
