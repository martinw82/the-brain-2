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

  // Try inserting a test version record
  try {
    const wfId = 'test-workflow-id';
    const newVersion = 1;
    const result = await db.execute(
      `INSERT INTO workflow_versions 
       (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        `${wfId}-v${newVersion}`,
        wfId,
        newVersion,
        'Test Workflow',
        'Test description',
        '📋',
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify([]),
        'Test change summary'
      ]
    );
    console.log('Insert success:', result);
  } catch (e) {
    console.error('Insert failed:', e.message);
    console.error('Code:', e.code);
    console.error('SQL State:', e.sqlState);
  }

  await db.end();
}
test().catch(console.error);
