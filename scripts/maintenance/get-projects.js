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

  const [projects] = await db.execute('SELECT id, name FROM projects WHERE user_id = ? LIMIT 5', ['0b47e0aa-9b06-4ec1-bfa8-e104404ae96c']);
  console.log('Projects for user:', JSON.stringify(projects, null, 2));

  // Also get a file path from project_files
  if (projects.length > 0) {
    const [files] = await db.execute('SELECT path FROM project_files WHERE project_id = ? LIMIT 5', [projects[0].id]);
    console.log('Files in project:', files.map(f => f.path));
  }

  await db.end();
}
check().catch(console.error);
