/**
 * OpenClaw Direct Worker - For AI-Enabled Environments
 * 
 * This is a SIMPLE HTTP endpoint that receives jobs from Brain
 * and forwards them to the OpenClaw AI for processing.
 * 
 * Usage:
 *   1. Set WORKER_TOKEN and BRAIN_URL env vars
 *   2. Run: node openclaw-worker-direct.js
 *   3. Point Cloudflare tunnel to this port
 *   4. The AI will receive jobs and process them
 * 
 * Difference from openclaw-worker.js:
 *   - This doesn't execute jobs itself
 *   - It forwards jobs to OpenClaw AI via stdout/IPC
 *   - The AI executes and reports results back
 */

import http from 'http';

const CONFIG = {
  port: process.env.PORT || 3000,
  worker_token: process.env.WORKER_TOKEN,
};

// Store pending jobs for AI to pick up
const pendingJobs = [];
const jobResults = new Map();

const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  
  // Health check
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', worker_id: 'fly-worker' }));
    return;
  }

  // Execute endpoint - receives jobs from Brain
  if (url.pathname === '/execute' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const job = JSON.parse(body);
        const jobId = job.job_id || `job-${Date.now()}`;
        
        console.log('\n' + '='.repeat(60));
        console.log('📝 NEW JOB RECEIVED FROM BRAIN');
        console.log('='.repeat(60));
        console.log(`Job ID: ${jobId}`);
        console.log(`Type: ${job.step?.id || job.step_ref}`);
        console.log(`SOP: ${job.step?.sop?.substring(0, 100)}...`);
        console.log(`Callback: ${job.callback_url}`);
        console.log('='.repeat(60) + '\n');
        
        // Store job for AI to process
        pendingJobs.push({
          id: jobId,
          job: job,
          callback_url: job.callback_url,
          received_at: Date.now(),
        });
        
        // Accept the job immediately
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          accepted: true,
          job_id: jobId,
          message: 'Job accepted, waiting for AI processing',
        }));
        
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Get pending jobs (for AI to poll)
  if (url.pathname === '/jobs/pending' && req.method === 'GET') {
    const jobs = pendingJobs.splice(0, 1); // Remove and return first job
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ jobs }));
    return;
  }

  // Submit result (for AI to call back)
  if (url.pathname === '/jobs/result' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { job_id, result, callback_url } = JSON.parse(body);
        
        // Forward result to Brain's callback URL
        if (callback_url) {
          const response = await fetch(callback_url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${CONFIG.worker_token}`,
            },
            body: JSON.stringify({
              job_id,
              status: result.status || 'completed',
              result,
            }),
          });
          
          console.log(`\n✅ Result forwarded to Brain: ${response.status}\n`);
        }
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(CONFIG.port, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║  OpenClaw Direct Worker (AI Gateway)                             ║
╠══════════════════════════════════════════════════════════════════╣
║  Port: ${CONFIG.port.toString().padEnd(58)} ║
╠══════════════════════════════════════════════════════════════════╣
║  Endpoints:                                                      ║
║    GET  /health          - Health check                          ║
║    POST /execute         - Receive jobs from Brain               ║
║    GET  /jobs/pending    - AI polls for jobs                     ║
║    POST /jobs/result     - AI submits results                    ║
╠══════════════════════════════════════════════════════════════════╣
║  IMPORTANT:                                                      ║
║  This worker FORWARDS jobs to OpenClaw AI.                       ║
║  The AI must poll /jobs/pending and execute them.                ║
╚══════════════════════════════════════════════════════════════════╝

Waiting for jobs from Brain...
`);
});
