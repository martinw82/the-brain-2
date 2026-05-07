#!/usr/bin/env node
/**
 * Manual integration test for Synthesis Worker v3
 * Usage: node scripts/run-synthesis.js [--uri=brain://...] [--dry-run] [--batch=N]
 *
 * Without --uri, processes up to 10 pending_synthesis Chats.
 * Requires DB connection from .env and migration S2-00 applied.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { runSynthesisWorker } from '../src/synthesisWorker.js';
import { cascadeLLMCall } from '../src/synthesisWorker.js';

dotenv.config();

async function main() {
  const args = process.argv.slice(2);
  const options = { dryRun: false, batchSize: 10, uri: null };

  for (const arg of args) {
    if (arg.startsWith('--uri=')) options.uri = arg.slice(5);
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg.startsWith('--batch='))
      options.batchSize = parseInt(arg.slice(7));
  }

  const config = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
    multipleStatements: true,
    connectTimeout: 10000,
  };

  let connection;
  try {
    connection = await mysql.createConnection(config);
    console.log('✅ Connected to DB');

    // If a specific URI provided, verify it exists
    if (options.uri) {
      const [rows] = await connection.execute(
        `SELECT * FROM rel_entities WHERE uri = ? AND status = 'pending_synthesis'`,
        [options.uri]
      );
      if (rows.length === 0) {
        console.error(
          `❌ No Chat found at ${options.uri} with status pending_synthesis`
        );
        process.exit(1);
      }
      console.log(`▶️  Processing single Chat: ${options.uri}`);
    } else {
      const [count] = await connection.execute(
        `SELECT COUNT(*) as c FROM rel_entities WHERE status = 'pending_synthesis' AND type = 'Chat'`
      );
      console.log(
        `📥 Found ${count[0].c} pending_synthesis Chats (batch size ${options.batchSize})`
      );
    }

    const results = await runSynthesisWorker(connection, {
      uri: options.uri,
      batchSize: options.batchSize,
      dryRun: options.dryRun,
      aiCall: cascadeLLMCall,
    });

    console.log('\n✅ Synthesis complete');
    console.log('Processed:', results.processed.length);
    console.log('Errors:', results.errors.length);
    console.log('Duplicates found:', results.duplicates_found);
    console.log('Contradictions:', results.contradictions_detected);
    console.log('Auto-approved:', results.auto_approved);
    console.log('Review required:', results.review_required);
    if (results.errors.length) {
      console.error('Errors:', results.errors);
    }
    process.exit(0);
  } catch (err) {
    console.error('❌ Synthesis failed:', err);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

main();
