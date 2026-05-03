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
  const versionId = `${wfId}-v3`;
  
  console.log('Testing direct INSERT with literal values...');
  try {
    const sql = `
      INSERT INTO workflow_versions 
      (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
      VALUES ('${versionId}', '${wfId}', 3, 'Test', 'desc', '📋', '[]', '[]', '[]', 'test', NOW())
    `;
    console.log('SQL:', sql);
    const result = await db.execute(sql);
    console.log('Insert success:', result);
  } catch (e) {
    console.error('Insert error:', e.message);
    console.error('Code:', e.code);
  }

  await db.end();
}
test().catch(console.error);
