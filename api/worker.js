// api/worker.js — Desktop Worker Management (Phase 1A)
// Handles: registration, SSE stream, polling, job results
// Single endpoint to conserve Vercel function slots

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { getCorsHeaders } from './_lib/cors.js';
import { registerOutputFiles, applyFileMetadata } from './_lib/relTracking.js';

const JWT_SECRET = process.env.JWT_SECRET;
const WORKER_TOKEN_SECRET = process.env.WORKER_TOKEN_SECRET || JWT_SECRET;

function getAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), JWT_SECRET);
  } catch {
    return null;
  }
}

function getWorkerAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), WORKER_TOKEN_SECRET);
  } catch {
    return null;
  }
}

function getDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: true },
  });
}

// Generate worker token
function generateWorkerToken(workerId, userId) {
  return jwt.sign(
    { worker_id: workerId, user_id: userId, type: 'worker' },
    WORKER_TOKEN_SECRET,
    { expiresIn: '7d' }
  );
}

// ═════════════════════════════════════════════════════════════════
// AUTO-MIGRATION: Ensure worker tables exist
// ═════════════════════════════════════════════════════════════════

const WORKER_TABLES = [
  `CREATE TABLE IF NOT EXISTS worker_connections (
    id VARCHAR(64) PRIMARY KEY,
    worker_id VARCHAR(64) NOT NULL UNIQUE,
    user_id VARCHAR(36) NOT NULL,
    name VARCHAR(255),
    worker_type ENUM('smart', 'dumb') DEFAULT 'dumb',
    capabilities JSON,
    status ENUM('online', 'offline', 'busy') DEFAULT 'offline',
    version VARCHAR(50),
    platform VARCHAR(50),
    connection_type VARCHAR(20) DEFAULT 'sse',
    supported_protocols JSON,
    metadata JSON,
    current_job_id VARCHAR(64),
    connected_at TIMESTAMP NULL,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_status (status),
    INDEX idx_worker_type (worker_type),
    INDEX idx_last_seen (last_seen)
  )`,
  `CREATE TABLE IF NOT EXISTS job_queue (
    id VARCHAR(64) PRIMARY KEY,
    job_id VARCHAR(64) NOT NULL UNIQUE,
    user_id VARCHAR(36) NOT NULL,
    job_type VARCHAR(100) NOT NULL,
    workflow_id VARCHAR(64),
    task_id VARCHAR(64),
    project_id VARCHAR(36),
    payload JSON,
    status ENUM('pending', 'assigned', 'running', 'completed', 'failed', 'cancelled') DEFAULT 'pending',
    priority INT DEFAULT 0,
    assigned_to VARCHAR(64),
    worker_id VARCHAR(64),
    result JSON,
    error_message TEXT,
    progress_percent INT DEFAULT 0,
    progress_message VARCHAR(500),
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_status (status),
    INDEX idx_job_type (job_type),
    INDEX idx_worker_id (worker_id),
    INDEX idx_assigned_to (assigned_to),
    INDEX idx_created_at (created_at)
  )`,
  `CREATE TABLE IF NOT EXISTS job_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id VARCHAR(64) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    level VARCHAR(20) DEFAULT 'info',
    message TEXT,
    metadata JSON,
    INDEX idx_job_id (job_id)
  )`,
];

async function ensureTablesExist(db) {
  for (const sql of WORKER_TABLES) {
    try {
      await db.execute(sql);
    } catch (err) {
      console.error('Failed to create worker table:', err.message);
    }
  }
}

/**
 * Get a worker's capabilities from worker_connections.
 * Used to filter jobs — only assign jobs the worker can handle.
 */
async function getWorkerCapabilities(db, workerId) {
  try {
    const [rows] = await db.execute(
      'SELECT capabilities, worker_type FROM worker_connections WHERE worker_id = ?',
      [workerId]
    );
    if (rows.length === 0) return { caps: {}, workerType: 'dumb' };
    const caps =
      typeof rows[0].capabilities === 'string'
        ? JSON.parse(rows[0].capabilities)
        : rows[0].capabilities || {};
    return { caps, workerType: rows[0].worker_type || 'dumb' };
  } catch {
    return { caps: {}, workerType: 'dumb' };
  }
}

/**
 * Check if a worker can handle a specific job type.
 *
 * Smart workers: Universal by default (wildcard "*"), only opt-out specific capabilities
 * Dumb workers: Must explicitly list ALL capabilities they support
 *
 * @param {object} workerCaps - Worker's capabilities JSON
 * @param {string} workerType - 'smart' or 'dumb'
 * @param {string} jobType - The job capability required
 * @returns {boolean}
 */
function canWorkerHandleJob(workerCaps, workerType, jobType) {
  // Normalize capabilities
  const caps = workerCaps || {};

  // Smart workers: Universal by default, opt-out specific capabilities
  if (workerType === 'smart') {
    const hasWildcard = caps['*']?.available === true || caps['*'] === true;
    const explicitlyDisabled = caps[jobType]?.available === false;

    if (hasWildcard && !explicitlyDisabled) {
      return true;
    }

    // Fallback: check explicit capability (for hybrid mode)
    const cap = caps[jobType];
    if (cap === true) return true;
    if (cap && typeof cap === 'object' && cap.available !== false) return true;

    return false;
  }

  // Dumb workers: Must explicitly list ALL capabilities
  // shell.execute is universal for backward compatibility
  if (jobType === 'shell.execute') return true;

  const cap = caps[jobType];
  if (cap === true) return true;
  if (cap && typeof cap === 'object' && cap.available !== false) return true;

  return false;
}

// ═════════════════════════════════════════════════════════════════
// ROUTER
// ═════════════════════════════════════════════════════════════════

export default async function handler(req, res) {
  const cors = getCorsHeaders(req);
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { action } = req.query;
  let db;

  try {
    // Auto-create tables if they don't exist
    db = await getDb();
    await ensureTablesExist(db);
    await db.end();
    db = null;

    // Route based on action parameter
    switch (action) {
      case 'register':
        return await handleRegister(req, res);
      case 'sse':
        return await handleSSE(req, res);
      case 'poll':
        return await handlePoll(req, res);
      case 'result':
        return await handleResult(req, res);
      case 'heartbeat':
        return await handleHeartbeat(req, res);
      case 'status':
        return await handleStatus(req, res);
      // Management endpoints for UI
      case 'list':
        return await handleList(req, res);
      case 'create':
        return await handleCreate(req, res);
      case 'update':
        return await handleUpdate(req, res);
      case 'delete':
        return await handleDelete(req, res);
      case 'token':
        return await handleGenerateToken(req, res);
      default:
        return res.status(400).json({
          error:
            'Unknown action. Use: register, sse, poll, result, heartbeat, status, list, create, update, delete, token',
        });
    }
  } catch (e) {
    console.error('[Worker API] Error:', e);
    if (db) await db.end();
    return res.status(500).json({ error: e.message });
  }
}

// ═════════════════════════════════════════════════════════════════
// REGISTER WORKER
// ═════════════════════════════════════════════════════════════════

async function handleRegister(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const {
    worker_id,
    capabilities = {},
    worker_type = 'dumb', // Default to dumb for backward compatibility
    platform = 'unknown',
    hostname = 'unknown',
    supported_protocols = ['sse', 'polling'],
    metadata = {},
  } = req.body || {};

  // Normalize capabilities: if array like ["web.scrape"], convert to {"web.scrape": true}
  if (Array.isArray(capabilities)) {
    const obj = {};
    for (const cap of capabilities) obj[cap] = true;
    capabilities = obj;
  }

  if (!worker_id) {
    return res.status(400).json({ error: 'worker_id is required' });
  }

  const db = await getDb();
  try {
    // Check if worker already exists for this user
    const [existing] = await db.execute(
      'SELECT id FROM worker_connections WHERE worker_id = ? AND user_id = ?',
      [worker_id, user.userId]
    );

    let connectionId = existing[0]?.id || crypto.randomUUID();
    const now = new Date();

    if (existing.length > 0) {
      // Update existing
      await db.execute(
        `UPDATE worker_connections
         SET status = 'online',
             capabilities = ?,
             worker_type = ?,
             platform = ?,
             supported_protocols = ?,
             metadata = ?,
             last_seen = ?,
             connected_at = ?
         WHERE id = ?`,
        [
          JSON.stringify(capabilities),
          worker_type,
          platform,
          JSON.stringify(supported_protocols),
          JSON.stringify({ hostname, ...metadata }),
          now,
          now,
          connectionId,
        ]
      );
    } else {
      // Create new — id is AUTO_INCREMENT, let DB handle it
      const [insertResult] = await db.execute(
        `INSERT INTO worker_connections
         (worker_id, user_id, name, connection_type, status, capabilities,
          worker_type, platform, supported_protocols, metadata, connected_at, last_seen)
         VALUES (?, ?, ?, 'sse', 'online', ?, ?, ?, ?, ?, ?, ?)`,
        [
          worker_id,
          user.userId,
          worker_id,
          JSON.stringify(capabilities),
          worker_type,
          platform,
          JSON.stringify(supported_protocols),
          JSON.stringify({ hostname, ...metadata }),
          now,
          now,
        ]
      );
      // Use the auto-generated id for response consistency
      connectionId = insertResult.insertId;
    }

    // Generate token
    const token = generateWorkerToken(worker_id, user.userId);

    return res.status(200).json({
      success: true,
      worker_id,
      connection_id: connectionId,
      token,
      endpoints: {
        sse: `/api/worker?action=sse&token=${token}`,
        poll: `/api/worker?action=poll`,
        result: `/api/worker?action=result`,
        heartbeat: `/api/worker?action=heartbeat`,
      },
      config: {
        heartbeat_interval: 30,
        poll_interval: 10,
        reconnect_interval: 5,
      },
    });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// SSE STREAM (Server-Sent Events)
// Delivers jobs to workers in real-time
// ═════════════════════════════════════════════════════════════════

async function handleSSE(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Get token from query param (SSE can't use Authorization header)
  const { token } = req.query;
  if (!token) {
    return res.status(401).json({ error: 'Token required' });
  }

  let workerAuth;
  try {
    workerAuth = jwt.verify(token, WORKER_TOKEN_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  const { worker_id, user_id } = workerAuth;

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

  const db = await getDb();

  // Update worker status
  await db.execute(
    'UPDATE worker_connections SET status = ?, last_seen = NOW() WHERE worker_id = ? AND user_id = ?',
    ['online', worker_id, user_id]
  );

  // Send initial connection event
  res.write(`event: connected\n`);
  res.write(
    `data: ${JSON.stringify({ worker_id, status: 'online', timestamp: new Date().toISOString() })}\n\n`
  );

  // Heartbeat interval
  const heartbeatInterval = setInterval(async () => {
    try {
      res.write(`event: heartbeat\n`);
      res.write(
        `data: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`
      );

      // Update last_seen
      await db.execute(
        'UPDATE worker_connections SET last_seen = NOW() WHERE worker_id = ?',
        [worker_id]
      );
    } catch (e) {
      // Client disconnected
      clearInterval(heartbeatInterval);
      clearInterval(jobCheckInterval);
      db.end();
    }
  }, 30000); // 30 second heartbeat

  // Load worker capabilities for job filtering
  const { caps: workerCaps, workerType } = await getWorkerCapabilities(
    db,
    worker_id
  );

  // Job checking interval
  const jobCheckInterval = setInterval(async () => {
    try {
      // Fetch pending jobs (up to 10) and filter by capability
      const [jobs] = await db.execute(
        `SELECT * FROM job_queue
         WHERE user_id = ?
           AND status = 'pending'
           AND (assigned_to IS NULL OR assigned_to = ?)
         ORDER BY priority ASC, created_at ASC
         LIMIT 10`,
        [user_id, worker_id]
      );

      // Find first job this worker can handle
      const job = jobs.find((j) =>
        canWorkerHandleJob(workerCaps, workerType, j.job_type)
      );

      if (job) {
        // Assign job to this worker
        await db.execute(
          `UPDATE job_queue 
           SET status = 'assigned', assigned_to = ?, updated_at = NOW() 
           WHERE id = ? AND status = 'pending'`,
          [worker_id, job.id]
        );

        // Update worker current_job
        await db.execute(
          'UPDATE worker_connections SET current_job_id = ?, status = ? WHERE worker_id = ?',
          [job.id, 'busy', worker_id]
        );

        // Send job to worker
        // Handle TiDB JSON - payload may already be object
        let jobPayload = job.payload || {};
        if (typeof jobPayload === 'string') {
          try {
            jobPayload = JSON.parse(jobPayload);
          } catch {
            jobPayload = {};
          }
        }

        res.write(`event: job_assigned\n`);
        res.write(
          `data: ${JSON.stringify({
            job_id: job.id,
            job_type: job.job_type,
            payload: jobPayload,
            project_id: job.project_id,
            created_at: job.created_at,
          })}\n\n`
        );
      }
    } catch (e) {
      console.error('[Worker SSE] Job check error:', e);
    }
  }, 2000); // Check every 2 seconds

  // Clean up on disconnect
  req.on('close', async () => {
    clearInterval(heartbeatInterval);
    clearInterval(jobCheckInterval);

    try {
      await db.execute(
        'UPDATE worker_connections SET status = ?, current_job_id = NULL WHERE worker_id = ?',
        ['offline', worker_id]
      );
      await db.end();
    } catch (e) {
      console.error('[Worker SSE] Cleanup error:', e);
    }
  });
}

// ═════════════════════════════════════════════════════════════════
// POLL FOR JOBS (Fallback for SSE)
// ═════════════════════════════════════════════════════════════════

async function handlePoll(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const workerAuth = getWorkerAuth(req);
  if (!workerAuth) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { worker_id, user_id } = workerAuth;
  const db = await getDb();

  // Prevent caching - poll must always return fresh data
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, proxy-revalidate'
  );
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  try {
    console.log(
      `[Worker Poll] Starting poll for ${worker_id}, user ${user_id}`
    );

    // ── Stale job cleanup ───────────────────────────────────────────
    // Release jobs assigned >10 minutes ago (worker probably crashed)
    console.log('[Worker Poll] Cleaning stale assigned jobs...');
    const [staleResult] = await db.execute(
      `UPDATE job_queue 
       SET status = 'pending', assigned_to = NULL, updated_at = NOW()
       WHERE user_id = ?
         AND status = 'assigned'
         AND updated_at < NOW() - INTERVAL 10 MINUTE`,
      [user_id]
    );
    if (staleResult.affectedRows > 0) {
      console.log(`[Worker Poll] Released ${staleResult.affectedRows} stale job(s)`);
    }
    // ────────────────────────────────────────────────────────────────

    // Update last_seen
    console.log('[Worker Poll] Updating last_seen...');
    await db.execute(
      'UPDATE worker_connections SET last_seen = NOW() WHERE worker_id = ?',
      [worker_id]
    );

    // Fetch pending or already-assigned jobs and filter by worker capability
    console.log('[Worker Poll] Getting worker capabilities...');
    const { caps: workerCaps, workerType } = await getWorkerCapabilities(
      db,
      worker_id
    );
    console.log(
      `[Worker Poll] Worker type: ${workerType}, caps:`,
      Object.keys(workerCaps)
    );

    console.log('[Worker Poll] Fetching jobs...');
    const [allJobs] = await db.execute(
      `SELECT * FROM job_queue
       WHERE user_id = ?
         AND (status = 'pending' OR (status = 'assigned' AND assigned_to = ?))
       ORDER BY priority ASC, created_at ASC
       LIMIT 10`,
      [user_id, worker_id]
    );
    console.log(`[Worker Poll] Found ${allJobs.length} jobs`);

    console.log('[Worker Poll] Checking job capabilities...');
    const job = allJobs.find((j) =>
      canWorkerHandleJob(workerCaps, workerType, j.job_type)
    );
    console.log(`[Worker Poll] Matching job:`, job ? job.job_type : 'none');

    if (!job) {
      console.log('[Worker Poll] No matching job, returning empty');
      return res.status(200).json({ jobs: [] });
    }

    // Assign job to this worker
    console.log(`[Worker Poll] Assigning job ${job.id}...`);
    await db.execute(
      `UPDATE job_queue 
       SET status = 'assigned', assigned_to = ?, updated_at = NOW() 
       WHERE id = ? AND status = 'pending'`,
      [worker_id, job.id]
    );

    // Update worker status
    console.log('[Worker Poll] Updating worker status...');
    await db.execute(
      'UPDATE worker_connections SET current_job_id = ?, status = ? WHERE worker_id = ?',
      [job.id, 'busy', worker_id]
    );

    console.log('[Worker Poll] Returning job to worker');

    // Handle TiDB JSON - payload may already be object
    let payload = job.payload || {};
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = {};
      }
    }

    return res.status(200).json({
      jobs: [
        {
          job_id: job.id,
          job_type: job.job_type,
          payload,
          project_id: job.project_id,
          created_at: job.created_at,
        },
      ],
    });
  } catch (e) {
    console.error('[Worker Poll] ERROR:', e.message, e.stack);
    return res.status(500).json({ error: e.message, stack: e.stack });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// SUBMIT JOB RESULT
// ═════════════════════════════════════════════════════════════════

async function handleResult(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const workerAuth = getWorkerAuth(req);
  if (!workerAuth) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { worker_id } = workerAuth;
  const { job_id, status, result, error, logs = [] } = req.body || {};

  if (!job_id || !status) {
    return res.status(400).json({ error: 'job_id and status are required' });
  }

  const db = await getDb();

  try {
    // Verify job is assigned to this worker
    const [jobs] = await db.execute(
      'SELECT * FROM job_queue WHERE id = ? AND assigned_to = ?',
      [job_id, worker_id]
    );

    if (jobs.length === 0) {
      return res
        .status(404)
        .json({ error: 'Job not found or not assigned to this worker' });
    }

    const job = jobs[0];

    // Update job
    await db.execute(
      `UPDATE job_queue 
       SET status = ?,
           result = ?,
           error_message = ?,
           completed_at = NOW()
       WHERE id = ?`,
      [
        status === 'success' ? 'completed' : 'failed',
        result ? JSON.stringify(result) : null,
        error || null,
        job_id,
      ]
    );

    // Insert logs
    for (const log of logs) {
      await db.execute(
        'INSERT INTO job_logs (job_id, timestamp, level, message, metadata) VALUES (?, ?, ?, ?, ?)',
        [
          job_id,
          log.timestamp || new Date(),
          log.level || 'info',
          log.message,
          log.metadata ? JSON.stringify(log.metadata) : null,
        ]
      );
    }

    // ── Process output files ──
    const resultData = result && typeof result === 'object' ? result : {};
    const outputFiles = resultData.files || [];
    const registeredUris = [];

    if (outputFiles.length > 0 && job.project_id) {
      // Write files to project_files
      for (const file of outputFiles) {
        if (file.content) {
          // Tier 1: inline text content
          await db.execute(
            `INSERT INTO project_files (project_id, user_id, path, content, content_type, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, NOW(), NOW())
             ON DUPLICATE KEY UPDATE content = VALUES(content), content_type = VALUES(content_type), updated_at = NOW()`,
            [
              job.project_id,
              job.user_id,
              file.path,
              file.content,
              file.content_type || 'text/markdown',
            ]
          );
        } else if (file.storage_url) {
          // Tier 2: large file stored in R2/S3, save reference
          await db.execute(
            `INSERT INTO project_files (project_id, user_id, path, content, content_type, storage_ref, created_at, updated_at)
             VALUES (?, ?, ?, '', ?, ?, NOW(), NOW())
             ON DUPLICATE KEY UPDATE content_type = VALUES(content_type), storage_ref = VALUES(storage_ref), updated_at = NOW()`,
            [
              job.project_id,
              job.user_id,
              file.path,
              file.content_type || 'application/octet-stream',
              JSON.stringify({
                url: file.storage_url,
                type: file.storage_type,
                size: file.size_bytes,
                checksum: file.checksum_sha256,
              }),
            ]
          );
        }
      }

      // REL registration
      const uris = await registerOutputFiles(db, {
        files: outputFiles,
        projectId: job.project_id,
        taskId: job.task_id,
        workflowInstanceId: job.workflow_id,
        createdBy: `worker:${worker_id}`,
      });
      registeredUris.push(...uris);

      // Apply metadata (tags, decisions, review flags)
      for (const file of outputFiles) {
        if (file.metadata) {
          const fileUri = `brain://project/${job.project_id}/file/${file.path}`;
          await applyFileMetadata(db, fileUri, file.metadata);
        }
      }

      // Update task with output URIs
      if (job.task_id && registeredUris.length > 0) {
        await db.execute(
          `UPDATE tasks SET output_uris = ?, result_summary = ? WHERE id = ?`,
          [
            JSON.stringify(registeredUris),
            resultData.summary ||
              `Worker produced ${registeredUris.length} file(s)`,
            job.task_id,
          ]
        );
      }
    }

    // ── Log execution stats ──
    const execStats = resultData.execution_stats;
    if (execStats) {
      try {
        await db.execute(
          `INSERT INTO execution_log (run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            job_id,
            job.workflow_id || null,
            worker_id,
            execStats.provider || null,
            execStats.cost_usd || 0,
            (execStats.tokens_used?.input || 0) +
              (execStats.tokens_used?.output || 0),
            execStats.duration_ms || 0,
            status === 'success' ? 'success' : 'failed',
          ]
        );
      } catch (logErr) {
        console.error('[Worker] Execution log failed:', logErr.message);
      }
    }

    // Update worker status back to online
    await db.execute(
      'UPDATE worker_connections SET current_job_id = NULL, status = ? WHERE worker_id = ?',
      ['online', worker_id]
    );

    return res.status(200).json({
      success: true,
      job_id,
      status: status === 'success' ? 'completed' : 'failed',
      registered_uris: registeredUris,
    });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// HEARTBEAT
// ═════════════════════════════════════════════════════════════════

async function handleHeartbeat(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const workerAuth = getWorkerAuth(req);
  if (!workerAuth) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { worker_id } = workerAuth;
  const { status, current_job } = req.body || {};

  const db = await getDb();

  try {
    // Build query dynamically to avoid undefined parameters
    const updates = ['last_seen = NOW()'];
    const params = [];

    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }

    if (current_job !== undefined) {
      updates.push('current_job_id = ?');
      params.push(current_job);
    }

    params.push(worker_id);

    await db.execute(
      `UPDATE worker_connections 
       SET ${updates.join(', ')}
       WHERE worker_id = ?`,
      params
    );

    return res
      .status(200)
      .json({ success: true, timestamp: new Date().toISOString() });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// GET WORKER STATUS (for UI)
// ═════════════════════════════════════════════════════════════════

async function handleStatus(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    console.error('[Worker API] Auth failed:', user);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const db = await getDb();

  try {
    // Get all workers for this user (fallback if worker_type column doesn't exist yet)
    let workers;
    try {
      const [result] = await db.execute(
        `SELECT wc.*, jq.job_type as current_job_type, jq.status as job_status
         FROM worker_connections wc
         LEFT JOIN job_queue jq ON wc.current_job_id = jq.id
         WHERE wc.user_id = ?
         ORDER BY wc.last_seen DESC`,
        [user.userId]
      );
      workers = result;
    } catch (dbErr) {
      // Fallback: try without worker_type if column missing
      if (dbErr.message?.includes('worker_type')) {
        console.log(
          '[Worker API] worker_type column missing, using fallback query'
        );
        const [result] = await db.execute(
          `SELECT wc.id, wc.worker_id, wc.name, wc.capabilities, wc.status, wc.platform, 
                  wc.connection_type, wc.http_url, wc.current_job_id, wc.last_seen, wc.created_at,
                  jq.job_type as current_job_type, jq.status as job_status
           FROM worker_connections wc
           LEFT JOIN job_queue jq ON wc.current_job_id = jq.id
           WHERE wc.user_id = ?
           ORDER BY wc.last_seen DESC`,
          [user.userId]
        );
        workers = result;
      } else {
        throw dbErr;
      }
    }

    // Get pending jobs count
    const [pendingJobs] = await db.execute(
      'SELECT COUNT(*) as count FROM job_queue WHERE user_id = ? AND status = ?',
      [user.userId, 'pending']
    );

    return res.status(200).json({
      workers: workers.map((w) => {
        // Handle TiDB JSON column (may be object or string)
        let caps = w.capabilities;
        if (typeof caps === 'string') {
          try {
            caps = JSON.parse(caps);
          } catch {
            caps = {};
          }
        } else if (!caps || typeof caps !== 'object') {
          caps = {};
        }

        return {
          id: w.id,
          worker_id: w.worker_id,
          status: w.status,
          worker_type: w.worker_type || 'dumb',
          capabilities: caps,
          last_seen: w.last_seen,
          current_job: w.current_job_id
            ? {
                job_id: w.current_job_id,
                job_type: w.current_job_type,
                status: w.job_status,
              }
            : null,
        };
      }),
      pending_jobs: pendingJobs[0]?.count || 0,
    });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// WORKER MANAGEMENT (for UI)
// ═════════════════════════════════════════════════════════════════

/**
 * List all workers for the current user
 */
async function handleList(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const db = await getDb();
  try {
    // Try with worker_type, fallback if column doesn't exist
    let workers;
    try {
      const [result] = await db.execute(
        `SELECT id, worker_id, name, capabilities, worker_type, status, platform, 
                connection_type, http_url, current_job_id, last_seen, created_at
         FROM worker_connections 
         WHERE user_id = ?
         ORDER BY created_at DESC`,
        [user.userId]
      );
      workers = result;
    } catch (dbErr) {
      if (dbErr.message?.includes('worker_type')) {
        console.log(
          '[Worker API] worker_type column missing, using fallback query'
        );
        const [result] = await db.execute(
          `SELECT id, worker_id, name, capabilities, status, platform, 
                  connection_type, http_url, current_job_id, last_seen, created_at
           FROM worker_connections 
           WHERE user_id = ?
           ORDER BY created_at DESC`,
          [user.userId]
        );
        workers = result;
      } else {
        throw dbErr;
      }
    }

    return res.status(200).json({
      workers: workers.map((w) => ({
        id: w.id,
        worker_id: w.worker_id,
        name: w.name,
        capabilities: parseJson(w.capabilities),
        worker_type: w.worker_type || 'dumb',
        status: w.status,
        platform: w.platform,
        connection_type: w.connection_type,
        http_url: w.http_url,
        current_job_id: w.current_job_id,
        last_seen: w.last_seen,
        created_at: w.created_at,
      })),
    });
  } finally {
    await db.end();
  }
}

/**
 * Create a new worker registration
 */
async function handleCreate(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const {
    worker_id,
    name,
    capabilities = {},
    worker_type = 'dumb',
    connection_type = 'polling',
    http_url = null,
  } = req.body || {};

  if (!worker_id) {
    return res.status(400).json({ error: 'worker_id is required' });
  }

  const db = await getDb();
  try {
    // Check if worker_id already exists
    const [existing] = await db.execute(
      'SELECT id FROM worker_connections WHERE worker_id = ? AND user_id = ?',
      [worker_id, user.userId]
    );

    if (existing.length > 0) {
      return res.status(409).json({ error: 'Worker ID already exists' });
    }

    const id = crypto.randomUUID();
    const token = generateWorkerToken(worker_id, user.userId);

    await db.execute(
      `INSERT INTO worker_connections 
       (id, worker_id, user_id, name, capabilities, worker_type, status, connection_type, http_url, created_at, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, 'online', ?, ?, NOW(), NOW())`,
      [
        id,
        worker_id,
        user.userId,
        name || worker_id,
        JSON.stringify(capabilities),
        worker_type,
        connection_type,
        http_url,
      ]
    );

    return res.status(201).json({
      success: true,
      worker: {
        id,
        worker_id,
        name: name || worker_id,
        capabilities,
        worker_type,
        status: 'online',
        connection_type,
        http_url,
      },
      token, // Return token on creation
    });
  } finally {
    await db.end();
  }
}

/**
 * Update a worker
 */
async function handleUpdate(req, res) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Worker ID is required' });
  }

  const { name, capabilities, worker_type, status, connection_type, http_url } =
    req.body || {};

  const db = await getDb();
  try {
    // Build update query dynamically
    const updates = [];
    const values = [];

    if (name !== undefined) {
      updates.push('name = ?');
      values.push(name);
    }
    if (capabilities !== undefined) {
      updates.push('capabilities = ?');
      values.push(JSON.stringify(capabilities));
    }
    if (worker_type !== undefined) {
      updates.push('worker_type = ?');
      values.push(worker_type);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      values.push(status);
    }
    if (connection_type !== undefined) {
      updates.push('connection_type = ?');
      values.push(connection_type);
    }
    if (http_url !== undefined) {
      updates.push('http_url = ?');
      values.push(http_url);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.push('last_seen = NOW()');
    values.push(id, user.userId);

    await db.execute(
      `UPDATE worker_connections SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      values
    );

    return res.status(200).json({ success: true });
  } finally {
    await db.end();
  }
}

/**
 * Delete a worker
 */
async function handleDelete(req, res) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Worker ID is required' });
  }

  const db = await getDb();
  try {
    await db.execute(
      'DELETE FROM worker_connections WHERE id = ? AND user_id = ?',
      [id, user.userId]
    );

    return res.status(200).json({ success: true });
  } finally {
    await db.end();
  }
}

/**
 * Generate a new token for a worker
 */
async function handleGenerateToken(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = getAuth(req);
  if (!user || !user.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { worker_id } = req.body || {};
  if (!worker_id) {
    return res.status(400).json({ error: 'worker_id is required' });
  }

  const db = await getDb();
  try {
    // Verify worker belongs to user
    const [workers] = await db.execute(
      'SELECT id FROM worker_connections WHERE worker_id = ? AND user_id = ?',
      [worker_id, user.userId]
    );

    if (workers.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const token = generateWorkerToken(worker_id, user.userId);

    return res.status(200).json({
      success: true,
      token,
      worker_id,
    });
  } finally {
    await db.end();
  }
}

// Helper to parse JSON safely
function parseJson(value) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value || {};
}
