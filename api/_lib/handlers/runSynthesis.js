// Handler for synthesis endpoint — triggers the synthesis worker asynchronously
// Returns immediately; worker continues in background with its own DB connection.
// This is SAFE because runSynthesisWorker only uses the passed db connection.

import { runSynthesisWorker } from '../../../src/synthesisWorker.js';
import mysql from 'mysql2/promise';

export default async function handleRunSynthesis(req, res, { ok, err }) {
  if (req.method !== 'GET') return err(res, 'GET only', 405);

  const { run, uri } = req.query;
  if (run !== 'true') return err(res, 'Missing run=true parameter', 400);

  // Fire worker in background with its own DB connection
  mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
  }).then((workerDb) => {
    runSynthesisWorker(workerDb, { uri: uri || undefined })
      .then((result) => {
        console.log(`[Synthesis] Background worker done: ${result.processed.length} processed, ${result.errors.length} errors`);
      })
      .catch((e) => {
        console.error('[Synthesis] Background worker failed:', e.message);
      })
      .finally(() => {
        workerDb.end().catch(() => {});
      });
  }).catch((e) => {
    console.error('[Synthesis] Worker DB connection failed:', e.message);
  });

  return ok(res, { success: true, async: true, message: 'Synthesis worker started in background' });
}