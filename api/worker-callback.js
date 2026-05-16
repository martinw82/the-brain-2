// api/worker-callback.js — Worker Result Callback Endpoint (S1-03)
// Brain OS v2.2
//
// Workers POST results here when they complete async jobs.
// This is the "return path" for the HTTP callback pattern.

import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { getCorsHeaders } from './_lib/cors.js';

const JWT_SECRET = process.env.JWT_SECRET;

function getCors(req) {
  return getCorsHeaders(req);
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

export default async function handler(req, res) {
  const cors = getCors(req);
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const db = await getDb();

  try {
    const {
      job_id,
      task_id,
      status,
      result,
      error,
      usage,
      manifest,
      insights,
    } = req.body || {};

    console.log(
      `[Worker Callback] Request body:`,
      JSON.stringify(req.body, null, 2)
    );

    if (!job_id || !status) {
      console.error(
        `[Worker Callback] Missing required fields: job_id=${job_id}, status=${status}`
      );
      return res.status(400).json({ error: 'job_id and status are required' });
    }

    console.log(
      `[Worker Callback] Received result for job ${job_id}: ${status}`
    );

    // D-03: Extract provider_used from worker response
    // The worker should include provider_used in the result object
    const provider_used =
      result?.provider_used || result?.provider || usage?.model_used || null;
    const model_used = result?.model || usage?.model_used || null;

    console.log(
      `[Worker Callback] Provider tracking: provider_used=${provider_used}, model=${model_used}`
    );

    // Update job_queue status
    const jobStatus = status === 'success' ? 'completed' : 'failed';
    console.log(`[Worker Callback] Setting job status to: ${jobStatus}`);

    const [updateResult] = await db.execute(
      `UPDATE job_queue 
       SET status = ?, 
           result = ?, 
           error_message = ?,
           completed_at = NOW() 
       WHERE id = ?`,
      [jobStatus, result ? JSON.stringify(result) : null, error || null, job_id]
    );
    console.log(
      `[Worker Callback] Updated job ${job_id} status to ${jobStatus}, affected rows:`,
      updateResult.affectedRows
    );

    // Find the workflow instance waiting for this job
    // For now, find most recent running instance for this user
    // In production, we'd track job_id -> workflow_instance mapping
    const [instances] = await db.execute(
      `SELECT id, workflow_template_id, current_step_index, step_results 
       FROM workflow_instances 
       WHERE status = 'running'
       ORDER BY started_at DESC
       LIMIT 1`
    );

    // Store the result for the workflow runner to pick up
    // Using a simple in-memory store for now (can use Redis/DB for production)
    global.WORKER_CALLBACK_RESULTS =
      global.WORKER_CALLBACK_RESULTS || new Map();
    global.WORKER_CALLBACK_RESULTS.set(job_id, {
      job_id,
      task_id,
      status,
      result,
      error,
      usage,
      manifest,
      insights,
      received_at: new Date().toISOString(),
    });

    // Also update workflow instance if found
    if (instances.length > 0) {
      const instance = instances[0];
      console.log(`[Worker Callback] Found workflow instance: ${instance.id}`);

      // Update instance step_results with worker result
      let stepResults = {};
      try {
        const raw = instance.step_results || '{}';
        stepResults = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {}

      stepResults.worker_results = stepResults.worker_results || {};
      stepResults.worker_results[job_id] = {
        status,
        provider_used,
        model_used,
        received_at: new Date().toISOString(),
      };

      await db.execute(
        `UPDATE workflow_instances SET step_results = ? WHERE id = ?`,
        [JSON.stringify(stepResults), instance.id]
      );
    }

    // Log the callback with provider tracking (D-03)
    await db.execute(
      `INSERT INTO execution_log (run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        job_id,
        instances[0]?.workflow_template_id || null,
        'worker-callback',
        provider_used || 'unknown',
        usage?.cost_gbp || 0,
        usage?.tokens || 0,
        0,
        status,
      ]
    );

    return res.status(200).json({
      received: true,
      job_id,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[Worker Callback] Error:', e);
    return res.status(500).json({ error: e.message });
  } finally {
    await db.end();
  }
}
