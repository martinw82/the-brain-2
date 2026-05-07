#!/usr/bin/env node
/**
 * User Flow Smoke Test — Sequential manual validation
 *
 * Runs against local server (port 3100) and verifies:
 *  - Register/login (auth)
 *  - Project creation
 *  - Brain capture (<100KB)
 *  - Synthesis completion (polling)
 *  - REL entity creation
 *  - Workflow schema (X1-32)
 *
 * Usage: node scripts/dev/user-flow-smoke.js
 */

import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '..', '..', '.env') });

const API = 'http://localhost:3100/api';
const DB_CONFIG = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '4000'),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'the_brain',
  ssl: { rejectUnauthorized: true },
};

let authToken;
let userId;
let projectId;
let captureChatId;
let db;

function log(ok, msg) {
  console.log(`${ok ? '✅' : '❌'} ${msg}`);
}

async function request(method, path, body = null, headers = {}) {
  const opts = { method, headers };
  if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, opts);
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log('\n🧪 User Flow Smoke Test — starting\n');
  db = await mysql.createConnection(DB_CONFIG);

  // ── 1. AUTH ───────────────────────────────────────────────────────
  console.log('─── 1. Auth & Signup ───');
  const email = `smoke-${Date.now()}@example.com`;
  const password = 'test123456';

  const { status: regStatus, data: regData } = await request(
    'POST',
    '/data?resource=auth&action=register',
    { email, password, name: 'Smoke Tester' }
  );
  if ((regStatus === 200 || regStatus === 201) && regData?.token) {
    log(true, `Registered user ${email}`);
    authToken = regData.token;
    userId = regData.user.id;
  } else {
    log(false, `Register failed: ${regStatus} ${JSON.stringify(regData)}`);
    process.exit(1);
  }

  // Verify login works with same creds
  const { status: loginStatus, data: loginData } = await request(
    'POST',
    '/data?resource=auth&action=login',
    { email, password }
  );
  if (loginStatus === 200 && loginData?.token) {
    log(true, 'Login successful');
  } else {
    log(false, `Login failed: ${loginStatus}`);
  }

  // ── 2. PROJECTS ───────────────────────────────────────────────────
  console.log('\n─── 2. Project Lifecycle ───');
  const { status: projStatus, data: projData } = await request(
    'POST',
    '/projects?action=create',
    { name: 'Smoke Test Project', emoji: '🧪' },
    { Authorization: `Bearer ${authToken}` }
  );
  if (projStatus === 200 && projData?.project?.id) {
    log(true, `Created project: ${projData.project.id}`);
    projectId = projData.project.id;
  } else {
    log(false, `Project creation failed: ${projStatus} ${JSON.stringify(projData)}`);
    process.exit(1);
  }

  // Fetch project list
  const { status: listStatus, data: listData } = await request(
    'GET',
    `/projects?action=list&user_id=${userId}`,
    null,
    { Authorization: `Bearer ${authToken}` }
  );
  if (listStatus === 200 && Array.isArray(listData?.projects)) {
    log(true, `Project list retrieved: ${listData.projects.length} projects`);
  } else {
    log(false, `Project list failed: ${listStatus}`);
  }

  // ── 3. BRAIN CAPTURE ───────────────────────────────────────────────
  console.log('\n─── 3. Brain Capture → Synthesis ───');
  const sample = `# Smoke Test Capture\n\n## Things to do\n- Fix bugs\n- Deploy to prod\n\n## Ideas\n- Add AI chatbot`;
  const { status: capStatus } = await request(
    'POST',
    `/data?resource=brain-capture&project_id=${projectId}`,
    sample,
    {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'text/markdown',
    }
  );
  if (capStatus === 200) {
    log(true, `Brain capture accepted (${sample.length} bytes)`);
  } else {
    log(false, `Brain capture failed: ${capStatus}`);
    process.exit(1);
  }

  // Get chat ID from DB to poll (latest chat for user)
  await sleep(1000);
  const [chats] = await db.execute(
    `SELECT id, status FROM chat_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  if (chats.length === 0) {
    log(false, 'No chat_logs row created after capture');
    process.exit(1);
  }
  captureChatId = chats[0].id;
  log(true, `Chat created: ${captureChatId} (initial status: ${chats[0].status})`);

  // Poll for synthesis completion
  console.log('   Polling for synthesis completion...');
  let status = chats[0].status;
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const [[row]] = await db.execute(`SELECT status FROM chat_logs WHERE id = ?`, [captureChatId]);
    status = row.status;
    if (status === 'complete') break;
  }
  if (status === 'complete') {
    log(true, `Synthesis complete — chat status: ${status}`);
  } else {
    log(false, `Synthesis incomplete after 30s, current status: ${status}`);
    // Don't exit yet; maybe slow LLM; continue anyway to check partial results
  }

  // Check entities created
  const [entities] = await db.execute(
    `SELECT COUNT(*) as c FROM rel_entities WHERE metadata->>'$.source_chat_id' = ?`,
    [captureChatId]
  );
  const count = entities[0].c;
  if (count > 0) {
    log(true, `REL entities created: ${count}`);
  } else {
    log(false, `No rel_entities created for chat ${captureChatId}`);
  }

  // Verify required fields
  const [sampleEnt] = await db.execute(
    `SELECT name, type, user_id, l0_raw, l1_summary FROM rel_entities WHERE metadata->>'$.source_chat_id' = ? LIMIT 1`,
    [captureChatId]
  );
  if (sampleEnt.length) {
    const e = sampleEnt[0];
    log(e.name && e.user_id === userId, `Entity fields: name=${!!e.name}, user_id matches=${e.user_id === userId}`);
  }

  // Check relationships
  const [links] = await db.execute(
    `SELECT COUNT(*) as c FROM rel_entity_links WHERE source_uri IN (
      SELECT uri FROM rel_entities WHERE metadata->>'$.source_chat_id' = ?
    )`,
    [captureChatId]
  );
  if (links[0].c > 0) {
    log(true, `LLM relationships persisted: ${links[0].c} edges`);
  } else {
    log(false, 'No relationships in rel_entity_links');
  }

  // ── 4. REL QUERY STRENGTH ──────────────────────────────────────────
  console.log('\n─── 4. REL Query & Graph ───');
  // getGraphData via API
  const { status: graphStatus, data: graphData } = await request(
    'POST',
    '/data?resource=rel-explorer',
    { depth: 2 },
    { Authorization: `Bearer ${authToken}` }
  );
  if (graphStatus === 200 && graphData?.nodes?.length >= 0) {
    log(true, `Graph query ok — nodes: ${graphData.nodes?.length || 0}, edges: ${graphData.links?.length || 0}`);
  } else {
    log(false, `Graph query failed: ${graphStatus}`);
  }

  // propagateTags quick test (pick any entity)
  const [[anyEnt]] = await db.execute(
    `SELECT uri FROM rel_entities WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  if (anyEnt) {
    const { status: tagStatus } = await request(
      'POST',
      '/data?resource=rel-entity-tags',
      { uri: anyEnt.uri, tags: ['smoke-test'] },
      { Authorization: `Bearer ${authToken}` }
    );
    if (tagStatus === 200) {
      log(true, 'Tag propagation works');
    } else {
      log(false, `Tagging failed: ${tagStatus}`);
    }
  }

  // ── 5. WORKFLOW SCHEMA VERIFICATION ───────────────────────────────
  console.log('\n─── 5. Workflow Schema (X1-32) ───');
  const [tablesList] = await db.execute("SHOW TABLES LIKE 'workflow_steps'");
  if (tablesList.length === 0) {
    log(true, 'workflow_steps table absent (X1-31)');
  } else {
    log(false, 'workflow_steps still exists!');
  }

  const [edgesCols] = await db.execute('SHOW COLUMNS FROM workflow_edges');
  const edgeCols = edgesCols.map((c) => c.Field);
  const required = ['id', 'workflow_template_id', 'from_step_index', 'to_step_index', 'condition', 'edge_type'];
  const hasAll = required.every((c) => edgeCols.includes(c));
  log(hasAll, `workflow_edges columns: ${edgeCols.join(', ')} — ${hasAll ? 'all present' : 'MISSING'}`);

  // ── 6. TASK/STAGING → REL ──────────────────────────────────────────
  console.log('\n─── 6. Task/Staging Integration ───');
  const { status: taskStatus, data: taskData } = await request(
    'POST',
    '/data?resource=staging',
    { type: 'Task', title: 'Smoke Test Task', description: 'Verify staging→REL sync', project_id: projectId },
    { Authorization: `Bearer ${authToken}` }
  );
  if (taskStatus === 200 && taskData?.entity?.uri) {
    log(true, `Task created via staging: ${taskData.entity.uri}`);
    const taskUri = taskData.entity.uri;

    // Verify in REL
    const [taskEnt] = await db.execute(`SELECT * FROM rel_entities WHERE uri = ?`, [taskUri]);
    if (taskEnt.length > 0 && taskEnt[0].type === 'Task') {
      log(true, 'Task present in rel_entities');
    } else {
      log(false, 'Task missing from rel_entities');
    }
  } else {
    log(false, `Task creation failed: ${taskStatus} ${JSON.stringify(taskData)}`);
  }

  // ── 7. ERROR HANDLING ──────────────────────────────────────────────
  console.log('\n─── 7. Error Handling ───');
  const { status: unauthStatus } = await request('GET', '/projects');
  if (unauthStatus === 401) {
    log(true, 'Unauthorized returns 401');
  } else {
    log(false, `Expected 401, got ${unauthStatus}`);
  }

  // Oversize capture test
  const oversize = 'x'.repeat(100_001);
  const { status: bigStatus } = await request(
    'POST',
    `/data?resource=brain-capture&project_id=${projectId}`,
    oversize,
    { Authorization: `Bearer ${authToken}`, 'Content-Type': 'text/markdown' }
  );
  if (bigStatus === 413) {
    log(true, 'Oversize payload rejected (413)');
  } else {
    log(false, `Expected 413, got ${bigStatus}`);
  }

  // ── SUMMARY ────────────────────────────────────────────────────────
  console.log('\n========================================');
  console.log('🧹 Post-test cleanup: delete test user+project+entities...');
  await db.execute('DELETE FROM rel_entity_links WHERE source_uri LIKE ?', [`%${userId}%`]);
  await db.execute('DELETE FROM rel_entities WHERE user_id = ?', [userId]);
  await db.execute('DELETE FROM project_files WHERE project_id = ?', [projectId]);
  await db.execute('DELETE FROM projects WHERE id = ?', [projectId]);
  await db.execute('DELETE FROM users WHERE id = ?', [userId]);
  log(true, 'Test data cleaned up');

  await db.end();
  console.log('✅ Smoke test completed\n');
}

run().catch((e) => {
  console.error('❌ Fatal error:', e);
  process.exit(1);
});
