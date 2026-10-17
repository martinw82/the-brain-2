// api/agent-execute.js — Agent Execution with Function Calling (Phase 5.6)

import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import crypto from 'crypto';
import { getCorsHeaders } from './_lib/cors.js';
import {
  AI_PROVIDERS,
  getProvider,
  classifyProviderError,
  formatProviderLog,
  modelSupportsTools,
  getNextToolCapableModel,
  PROVIDER_ERROR_TYPES,
  logProviderForensic,
} from './_lib/providers.js';
import { registerOutputFiles, applyFileMetadata } from './_lib/relTracking.js';
import { resolveAgentRef } from './_lib/agentRegistry.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET)
  throw new Error('FATAL: JWT_SECRET environment variable is not set');

// CORS headers are set per-request via getCorsHeaders(req)

function err(res, msg, status = 400) {
  return res.status(status).json({ error: msg });
}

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

// Function definitions for the AI
const FUNCTION_DEFINITIONS = [
  {
    name: 'read_file',
    description:
      'Read the full content of a project file. Use this when you need to understand existing code, docs, or context.',
    parameters: {
      type: 'object',
      properties: {
        uri: {
          type: 'string',
          description:
            'The brain:// URI of the file to read (e.g., brain://project/my-app/file/README.md)',
        },
      },
      required: ['uri'],
    },
  },
  {
    name: 'write_file',
    description:
      'Create or update a project file. Use this to write code, docs, or any content to the project.',
    parameters: {
      type: 'object',
      properties: {
        uri: {
          type: 'string',
          description:
            'The brain:// URI of the file to write (e.g., brain://project/my-app/file/README.md)',
        },
        content: {
          type: 'string',
          description: 'The full content to write to the file',
        },
        mode: {
          type: 'string',
          enum: ['create', 'update', 'preview'],
          description:
            'Mode: create (new file), update (modify existing), preview (show changes without applying)',
          default: 'create',
        },
      },
      required: ['uri', 'content'],
    },
  },
  {
    name: 'create_task',
    description:
      'Create a new task for yourself, another human, or an agent. Use this to delegate work or break down larger work.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Short title for the task',
        },
        description: {
          type: 'string',
          description: 'Detailed description of what needs to be done',
        },
        project_id: {
          type: 'string',
          description: 'Project ID this task belongs to (optional)',
        },
        priority: {
          type: 'string',
          enum: ['critical', 'high', 'medium', 'low'],
          description: 'Priority level',
          default: 'medium',
        },
        assignee_type: {
          type: 'string',
          enum: ['human', 'agent'],
          description: 'Who should do this task',
          default: 'human',
        },
        assignee_id: {
          type: 'string',
          description:
            'Agent ID if assignee_type is agent (e.g., system-dev-v1)',
        },
      },
      required: ['title', 'description'],
    },
  },
  {
    name: 'search_projects',
    description:
      'Search across all projects for files containing specific content or patterns. Use this to find context.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query - keywords or patterns to search for',
        },
        project_id: {
          type: 'string',
          description: 'Limit search to specific project (optional)',
        },
        file_type: {
          type: 'string',
          description: 'Filter by file extension (e.g., md, js, json)',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'mark_complete',
    description:
      'Mark your assigned task as complete with a summary of what was done and any outputs created.',
    parameters: {
      type: 'object',
      properties: {
        task_id: {
          type: 'string',
          description: 'The ID of the task to mark complete',
        },
        summary: {
          type: 'string',
          description: 'Summary of what was accomplished',
        },
        outputs: {
          type: 'array',
          items: { type: 'string' },
          description:
            'List of brain:// URIs of files or resources created/modified',
        },
      },
      required: ['task_id', 'summary'],
    },
  },
  {
    name: 'request_review',
    description:
      'Request human review of work done. Use this when you need feedback or approval before proceeding.',
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Why you need review and what specifically to review',
        },
        urgency: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'How urgently is review needed',
          default: 'medium',
        },
      },
      required: ['reason'],
    },
  },
];

// Provider adapters with tool support
// Use centralized provider registry
const PROVIDERS = AI_PROVIDERS;

// Add getApiKey helper to each provider
// Each provider uses its own key - no cross-provider fallback
Object.keys(PROVIDERS).forEach((key) => {
  PROVIDERS[key].getApiKey = (userSettings, envKeys) => {
    // If user has explicit api_key in settings, use it (for custom endpoints)
    if (userSettings?.api_key && userSettings?.provider === key) {
      return userSettings.api_key;
    }
    // Otherwise use the environment key for this specific provider
    return envKeys[key];
  };
});

const ENV_API_KEYS = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  moonshot: process.env.MOONSHOT_API_KEY,
  deepseek: process.env.DEEPSEEK_API_KEY,
  mistral: process.env.MISTRAL_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  openrouter: process.env.OPENROUTER_API_KEY,
  kilocode: process.env.KILOCODE_API_KEY,
  google: process.env.GOOGLE_API_KEY,
  groq: process.env.GROQ_API_KEY,
  together: process.env.TOGETHER_API_KEY,
};

console.log(
  '[AgentExecute] Available API keys:',
  Object.entries(ENV_API_KEYS)
    .filter(([, v]) => !!v)
    .map(([k]) => k)
    .join(', ') || 'NONE'
);

// Execute a function
async function executeFunction(fn, args, db, userId) {
  switch (fn) {
    case 'read_file': {
      const match = args.uri?.match(/^brain:\/\/project\/([^/]+)\/file\/(.+)$/);
      if (!match) return { success: false, error: 'Invalid file URI' };
      const [, projectId, filePath] = match;

      const [files] = await db.execute(
        `SELECT f.path, f.content FROM project_files f
         JOIN projects p ON f.project_id = p.id
         WHERE f.project_id = ? AND f.path = ? AND f.deleted_at IS NULL AND p.user_id = ?`,
        [projectId, filePath, userId]
      );

      if (files.length === 0) {
        // Try with leading slash
        const [files2] = await db.execute(
          `SELECT f.path, f.content FROM project_files f
           JOIN projects p ON f.project_id = p.id
           WHERE f.project_id = ? AND f.path = ? AND f.deleted_at IS NULL AND p.user_id = ?`,
          [projectId, '/' + filePath, userId]
        );
        if (files2.length === 0)
          return { success: false, error: `File not found: ${filePath}` };
        return {
          success: true,
          uri: args.uri,
          content: files2[0].content || '',
          size: (files2[0].content || '').length,
        };
      }

      return {
        success: true,
        uri: args.uri,
        content: files[0].content || '',
        size: (files[0].content || '').length,
      };
    }

    case 'write_file': {
      try {
        const rawUri = args.uri || '';
        // Extract projectId and filePath from brain:// URI
        let projectId = null;
        let filePath = null;

        const projectMatch = rawUri.match(
          /^brain:\/\/project\/([^/]+)\/file\/(.+)$/
        );
        if (projectMatch) {
          projectId = projectMatch[1];
          filePath = projectMatch[2];
        } else {
          // No valid brain:// URI provided
          return {
            success: false,
            error: 'Invalid URI format. Use: brain://project/<id>/file/<path>',
          };
        }

        if (!projectId || !filePath) {
          return {
            success: false,
            error: 'Invalid URI format. Use: brain://project/<id>/file/<path>',
          };
        }

        // Check if file exists
        const [existing] = await db.execute(
          'SELECT id FROM project_files WHERE project_id = ? AND path = ? AND deleted_at IS NULL',
          [projectId, filePath]
        );

        if (existing.length === 0) {
          // Create new file — include user_id (required by schema)
          await db.execute(
            'INSERT INTO project_files (project_id, user_id, path, content, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
            [projectId, userId, filePath, args.content || '']
          );
          console.log(
            `[AgentExecute] write_file CREATED: ${filePath} (${(args.content || '').length} chars)`
          );
        } else {
          // Update existing
          await db.execute(
            'UPDATE project_files SET content = ?, updated_at = NOW() WHERE id = ?',
            [args.content || '', existing[0].id]
          );
          console.log(
            `[AgentExecute] write_file UPDATED: ${filePath} (${(args.content || '').length} chars)`
          );
        }

        return {
          success: true,
          uri: args.uri,
          action: existing.length > 0 ? 'updated' : 'created',
        };
      } catch (writeErr) {
        console.error(`[AgentExecute] write_file FAILED: ${writeErr.message}`, {
          uri: args.uri,
          contentLength: (args.content || '').length,
        });
        return { success: false, error: writeErr.message };
      }
    }

    case 'create_task': {
      if (args.project_id) {
        const [projCheck] = await db.execute(
          'SELECT id FROM projects WHERE id = ? AND user_id = ?',
          [args.project_id, userId]
        );
        if (projCheck.length === 0)
          return {
            success: false,
            error: 'Project not found or access denied',
          };
      }
      const taskId = crypto.randomUUID();
      const [result] = await db.execute(
        `INSERT INTO tasks (id, user_id, project_id, title, description, priority, assignee_type, assignee_id, status, assigned_by, assignment_reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'ai', ?, NOW())`,
        [
          taskId,
          userId,
          args.project_id || null,
          args.title,
          args.description,
          args.priority || 'medium',
          args.assignee_type || 'human',
          args.assignee_id || null,
          args.description,
        ]
      );

      return {
        success: true,
        task_id: result.insertId,
        title: args.title,
        status: 'pending',
      };
    }

    case 'search_projects': {
      const query = `%${args.query}%`;
      let sql = `SELECT p.id as project_id, p.name as project_name, f.path as file_path, f.content 
                 FROM project_files f JOIN projects p ON f.project_id = p.id 
                 WHERE f.deleted_at IS NULL AND p.user_id = ? AND (f.content LIKE ? OR f.path LIKE ?)`;
      const params = [userId, query, query];

      if (args.project_id) {
        sql += ' AND p.id = ?';
        params.push(args.project_id);
      }
      if (args.file_type) {
        sql += ' AND f.path LIKE ?';
        params.push(`%.${args.file_type}`);
      }

      sql += ' LIMIT 20';

      const [results] = await db.execute(sql, params);

      return {
        success: true,
        query: args.query,
        count: results.length,
        results: results.map((r) => ({
          projectId: r.project_id,
          projectName: r.project_name,
          filePath: r.file_path,
          excerpt: (r.content || '').substring(0, 200),
          uri: `brain://project/${r.project_id}/file/${r.file_path}`,
        })),
      };
    }

    case 'mark_complete': {
      await db.execute(
        'UPDATE tasks SET status = ?, completed_at = NOW(), result_summary = ?, output_uris = ? WHERE id = ? AND user_id = ?',
        [
          'complete',
          args.summary,
          JSON.stringify(args.outputs || []),
          args.task_id,
          userId,
        ]
      );
      return { success: true, task_id: args.task_id, status: 'complete' };
    }

    case 'request_review': {
      // Create a review task
      const reviewId = crypto.randomUUID();
      const [result] = await db.execute(
        `INSERT INTO tasks (id, user_id, title, description, priority, assignee_type, status, assigned_by, assignment_reason, created_at)
         VALUES (?, ?, ?, ?, ?, 'human', 'pending', 'ai', ?, NOW())`,
        [
          reviewId,
          userId,
          'Review Request',
          args.reason,
          args.urgency || 'medium',
          args.reason,
        ]
      );
      return {
        success: true,
        task_id: result.insertId,
        message: 'Review requested',
      };
    }

    default:
      return { success: false, error: `Unknown function: ${fn}` };
  }
}

// Get user AI settings — reads from users.settings JSON column
async function getUserAISettings(db, userId) {
  try {
    const [rows] = await db.execute('SELECT settings FROM users WHERE id = ?', [
      userId,
    ]);
    if (rows.length > 0 && rows[0].settings) {
      const allSettings =
        typeof rows[0].settings === 'string'
          ? JSON.parse(rows[0].settings)
          : rows[0].settings;
      const ai = allSettings.ai_provider_settings || {};
      return {
        provider: ai.provider || 'openrouter',
        model: ai.model || 'meta-llama/llama-3.3-70b-instruct:free',
        max_tokens: ai.max_tokens || 1000,
        temperature: ai.temperature ?? 0.7,
        api_key: ai.api_key || null,
      };
    }
    return {
      provider: 'openrouter',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      max_tokens: 1000,
      temperature: 0.7,
    };
  } catch (e) {
    console.error('[AgentExecute] Failed to get user AI settings:', e.message);
    return {
      provider: 'openrouter',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      max_tokens: 1000,
      temperature: 0.7,
    };
  }
}

// Build system prompt for agent
export async function buildAgentPrompt(db, userId, agentId, context = {}) {
  const [userRows] = await db.execute(
    'SELECT name, settings FROM users WHERE id = ?',
    [userId]
  );
  const user = userRows[0] || {};
  const userSettings = (() => {
    try {
      return JSON.parse(user.settings || '{}');
    } catch {
      return {};
    }
  })();
  const autoMode = userSettings.auto_run_agents || false;

  // Load agent definition
  let agentPrompt = `You are an AI agent. Complete the assigned task.`;
  let ignorePatterns = [];

  if (agentId) {
    // A3: explicit registry resolution (id / path stem / file stem / capability)
    try {
      const agent = resolveAgentRef(agentId);
      if (agent) {
        if (agent.body) agentPrompt = agent.body;
        ignorePatterns = [
          ...new Set([
            'node_modules/',
            '.git/',
            ...(agent.ignore_patterns || []),
          ]),
        ];
        console.log(
          `[AgentExecute] agent "${agentId}" -> registry id "${agent.id}"`
        );
      } else {
        console.warn(
          `[AgentExecute] agent "${agentId}" not in registry; using legacy fallback`
        );
        // Legacy substring ladder (pre-A3) — only for unknown refs
        if (agentId.includes('dev')) {
          agentPrompt = `You are a senior developer. Write clean, working code. Follow project conventions. Always read existing files before modifying.`;
          ignorePatterns = ['node_modules/', '.git/', '*.test.js', 'legal/'];
        } else if (agentId.includes('content')) {
          agentPrompt = `You are a content writer. Write authentic, engaging copy. Your voice: builder-first, anti-corporate, genuine.`;
          ignorePatterns = ['.git/', 'node_modules/'];
        } else if (agentId.includes('strategy')) {
          agentPrompt = `You are a strategic advisor. Think critically, prioritize ruthlessly. Your north star: revenue and growth.`;
          ignorePatterns = ['.git/'];
        } else if (agentId.includes('design')) {
          agentPrompt = `You are a UI/UX designer. Create dark minimalist designs. Style: monospace, nearly kawaii, functional.`;
          ignorePatterns = ['.git/', 'node_modules/', '*.psd'];
        } else if (agentId.includes('research')) {
          agentPrompt = `You are a researcher. Always cite sources. Map insights to decisions. Be thorough.`;
          ignorePatterns = ['.git/'];
        }
      }
    } catch (e) {
      console.error('[AgentExecute] Failed to load agent:', e);
    }
  }

  // Add context
  let contextBlock = '';
  if (context.project) {
    contextBlock += `\nPROJECT: ${context.project.name}\n`;
    contextBlock += `PHASE: ${context.project.phase}\n`;
    contextBlock += `PRIORITY: ${context.project.priority}\n`;
  }
  if (context.task) {
    contextBlock += `\nTASK: ${context.task.title}\n`;
    contextBlock += `DESCRIPTION: ${context.task.description}\n`;
    contextBlock += `PRIORITY: ${context.task.priority}\n`;
  }

  // Add workflow context if present
  if (context.workflow) {
    const wf = context.workflow;
    contextBlock += `\n## WORKFLOW CONTEXT\n`;
    contextBlock += `Step: ${wf.step_label} (${wf.step_id})\n`;
    if (wf.sop) {
      contextBlock += `\nInstructions:\n${wf.sop}\n`;
    }
    if (wf.expected_outputs && wf.expected_outputs.length > 0) {
      contextBlock += `\nExpected output files: ${wf.expected_outputs.join(', ')}\n`;
      contextBlock += `\nCRITICAL: You MUST use write_file to create these output files with your results.\n`;
      contextBlock += `Use brain://project/<project_id>/file/<filename> URIs.\n`;
    }
    if (wf.previous_outputs && wf.previous_outputs.length > 0) {
      contextBlock += `\nPrevious step outputs available:\n`;
      wf.previous_outputs.forEach((uri) => {
        contextBlock += `- ${uri}\n`;
      });
      contextBlock += `\nUse read_file with the EXACT URI above to access these files before creating your output.\n`;
    }
  }

  // Build function instructions
  const fnDefs = FUNCTION_DEFINITIONS.map((f) => {
    const params = Object.entries(f.parameters.properties)
      .map(([name, info]) => `  - ${name}: ${info.description}`)
      .join('\n');
    return `## ${f.name}\n${f.description}\n\nParameters:\n${params}`;
  }).join('\n\n');

  const functionBlock = `## Available Functions

${fnDefs}

## Function Calling Rules

1. Use functions to DO work, not just describe it
2. Use read_file before write_file
3. Use create_task to break down large tasks
4. Use mark_complete when done (include output URIs)
5. If a function fails, explain the error
6. YOU MUST use write_file to create at least one output file before calling mark_complete. This is mandatory. Do not finish without creating files.

## Mode

${autoMode ? 'AUTO MODE: Functions execute immediately' : 'PREVIEW MODE: write_file and create_task will be previewed but not executed'}`;

  return {
    prompt: `${agentPrompt}\n\n${contextBlock}\n\n${functionBlock}`,
    autoMode,
    ignorePatterns,
  };
}

export default async function handler(req, res) {
  // Wrap entire handler in try-catch to ensure no unhandled errors
  try {
    const CORS = getCorsHeaders(req);
    if (req.method === 'OPTIONS') {
      Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
      return res.status(200).end();
    }

    const user = getAuth(req);
    if (!user) {
      return err(res, 'Unauthorized', 401);
    }

    if (req.method !== 'POST') {
      return err(res, 'Method not allowed', 405);
    }

    // Log request for debugging
    console.log(`[AgentExecute] Request received:`, {
      agent_id: req.body?.agent_id,
      task_id: req.body?.task_id,
      project_id: req.body?.project_id,
      has_message: !!req.body?.message,
      has_context: !!req.body?.context,
    });

    const {
      agent_id,
      task_id,
      project_id,
      message,
      context: workflowContext,
      max_iterations = 5,
    } = req.body || {};

    if (!message && !task_id) {
      return err(res, 'Either message or task_id required');
    }

    let db;
    try {
      db = await getDb();
    } catch (dbErr) {
      console.error('[AgentExecute] DB connection failed:', dbErr.message);
      return res
        .status(500)
        .json({ error: `DB connection failed: ${dbErr.message}` });
    }

    try {
      // Get user AI settings
      const userSettings = await getUserAISettings(db, user.userId);
      const userSelectedProvider = userSettings?.provider;
      const userSelectedModel = userSettings?.model;

      // Two-step cascade logic per S1-00 Provider Final Tightening
      // Step 1: User-selected provider (if any)
      // Step 2: 9-position free cascade
      const FREE_CASCADE = [
        { provider: 'kilocode', model: 'kilo-auto/free' }, // Position 1 — free auto-router
        { provider: 'kilocode', model: 'elephant-alpha' }, // Position 2 — ByteDance via Kilo
        {
          provider: 'kilocode',
          model: 'bytedance-seed/dola-seed-2.0-pro:free',
        }, // Position 3 — ByteDance via Kilo
        { provider: 'mistral', model: 'mistral-small-latest' }, // Position 4
        { provider: 'google', model: 'gemini-2.5-flash-lite' }, // Position 5
        { provider: 'groq', model: 'llama-3.3-70b-versatile' }, // Position 6
        { provider: 'google', model: 'gemini-2.5-flash' }, // Position 7
        { provider: 'openrouter', model: 'openrouter/free' }, // Position 8 — free router
        {
          provider: 'openrouter',
          model: 'meta-llama/llama-3.3-70b-instruct:free',
        }, // Position 9 — fallback
      ];

      // Resolve agent_id from task if not provided
      let resolvedAgentId = agent_id;
      if (task_id && !resolvedAgentId) {
        const [taskAgentRows] = await db.execute(
          'SELECT assignee_id FROM tasks WHERE id = ?',
          [task_id]
        );
        if (taskAgentRows[0]?.assignee_id) {
          resolvedAgentId = taskAgentRows[0].assignee_id;
        }
      }

      // Build agent prompt with context
      let agentContext = workflowContext || {};
      if (project_id) {
        const [projRows] = await db.execute(
          'SELECT id, name, phase, priority, health, next_action FROM projects WHERE id = ? AND user_id = ?',
          [project_id, user.userId]
        );
        if (projRows[0]) {
          agentContext.project = projRows[0];
        }
      }
      if (task_id) {
        const [taskRows] = await db.execute(
          'SELECT id, title, description, priority, project_id FROM tasks WHERE id = ? AND user_id = ?',
          [task_id, user.userId]
        );
        if (taskRows[0]) {
          agentContext.task = taskRows[0];
          // Use task's project_id if none provided
          if (!project_id && taskRows[0].project_id) {
            agentContext.project_id = taskRows[0].project_id;
            const [projRows2] = await db.execute(
              'SELECT id, name, phase, priority, health, next_action FROM projects WHERE id = ? AND user_id = ?',
              [taskRows[0].project_id, user.userId]
            );
            if (projRows2[0]) agentContext.project = projRows2[0];
          }
        }
      }

      const effectiveProjectId =
        project_id || agentContext.project_id || agentContext.project?.id;

      const {
        prompt: systemPrompt,
        autoMode,
        ignorePatterns,
      } = await buildAgentPrompt(
        db,
        user.userId,
        resolvedAgentId,
        agentContext
      );

      // Build messages
      let messages = [];
      if (message) {
        messages.push({ role: 'user', content: message });
      }

      // Try providers in fallback order until one works
      let activeProvider = null;
      let activeConfig = null;
      let activeApiKey = null;
      let activeModel = null;
      let providerErrors = [];

      // Track state for smart fallback logic
      const permanentlySkippedProviders = new Set(); // KEY_INVALID, INSUFFICIENT_CREDIT, ENDPOINT_WRONG
      const rateLimitedProviders = new Map(); // provider -> retryAfter timestamp
      const providerAttemptCounts = new Map(); // provider -> attempt count (for TIMEOUT retry)
      let hasRetriedEntireChain = false; // Track if we've done the full-chain retry
      let cascadeIndex = -1; // Track position in FREE_CASCADE

      // Helper to select next provider in cascade
      function selectNextProvider() {
        // Step 1: User-selected provider (first attempt only)
        if (cascadeIndex === -1 && userSelectedProvider) {
          const config = PROVIDERS[userSelectedProvider];
          if (config) {
            const key = config.getApiKey(userSettings, ENV_API_KEYS);
            if (key && !permanentlySkippedProviders.has(userSelectedProvider)) {
              const retryAfter = rateLimitedProviders.get(userSelectedProvider);
              if (!retryAfter || Date.now() >= retryAfter) {
                console.log(
                  `[AgentExecute] Step 1: Using user-selected provider: ${userSelectedProvider}`
                );
                cascadeIndex = 0; // Mark that we've passed Step 1
                return {
                  key: userSelectedProvider,
                  config,
                  apiKey: key,
                  model: userSelectedModel || config.models[0]?.id,
                };
              }
            }
          }
        }

        // Step 2: Free cascade
        cascadeIndex = Math.max(cascadeIndex, 0);

        for (let i = cascadeIndex; i < FREE_CASCADE.length; i++) {
          const cascadeItem = FREE_CASCADE[i];
          const provKey = cascadeItem.provider;

          if (permanentlySkippedProviders.has(provKey)) continue;

          const retryAfter = rateLimitedProviders.get(provKey);
          if (retryAfter && Date.now() < retryAfter) continue;

          const config = PROVIDERS[provKey];
          if (!config) continue;

          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) continue;

          // Verify model exists and supports tools if needed
          const model = cascadeItem.model;
          const modelConfig = config.models.find((m) => m.id === model);

          cascadeIndex = i + 1; // Advance for next call
          return {
            key: provKey,
            config,
            apiKey: key,
            model: modelConfig ? model : config.models[0]?.id,
          };
        }

        return null;
      }

      // Select first available provider
      const firstProvider = selectNextProvider();
      if (!firstProvider) {
        console.error(
          `[AgentExecute] No working provider found. Check AI Settings and environment variables.`
        );
        return res.status(503).json({
          error: 'No AI provider available',
          detail: `No providers have API keys configured. Check your AI Settings and Vercel environment variables.`,
          tried: providerErrors,
          userSettings: {
            provider: userSettings?.provider,
            model: userSettings?.model,
          },
        });
      }

      activeProvider = firstProvider.key;
      activeConfig = firstProvider.config;
      activeApiKey = firstProvider.apiKey;
      activeModel = firstProvider.model;

      console.log(formatProviderLog(activeProvider, activeModel, 'attempting'));

      // Check if step requires tools and validate model support
      const stepRequiresTools =
        !!agentContext?.workflow?.expected_outputs?.length;

      // Check if provider supports tools
      const supportsTools =
        activeConfig.supportsTools && !userSettings?.disable_functions;

      // If step requires tools, check if current model supports them
      if (stepRequiresTools && supportsTools) {
        const modelSupports = modelSupportsTools(activeProvider, activeModel);
        if (!modelSupports) {
          console.log(
            `[Provider] Model ${activeModel} does not support tool calling, skipping to next model`
          );
          const nextModel = getNextToolCapableModel(
            activeProvider,
            activeModel
          );
          if (nextModel) {
            activeModel = nextModel;
            console.log(
              formatProviderLog(activeProvider, activeModel, 'attempting')
            );
          } else {
            // No tool-capable models on this provider, skip provider
            permanentlySkippedProviders.add(activeProvider);
            const nextProvider = selectNextProvider();
            if (!nextProvider) {
              return res.status(503).json({
                error: 'All AI providers failed',
                detail: 'No providers with tool-calling support',
                tried: providerErrors,
              });
            }
            activeProvider = nextProvider.key;
            activeConfig = nextProvider.config;
            activeApiKey = nextProvider.apiKey;
            activeModel = nextProvider.model;
            console.log(
              formatProviderLog(activeProvider, activeModel, 'attempting')
            );
          }
        }
      }

      const tools = supportsTools ? FUNCTION_DEFINITIONS : null;

      let iterations = 0;
      let finalContent = '';
      let accumulatedContent = ''; // Track content across iterations for fallback
      const functionResults = [];
      const createdFileUris = []; // Track files created by this agent
      let totalInputTokens = 0;
      let totalOutputTokens = 0;

      while (iterations < max_iterations) {
        iterations++;

        const callStartTime = Date.now();
        const currentProvider = activeProvider;
        const currentModel = activeModel;

        // Make API call — use activeModel (correct for current provider, not user's original)
        const effectiveSettings = {
          ...userSettings,
          model: activeModel || activeConfig.models[0]?.id,
        };
        const requestBody = activeConfig.formatRequest(
          systemPrompt,
          messages,
          effectiveSettings,
          tools
        );

        // Build URL — Google needs model in URL path
        const requestUrl = activeConfig.buildUrl
          ? activeConfig.buildUrl(
              activeConfig.baseUrl,
              activeModel || activeConfig.models[0]?.id,
              activeApiKey
            )
          : activeConfig.baseUrl;

        // Forensic logging — pre-request
        logProviderForensic({
          phase: 'pre',
          provider: currentProvider,
          model: currentModel,
          url: requestUrl,
          apiKey: activeApiKey,
          requestModel:
            requestBody.model ||
            (requestBody.contents?.[0] && '(google-format)') ||
            undefined,
        });

        let response;
        let fetchError = null;

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30000); // 30s

          response = await fetch(requestUrl, {
            method: 'POST',
            headers: activeConfig.headers(activeApiKey),
            body: JSON.stringify(requestBody),
            signal: controller.signal,
          });
          clearTimeout(timeout);
        } catch (fetchErr) {
          fetchError = fetchErr;
        }

        // Handle fetch errors (network, timeout, DNS)
        if (fetchError) {
          const classification = classifyProviderError(
            currentProvider,
            currentModel,
            fetchError,
            null
          );
          logProviderForensic({
            phase: 'post',
            provider: currentProvider,
            model: currentModel,
            status: null,
            bodySnippet: fetchError.message,
            classification: classification.type,
            durationMs: Date.now() - callStartTime,
          });
          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: classification.type,
              message: classification.message,
              movingTo: 'next provider',
            })
          );

          providerErrors.push(classification.message);

          // Handle based on classification
          if (classification.type === PROVIDER_ERROR_TYPES.TIMEOUT) {
            // Retry once on same provider
            const attemptCount =
              (providerAttemptCounts.get(currentProvider) || 0) + 1;
            providerAttemptCounts.set(currentProvider, attemptCount);

            if (attemptCount <= 1) {
              console.log(
                `[Provider] Retrying ${currentProvider} after timeout (attempt ${attemptCount})`
              );
              iterations--; // Don't count this iteration
              continue;
            }
          }

          if (classification.action === 'skip_permanent') {
            permanentlySkippedProviders.add(currentProvider);
          }

          // Move to next provider
          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            // Try full-chain retry if all failed with rate limits
            const allRateLimited = providerErrors.every(
              (e) => e.includes('RATE_LIMITED') || e.includes('429')
            );

            if (allRateLimited && !hasRetriedEntireChain) {
              console.log(
                '[Provider] All providers rate limited, waiting 90s for full-chain retry...'
              );
              hasRetriedEntireChain = true;
              await new Promise((r) => setTimeout(r, 90000));
              // Clear rate limits and try again
              rateLimitedProviders.clear();
              const retryProvider = selectNextProvider();
              if (retryProvider) {
                activeProvider = retryProvider.key;
                activeConfig = retryProvider.config;
                activeApiKey = retryProvider.apiKey;
                activeModel = retryProvider.config.models[0]?.id;
                console.log(
                  formatProviderLog(activeProvider, activeModel, 'attempting')
                );
                continue;
              }
            }

            return res.status(503).json({
              error: 'All AI providers failed',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        // Handle HTTP error responses
        if (!response.ok) {
          const errorText = await response.text();
          const classification = classifyProviderError(
            currentProvider,
            currentModel,
            { message: errorText },
            response
          );
          logProviderForensic({
            phase: 'post',
            provider: currentProvider,
            model: currentModel,
            status: response.status,
            bodySnippet: errorText,
            classification: classification.type,
            durationMs: Date.now() - callStartTime,
          });

          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: classification.type,
              message: classification.message,
              movingTo: 'next',
            })
          );

          providerErrors.push(classification.message);

          // Handle specific error types
          if (classification.type === PROVIDER_ERROR_TYPES.MODEL_NOT_FOUND) {
            // Try next model on same provider if available
            const defaultModel = activeConfig.models[0]?.id;
            if (activeModel !== defaultModel) {
              console.log(
                `[Provider] Retrying with default model: ${defaultModel}`
              );
              activeModel = defaultModel;
              iterations--; // Don't count this iteration
              continue;
            }
          }

          if (classification.type === PROVIDER_ERROR_TYPES.RATE_LIMITED) {
            // Different delays based on rate limit type
            let delayMs = classification.retryAfter * 1000;

            // Detect TPM vs RPM rate limits from error text
            if (
              errorText.includes('TPM') ||
              errorText.includes('tokens per minute')
            ) {
              delayMs = 30000; // 30 seconds for TPM
              console.log(`[Provider] TPM rate limit detected, waiting 30s`);
            } else if (
              errorText.includes('upstream') ||
              errorText.includes('openrouter')
            ) {
              delayMs = 10000; // 10 seconds for upstream via OpenRouter
              console.log(
                `[Provider] Upstream rate limit via OpenRouter, waiting 10s, will try :free model`
              );
              // Try to find a :free model on OpenRouter
              if (currentProvider === 'openrouter') {
                const freeModel = activeConfig.models.find(
                  (m) => m.id.includes(':free') && m.tool_calling !== false
                );
                if (freeModel && freeModel.id !== activeModel) {
                  activeModel = freeModel.id;
                  console.log(
                    `[Provider] Switching to free model: ${freeModel.id}`
                  );
                  iterations--;
                  continue;
                }
              }
            } else {
              delayMs = 60000; // 60 seconds default for RPM
              console.log(`[Provider] RPM rate limit detected, waiting 60s`);
            }

            rateLimitedProviders.set(currentProvider, Date.now() + delayMs);

            // Retry same provider once after delay
            const attemptCount =
              (providerAttemptCounts.get(currentProvider) || 0) + 1;
            providerAttemptCounts.set(currentProvider, attemptCount);

            if (attemptCount <= 1) {
              console.log(
                `[Provider] Will retry ${currentProvider} after ${delayMs / 1000}s cooldown`
              );
              await new Promise((r) => setTimeout(r, delayMs));
              iterations--;
              continue;
            }
          }

          if (classification.action === 'skip_permanent') {
            permanentlySkippedProviders.add(currentProvider);
          }

          // Move to next provider
          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            // Check if we should do full-chain retry
            const allRateLimited = providerErrors.every(
              (e) => e.includes('RATE_LIMITED') || e.includes('429')
            );

            if (allRateLimited && !hasRetriedEntireChain) {
              console.log(
                '[Provider] All providers rate limited, waiting 90s for full-chain retry...'
              );
              hasRetriedEntireChain = true;
              await new Promise((r) => setTimeout(r, 90000));
              rateLimitedProviders.clear();
              const retryProvider = selectNextProvider();
              if (retryProvider) {
                activeProvider = retryProvider.key;
                activeConfig = retryProvider.config;
                activeApiKey = retryProvider.apiKey;
                activeModel = retryProvider.config.models[0]?.id;
                console.log(
                  formatProviderLog(activeProvider, activeModel, 'attempting')
                );
                continue;
              }
            }

            return res.status(503).json({
              error: 'All AI providers failed',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        // Get response text first, then parse as JSON
        let responseText;
        try {
          responseText = await response.text();
        } catch (textErr) {
          const classification = classifyProviderError(
            currentProvider,
            currentModel,
            textErr,
            response
          );
          logProviderForensic({
            phase: 'post',
            provider: currentProvider,
            model: currentModel,
            status: response.status,
            bodySnippet: textErr.message,
            classification: classification.type,
            durationMs: Date.now() - callStartTime,
          });
          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: classification.type,
              message: 'Failed to read response',
            })
          );
          providerErrors.push(classification.message);

          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              detail: 'Last provider response unreadable',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        // Check for empty response
        if (!responseText || responseText.trim().length === 0) {
          logProviderForensic({
            phase: 'post',
            provider: currentProvider,
            model: currentModel,
            status: response.status,
            bodySnippet: '(empty)',
            classification: 'EMPTY_RESPONSE',
            durationMs: Date.now() - callStartTime,
          });
          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: 'EMPTY_RESPONSE',
              message: 'Empty response body',
            })
          );
          providerErrors.push(`${currentProvider}: empty response`);

          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              detail: 'Last provider returned empty response',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        let data;
        try {
          data = JSON.parse(responseText);
        } catch (jsonErr) {
          logProviderForensic({
            phase: 'post',
            provider: currentProvider,
            model: currentModel,
            status: response.status,
            bodySnippet: responseText,
            classification: 'INVALID_JSON',
            durationMs: Date.now() - callStartTime,
          });
          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: 'INVALID_JSON',
              message: 'Invalid JSON response',
            })
          );
          providerErrors.push(`${currentProvider}: invalid JSON response`);

          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              detail: 'Last provider returned invalid JSON',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        let parsed;
        try {
          parsed = activeConfig.parseResponse(data);
        } catch (parseErr) {
          console.log(
            formatProviderLog(currentProvider, currentModel, 'failed', {
              errorType: 'PARSE_ERROR',
              message: 'Response parsing failed',
            })
          );
          providerErrors.push(`${currentProvider}: parse error`);

          const nextProvider = selectNextProvider();
          if (!nextProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              detail: 'Last provider response parsing failed',
              tried: providerErrors,
            });
          }

          activeProvider = nextProvider.key;
          activeConfig = nextProvider.config;
          activeApiKey = nextProvider.apiKey;
          activeModel = nextProvider.model;
          console.log(
            formatProviderLog(activeProvider, activeModel, 'attempting')
          );
          continue;
        }

        // Calculate duration
        const duration = (Date.now() - callStartTime) / 1000;

        // Check for tool calling support if tools were required
        const toolCalls = parsed.toolCalls || parsed.toolUse || [];

        if (
          stepRequiresTools &&
          tools &&
          toolCalls.length === 0 &&
          !parsed.content
        ) {
          // Model returned no tools and no content when tools were expected
          const modelSupports = modelSupportsTools(
            currentProvider,
            currentModel
          );
          if (!modelSupports) {
            console.log(
              formatProviderLog(currentProvider, currentModel, 'failed', {
                errorType: 'TOOL_CALLING_UNSUPPORTED',
                message:
                  'Model returned 200 but no tool_calls block when tools were required',
              })
            );
            providerErrors.push(
              `${currentProvider}: TOOL_CALLING_UNSUPPORTED - ${currentModel}`
            );

            // Try next tool-capable model
            const nextModel = getNextToolCapableModel(
              currentProvider,
              currentModel
            );
            if (nextModel) {
              activeModel = nextModel;
              console.log(
                formatProviderLog(activeProvider, activeModel, 'attempting')
              );
              iterations--;
              continue;
            }

            // No more tool-capable models on this provider
            permanentlySkippedProviders.add(currentProvider);
            const nextProvider = selectNextProvider();
            if (!nextProvider) {
              return res.status(503).json({
                error: 'All AI providers failed',
                detail: 'No models with tool-calling support',
                tried: providerErrors,
              });
            }

            activeProvider = nextProvider.key;
            activeConfig = nextProvider.config;
            activeApiKey = nextProvider.apiKey;
            activeModel =
              nextProvider.config.models.find((m) => m.tool_calling !== false)
                ?.id || nextProvider.config.models[0]?.id;
            console.log(
              formatProviderLog(activeProvider, activeModel, 'attempting')
            );
            continue;
          }
        }

        // Log success
        const cost =
          ((parsed.usage?.input_tokens || 0) *
            (activeConfig.pricing?.input || 0)) /
            1000000 +
          ((parsed.usage?.output_tokens || 0) *
            (activeConfig.pricing?.output || 0)) /
            1000000;
        console.log(
          formatProviderLog(currentProvider, currentModel, 'success', {
            tokens:
              (parsed.usage?.input_tokens || 0) +
              (parsed.usage?.output_tokens || 0),
            cost,
            duration,
          })
        );
        logProviderForensic({
          phase: 'post',
          provider: currentProvider,
          model: currentModel,
          status: response.status,
          bodySnippet: responseText,
          classification: 'SUCCESS',
          durationMs: Math.round(duration * 1000),
        });

        // Accumulate content for fallback file creation
        if (parsed.content) {
          accumulatedContent += parsed.content + '\n';
        }

        // Accumulate usage stats
        if (parsed.usage) {
          totalInputTokens += parsed.usage.input_tokens || 0;
          totalOutputTokens += parsed.usage.output_tokens || 0;
        }

        // Add assistant message
        let assistantMessage = parsed.content;

        // Handle tool calls
        if (toolCalls.length > 0) {
          // Add the assistant's message with tool calls
          if (activeConfig.apiStyle === 'openai') {
            // OpenAI, OpenRouter, Groq, Kilocode, Mistral, DeepSeek, etc.
            // CRITICAL: content must be null (not empty string) when tool_calls present
            // Mistral specifically rejects empty string with tool_calls
            messages.push({
              role: 'assistant',
              content: assistantMessage || null,
              tool_calls: toolCalls.map((tc) => ({
                id: tc.id || `call_${Date.now()}`,
                type: 'function',
                function: {
                  name: tc.function?.name || tc.name,
                  arguments: tc.function?.arguments || tc.input || '{}',
                },
              })),
            });
          } else if (activeConfig.apiStyle === 'google') {
            messages.push({
              role: 'assistant',
              content: assistantMessage || '',
            });
          } else {
            // Anthropic and others
            messages.push({ role: 'assistant', content: assistantMessage });
          }

          // Execute each tool call
          for (const toolCall of toolCalls) {
            const fnName = toolCall.function?.name || toolCall.name;
            let fnArgs;
            try {
              fnArgs =
                typeof toolCall.function?.arguments === 'string'
                  ? JSON.parse(toolCall.function.arguments)
                  : toolCall.function?.arguments || toolCall.input || {};
            } catch (parseErr) {
              console.error(
                `[AgentExecute] Failed to parse tool arguments from ${activeProvider}:`,
                {
                  error: parseErr.message,
                  arguments: toolCall.function?.arguments?.substring?.(0, 200),
                }
              );
              providerErrors.push(
                `${activeProvider}: invalid tool arguments JSON - ${parseErr.message}`
              );
              // Skip this tool call and continue to next provider
              activeProvider = null;
              break;
            }

            const result = await executeFunction(
              fnName,
              fnArgs,
              db,
              user.userId
            );
            functionResults.push({ function: fnName, args: fnArgs, result });

            // Track successfully created/updated files
            if (fnName === 'write_file' && result.success && fnArgs.uri) {
              createdFileUris.push({
                uri: fnArgs.uri,
                action: result.action || 'created',
                path:
                  fnArgs.uri.match(
                    /^brain:\/\/project\/[^/]+\/file\/(.+)$/
                  )?.[1] || fnArgs.uri,
              });
            }

            // Add tool result message
            if (activeConfig.apiStyle === 'openai') {
              messages.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(result),
              });
            } else if (activeConfig.apiStyle === 'google') {
              messages.push({
                role: 'user',
                content: `Function ${fnName} returned: ${JSON.stringify(result, null, 2)}`,
              });
            } else {
              // Anthropic and others
              messages.push({
                role: 'user',
                content: `Tool result for ${fnName}: ${JSON.stringify(result, null, 2)}`,
              });
            }
          }

          // If activeProvider was set to null due to invalid tool arguments, fall back
          if (!activeProvider) {
            // providerErrors was already updated when activeProvider was nulled
            // Try to find a working provider from remaining options in FREE_CASCADE
            let foundFallback = false;
            const cascadeProviders = FREE_CASCADE.map((item) => item.provider);
            for (const provKey of cascadeProviders) {
              if (providerErrors.some((e) => e.startsWith(provKey))) continue;
              if (permanentlySkippedProviders.has(provKey)) continue;
              const config = PROVIDERS[provKey];
              if (!config) continue;
              const key = config.getApiKey(userSettings, ENV_API_KEYS);
              if (!key) continue;
              activeProvider = provKey;
              activeConfig = config;
              activeApiKey = key;
              activeModel = config.models[0]?.id;
              console.log(
                `[AgentExecute] Falling back to: ${provKey} (model: ${activeModel})`
              );
              foundFallback = true;
              break;
            }
            if (!foundFallback) {
              return res.status(503).json({
                error: 'All AI providers failed',
                detail: 'Last provider returned invalid tool arguments',
                tried: providerErrors,
              });
            }
            continue;
          }

          // Continue loop to get next response
          continue;
        }

        // No more tool calls — check if we still need to create files
        const expectedOutputs = agentContext?.workflow?.expected_outputs || [];
        const needsFiles =
          expectedOutputs.length > 0 && createdFileUris.length === 0;

        if (needsFiles && iterations < max_iterations) {
          // Force the agent to use write_file
          // Use topic from workflow context, fallback to step_label, then 'output'
          const topicSlug =
            agentContext?.workflow?.topic ||
            agentContext?.workflow?.step_label
              ?.replace(/\s+/g, '-')
              .toLowerCase() ||
            'output';
          const fileHint =
            expectedOutputs.length > 0
              ? expectedOutputs[0]
                  .replace('{topic}', topicSlug)
                  .replace('{date}', new Date().toISOString().split('T')[0])
              : `output-${Date.now()}.md`;

          messages.push({
            role: 'user',
            content: `You have NOT created any files yet. You MUST use the write_file function NOW to create your output.\n\nCreate a file at: brain://project/${effectiveProjectId}/file/${fileHint}\n\nWrite your research/content as the file content. This is mandatory — do not finish without creating files.`,
          });
          console.log(
            `[AgentExecute] No files created, forcing write_file (iteration ${iterations}/${max_iterations})`
          );
          continue;
        }

        finalContent = assistantMessage;
        break;
      }

      // Log usage
      try {
        const today = new Date().toISOString().split('T')[0];
        await db.execute(
          `INSERT INTO ai_usage (user_id, date, provider, model, input_tokens, output_tokens, cost_usd, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE input_tokens = input_tokens + VALUES(input_tokens),
         output_tokens = output_tokens + VALUES(output_tokens), cost_usd = cost_usd + VALUES(cost_usd)`,
          [
            user.userId,
            today,
            activeProvider,
            userSettings?.model || 'unknown',
            totalInputTokens,
            totalOutputTokens,
            0,
          ]
        );
      } catch (e) {
        console.error('[AgentExecute] Failed to log usage:', e);
      }

      // ── FALLBACK: Create file directly if agent produced content but no tool calls ──
      // This handles models that return text without using write_file tool
      const contentForFallback = finalContent || accumulatedContent.trim();
      if (
        createdFileUris.length === 0 &&
        contentForFallback &&
        effectiveProjectId
      ) {
        const expectedOutputs = agentContext?.workflow?.expected_outputs || [];
        if (expectedOutputs.length > 0 || contentForFallback.length > 50) {
          const today = new Date().toISOString().split('T')[0];
          // Use topic from workflow context, fallback to step_label, then 'output'
          const topicSlug =
            agentContext?.workflow?.topic ||
            agentContext?.workflow?.step_label
              ?.replace(/\s+/g, '-')
              .toLowerCase() ||
            'output';
          const filename =
            expectedOutputs.length > 0
              ? expectedOutputs[0]
                  .replace('{topic}', topicSlug)
                  .replace('{date}', today)
              : `${topicSlug}-${today}.md`;

          const fileUri = `brain://project/${effectiveProjectId}/file/${filename}`;

          try {
            // Create the file in project_files
            await db.execute(
              `INSERT INTO project_files (project_id, user_id, path, content, created_at, updated_at)
             VALUES (?, ?, ?, ?, NOW(), NOW())
             ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()`,
              [effectiveProjectId, user.userId, filename, contentForFallback]
            );

            createdFileUris.push({
              uri: fileUri,
              action: 'created_fallback',
              path: filename,
            });
            console.log(
              `[AgentExecute] FALLBACK: Created file directly: ${filename} (${contentForFallback.length} chars)`
            );
          } catch (fileErr) {
            console.error(
              `[AgentExecute] Fallback file creation failed: ${fileErr.message}`,
              {
                filename,
                contentLength: contentForFallback.length,
                projectId: effectiveProjectId,
              }
            );
          }
        }
      }

      // ── REL Provenance: Register created files in entity graph ──
      let outputUris = [];
      if (createdFileUris.length > 0 && effectiveProjectId) {
        // Map createdFileUris to the format registerOutputFiles expects
        const filesForRel = createdFileUris.map((f) => ({
          path: f.path,
          content_type: 'text/markdown',
        }));

        outputUris = await registerOutputFiles(db, {
          files: filesForRel,
          projectId: effectiveProjectId,
          taskId: task_id,
          workflowInstanceId:
            workflowContext?.workflow?.workflow_instance_id || null,
          createdBy: `agent:${resolvedAgentId || 'unknown'}`,
        });

        console.log(
          `[AgentExecute] REL: Registered ${outputUris.length} file(s) via shared utility`
        );
      }

      // ── Write output URIs to task record ──
      if (task_id && outputUris.length > 0) {
        try {
          await db.execute(
            'UPDATE tasks SET output_uris = ?, result_summary = ? WHERE id = ? AND user_id = ?',
            [
              JSON.stringify(outputUris),
              `Created ${outputUris.length} file(s): ${outputUris.map((u) => u.split('/file/')[1] || u).join(', ')}`,
              task_id,
              user.userId,
            ]
          );
          console.log(
            `[AgentExecute] Task ${task_id}: saved ${outputUris.length} output URI(s)`
          );
        } catch (uriErr) {
          console.error(
            '[AgentExecute] Failed to save output URIs:',
            uriErr.message
          );
        }
      }

      Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
      return res.status(200).json({
        success: true,
        content: finalContent,
        iterations,
        functionResults,
        autoMode,
        output_uris: outputUris,
        files_created: createdFileUris.length,
        provider: activeProvider,
        provider_warnings:
          providerErrors.length > 0 ? providerErrors : undefined,
      });
    } catch (e) {
      console.error(
        '[AgentExecute] Error:',
        e.message,
        e.stack?.split('\n').slice(0, 3).join(' | ')
      );
      return res.status(500).json({
        error: e.message,
        detail: e.code || e.errno || 'unknown',
        stack: process.env.NODE_ENV === 'development' ? e.stack : undefined,
      });
    } finally {
      await db.end();
    }
  } catch (outerErr) {
    // Catch any errors that occur before the main try block
    console.error(
      '[AgentExecute] Fatal error:',
      outerErr.message,
      outerErr.stack
    );
    return res.status(500).json({
      error: 'Internal server error',
      detail: outerErr.message,
    });
  }
}
