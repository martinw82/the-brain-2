/**
 * OpenClaw Generic Worker for The Brain
 * 
 * This worker executes ONE step at a time via local AI (Kilo/Claude).
 * It receives an Execution Package, runs the SOP, returns Result Package.
 * 
 * Setup:
 *   1. Install: npm install @anthropic-ai/sdk (or use fetch for Kilo)
 *   2. Set env vars: KILO_API_KEY, WORKER_ID
 *   3. Run: node openclaw-worker.js
 *   4. Register worker in Brain UI with your IP:PORT
 * 
 * Flow:
 *   Brain POST /execute → Worker accepts (202)
 *   Worker executes SOP via AI → Worker POSTs result to callback_url
 */

import http from 'http';
import https from 'https';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ═══════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════

const CONFIG = {
  // Worker identity
  worker_id: process.env.WORKER_ID || 'openclaw-001',
  port: process.env.PORT || 3000,
  
  // AI Provider (Kilo Gateway)
  kilo_api_key: process.env.KILO_API_KEY,
  kilo_base_url: process.env.KILO_BASE_URL || 'https://api.kilo.ai/api/gateway',
  
  // Default model for tool-calling
  default_model: process.env.DEFAULT_MODEL || 'kilo/kilo-auto/free',
  
  // Where to save files locally
  work_dir: process.env.WORK_DIR || path.join(__dirname, 'brain-work'),
  
  // Capabilities this worker advertises
  capabilities: [
    'content.storyboard',    // Generate storyboard JSON
    'asset.plan',            // Download/generate assets
    'video.render',          // Remotion rendering
    'content.publish',       // Upload preparation (package files)
    'shell.execute',         // General commands
    'file.write',            // File operations
    'web.search',            // Research
  ],
};

// Validate config
if (!CONFIG.kilo_api_key) {
  console.error('❌ KILO_API_KEY environment variable required');
  console.error('   Set it: export KILO_API_KEY=your_key_here');
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════════
// HTTP UTILITIES
// ═══════════════════════════════════════════════════════════════════

async function postJson(url, data, headers = {}) {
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
        ...headers,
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

async function callKilo(messages, tools = [], model = null) {
  const url = `${CONFIG.kilo_base_url}/chat/completions`;
  
  const body = {
    model: model || CONFIG.default_model,
    messages,
    tools: tools.length > 0 ? tools : undefined,
    tool_choice: tools.length > 0 ? 'auto' : undefined,
    temperature: 0.7,
    max_tokens: 4000,
  };
  
  const response = await postJson(url, body, {
    'Authorization': `Bearer ${CONFIG.kilo_api_key}`,
  });
  
  if (response.error) {
    throw new Error(`Kilo API error: ${response.error.message}`);
  }
  
  return response.choices[0].message;
}

// ═══════════════════════════════════════════════════════════════════
// TOOLS FOR AI
// ═══════════════════════════════════════════════════════════════════

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Write content to a file in the work directory',
      parameters: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'Filename to create' },
          content: { type: 'string', description: 'File content' },
        },
        required: ['filename', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a file from the work directory',
      parameters: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'Filename to read' },
        },
        required: ['filename'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'complete_task',
      description: 'Mark the task as complete with summary',
      parameters: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Summary of what was accomplished' },
          output_files: { 
            type: 'array', 
            items: { type: 'string' },
            description: 'List of files created'
          },
        },
        required: ['summary', 'output_files'],
      },
    },
  },
];

// Tool implementations
async function executeTool(name, args) {
  switch (name) {
    case 'write_file': {
      const filepath = path.join(CONFIG.work_dir, args.filename);
      await fs.mkdir(path.dirname(filepath), { recursive: true });
      await fs.writeFile(filepath, args.content, 'utf8');
      return { success: true, filepath };
    }
    
    case 'read_file': {
      const filepath = path.join(CONFIG.work_dir, args.filename);
      const content = await fs.readFile(filepath, 'utf8');
      return { success: true, content };
    }
    
    case 'complete_task': {
      return { 
        success: true, 
        summary: args.summary,
        output_files: args.output_files || []
      };
    }
    
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ═══════════════════════════════════════════════════════════════════
// STEP EXECUTION
// ═══════════════════════════════════════════════════════════════════

async function executeStep(execPkg) {
  const { task_id, step_ref, sop, context, success_criteria } = execPkg;
  
  console.log(`\n[Worker] ════════════════════════════════════════════`);
  console.log(`[Worker] Executing: ${step_ref}`);
  console.log(`[Worker] Task ID: ${task_id}`);
  console.log(`[Worker] SOP: ${sop?.substring(0, 100)}...`);
  console.log(`[Worker] ════════════════════════════════════════════\n`);
  
  // Ensure work directory exists
  await fs.mkdir(CONFIG.work_dir, { recursive: true });
  
  // Build system prompt from SOP
  const systemPrompt = `You are a workflow step executor. Follow the SOP exactly.

SOP:
${sop}

SUCCESS CRITERIA:
${success_criteria || 'Complete the task as described in SOP'}

Use the available tools to complete this step. Call 'complete_task' when done.`;

  // Build user prompt with context
  const userPrompt = `Execute this workflow step.

Context from prior steps:
${JSON.stringify(context?.prior_outputs || {}, null, 2)}

Inputs:
${JSON.stringify(context?.inputs || {}, null, 2)}

Execute the SOP and use tools to create outputs.`;

  // Call AI with tools
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
  
  const outputFiles = [];
  let completionSummary = '';
  let iterations = 0;
  const maxIterations = 10;
  
  while (iterations < maxIterations) {
    iterations++;
    console.log(`[Worker] AI iteration ${iterations}...`);
    
    const response = await callKilo(messages, TOOLS);
    
    // If no tool calls, AI is done
    if (!response.tool_calls || response.tool_calls.length === 0) {
      completionSummary = response.content || 'Task completed';
      break;
    }
    
    // Execute tool calls
    messages.push({
      role: 'assistant',
      content: response.content || null,
      tool_calls: response.tool_calls,
    });
    
    for (const toolCall of response.tool_calls) {
      const { name, arguments: argsStr } = toolCall.function;
      const args = JSON.parse(argsStr);
      
      console.log(`[Worker] Tool call: ${name}(${JSON.stringify(args)})`);
      
      try {
        const result = await executeTool(name, args);
        
        if (name === 'complete_task') {
          completionSummary = result.summary;
          outputFiles.push(...result.output_files);
        }
        
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
        
      } catch (err) {
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify({ error: err.message }),
        });
      }
    }
    
    if (completionSummary) break;
  }
  
  // Build Result Package per Contract v1.2
  const resultPackage = {
    task_id,
    status: 'success',
    usage: {
      tokens: iterations * 500, // Estimate
      cost_gbp: iterations * 0.02,
      model_used: CONFIG.default_model,
    },
    completed_steps: 1,
    next_action: 'continue',
    manifest: {
      created_files: outputFiles.map(f => path.join(CONFIG.work_dir, f)),
      proposed_entities: outputFiles.map(f => ({
        temp_id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        type: 'file',
        name: path.basename(f),
        content_hash: 'pending', // Could compute actual hash
      })),
    },
    insights: completionSummary || `Completed ${step_ref}`,
  };
  
  console.log(`[Worker] ✓ Step complete: ${step_ref}`);
  console.log(`[Worker] Files created: ${outputFiles.length}`);
  
  return resultPackage;
}

// ═══════════════════════════════════════════════════════════════════
// HTTP SERVER
// ═══════════════════════════════════════════════════════════════════

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  // Health check endpoint
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'healthy',
      worker_id: CONFIG.worker_id,
      capabilities: CONFIG.capabilities,
    }));
    return;
  }
  
  // Execute endpoint
  if (req.method !== 'POST' || req.url !== '/execute') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found. Use POST /execute or GET /health' }));
    return;
  }
  
  // Read request body
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const execPkg = JSON.parse(body);
      const { task_id, callback_url, step_ref } = execPkg;
      
      if (!callback_url) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'callback_url required' }));
        return;
      }
      
      console.log(`[Worker] Job received: ${task_id} (${step_ref})`);
      
      // Return 202 immediately (async pattern)
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        accepted: true,
        job_id: task_id,
        worker_id: CONFIG.worker_id,
        message: 'Job accepted, processing asynchronously',
      }));
      
      // Execute async (after response sent)
      executeStep(execPkg)
        .then(resultPackage => {
          console.log(`[Worker] Sending callback to: ${callback_url}`);
          return postJson(callback_url, resultPackage);
        })
        .then(() => {
          console.log(`[Worker] ✓ Job ${task_id} complete and callback sent\n`);
        })
        .catch(async (err) => {
          console.error(`[Worker] ✗ Job ${task_id} failed:`, err.message);
          // Send failure callback
          await postJson(callback_url, {
            task_id,
            status: 'failed',
            error: err.message,
            insights: `Failed: ${err.message}`,
            manifest: { created_files: [], proposed_entities: [] },
          });
        });
      
    } catch (error) {
      console.error('[Worker] Error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });
});

server.listen(CONFIG.port, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║  OpenClaw Generic Worker                                         ║
╠══════════════════════════════════════════════════════════════════╣
║  Worker ID: ${CONFIG.worker_id.padEnd(52)} ║
║  Port: ${CONFIG.port.toString().padEnd(58)} ║
║  AI Provider: ${CONFIG.kilo_base_url.substring(0, 40).padEnd(46)} ║
║  Model: ${CONFIG.default_model.padEnd(55)} ║
╠══════════════════════════════════════════════════════════════════╣
║  Endpoints:                                                      ║
║    POST http://localhost:${CONFIG.port}/execute                    ║
║    GET  http://localhost:${CONFIG.port}/health                     ║
╠══════════════════════════════════════════════════════════════════╣
║  Capabilities:                                                   ║
║    ${CONFIG.capabilities.join(', ').substring(0, 54).padEnd(54)} ║
╠══════════════════════════════════════════════════════════════════╣
║  To register with Brain:                                         ║
║    1. Get your IP: ipconfig (Windows) / ifconfig (Mac)          ║
║    2. In Brain UI → Workers → Add Worker                        ║
║    3. http_url: http://YOUR_IP:${CONFIG.port}                       ║
║    4. capabilities: ${JSON.stringify(CONFIG.capabilities).substring(0, 35).padEnd(35)} ║
╚══════════════════════════════════════════════════════════════════╝
`);
});
