import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  const [rows] = await connection.execute(
    `SELECT status, COUNT(*) as cnt FROM workflow_instances GROUP BY status`
  );
  console.log('Workflow instances by status:');
  rows.forEach((r) => console.log(`${r.status}: ${r.cnt}`));

  // Also show running instances with last_activity_at null or old
  const [stale] = await connection.execute(
    `SELECT id, started_at, last_activity_at, status FROM workflow_instances WHERE status = 'running' AND (last_activity_at IS NULL OR last_activity_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE))`
  );
  console.log(`Stale running instances (no activity >5min): ${stale.length}`);

  await connection.end();
}

check().catch((e) => {
  console.error(e);
  process.exit(1);
});
