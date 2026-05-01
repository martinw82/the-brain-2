import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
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

  const [users] = await db.execute('SELECT id, email, name FROM users LIMIT 5');
  console.log('Users:', JSON.stringify(users, null, 2));

  // Generate a token for first user
  if (users.length > 0) {
    const userId = users[0].id;
    const token = jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
    console.log('\nTOKEN for', users[0].email, ':', token);
  }

  await db.end();
}
check().catch(console.error);
