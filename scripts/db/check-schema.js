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

  console.log('--- rel_entities columns ---');
  const [cols] = await db.execute('DESCRIBE rel_entities');
  console.log(cols.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- project_files columns ---');
  const [pf] = await db.execute('DESCRIBE project_files');
  console.log(pf.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- file_summaries columns ---');
  const [fs] = await db.execute('DESCRIBE file_summaries');
  console.log(fs.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- rel_entity_links columns ---');
  const [rel] = await db.execute('DESCRIBE rel_entity_links');
  console.log(rel.map(c => `${c.Field} (${c.Type})`).join(', '));
  const [ai] = await db.execute('DESCRIBE ai_usage');
  console.log(ai.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- workflow_templates columns ---');
  const [wt] = await db.execute('DESCRIBE workflow_templates');
  console.log(wt.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- Does workflow_versions exist? ---');
  try {
    const [v] = await db.execute('DESCRIBE workflow_versions');
    console.log('Columns:', v.map(c => c.Field).join(', '));
  } catch (e) {
    console.log('NOT FOUND:', e.message);
  }

  await db.end();
}
check().catch(console.error);
