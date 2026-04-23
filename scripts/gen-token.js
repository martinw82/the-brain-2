import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

async function getToken() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  const [rows] = await conn.execute('SELECT id, email FROM users LIMIT 1');
  if (!rows.length) {
    console.log('No users found');
    process.exit(1);
  }
  const user = rows[0];
  const token = jwt.sign(
    { userId: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  console.log('User ID:', user.id);
  console.log('Token:', token);
  await conn.end();
}

getToken().catch((e) => {
  console.error(e);
  process.exit(1);
});
