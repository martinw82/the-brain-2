// scripts/step-executor.js — Always-on workflow step executor daemon (A1)
//
// Usage:
//   node scripts/step-executor.js           # run continuously
//   node scripts/step-executor.js --once    # single pass (debug/cron)
//
// Env: same DB_* vars as the API. EXECUTOR_INTERVAL_MS (default 5000).

import 'dotenv/config';
import mysql from 'mysql2/promise';
import {
  ensureExecutorSchema,
  runExecutorOnce,
} from '../api/_lib/executor/stepExecutor.js';

const INTERVAL = parseInt(process.env.EXECUTOR_INTERVAL_MS || '5000', 10);
const ONCE = process.argv.includes('--once');
const QUIET_ACTIONS = new Set([
  'waiting_worker',
  'waiting_task',
  'skipped_manual_mode',
  'error',
]);

function getPool() {
  return mysql.createPool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl:
      process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: true },
    connectionLimit: 3,
    waitForConnections: true,
  });
}

async function main() {
  const pool = getPool();
  const created = await ensureExecutorSchema(pool);
  console.log(
    `[step-executor] schema ensured${created.length ? ': ' + created.join(', ') : ' (already present)'}`
  );

  if (ONCE) {
    const results = await runExecutorOnce(pool);
    console.log('[step-executor] runOnce:', JSON.stringify(results, null, 2));
    await pool.end();
    return;
  }

  console.log(`[step-executor] daemon started (interval ${INTERVAL}ms)`);
  let running = true;
  const shutdown = async (sig) => {
    console.log(`[step-executor] ${sig} received, shutting down`);
    running = false;
    await pool.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  while (running) {
    try {
      const results = await runExecutorOnce(pool);
      const acted = results.filter((r) => !QUIET_ACTIONS.has(r.action));
      if (acted.length) {
        console.log(
          `[step-executor] ${new Date().toISOString()} ${JSON.stringify(acted)}`
        );
      }
    } catch (e) {
      console.error('[step-executor] loop error:', e.message);
    }
    await new Promise((r) => setTimeout(r, INTERVAL));
  }
}

main().catch((e) => {
  console.error('[step-executor] fatal:', e);
  process.exit(1);
});
