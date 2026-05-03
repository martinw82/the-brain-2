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

  const wfId = 'system-product-launch';
  const versionId = `${wfId}-v999`;
  
  console.log('Testing minimal insert (only required columns, using DEFAULT for others)...');
  try {
    const result = await db.execute(
      `INSERT INTO workflow_versions (id, workflow_template_id, version, name) VALUES (?, ?, ?, ?)`,
      [versionId, wfId, 999, 'Test version 999']
    );
    console.log('Insert success:', result);
  } catch (e) {
    console.error('Insert error:', e.message);
    console.error('Code:', e.code);
  }

  await db.end();
}
test().catch(console.error);
