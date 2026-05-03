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

  const projId = 'a1540d63-968a-4e8b-b6ab-f6640daba030';
  const [rows] = await db.execute('SELECT * FROM rel_entities WHERE uri = ?', [`brain://project/${projId}`]);
  console.log('Project entity:', rows.length ? rows[0] : 'NOT FOUND');

  await db.end();
}
check().catch(console.error);
