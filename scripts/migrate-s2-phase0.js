#!/usr/bin/env node
/**
 * Migration: S2 Phase 0 — Schema Lock, Intake Unification, Observability
 * Adds confidence/user_id/indexes to rel_entities, fixes old Chat data, creates
 * synthesis_chunks, entity_contradictions, deduplication_log, synthesis_audit tables.
 *
 * Run: node scripts/migrate-s2-phase0.js
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

async function migrate() {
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

    // ── 1. Schema changes: add confidence and user_id to rel_entities ─────
    console.log('📐 Adding confidence + user_id columns to rel_entities...');
    await connection.execute(`
      ALTER TABLE rel_entities
        ADD COLUMN IF NOT EXISTS confidence DECIMAL(3,2) DEFAULT 0.00,
        ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) DEFAULT NULL;
    `);
    console.log('   ✓ Columns added (or already existed)');

    // ── 2. Indexes ───────────────────────────────────────────────────────────
    console.log('🔍 Creating indexes...');
    const indexes = [
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_status_created ON rel_entities(status, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_confidence ON rel_entities(confidence, status)`,
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_user_status ON rel_entities(user_id, status, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_status_detail ON rel_entities(status_detail)`,
      // JSON expression indexes need CAST to CHAR in TiDB/MySQL
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_l0_digest ON rel_entities((CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.digest')) AS CHAR(70))))`,
      `CREATE INDEX IF NOT EXISTS idx_rel_entities_source_uri ON rel_entities((CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.source_uri')) AS CHAR(512))))`,
    ];
    for (const idx of indexes) {
      await connection.execute(idx);
    }
    console.log('   ✓ 6 indexes created (or already existed)');

    // ── 3. Fix old notes-extract Chat rows (status='pending', status_detail='chat_dump_extracted') ─
    console.log('🔧 Fixing legacy Chat entities from notes-extract...');
    const fixChat1 = `
      UPDATE rel_entities 
      SET status = 'pending_synthesis', 
          status_detail = 'captured',
          type = 'Chat'
      WHERE status = 'pending' 
        AND status_detail = 'chat_dump_extracted'
    `;
    const [result1] = await connection.execute(fixChat1);
    console.log(`   ✓ Updated ${result1.affectedRows} rows (old notes-extract status)`);

    // ── 4. Fix Chat entities with missing status_detail ─────────────────────
    console.log('🔧 Fixing Chat entities with missing status_detail...');
    const fixChat2 = `
      UPDATE rel_entities 
      SET status_detail = 'captured'
      WHERE type = 'Chat' 
        AND status = 'pending_synthesis' 
        AND (status_detail IS NULL OR status_detail = '')
    `;
    const [result2] = await connection.execute(fixChat2);
    console.log(`   ✓ Updated ${result2.affectedRows} rows (missing status_detail)`);

    // ── 5. Backfill user_id for existing Chats ───────────────────────────────
    console.log('👤 Backfilling user_id for legacy Chats...');
    const backfillUser = `
      UPDATE rel_entities 
      SET user_id = COALESCE(
        JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.user_id')),
        'system'
      )
      WHERE type = 'Chat' AND user_id IS NULL
    `;
    const [result3] = await connection.execute(backfillUser);
    console.log(`   ✓ Backfilled ${result3.affectedRows} rows`);

    // ── 6. Create observability tables ───────────────────────────────────────
    console.log('📊 Creating observability tables...');

    // synthesis_chunks
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS synthesis_chunks (
        id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
        chat_uri VARCHAR(255) NOT NULL,
        chunk_index INT NOT NULL,
        content TEXT NOT NULL,
        char_start INT NOT NULL,
        char_end INT NOT NULL,
        line_start INT NOT NULL,
        line_end INT NOT NULL,
        digest VARCHAR(64) NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (chat_uri) REFERENCES rel_entities(uri),
        UNIQUE KEY unique_chat_index (chat_uri, chunk_index)
      )
    `);

    // entity_contradictions
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS entity_contradictions (
        id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
        entity_a_uri VARCHAR(255) NOT NULL,
        entity_b_uri VARCHAR(255) NOT NULL,
        contradiction_type ENUM('direct', 'partial', 'assumption', 'temporal', 'perspective'),
        severity ENUM('high', 'medium', 'low') DEFAULT 'medium',
        description TEXT,
        resolution_status ENUM('pending', 'resolved', 'dismissed') DEFAULT 'pending',
        resolution_strategy VARCHAR(50),
        resolution_notes TEXT,
        resolved_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // deduplication_log
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS deduplication_log (
        id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
        original_entity_uri VARCHAR(255) NOT NULL,
        merged_into_uri VARCHAR(255),
        merge_level ENUM('exact', 'semantic', 'fuzzy', 'cross_document') NOT NULL,
        similarity_score DECIMAL(3,2),
        action ENUM('merged', 'kept_both', 'replaced', 'dismissed') NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // synthesis_audit
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS synthesis_audit (
        id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
        chat_uri VARCHAR(255) NOT NULL,
        run_id VARCHAR(36) NOT NULL,
        chunks_processed INT DEFAULT 0,
        entities_extracted INT DEFAULT 0,
        entities_merged INT DEFAULT 0,
        contradictions_detected INT DEFAULT 0,
        auto_approved INT DEFAULT 0,
        review_required INT DEFAULT 0,
        run_duration_ms INT,
        llm_provider VARCHAR(50),
        llm_model VARCHAR(100),
        error_message TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('   ✓ 4 observability tables created (or already existed)');

    // ── 6. synthesis_logs — detailed per-stage logs for synthesis runs ─────────
    console.log('🔍 Creating synthesis_logs table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS synthesis_logs (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        chat_uri VARCHAR(255) NOT NULL,
        phase VARCHAR(50) NOT NULL,
        message TEXT,
        duration_ms INT,
        metadata JSON,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_chat_uri (chat_uri),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('   ✓ synthesis_logs table created (or already existed)');

    // ── 7. Summary ───────────────────────────────────────────────────────────
    console.log('\n✅ Phase 0 migration complete!');
    console.log('   Summary:');
    console.log('   - rel_entities: confidence, user_id columns + 6 indexes');
    console.log('   - Old Chat data fixed (status, status_detail, user_id)');
    console.log('   - synthesis_chunks, entity_contradictions, deduplication_log, synthesis_audit tables ready');
    console.log('   - synthesis_logs table ready for worker diagnostics');
    process.exit(0);

  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

migrate();
