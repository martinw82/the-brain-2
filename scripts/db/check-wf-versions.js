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

  const [rows] = await db.execute('SELECT id, name, version FROM workflow_templates LIMIT 20');
  console.log('Workflow templates:');
  rows.forEach(r => console.log(`  ${r.id}: ${r.name} (version=${r.version})`));

  await db.end();
}
check().catch(console.error);
