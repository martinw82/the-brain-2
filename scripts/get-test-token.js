import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
dotenv.config();

async function getUser() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  const [users] = await conn.execute('SELECT id, email FROM users LIMIT 1');
  console.log('First user:', JSON.stringify(users[0], null, 2));

  if (users[0]) {
    const token = jwt.sign(
      { userId: users[0].id, email: users[0].email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    console.log('Generated JWT:', token);
  }

  await conn.end();
}
getUser().catch((e) => {
  console.error(e);
  process.exit(1);
});
