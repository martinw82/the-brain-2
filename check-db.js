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

  const [rows] = await db.execute('SELECT * FROM schema_migrations ORDER BY version');
  console.log('Applied migrations:', rows.map(r => r.version).join(', '));
  console.log('Total:', rows.length);

  console.log('\n--- workflow_templates columns ---');
  const [cols1] = await db.execute('DESCRIBE workflow_templates');
  console.log(cols1.map(c => c.Field).join(', '));

  console.log('\n--- workflow_versions exists? ---');
  try {
    const [cols2] = await db.execute('DESCRIBE workflow_versions');
    console.log('Columns:', cols2.map(c => c.Field).join(', '));
  } catch (e) {
    console.log('Table does not exist:', e.message);
  }

  console.log('\n--- ai_usage columns ---');
  const [cols3] = await db.execute('DESCRIBE ai_usage');
  console.log(cols3.map(c => `${c.Field} (${c.Type})`).join(', '));

  console.log('\n--- file_summaries columns ---');
  const [cols4] = await db.execute('DESCRIBE file_summaries');
  console.log(cols4.map(c => `${c.Field} (${c.Type})`).join(', '));

  await db.end();
}
check().catch(console.error);
