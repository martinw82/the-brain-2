import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  // Distinct statuses
  const [statusRows] = await conn.execute(
    'SELECT DISTINCT status, COUNT(*) as cnt FROM staging GROUP BY status'
  );
  console.log('Staging statuses:', statusRows);

  // Count where folder_path IS NOT NULL
  const [folderRows] = await conn.execute(
    "SELECT COUNT(*) as cnt FROM staging WHERE folder_path IS NOT NULL AND folder_path != ''"
  );
  console.log('Staging with folder_path:', folderRows[0].cnt);

  // Recent staging (last 7 days) by created_at or updated_at
  const [recent] = await conn.execute(
    'SELECT COUNT(*) as cnt FROM staging WHERE updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
  );
  console.log('Staging updated last 7 days:', recent[0].cnt);

  await conn.end();
}
check().catch((e) => {
  console.error(e);
  process.exit(1);
});
