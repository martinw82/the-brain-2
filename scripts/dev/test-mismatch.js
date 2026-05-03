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

  console.log('Testing with only 9 parameters (one short)...');
  try {
    const result = await db.execute(
      `INSERT INTO workflow_versions 
       (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        versionId,
        wfId,
        999,
        'Test',
        'desc',
        '📋',
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify([])
        // missing 10th element (change_summary)
      ]
    );
    console.log('Insert success:', result);
  } catch (e) {
    console.error('Insert error:', e.message);
    console.error('Code:', e.code);
  }

  await db.end();
}
test().catch(console.error);
