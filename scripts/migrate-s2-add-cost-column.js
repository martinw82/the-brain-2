#!/usr/bin/env node
/**
 * Migration: S2-06 — Add estimated_cost_usd column to synthesis_audit
 *
 * Run: node scripts/migrate-s2-add-cost-column.js
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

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

    console.log('📊 Adding estimated_cost_usd column to synthesis_audit...');
    await connection.execute(`
      ALTER TABLE synthesis_audit
        ADD COLUMN IF NOT EXISTS estimated_cost_usd DECIMAL(10,4) DEFAULT 0.00
    `);
    console.log('   ✓ Column added (or already existed)');

    console.log('\✅ Migration complete! synthesis_audit now tracks estimated costs.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

migrate();
