import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkWeekData() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  // Get this week's Monday
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
  const mondayStr = monday.toISOString().split('T')[0];
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  const nextMondayStr = nextMonday.toISOString().split('T')[0];

  console.log('Week start:', mondayStr, '-> next Monday:', nextMondayStr);

  // Sessions
  const [sessions] = await conn.execute(
    `SELECT id, duration_s, created_at FROM sessions WHERE created_at >= ? AND created_at < ?`,
    [mondayStr, nextMondayStr]
  );
  console.log('Sessions this week:', sessions.length, sessions);

  // Daily checkins
  const [checkins] = await conn.execute(
    `SELECT id, date, sleep_hours, energy_level FROM daily_checkins WHERE date >= ? AND date < ?`,
    [mondayStr, nextMondayStr]
  );
  console.log('Checkins this week:', checkins.length, checkins);

  // Training logs
  const [training] = await conn.execute(
    `SELECT id, date, duration_minutes FROM training_logs WHERE date >= ? AND date < ?`,
    [mondayStr, nextMondayStr]
  );
  console.log('Training this week:', training.length, training);

  // Outreach
  const [outreach] = await conn.execute(
    `SELECT id, date, type FROM outreach_log WHERE date >= ? AND date < ?`,
    [mondayStr, nextMondayStr]
  );
  console.log('Outreach this week:', outreach.length, outreach);

  // Staging done (filed_at in range)
  const [staging] = await conn.execute(
    `SELECT id, filed_at, status FROM staging WHERE filed_at >= ? AND filed_at < ?`,
    [mondayStr, nextMondayStr]
  );
  console.log('Staging completed this week:', staging.length, staging);

  await conn.end();
}

checkWeekData().catch((e) => {
  console.error(e);
  process.exit(1);
});
