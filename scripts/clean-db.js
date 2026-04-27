#!/usr/bin/env node
/**
 * Clean database for fresh S2 testing.
 *
 * WARNING: This will DELETE ALL DATA from synthesis and REL tables.
 * Keeps schema intact. Does NOT touch core config tables (users, projects,
 * templates, areas, goals, etc.) unless you also set --all.
 *
 * Usage:
 *   node scripts/clean-db.js            # clean synthesis + REL entity data only
 *   node scripts/clean-db.js --all      # nuke everything (full reset)
 *   node scripts/clean-db.js --dry-run  # show what would be deleted
 */

import mysql from 'mysql2/promise';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALL_TABLES = [
  'synthesis_chunks',
  'synthesis_logs',
  'synthesis_audit',
  'deduplication_log',
  'entity_contradictions',
  'rel_entity_links',
  'rel_entities',
  'rel_entity_tags',
  // Optional full reset tables:
  'tasks',
  'notes',
  'goals',
  'metrics',
  'ideas',
  'staging',
  'daily_checkins',
  'sessions',
  'training_logs',
  'outreach_log',
  'notifications',
  'workflow_instances',
  'workflow_job_queue',
];

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const fullReset = args.has('--all');

  if (dryRun) {
    console.log('[DRY RUN] Tables that would be truncated:');
    if (fullReset) {
      console.log('  ALL tables:', ALL_TABLES.join(', '));
    } else {
      console.log('  Synthesis + REL:', ALL_TABLES.slice(0, 7).join(', '));
    }
    console.log('  (use without --dry-run to execute)');
    process.exit(0);
  }

  const pool = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  console.log('🔧 Cleaning database...');
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');

  const tablesToClean = fullReset ? ALL_TABLES : ALL_TABLES.slice(0, 7);

  for (const table of tablesToClean) {
    try {
      await pool.query(`TRUNCATE TABLE \`${table}\``);
      console.log(`  ✓ truncated ${table}`);
    } catch (err) {
      console.error(`  ✗ failed ${table}:`, err.message);
    }
  }

  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  await pool.end();

  console.log('\n✅ Database cleaned.');
  if (!fullReset) {
    console.log('   Core tables (users, projects, templates, etc.) preserved.');
    console.log('   Use --all to wipe everything (full reset).');
  }
}

main().catch((err) => {
  console.error('Clean failed:', err);
  process.exit(1);
});
