import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function describe() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });
  const [cols] = await conn.query('DESCRIBE rel_entities');
  console.log('Columns in rel_entities:');
  cols.forEach((c) => console.log(c.Field, '-', c.Type));
  await conn.end();
}
describe().catch((e) => {
  console.error(e);
  process.exit(1);
});
