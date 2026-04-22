/**
 * Local Server - Wraps Vercel API functions for local development
 *
 * Usage:
 *   LOCAL_MODE=true node scripts/local-server.js
 *
 * Or use the start script:
 *   npm run local
 */

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import 'dotenv/config';

// Import all the Vercel API handlers (relative path from scripts/)
import dataHandler from '../api/data.js';
import agentExecuteHandler from '../api/agent-execute.js';
import aiHandler from '../api/ai.js';
import agentsHandler from '../api/agents.js';
import projectsHandler from '../api/projects.js';
import workerHandler from '../api/worker.js';
import workflowJobHandler from '../api/workflow-job.js';
import workerCallbackHandler from '../api/worker-callback.js';
import providerDiagnosticsHandler from '../api/provider-diagnostics.js';

// Port config
const PORT = process.env.PORT || 3100;

// Create Express app
const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Helper to convert Vercel handler to Express handler
const wrapHandler = (vercelHandler) => {
  return async (req, res) => {
    // Create Vercel-style request object
    const vercelReq = {
      headers: req.headers,
      method: req.method,
      query: req.query,
      body: req.body,
      url: req.url,
      json: () => Promise.resolve(req.body),
    };

    // Create Vercel-style response object
    let statusCode = 200;
    let headers = {};
    let body = null;

    const vercelRes = {
      status: (code) => {
        statusCode = code;
        return {
          json: (data) => {
            body = data;
          },
          send: (data) => {
            body = data;
          },
          setHeader: (key, value) => {
            headers[key] = value;
          },
          end: () => {
            /* HEAD request - no body */
          },
        };
      },
      json: (data) => {
        body = data;
      },
      send: (data) => {
        body = data;
      },
      setHeader: (key, value) => {
        headers[key] = value;
      },
      end: () => {
        /* HEAD request fallback */
      },
    };

    try {
      // Call the Vercel handler
      await vercelHandler(vercelReq, vercelRes);

      // Send response
      res.status(statusCode).set(headers).json(body);
    } catch (error) {
      console.error('Handler error:', error.message);
      res.status(500).json({ error: error.message });
    }
  };
};

// ==================== API Routes ====================

// /api/data - handles files, projects, tags, staging, etc.
app.all('/api/data', wrapHandler(dataHandler));

// /api/agent-execute - AI execution with function calling
app.all('/api/agent-execute', wrapHandler(agentExecuteHandler));

// /api/ai - AI provider management
app.all('/api/ai', wrapHandler(aiHandler));

// /api/agents - agent configuration
app.all('/api/agents', wrapHandler(agentsHandler));

// /api/projects - project management
app.all('/api/projects', wrapHandler(projectsHandler));

// /api/worker - worker polling
app.all('/api/worker', wrapHandler(workerHandler));

// /api/workflow-job - workflow execution
app.all('/api/workflow-job', wrapHandler(workflowJobHandler));

// /api/worker-callback - worker callbacks
app.all('/api/worker-callback', wrapHandler(workerCallbackHandler));

// /api/provider-diagnostics - AI provider diagnostics
app.all('/api/provider-diagnostics', wrapHandler(providerDiagnosticsHandler));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    mode: 'local',
    timestamp: new Date().toISOString(),
  });
});

// ==================== Start Server ====================

const server = createServer(app);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║           THE BRAIN - Local Server                       ║
║                                                           ║
║  API Server:  http://localhost:${PORT}                     ║
║  Health:      http://localhost:${PORT}/api/health         ║
║                                                           ║
║  Ready to use! Point your frontend to this API.          ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

export default server;
