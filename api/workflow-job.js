// api/workflow-job.js — Queue workflow steps for worker execution
// Handles steps that require local resources (Remotion, heavy compute)

import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { getCorsHeaders } from './_lib/cors.js';

const JWT_SECRET = process.env.JWT_SECRET;

function getAuth(req) {
  const h = req.headers['authorization'] || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), JWT_SECRET);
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

/**
 * Queue a job for worker execution
 * Used by workflow engine for steps requiring local resources
 */
async function queueJob(
  db,
  { workflow_id, task_id, project_id, user_id, job_type, payload, priority = 5 }
) {
  const jobId = crypto.randomUUID();

  // For TiDB JSON column, pass the object directly - driver handles JSON
  // or stringify if the driver expects string for JSON columns
  const payloadValue =
    typeof payload === 'string' ? payload : JSON.stringify(payload);

  await db.execute(
    `INSERT INTO job_queue
     (id, job_id, workflow_id, task_id, project_id, user_id, job_type, status, priority, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, NOW())`,
    [
      jobId,
      jobId,
      workflow_id,
      task_id,
      project_id,
      user_id,
      job_type,
      priority,
      payloadValue,
    ]
  );

  return {
    job_id: jobId,
    status: 'pending',
  };
}

/**
 * Check if a worker can handle a specific job type.
 *
 * Smart workers: Universal by default (wildcard "*"), only opt-out specific capabilities
 * Dumb workers: Must explicitly list ALL capabilities they support
 */
function canWorkerHandleJob(workerCaps, workerType, jobType) {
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

/**
 * Check if a worker is available for a job
 * Uses JavaScript filtering instead of JSON_CONTAINS for TiDB compatibility
 */
async function checkWorkerAvailability(db, user_id, capability) {
  console.log(
    `[WorkflowJob] Checking worker availability: user=${user_id}, capability=${capability}`
  );

  // Get all online OR busy workers for this user (busy workers can still queue jobs)
  const [workers] = await db.execute(
    `SELECT worker_id, capabilities, worker_type FROM worker_connections 
     WHERE user_id = ? AND status IN ('online', 'busy')`,
    [user_id]
  );

  console.log(
    `[WorkflowJob] Found ${workers.length} online/busy workers for user ${user_id}`
  );

  // Check if any worker has the required capability
  for (const w of workers) {
    let caps = w.capabilities;
    const workerType = w.worker_type || 'dumb';

    console.log(
      `[WorkflowJob] Worker ${w.worker_id} (${workerType}): raw capabilities = ${JSON.stringify(caps)} (type: ${typeof caps})`
    );

    if (typeof caps === 'string') {
      try {
        caps = JSON.parse(caps);
      } catch (e) {
        caps = {};
      }
    }
    console.log(
      `[WorkflowJob] Worker ${w.worker_id}: parsed capabilities = ${JSON.stringify(caps)}`
    );

    // Use smart/dumb worker logic
    const hasCapability = canWorkerHandleJob(caps, workerType, capability);

    if (hasCapability) {
      console.log(
        `[WorkflowJob] Found matching worker ${w.worker_id} with capability ${capability}`
      );
      return true;
    }
  }

  console.log(`[WorkflowJob] No worker found with capability ${capability}`);
  return false;
}

/**
 * Get job status and result
 */
async function getJobStatus(db, job_id, user_id) {
  const [jobs] = await db.execute(
    `SELECT * FROM job_queue WHERE id = ? AND user_id = ?`,
    [job_id, user_id]
  );

  if (jobs.length === 0) {
    return null;
  }

  const job = jobs[0];

  // Handle TiDB JSON - result may already be object
  let result = job.result;
  if (result && typeof result === 'string') {
    try {
      result = JSON.parse(result);
    } catch {
      result = null;
    }
  }

  return {
    job_id: job.id,
    job_type: job.job_type,
    status: job.status,
    assigned_to: job.assigned_to || null,
    result: result,
    error: job.error_message || null,
    created_at: job.created_at,
    started_at: job.started_at,
    completed_at: job.completed_at,
  };
}

// ═════════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═════════════════════════════════════════════════════════════════

export default async function handler(req, res) {
  console.log(
    `[WorkflowJob] Handler called: method=${req.method}, action=${req.query?.action}`
  );
  const cors = getCorsHeaders(req);
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = getAuth(req);
  console.log(`[WorkflowJob] Auth result: user=${user?.userId || 'null'}`);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { action } = req.query;
  console.log(`[WorkflowJob] Action: ${action}`);
  const db = await getDb();
  console.log(`[WorkflowJob] DB connected`);

  try {
    switch (action) {
      case 'queue':
        console.log(`[WorkflowJob] Routing to handleQueue`);
        return await handleQueue(req, res, db, user);
      case 'status':
        return await handleStatus(req, res, db, user);
      case 'check-worker':
        return await handleCheckWorker(req, res, db, user);
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
  } catch (e) {
    console.error('[WorkflowJob] Error:', e);
    return res.status(500).json({ error: e.message });
  } finally {
    await db.end();
  }
}

// ═════════════════════════════════════════════════════════════════
// QUEUE JOB
// ═════════════════════════════════════════════════════════════════

async function handleQueue(req, res, db, user) {
  console.log(`[WorkflowJob] handleQueue called: user=${user.userId}`);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const {
    workflow_id,
    task_id,
    project_id,
    job_type,
    payload,
    priority = 5,
  } = req.body || {};

  console.log(
    `[WorkflowJob] Request body: workflow_id=${workflow_id}, project_id=${project_id}, job_type=${job_type}`
  );

  if (!project_id || !job_type) {
    return res
      .status(400)
      .json({ error: 'project_id and job_type are required' });
  }

  // Check if worker is available
  console.log(
    `[WorkflowJob] Checking worker availability for job_type=${job_type}`
  );
  const workerAvailable = await checkWorkerAvailability(
    db,
    user.userId,
    job_type
  );
  console.log(`[WorkflowJob] Worker available: ${workerAvailable}`);

  if (!workerAvailable) {
    return res.status(503).json({
      error: 'No worker available',
      message: `No online worker with capability: ${job_type}`,
      suggestion: 'Start a Spine worker with: spine-worker start',
    });
  }

  // Queue the job
  const job = await queueJob(db, {
    workflow_id,
    task_id,
    project_id,
    user_id: user.userId,
    job_type,
    payload,
    priority,
  });

  return res.status(200).json({
    success: true,
    job_id: job.job_id,
    status: 'pending',
    message: 'Job queued for worker execution',
  });
}

// ═════════════════════════════════════════════════════════════════
// GET JOB STATUS
// ═════════════════════════════════════════════════════════════════

async function handleStatus(req, res, db, user) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { job_id } = req.query;

  if (!job_id) {
    return res.status(400).json({ error: 'job_id is required' });
  }

  console.log(`[WorkflowJob] Status check for job: ${job_id}`);
  const status = await getJobStatus(db, job_id, user.userId);

  if (!status) {
    console.log(`[WorkflowJob] Job not found: ${job_id}`);
    return res.status(404).json({ error: 'Job not found' });
  }

  console.log(`[WorkflowJob] Returning status for ${job_id}:`, status.status);
  return res.status(200).json(status);
}

// ═════════════════════════════════════════════════════════════════
// CHECK WORKER AVAILABILITY
// ═════════════════════════════════════════════════════════════════

async function handleCheckWorker(req, res, db, user) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { capability } = req.query;

  if (!capability) {
    return res.status(400).json({ error: 'capability is required' });
  }

  const available = await checkWorkerAvailability(db, user.userId, capability);

  // Get list of online workers for this user
  const [workers] = await db.execute(
    `SELECT worker_id, status, capabilities FROM worker_connections 
     WHERE user_id = ? AND status = 'online'`,
    [user.userId]
  );

  return res.status(200).json({
    available,
    capability,
    online_workers: workers.length,
    workers: workers.map((w) => ({
      worker_id: w.worker_id,
      status: w.status,
      capabilities:
        typeof w.capabilities === 'string'
          ? JSON.parse(w.capabilities)
          : w.capabilities,
    })),
  });
}
