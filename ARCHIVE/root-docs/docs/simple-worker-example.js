/**
 * Simple Worker Example — Async Callback Pattern
 * 
 * This worker accepts jobs via HTTP POST and returns results
 * asynchronously via callback URL (for long-running tasks).
 * 
 * Run: node docs/simple-worker-example.js
 * 
 * Then in Brain, register worker with capability:
 *   http_url: "http://YOUR_IP:3000"
 */

import http from 'http';
import https from 'https';

const PORT = process.env.PORT || 3000;

// Store active jobs
const activeJobs = new Map();

// Simple fetch using built-in http/https modules
async function postCallback(url, data) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = JSON.stringify(data);
    const isHttps = urlObj.protocol === 'https:';
    
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
    };

    const client = isHttps ? https : http;
    
    const req = client.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => responseData += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(responseData));
        } catch {
          resolve({ raw: responseData });
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.write(postData);
    req.end();
  });
}

// Simulate long-running work
async function doAsyncWork(jobId, execPkg) {
  const { step_ref, sop, context } = execPkg;
  
  console.log(`[Worker] Starting job ${jobId}: ${step_ref}`);
  console.log(`[Worker] This will take ~10 seconds...`);
  
  // Simulate work (replace with actual implementation)
  await new Promise(r => setTimeout(r, 10000));
  
  // Build Result Package per Contract v1.2
  const resultPackage = {
    job_id: jobId,
    task_id: execPkg.task_id,
    status: 'success', // or 'failed', 'gate_request', 'partial'
    usage: {
      tokens: 1500,
      cost_gbp: 0.03,
      model_used: 'local-worker'
    },
    completed_steps: 1,
    next_action: 'continue',
    manifest: {
      created_files: [],
      proposed_entities: [
        {
          temp_id: `entity-${Date.now()}`,
          type: 'file',
          name: `output_${step_ref}.md`,
          content_hash: 'abc123'
        }
      ]
    },
    insights: `Completed ${step_ref} successfully after 10 seconds`
  };
  
  return resultPackage;
}

// Send result back to Brain via callback URL
async function sendCallback(callbackUrl, resultPackage) {
  try {
    console.log(`[Worker] POSTing result to: ${callbackUrl}`);
    
    const response = await postCallback(callbackUrl, resultPackage);
    console.log(`[Worker] Callback acknowledged:`, response);
    
  } catch (error) {
    console.error(`[Worker] Callback failed:`, error.message);
    // TODO: Retry logic, queue for later, etc.
  }
}

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  if (req.method !== 'POST' || req.url !== '/execute') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found. POST /execute only.' }));
    return;
  }
  
  // Read request body
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const execPkg = JSON.parse(body);
      const jobId = execPkg.job_id || `job-${Date.now()}`;
      const callbackUrl = execPkg.callback_url;
      
      console.log(`\n[Worker] Received job: ${jobId}`);
      console.log(`[Worker] Step: ${execPkg.step_ref}`);
      console.log(`[Worker] Callback URL: ${callbackUrl}`);
      
      if (!callbackUrl) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'callback_url required in Execution Package' }));
        return;
      }
      
      // Store job info
      activeJobs.set(jobId, {
        execPkg,
        started_at: new Date().toISOString(),
      });
      
      // Return immediately to Brain (don't wait for work to complete)
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        accepted: true,
        job_id: jobId,
        message: 'Job accepted, processing asynchronously',
        estimated_duration: '10 seconds'
      }));
      
      console.log(`[Worker] Returned 202 Accepted immediately`);
      
      // Do work asynchronously (after response sent)
      doAsyncWork(jobId, execPkg).then(resultPackage => {
        // Send result back to Brain via callback
        return sendCallback(callbackUrl, resultPackage);
      }).then(() => {
        activeJobs.delete(jobId);
        console.log(`[Worker] Job ${jobId} completed and callback sent\n`);
      }).catch(err => {
        console.error(`[Worker] Job ${jobId} failed:`, err);
        // Send failure callback
        sendCallback(callbackUrl, {
          job_id: jobId,
          task_id: execPkg.task_id,
          status: 'failed',
          error: err.message,
          insights: 'Worker failed to complete job'
        });
      });
      
    } catch (error) {
      console.error('[Worker] Error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        accepted: false,
        error: error.message
      }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║           Simple Worker (Async Callback) Running                 ║
╠══════════════════════════════════════════════════════════════════╣
║  Endpoint: POST http://localhost:${PORT}/execute                  ║
║                                                                  ║
║  Flow:                                                           ║
║  1. Brain POSTs job with callback_url                            ║
║  2. Worker returns 202 Accepted immediately                      ║
║  3. Worker does work (async)                                     ║
║  4. Worker POSTs result to callback_url                          ║
║                                                                  ║
║  To register with Brain:                                         ║
║  1. Get your local IP: ipconfig (Windows) / ifconfig (Mac)       ║
║  2. In Brain, set worker capability:                             ║
║     http_url: "http://YOUR_IP:${PORT}"                            ║
║                                                                  ║
║  Press Ctrl+C to stop                                            ║
╚══════════════════════════════════════════════════════════════════╝
  `);
});
