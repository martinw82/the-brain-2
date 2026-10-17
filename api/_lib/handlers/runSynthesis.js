// Handler for synthesis endpoint — triggers the synthesis worker asynchronously
// Returns immediately for normal runs; returns synchronously for dry-run tests.
// Supports: run=true (process queue), dryRun=true (test with no DB writes)

import { runSynthesisWorker } from '../../../src/synthesisWorker.js';
import { callCascade } from '../../../src/lib/llmCaller.js';
import mysql from 'mysql2/promise';

export default async function handleRunSynthesis(req, res, { ok, err }) {
  if (req.method !== 'GET') return err(res, 'GET only', 405);

  const { run, uri, dryRun, text, customPrompt } = req.query;
  if (run !== 'true') return err(res, 'Missing run=true parameter', 400);

  // ── DRY RUN: test the cascade without touching the DB ──────────────
  if (dryRun === 'true') {
    const testText = text || 'Test synthesis input. Extract entities from this short text.';
    const prompt = customPrompt
      ? `You are a synthesis worker. Follow these instructions:\n${customPrompt}\n\nInput:\n${testText}`
      : testText;

    const log = [];
    const startTime = Date.now();
    log.push(`[${new Date().toISOString()}] Dry-run synthesis starting`);
    log.push(`[INFO] Test text: ${testText.length} chars`);
    if (customPrompt) log.push(`[INFO] Using custom prompt (${customPrompt.length} chars)`);
    log.push('');

    try {
      const result = await callCascade(prompt, 'dry-run', 0);
      const totalTime = Date.now() - startTime;
      log.push(`[${new Date().toISOString()}] Done in ${totalTime}ms`);

      if (result) {
        let parsed = null;
        try {
          parsed = JSON.parse(result);
        } catch (e) {
          log.push(`[WARN] Response is not valid JSON: ${e.message}`);
        }

        return ok(res, {
          success: true,
          dryRun: true,
          totalTime,
          response: result,
          parsed,
          log,
        });
      } else {
        log.push('\u2717 All cascade providers failed');
        return ok(res, {
          success: false,
          dryRun: true,
          totalTime,
          error: 'All cascade providers failed',
          log,
        });
      }
    } catch (e) {
      log.push(`\u2717 Error: ${e.message}`);
      return ok(res, {
        success: false,
        dryRun: true,
        error: e.message,
        log,
      });
    }
  }

  // ── PRODUCTION RUN: fire worker in background ──────────────────────
  const ssl =
    process.env.DB_SSL === 'false'
      ? undefined
      : { rejectUnauthorized: true };

  mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl,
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
