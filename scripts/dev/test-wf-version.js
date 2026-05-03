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

  // Check existing
  const [existing] = await db.execute('SELECT id FROM workflow_versions');
  console.log('Existing version IDs:', existing.map(r => r.id));

  const wfId = 'system-product-launch';
  const [current] = await db.execute(
    'SELECT version FROM workflow_templates WHERE id = ?',
    [wfId]
  );
  console.log('Current version row:', current[0]);
  const newVersion = (current[0]?.version || 1) + 1;
  console.log('New version would be:', newVersion);

  // Skip if already exists
  const versionId = `${wfId}-v${newVersion}`;
  if (existing.some(r => r.id === versionId)) {
    console.log(`Version ${versionId} already exists, skipping insert`);
  } else {
    console.log('Attempting to insert version ID:', versionId);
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
      console.log('Insert result:', result);
    } catch (e) {
      console.error('Insert error:', e.message);
      console.error('Code:', e.code);
      console.error('SQL State:', e.sqlState);
      console.error('Errno:', e.errno);
    }
  }

  await db.end();
}
test().catch(console.error);
