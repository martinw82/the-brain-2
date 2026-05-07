#!/usr/bin/env node
/**
 * Manual synthesis trigger — run from project root
 * Usage: node scripts/trigger-synthesis.js <chatUri> [batchSize]
 */

import { createPool } from 'mysql2/promise';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';
import { runSynthesisWorker } from '../src/synthesisWorker.js';

// Load .env from project root
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CHAT_URI = process.argv[2];
const BATCH_SIZE = parseInt(process.argv[3]) || 5;

async function main() {
  if (!CHAT_URI) {
    console.error('Usage: node trigger-synthesis.js <chatUri> [batchSize]');
    console.error('Example: node trigger-synthesis.js chat:capture-1777239807088 1');
    process.exit(1);
  }

  const pool = createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  console.log(`[Trigger] Starting synthesis for ${CHAT_URI} (batchSize=${BATCH_SIZE})`);
  console.log('---');

  try {
    const result = await runSynthesisWorker(pool, {
      batchSize: BATCH_SIZE,
      dryRun: false,
      aiCall: null,
      uri: CHAT_URI,
    });

    console.log('---');
    console.log('[Result]', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('[Error]', err);
    console.error('[Stack]', err.stack);
  } finally {
    await pool.end();
  }
}

main();
