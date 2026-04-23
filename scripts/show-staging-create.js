import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function showCreate() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  const [rows] = await conn.execute('SHOW CREATE TABLE staging');
  console.log(rows[0]['Create Table']);

  await conn.end();
}
showCreate().catch((e) => {
  console.error(e);
  process.exit(1);
});
