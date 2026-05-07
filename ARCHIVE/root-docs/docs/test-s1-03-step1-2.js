/**
 * S1-03 Steps 1 & 2 Test
 * 
 * Tests:
 * 1. Two-way sync: Worker returns gate_request, Brain pauses and realises entities
 * 2. Worker cannot self-resume: Second call while paused returns error
 * 
 * Run: node docs/test-s1-03-step1-2.js
 */

import http from 'http';

const PORT = 3001; // Different port from main worker

// Mock worker that returns gate_request on first call, then tries to resume
let callCount = 0;

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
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
  
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', () => {
    try {
      const execPkg = JSON.parse(body);
      callCount++;
      
      console.log(`\n[Test Worker] Call #${callCount}`);
      console.log(`[Test Worker] Step: ${execPkg.step_ref}`);
      
      // First call: Return gate_request (simulating worker needing Brain decision)
      if (callCount === 1) {
        console.log('[Test Worker] Returning: gate_request');
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          task_id: execPkg.task_id,
          status: 'gate_request',
          usage: { tokens: 500, cost_gbp: 0.01, model_used: 'test' },
          completed_steps: 1,
          next_action: 'pause_for_gate',
          manifest: {
            created_files: [],
            proposed_entities: [
              {
                temp_id: 'gate-entity-001',
                type: 'draft',
                name: 'Draft Content',
                content_hash: 'draft123'
              }
            ]
          },
          gate_type: 'trust',
          gate_reason: 'Worker found controversial content, needs human review',
          insights: 'Gate requested: controversial content detected'
        }));
        return;
      }
      
      // Second call: Try to continue (should be blocked by Brain)
      console.log('[Test Worker] Attempting to continue (should be blocked)...');
      
      // This represents what would happen if worker tried to continue without Brain approval
      // The Brain's UAB would block this via isPausedAwaitingBrain()
      
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        task_id: execPkg.task_id,
        status: 'failed',
        error: 'Worker tried to continue without Brain approval',
        insights: 'This should never happen - Brain blocks self-resume'
      }));
      
    } catch (error) {
      res.writeHead(500);
      res.end(JSON.stringify({ error: error.message }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║     S1-03 Test Worker Running on port ${PORT}                      ║
╠══════════════════════════════════════════════════════════════════╣
║  This worker simulates:                                          ║
║  1. First call: Returns gate_request (needs Brain approval)      ║
║  2. Second call: Tries to continue (should be blocked)           ║
║                                                                  ║
║  Test with:                                                      ║
║  curl -X POST http://localhost:${PORT}/execute -d @docs/test-job.json  ║
║                                                                  ║
║  Run twice to test both scenarios!                               ║
╚══════════════════════════════════════════════════════════════════╝
  `);
  console.log('[Test] Ready for S1-03 Step 1 & 2 testing\n');
});
