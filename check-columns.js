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

  const [cols] = await db.execute('SHOW COLUMNS FROM rel_entities');
  console.log('rel_entities column details:');
  cols.forEach(c => console.log(`  ${c.Field}: Type=${c.Type}, Null=${c.Null}, Key=${c.Key}, Default=${c.Default}`));

  await db.end();
}
check().catch(console.error);
