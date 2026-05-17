#!/usr/bin/env node
/**
 * Standalone synthesis debug script.
 * Connects to TiDB, creates a test capture, runs the worker, logs everything.
 *
 * Usage: node scripts/debug-synthesis.js
 *
 * Environment: uses .env for DB credentials
 */

import 'dotenv/config';
import mysql from 'mysql2/promise';
import crypto from 'crypto';
import { runSynthesisWorker } from '../src/synthesisWorker.js';

// ── Config ────────────────────────────────────────────────────────────────
const TEST_USER_ID = 'f1fb8212-96bc-41c1-8a2d-f2ffc34bbe12'; // test-synth@debug.local

// Test content — a short but realistic session capture
const TEST_CONTENT = `Session: Testing synthesis pipeline

What we did:
- We set up the local dev environment with a .env file
- Created a test user account for isolated testing
- Need to verify the synthesis pipeline works end-to-end

Key decisions:
- Using TiDB Cloud directly from local machine for testing
- Test user data can be cleaned up by deleting user_id = f1fb8212

Next actions:
- Debug why the cascade is slow
- Check which providers/models actually work
- Fix the cascade timeout and chunk sizes
- Get session captures properly synthesised

Blockers:
- Cascade timing out with all providers failing
- Need to identify working free models

Notes:
- The pipeline has 3 successful runs from May 16
- But after server restart, no new entities processed
- Async handler was added to fix HTTP timeout
- Step-level logging was added for debugging`;

async function main() {
  console.log('═'.repeat(60));
  console.log('🔬 Synthesis Debug Script');
  console.log('═'.repeat(60));

  // 1. Connect to DB
  console.log('\n📡 Connecting to TiDB...');
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true },
  });
  console.log('✅ Connected');

  try {
    // 2. Check user exists
    const [users] = await db.execute(
      'SELECT id, email FROM users WHERE id = ?', [TEST_USER_ID]
    );
    console.log(`\n👤 Test user: ${users.length > 0 ? users[0].email : 'NOT FOUND'}`);

    // 3. Create a test Chat entity (brain-capture)
    const chatUri = `chat:debug-${Date.now()}`;
    const chatName = `Debug Session ${new Date().toISOString()}`;
    console.log(`\n📝 Creating test capture: ${chatUri}`);
    console.log(`   Content: ${TEST_CONTENT.length} chars`);

    await db.execute(
      `INSERT INTO rel_entities 
        (uri, name, type, domain, status, status_detail, l0_raw, l1_summary, l2_insight, confidence, user_id, metadata)
       VALUES (?, ?, 'Chat', 'general', 'pending_synthesis', 'captured', ?, 'pending', null, 0.0, ?, ?)`,
      [
        chatUri,
        chatName,
        TEST_CONTENT,
        TEST_USER_ID,
        JSON.stringify({
          project_uri: null,
          source: 'debug-script',
          tags: ['debug', 'synthesis-test'],
          user_id: TEST_USER_ID,
        }),
      ]
    );
    console.log('✅ Test capture created');

    // 4. Verify it was created
    const [[created]] = await db.execute(
      'SELECT uri, status, status_detail, LENGTH(l0_raw) as content_len FROM rel_entities WHERE uri = ?',
      [chatUri]
    );
    console.log(`   Status: ${created.status}/${created.status_detail}, content: ${created.content_len} chars`);

    // 5. Run the synthesis worker
    console.log('\n⚙️  Running synthesis worker...');
    console.log('   (watch logs/synthesis-steps.log for real-time output)');
    console.log('');

    const results = await runSynthesisWorker(db, { uri: chatUri });

    // 6. Check results
    console.log('');
    console.log('═'.repeat(60));
    console.log('📊 Synthesis Results');
    console.log('═'.repeat(60));
    console.log(`   Processed: ${results.processed.length}`);
    console.log(`   Errors: ${results.errors.length}`);
    console.log(`   Skipped: ${results.skipped}`);
    console.log(`   Duplicates found: ${results.duplicates_found}`);
    console.log(`   Contradictions detected: ${results.contradictions_detected}`);
    console.log(`   Auto-approved: ${results.auto_approved}`);
    console.log(`   Review required: ${results.review_required}`);

    if (results.errors.length > 0) {
      console.log('\n❌ Errors:');
      for (const err of results.errors) {
        console.log(`   - ${err.uri}: ${err.error}`);
      }
    }

    // 7. Check final entity state
    const [[final]] = await db.execute(
      'SELECT uri, status, status_detail, l1_summary FROM rel_entities WHERE uri = ?',
      [chatUri]
    );
    console.log(`\n📌 Final state: ${final.status}/${final.status_detail}`);
    if (final.l1_summary && final.l1_summary !== 'pending') {
      console.log(`   L1 Summary: ${final.l1_summary}`);
    }

    // 8. Read step log
    console.log('\n📋 Recent step log entries:');
    const { getStepLogs } = await import('../src/utils/stepLogger.js');
    const logs = getStepLogs(30);
    for (const line of logs) {
      console.log(`   ${line}`);
    }

  } catch (err) {
    console.error('\n❌ Fatal error:', err.message);
    console.error(err.stack);
  } finally {
    await db.end();
    console.log('\n🔌 Disconnected');
  }
}

main();
