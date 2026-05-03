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

  const [triggers] = await db.execute("SHOW TRIGGERS LIKE 'workflow_versions'");
  console.log('Triggers on workflow_versions:', JSON.stringify(triggers, null, 2));

  await db.end();
}
check().catch(console.error);
