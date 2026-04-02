// api/agent-execute.js — Agent Execution with Function Calling (Phase 5.6)

import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { getCorsHeaders } from './_lib/cors.js';
import { AI_PROVIDERS, getProvider } from './_lib/providers.js';
import { registerOutputFiles, applyFileMetadata } from './_lib/relTracking.js';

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
    ssl: { rejectUnauthorized: true },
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
          type: 'integer',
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
Object.keys(PROVIDERS).forEach((key) => {
  PROVIDERS[key].getApiKey = (userSettings, envKeys) =>
    userSettings?.api_key || envKeys[key] || envKeys.anthropic;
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
      const [result] = await db.execute(
        `INSERT INTO tasks (user_id, project_id, title, description, priority, assignee_type, assignee_id, status, assigned_by, assignment_reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'agent', ?, NOW())`,
        [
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
      const [result] = await db.execute(
        `INSERT INTO tasks (user_id, title, description, priority, assignee_type, status, assigned_by, assignment_reason, created_at)
         VALUES (?, ?, ?, ?, 'human', 'pending', 'agent', ?, NOW())`,
        [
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
        model: ai.model || 'meta-llama/llama-3.2-3b-instruct:free',
        max_tokens: ai.max_tokens || 1000,
        temperature: ai.temperature ?? 0.7,
        api_key: ai.api_key || null,
      };
    }
    return {
      provider: 'openrouter',
      model: 'meta-llama/llama-3.2-3b-instruct:free',
      max_tokens: 1000,
      temperature: 0.7,
    };
  } catch (e) {
    console.error('[AgentExecute] Failed to get user AI settings:', e.message);
    return {
      provider: 'openrouter',
      model: 'meta-llama/llama-3.2-3b-instruct:free',
      max_tokens: 1000,
      temperature: 0.7,
    };
  }
}

// Build system prompt for agent
async function buildAgentPrompt(db, userId, agentId, context = {}) {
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
    // Try to load from agents folder
    try {
      // For now, use defaults based on agent ID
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
      wf.previous_outputs.forEach(uri => {
        const fileName = uri.split('/file/').pop() || uri;
        contextBlock += `- ${fileName}\n`;
      });
      contextBlock += `\nUse read_file to access these files before creating your output.\n`;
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
    const primaryProvider = userSettings?.provider || 'openrouter';

    // Build provider fallback chain: primary first, then free providers
    const fallbackOrder = [
      primaryProvider,
      'openrouter',
      'groq',
      'google',
      'moonshot',
    ].filter((p, i, arr) => arr.indexOf(p) === i); // dedupe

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
    } = await buildAgentPrompt(db, user.userId, resolvedAgentId, agentContext);

    // Build messages
    let messages = [];
    if (message) {
      messages.push({ role: 'user', content: message });
    }

    // Try providers in fallback order until one works
    let activeProvider = null;
    let activeConfig = null;
    let activeApiKey = null;
    let providerErrors = [];

    console.log(`[AgentExecute] Provider selection: fallbackOrder=[${fallbackOrder.join(',')}], ENV_API_KEYS has keys:`, Object.keys(ENV_API_KEYS).filter(k => ENV_API_KEYS[k]));
    
    for (const provKey of fallbackOrder) {
      const config = PROVIDERS[provKey];
      if (!config) {
        providerErrors.push(`${provKey}: unknown provider`);
        console.log(`[AgentExecute] ${provKey}: unknown provider`);
        continue;
      }
      const key = config.getApiKey(userSettings, ENV_API_KEYS);
      console.log(`[AgentExecute] ${provKey}: getApiKey returned ${key ? 'valid key' : 'no key'}`);
      if (!key) {
        providerErrors.push(`${provKey}: no API key`);
        continue;
      }

      // Check model quality for tool calling
      const modelId = (userSettings?.model || '').toLowerCase();
      const weakPatterns = ['3b', '1b', 'tiny', ':free'];
      const isWeakModel =
        config.supportsTools && weakPatterns.some((w) => modelId.includes(w));

      if (isWeakModel && provKey !== fallbackOrder[fallbackOrder.length - 1]) {
        // Skip weak models unless it's the last option
        console.warn(
          `[AgentExecute] Skipping ${provKey}/${modelId} — too small for tool calling`
        );
        providerErrors.push(
          `${provKey}: model ${modelId} too small for agent execution`
        );
        continue;
      }

      activeProvider = provKey;
      activeConfig = config;
      activeApiKey = key;
      if (isWeakModel) {
        console.warn(
          `[AgentExecute] Using weak model as last resort: ${provKey}/${modelId}`
        );
      } else {
        console.log(
          `[AgentExecute] Using provider: ${provKey} (model: ${userSettings?.model || 'default'})`
        );
      }
      break;
    }

    if (!activeConfig) {
      console.error(
        `[AgentExecute] No working provider found. Tried: ${providerErrors.join(', ')}`
      );
      return res.status(503).json({
        error: 'No AI provider available',
        detail: `Tried: ${providerErrors.join(', ')}. Check your AI Settings and API keys.`,
        tried: providerErrors,
        fallbackOrder,
        userSettings: { provider: userSettings?.provider, model: userSettings?.model },
      });
    }

    // Check if provider supports tools
    const supportsTools =
      activeConfig.supportsTools && !userSettings?.disable_functions;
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
      
      console.log(`[AgentExecute] Iteration ${iterations}/${max_iterations} using provider: ${activeProvider}`);

      // Make API call
      const requestBody = activeConfig.formatRequest(
        systemPrompt,
        messages,
        userSettings,
        tools
      );

      // Build URL — Google needs model in URL path
      const requestUrl = activeConfig.buildUrl
        ? activeConfig.buildUrl(
            activeConfig.baseUrl,
            userSettings?.model || 'gemini-2.0-flash-exp',
            activeApiKey
          )
        : activeConfig.baseUrl;

      let response;
      try {
        response = await fetch(requestUrl, {
          method: 'POST',
          headers: activeConfig.headers(activeApiKey),
          body: JSON.stringify(requestBody),
        });
      } catch (fetchErr) {
        console.error(
          `[AgentExecute] ${activeProvider} fetch error: ${fetchErr.message}`
        );
        providerErrors.push(`${activeProvider}: ${fetchErr.message}`);
        // Try next provider in fallback
        activeProvider = null;
        for (const provKey of fallbackOrder) {
          if (providerErrors.some((e) => e.startsWith(provKey))) continue;
          const config = PROVIDERS[provKey];
          if (!config) continue;
          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) {
            providerErrors.push(`${provKey}: no API key`);
            continue;
          }
          activeProvider = provKey;
          activeConfig = config;
          activeApiKey = key;
          console.log(`[AgentExecute] Falling back to: ${provKey}`);
          break;
        }
        if (!activeProvider) {
          return res.status(503).json({
            error: 'All AI providers failed',
            tried: providerErrors,
          });
        }
        continue; // retry loop with new provider
      }

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `[AgentExecute] ${activeProvider} API error ${response.status}: ${errorText.substring(0, 200)}`
        );
        providerErrors.push(
          `${activeProvider}: ${response.status} ${errorText.substring(0, 100)}`
        );

        // On auth errors, model-not-found, or rate limits, try next provider
        if (
          response.status === 401 ||
          response.status === 403 ||
          response.status === 404 ||
          response.status === 429
        ) {
          activeProvider = null;
          for (const provKey of fallbackOrder) {
            if (providerErrors.some((e) => e.startsWith(provKey))) continue;
            const config = PROVIDERS[provKey];
            if (!config) continue;
            const key = config.getApiKey(userSettings, ENV_API_KEYS);
            if (!key) {
              providerErrors.push(`${provKey}: no API key`);
              continue;
            }
            activeProvider = provKey;
            activeConfig = config;
            activeApiKey = key;
            console.log(`[AgentExecute] Falling back to: ${provKey}`);
            break;
          }
          if (!activeProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              tried: providerErrors,
            });
          }
          continue;
        }

        return res.status(response.status).json({
          error: `AI API error: ${response.status} - ${errorText.substring(0, 200)}`,
          provider: activeProvider,
        });
      }

      // Get response text first, then parse as JSON
      let responseText;
      try {
        responseText = await response.text();
      } catch (textErr) {
        console.error(`[AgentExecute] ${activeProvider} failed to read response:`, textErr.message);
        providerErrors.push(`${activeProvider}: failed to read response - ${textErr.message}`);
        // Try next provider
        activeProvider = null;
        for (const provKey of fallbackOrder) {
          if (providerErrors.some((e) => e.startsWith(provKey))) continue;
          const config = PROVIDERS[provKey];
          if (!config) continue;
          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) {
            providerErrors.push(`${provKey}: no API key`);
            continue;
          }
          activeProvider = provKey;
          activeConfig = config;
          activeApiKey = key;
          console.log(`[AgentExecute] Falling back to: ${provKey}`);
          break;
        }
        if (!activeProvider) {
          return res.status(503).json({
            error: 'All AI providers failed',
            detail: 'Last provider response unreadable',
            tried: providerErrors,
          });
        }
        continue;
      }
      
      // Check for empty response
      if (!responseText || responseText.trim().length === 0) {
        console.error(`[AgentExecute] ${activeProvider} returned empty response`);
        providerErrors.push(`${activeProvider}: empty response`);
        // Try next provider
        activeProvider = null;
        for (const provKey of fallbackOrder) {
          if (providerErrors.some((e) => e.startsWith(provKey))) continue;
          const config = PROVIDERS[provKey];
          if (!config) continue;
          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) {
            providerErrors.push(`${provKey}: no API key`);
            continue;
          }
          activeProvider = provKey;
          activeConfig = config;
          activeApiKey = key;
          console.log(`[AgentExecute] Falling back to: ${provKey}`);
          break;
        }
        if (!activeProvider) {
          return res.status(503).json({
            error: 'All AI providers failed',
            detail: 'Last provider returned empty response',
            tried: providerErrors,
          });
        }
        continue;
      }
      
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (jsonErr) {
        console.error(`[AgentExecute] ${activeProvider} returned invalid JSON:`, responseText.substring(0, 200));
        providerErrors.push(`${activeProvider}: invalid JSON response - ${jsonErr.message}`);
        // Try next provider
        activeProvider = null;
        for (const provKey of fallbackOrder) {
          if (providerErrors.some((e) => e.startsWith(provKey))) continue;
          const config = PROVIDERS[provKey];
          if (!config) continue;
          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) {
            providerErrors.push(`${provKey}: no API key`);
            continue;
          }
          activeProvider = provKey;
          activeConfig = config;
          activeApiKey = key;
          console.log(`[AgentExecute] Falling back to: ${provKey}`);
          break;
        }
        if (!activeProvider) {
          return res.status(503).json({
            error: 'All AI providers failed',
            detail: 'Last provider returned invalid JSON',
            tried: providerErrors,
          });
        }
        continue;
      }
      
      let parsed;
      try {
        parsed = activeConfig.parseResponse(data);
      } catch (parseErr) {
        console.error(`[AgentExecute] ${activeProvider} parseResponse failed:`, parseErr.message);
        providerErrors.push(`${activeProvider}: parse error - ${parseErr.message}`);
        // Try next provider
        activeProvider = null;
        for (const provKey of fallbackOrder) {
          if (providerErrors.some((e) => e.startsWith(provKey))) continue;
          const config = PROVIDERS[provKey];
          if (!config) continue;
          const key = config.getApiKey(userSettings, ENV_API_KEYS);
          if (!key) {
            providerErrors.push(`${provKey}: no API key`);
            continue;
          }
          activeProvider = provKey;
          activeConfig = config;
          activeApiKey = key;
          console.log(`[AgentExecute] Falling back to: ${provKey}`);
          break;
        }
        if (!activeProvider) {
          return res.status(503).json({
            error: 'All AI providers failed',
            detail: 'Last provider response parsing failed',
            tried: providerErrors,
          });
        }
        continue;
      }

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
      const toolCalls = parsed.toolCalls || parsed.toolUse || [];

      if (toolCalls.length > 0) {
        // Add the assistant's message with tool calls
        if (activeProvider === 'openai') {
          messages.push({
            role: 'assistant',
            content: assistantMessage,
            tool_calls: toolCalls.map((tc) => ({
              id: tc.id,
              type: 'function',
              function: {
                name: tc.function.name,
                // tc.function.arguments is already a JSON string from the API
                arguments: tc.function.arguments,
              },
            })),
          });
        } else if (activeProvider === 'anthropic') {
          messages.push({ role: 'assistant', content: assistantMessage });
        } else if (activeProvider === 'google') {
          // Google: tool calls are part of the model response
          messages.push({
            role: 'assistant',
            content: assistantMessage || '',
          });
        } else {
          // Default: treat like Anthropic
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
            console.error(`[AgentExecute] Failed to parse tool arguments from ${activeProvider}:`, {
              error: parseErr.message,
              arguments: toolCall.function?.arguments?.substring?.(0, 200),
            });
            providerErrors.push(`${activeProvider}: invalid tool arguments JSON - ${parseErr.message}`);
            // Skip this tool call and continue to next provider
            activeProvider = null;
            break;
          }

          const result = await executeFunction(fnName, fnArgs, db, user.userId);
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
          if (activeProvider === 'openai') {
            messages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: JSON.stringify(result),
            });
          } else if (activeProvider === 'anthropic') {
            messages.push({
              role: 'user',
              content: `Tool result for ${fnName}: ${JSON.stringify(result, null, 2)}`,
            });
          } else if (activeProvider === 'google') {
            // Google expects functionResponse in user message
            messages.push({
              role: 'user',
              content: `Function ${fnName} returned: ${JSON.stringify(result, null, 2)}`,
            });
          } else {
            messages.push({
              role: 'user',
              content: `Tool result for ${fnName}: ${JSON.stringify(result, null, 2)}`,
            });
          }
        }

        // If activeProvider was set to null due to invalid tool arguments, fall back
        if (!activeProvider) {
          // Try next provider
          for (const provKey of fallbackOrder) {
            if (providerErrors.some((e) => e.startsWith(provKey))) continue;
            const config = PROVIDERS[provKey];
            if (!config) continue;
            const key = config.getApiKey(userSettings, ENV_API_KEYS);
            if (!key) {
              providerErrors.push(`${provKey}: no API key`);
              continue;
            }
            activeProvider = provKey;
            activeConfig = config;
            activeApiKey = key;
            console.log(`[AgentExecute] Falling back to: ${provKey}`);
            break;
          }
          if (!activeProvider) {
            return res.status(503).json({
              error: 'All AI providers failed',
              detail: 'Last provider returned invalid tool arguments',
              tried: providerErrors,
              debug: {
                lastProvider: activeProvider,
                toolCallsReceived: toolCalls.length,
                firstToolCall: JSON.stringify(toolCalls[0]).substring(0, 200)
              }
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
        const topicSlug = agentContext?.workflow?.topic || 
                         agentContext?.workflow?.step_label?.replace(/\s+/g, '-').toLowerCase() || 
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
    if (createdFileUris.length === 0 && contentForFallback && effectiveProjectId) {
      const expectedOutputs = agentContext?.workflow?.expected_outputs || [];
      if (expectedOutputs.length > 0 || contentForFallback.length > 50) {
        const today = new Date().toISOString().split('T')[0];
        // Use topic from workflow context, fallback to step_label, then 'output'
        const topicSlug = agentContext?.workflow?.topic || 
                         agentContext?.workflow?.step_label?.replace(/\s+/g, '-').toLowerCase() || 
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
      const filesForRel = createdFileUris.map(f => ({
        path: f.path,
        content_type: 'text/markdown'
      }));

      outputUris = await registerOutputFiles(db, {
        files: filesForRel,
        projectId: effectiveProjectId,
        taskId: task_id,
        workflowInstanceId: workflowContext?.workflow?.workflow_instance_id || null,
        createdBy: `agent:${resolvedAgentId || 'unknown'}`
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
      provider_warnings: providerErrors.length > 0 ? providerErrors : undefined,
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
    console.error('[AgentExecute] Fatal error:', outerErr.message, outerErr.stack);
    return res.status(500).json({
      error: 'Internal server error',
      detail: outerErr.message,
    });
  }
}
