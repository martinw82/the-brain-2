import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function test() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true }
  });

  const params = [
    'system-product-launch-v3',
    'system-product-launch',
    3,
    'Test',
    'desc',
    '📋',
    JSON.stringify([]),
    JSON.stringify([]),
    JSON.stringify([]),
    'test'
  ];

  console.log('Testing with exact params from handler (10 values)');
  try {
    const result = await db.execute(
      `INSERT INTO workflow_versions 
       (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      params
    );
    console.log('Insert success:', result);
  } catch (e) {
    console.error('Insert error:', e.message);
    console.error('Code:', e.code);
    console.error('Failing SQL:', e.sql);
  }

  await db.end();
}
test().catch(console.error);
