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
  
  // Get current version
  const [current] = await db.execute(
    'SELECT version FROM workflow_templates WHERE id = ?',
    [wfId]
  );
  const currentVersion = current[0]?.version || 1;
  const newVersion = currentVersion + 1;
  const versionId = `${wfId}-v${newVersion}`;
  
  console.log(`Current version: ${currentVersion}, trying to insert v${newVersion} as ${versionId}`);

  try {
    const result = await db.execute(
      `INSERT INTO workflow_versions 
       (id, workflow_template_id, version, name, description, icon, steps, inputs, edges, change_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        versionId,
        wfId,
        newVersion,
        'Test',
        'desc',
        '📋',
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify([]),
        'test'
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
