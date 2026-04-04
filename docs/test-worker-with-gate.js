/**
 * Test Worker WITH Gate Handling
 * 
 * This worker:
 * 1. Executes steps normally
 * 2. When it hits a gate (step with gates array), returns gate_request
 * 3. Brain pauses, shows TrustApprovalPanel
 * 4. After Brain approves, worker receives new Execution Package
 * 5. Worker continues with remaining steps
 * 
 * Run: node docs/test-worker-with-gate.js
 */

import http from 'http';
import https from 'https';

const PORT = process.env.PORT || 3000;

// Track job state for resume
const jobState = new Map();

// Simple HTTP POST function
async function postJson(url, data) {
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

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Execute a step
async function executeStep(execPkg) {
  const { step_ref, sop, gates = [] } = execPkg;
  
  console.log(`\n[Worker] Executing: ${step_ref}`);
  console.log(`[Worker] SOP: ${sop?.substring(0, 80)}...`);
  
  // Simulate work (3 seconds)
  console.log(`[Worker] Working...`);
  await new Promise(r => setTimeout(r, 3000));
  
  // Check if this step has a gate
  if (gates.length > 0) {
    console.log(`[Worker] 🚦 GATE DETECTED: ${gates[0].type}`);
    console.log(`[Worker] Reason: ${gates[0].reason}`);
    console.log(`[Worker] Returning gate_request to Brain`);
    
    // Return gate_request - Brain will pause and show TrustApprovalPanel
    return {
      task_id: execPkg.task_id,
      status: 'gate_request',
      usage: { tokens: 500, cost_gbp: 0.01, model_used: 'test-worker' },
      completed_steps: 1,
      next_action: 'pause_for_gate',
      manifest: {
        proposed_entities: [
          {
            temp_id: `draft-${Date.now()}`,
            type: 'draft',
            name: `${step_ref} Draft Output`,
            content_hash: 'abc123'
          }
        ]
      },
      gate_type: gates[0].type,
      gate_reason: gates[0].reason,
      insights: `Step ${step_ref} completed but requires human approval via ${gates[0].type} gate`
    };
  }
  
  // Normal step - return success
  console.log(`[Worker] ✅ Step complete`);
  return {
    task_id: execPkg.task_id,
    status: 'success',
    usage: { tokens: 1000, cost_gbp: 0.02, model_used: 'test-worker' },
    completed_steps: 1,
    next_action: 'continue',
    manifest: {
      proposed_entities: [
        {
          temp_id: `output-${Date.now()}`,
          type: 'file',
          name: `${step_ref}_output.md`,
          content_hash: 'xyz789'
        }
      ]
    },
    insights: `Step ${step_ref} completed successfully`
  };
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
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }
  
  // Read request body
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const execPkg = JSON.parse(body);
      const jobId = execPkg.job_id || execPkg.task_id || `job-${Date.now()}`;
      const callbackUrl = execPkg.callback_url;
      
      console.log(`\n╔════════════════════════════════════════════════════════════╗`);
      console.log(`║  NEW JOB: ${jobId.padEnd(46)} ║`);
      console.log(`╚════════════════════════════════════════════════════════════╝`);
      console.log(`[Worker] Step: ${execPkg.step_ref}`);
      console.log(`[Worker] Callback: ${callbackUrl}`);
      
      if (!callbackUrl) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'callback_url required' }));
        return;
      }
      
      // Return 202 Accepted immediately
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        accepted: true,
        job_id: jobId,
        message: 'Job accepted, processing'
      }));
      
      console.log(`[Worker] Returned 202 Accepted`);
      
      // Execute step
      const result = await executeStep(execPkg);
      
      // Send result to Brain callback
      console.log(`[Worker] Sending result to Brain: ${result.status}`);
      
      try {
        const callbackResponse = await postJson(callbackUrl, {
          job_id: jobId,
          task_id: execPkg.task_id,
          ...result
        });
        
        console.log(`[Worker] ✅ Brain acknowledged:`, callbackResponse.received ? 'RECEIVED' : 'ERROR');
        
        if (result.status === 'gate_request') {
          console.log(`\n⏸️  WORKER PAUSED: Waiting for Brain approval`);
          console.log(`   TrustApprovalPanel should show gate now`);
          console.log(`   User needs to click approve in Brain UI`);
          console.log(`   Then Brain will send next Execution Package\n`);
        }
        
      } catch (err) {
        console.error(`[Worker] ❌ Callback failed:`, err.message);
      }
      
    } catch (error) {
      console.error('[Worker] Error:', error);
      res.writeHead(500);
      res.end(JSON.stringify({ error: error.message }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║     🧪 TEST WORKER (WITH GATE HANDLING)                          ║
╠══════════════════════════════════════════════════════════════════╣
║  Endpoint: POST http://localhost:${PORT}/execute                  ║
║                                                                  ║
║  This worker will:                                               ║
║  1. Execute steps normally                                       ║
║  2. When hitting a gate → return gate_request                    ║
║  3. Brain pauses → TrustApprovalPanel shows                      ║
║  4. You approve in Brain UI                                      ║
║  5. Brain sends next step → worker continues                     ║
║                                                                  ║
║  TEST WORKFLOW: test-gate-pause                                  ║
║  - Step 1: Research (no gate)                                    ║
║  - Step 2: Review Gate (STOPS HERE, waits for you)              ║
║  - Step 3: Finalize (continues after approval)                   ║
║                                                                  ║
╚══════════════════════════════════════════════════════════════════╝
  `);
});
