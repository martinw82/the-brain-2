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

  const [rows] = await db.execute("SELECT id FROM workflow_versions WHERE id = '?'");
  console.log('Rows with id=?:', rows);

  // Or check for any id that contains '?' 
  const [rows2] = await db.execute("SELECT id FROM workflow_versions WHERE id LIKE '%?%'");
  console.log('Rows containing ?:', rows2);

  await db.end();
}
check().catch(console.error);
