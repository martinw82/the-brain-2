// api/data.js — Vercel serverless function (Refactored)
// Thin router that dispatches to handler modules

import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';
import { encryptApiKey } from './_lib/crypto.js';

// Import handlers
import handleStaging from './_lib/handlers/staging.js';
import handleEntities from './_lib/handlers/entities.js';
import handleSessions from './_lib/handlers/sessions.js';
import handleTasks from './_lib/handlers/tasks.js';
import handleFiles from './_lib/handlers/files.js';
import handleSettings from './_lib/handlers/settings.js';
import handleSync from './_lib/handlers/sync.js';
import handleAdmin from './_lib/handlers/admin.js';
import handleWorkflows from './_lib/handlers/workflows.js';
import handleNotifications from './_lib/handlers/notifications.js';
import handleTrust from './_lib/handlers/trust.js';
import handleAuth from './_lib/handlers/auth.js';
import handleUpload from './_lib/handlers/upload.js';
import handleIntegrations from './_lib/handlers/integrations.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET)
  throw new Error('FATAL: JWT_SECRET environment variable is not set');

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

function ok(res, data, status = 200) {
  return res.status(status).json(data);
}
function err(res, msg, status = 400, details) {
  const body = { error: msg };
  if (details) body.details = details;
  body.timestamp = new Date().toISOString();
  return res.status(status).json(body);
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
function safeJson(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

// ── PAGINATION HELPER ─────────────────────────────────────────
function addPagination(query, params, req) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  return {
    query: `${query} LIMIT ? OFFSET ?`,
    params: [...params, limit, offset],
    pagination: { page, limit, offset },
  };
}

function formatPaginatedResponse(items, count, pagination) {
  return {
    data: items,
    pagination: {
      ...pagination,
      total: count,
      total_pages: Math.ceil(count / pagination.limit),
    },
  };
}

// ── RATE LIMITING ────────────────────────────────────────────
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000;
const RATE_LIMIT_MAX = 100;

function checkRateLimit(userId) {
  const now = Date.now();
  const key = userId || 'anonymous';
  const record = rateLimitMap.get(key) || { count: 0, windowStart: now };
  if (now - record.windowStart > RATE_LIMIT_WINDOW) {
    record.count = 1;
    record.windowStart = now;
  } else {
    record.count++;
  }
  rateLimitMap.set(key, record);
  return record.count <= RATE_LIMIT_MAX;
}

// ── INPUT SANITIZATION ──────────────────────────────────────
function sanitizeInput(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/(--|#|\/\*|\*\/)/g, '')
    .trim();
}

// SQL keywords that should not be stripped from action/status fields
const PRESERVE_KEYWORDS = new Set(['action', 'status', 'decision', 'type', 'role']);

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    // Don't sanitize SQL keywords from certain field names
    const shouldPreserve = PRESERVE_KEYWORDS.has(key);
    if (typeof value === 'string') {
      if (shouldPreserve) {
        // Only strip comments, not keywords
        sanitized[key] = value.replace(/(--|#|\/\*|\*\/)/g, '').trim();
      } else {
        sanitized[key] = sanitizeInput(value);
      }
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((v) =>
        typeof v === 'string' ? sanitizeInput(v) : v
      );
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

// ── AUTH-EXEMPT RESOURCES ────────────────────────────────────
// These resources skip JWT check (e.g. login, register)
const AUTH_EXEMPT = new Set(['auth']);

// ── HANDLER REGISTRY ─────────────────────────────────────────
const HANDLERS = {
  // staging & ideas
  staging: handleStaging,
  ideas: handleStaging,

  // entities
  areas: handleEntities,
  goals: handleEntities,
  templates: handleEntities,
  contributions: handleEntities,
  tags: handleEntities,
  'entity-tags': handleEntities,
  links: handleEntities,
  search: handleEntities,

  // sessions group
  sessions: handleSessions,
  comments: handleSessions,
  'daily-checkins': handleSessions,
  'training-logs': handleSessions,
  'weekly-review': handleSessions,

  // tasks
  tasks: handleTasks,
  'auto-tasks': handleTasks,
  'create-from-proposed': handleTasks,

  // files
  file_metadata: handleFiles,
  'file-summaries': handleFiles,
  scripts: handleFiles,

  // settings
  settings: handleSettings,
  'outreach-log': handleSettings,
  'ai-metadata-suggestions': handleSettings,

  // sync
  'sync-state': handleSync,
  'drift-check': handleSync,

  // admin
  'export-all': handleAdmin,
  'import-all': handleAdmin,
  'agent-stats': handleAdmin,
  'wipe-user': handleAdmin,
  'setup-db': handleAdmin,

  // workflows
  workflows: handleWorkflows,
  'workflow-instances': handleWorkflows,

  // notifications
  notifications: handleNotifications,
  'notification-check': handleNotifications,

  // trust (merged from api/trust.js)
  trust: handleTrust,

  // auth (merged from api/auth.js)
  auth: handleAuth,

  // upload (merged from api/upload.js)
  upload: handleUpload,

  // integrations (merged from api/integrations.js)
  integrations: handleIntegrations,
};

// Inline handler for user-ai-settings to avoid cached build issues
// Full provider list with all available options
const AI_PROVIDERS_FULL = [
  {
    key: 'anthropic',
    name: 'Anthropic (Claude)',
    freeTier: false,
    pricing: { input: 3, output: 15 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'ANTHROPIC_API_KEY',
    models: [
      {
        id: 'claude-3-5-sonnet-20241022',
        name: 'Claude 3.5 Sonnet',
        context: 200000,
        pricing: { input: 3, output: 15 },
      },
      {
        id: 'claude-3-5-haiku-20241022',
        name: 'Claude 3.5 Haiku',
        context: 200000,
        pricing: { input: 0.8, output: 4 },
      },
      {
        id: 'claude-3-opus-20240229',
        name: 'Claude 3 Opus',
        context: 200000,
        pricing: { input: 15, output: 75 },
      },
    ],
  },
  {
    key: 'openai',
    name: 'OpenAI (GPT)',
    freeTier: false,
    pricing: { input: 2.5, output: 10 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'OPENAI_API_KEY',
    models: [
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        context: 128000,
        pricing: { input: 2.5, output: 10 },
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
      },
      {
        id: 'o3-mini',
        name: 'o3 Mini',
        context: 200000,
        pricing: { input: 1.1, output: 4.4 },
      },
    ],
  },
  {
    key: 'deepseek',
    name: 'DeepSeek',
    freeTier: false,
    pricing: { input: 0.14, output: 0.28 },
    supportsTools: false,
    supportsStreaming: true,
    envKey: 'DEEPSEEK_API_KEY',
    models: [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek V3',
        context: 64000,
        pricing: { input: 0.14, output: 0.28 },
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek R1',
        context: 64000,
        pricing: { input: 0.55, output: 2.19 },
      },
    ],
  },
  {
    key: 'moonshot',
    name: 'Moonshot AI (Kimi)',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'MOONSHOT_API_KEY',
    models: [
      {
        id: 'kimi-k2.5',
        name: 'Kimi K2.5 (Latest)',
        context: 128000,
        pricing: { input: 0.5, output: 2 },
      },
      {
        id: 'kimi-k2',
        name: 'Kimi K2',
        context: 128000,
        pricing: { input: 0.3, output: 1.2 },
      },
      {
        id: 'moonshot-v1-8k',
        name: 'Kimi 8K (Legacy)',
        context: 8192,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'moonshot-v1-32k',
        name: 'Kimi 32K (Legacy)',
        context: 32768,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'moonshot-v1-128k',
        name: 'Kimi 128K (Legacy)',
        context: 128000,
        pricing: { input: 0.6, output: 0.6 },
      },
    ],
  },
  {
    key: 'mistral',
    name: 'Mistral AI',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'MISTRAL_API_KEY',
    models: [
      {
        id: 'mistral-tiny',
        name: 'Mistral Tiny',
        context: 32000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'mistral-small-latest',
        name: 'Mistral Small',
        context: 32000,
        pricing: { input: 0.2, output: 0.6 },
      },
      {
        id: 'mistral-medium-latest',
        name: 'Mistral Medium',
        context: 32000,
        pricing: { input: 0.6, output: 1.8 },
      },
      {
        id: 'mistral-large-latest',
        name: 'Mistral Large',
        context: 32000,
        pricing: { input: 2, output: 6 },
      },
    ],
  },
  {
    key: 'openrouter',
    name: 'OpenRouter',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'OPENROUTER_API_KEY',
    models: [
      {
        id: 'meta-llama/llama-3.2-3b-instruct:free',
        name: 'Llama 3.2 3B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'nvidia/llama-3.1-nemotron-70b-instruct:free',
        name: 'Nemotron 70B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'google/gemini-2.0-flash-exp:free',
        name: 'Gemini 2.0 Flash (Free)',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'anthropic/claude-3.5-sonnet',
        name: 'Claude 3.5 Sonnet (OR)',
        context: 200000,
        pricing: { input: 3, output: 15 },
      },
      {
        id: 'openai/gpt-4o-mini',
        name: 'GPT-4o Mini (OR)',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
      },
    ],
  },
  {
    key: 'kilocode',
    name: 'Kilo AI Gateway',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'KILOCODE_API_KEY',
    models: [
      {
        id: 'kilo-auto/frontier',
        name: 'Kilo Auto (Frontier)',
        context: 200000,
        pricing: { input: 3, output: 15 },
      },
      {
        id: 'kilo-auto/balanced',
        name: 'Kilo Auto (Balanced)',
        context: 128000,
        pricing: { input: 0.5, output: 2 },
      },
      {
        id: 'kilo-auto/free',
        name: 'Kilo Auto (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'anthropic/claude-opus-4.6',
        name: 'Claude Opus 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 15, output: 75 },
      },
      {
        id: 'anthropic/claude-sonnet-4.6',
        name: 'Claude Sonnet 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 3, output: 15 },
      },
      {
        id: 'anthropic/claude-haiku-4.5',
        name: 'Claude Haiku 4.5 (via Kilo)',
        context: 200000,
        pricing: { input: 0.8, output: 4 },
      },
      {
        id: 'openai/gpt-5.2',
        name: 'GPT-5.2 (via Kilo)',
        context: 128000,
        pricing: { input: 2.5, output: 10 },
      },
      {
        id: 'google/gemini-3-pro-preview',
        name: 'Gemini 3 Pro (via Kilo)',
        context: 1000000,
        pricing: { input: 1.25, output: 5 },
      },
      {
        id: 'moonshotai/kimi-k2.5',
        name: 'Kimi K2.5 (via Kilo)',
        context: 128000,
        pricing: { input: 0.5, output: 2 },
      },
      {
        id: 'minimax/minimax-m2.1:free',
        name: 'MiniMax M2.1 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'z-ai/glm-5:free',
        name: 'GLM-5 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
    ],
  },
  {
    key: 'google',
    name: 'Google (Gemini)',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'GOOGLE_API_KEY',
    models: [
      {
        id: 'gemini-2.0-flash-exp',
        name: 'Gemini 2.0 Flash',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'gemini-2.0-flash-thinking-exp',
        name: 'Gemini 2.0 Flash Thinking',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'gemini-1.5-flash',
        name: 'Gemini 1.5 Flash',
        context: 1000000,
        pricing: { input: 0.075, output: 0.3 },
      },
      {
        id: 'gemini-1.5-pro',
        name: 'Gemini 1.5 Pro',
        context: 2000000,
        pricing: { input: 1.25, output: 5 },
      },
    ],
  },
  {
    key: 'groq',
    name: 'Groq',
    freeTier: true,
    pricing: { input: 0, output: 0 },
    supportsTools: true,
    supportsStreaming: true,
    envKey: 'GROQ_API_KEY',
    models: [
      {
        id: 'llama-3.1-8b-instant',
        name: 'Llama 3.1 8B (Instant)',
        context: 128000,
        pricing: { input: 0.05, output: 0.08 },
      },
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        context: 128000,
        pricing: { input: 0.59, output: 0.79 },
      },
      {
        id: 'llama-3.2-3b-preview',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.04, output: 0.04 },
      },
      {
        id: 'mixtral-8x7b-32768',
        name: 'Mixtral 8x7B',
        context: 32768,
        pricing: { input: 0.24, output: 0.24 },
      },
    ],
  },
  {
    key: 'together',
    name: 'Together AI',
    freeTier: false,
    pricing: { input: 0.18, output: 0.18 },
    supportsTools: false,
    supportsStreaming: true,
    envKey: 'TOGETHER_API_KEY',
    models: [
      {
        id: 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.06, output: 0.06 },
      },
      {
        id: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
        name: 'Llama 3.1 70B',
        context: 128000,
        pricing: { input: 0.54, output: 0.54 },
      },
      {
        id: 'Qwen/Qwen2.5-72B-Instruct-Turbo',
        name: 'Qwen 2.5 72B',
        context: 128000,
        pricing: { input: 0.58, output: 0.78 },
      },
    ],
  },
];

// Check which providers have API keys configured
function getAvailableProviders() {
  return AI_PROVIDERS_FULL.map((p) => {
    const hasKey = !!process.env[p.envKey];
    return {
      ...p,
      available: hasKey,
      disabled: !hasKey && !p.freeTier, // Only disable paid providers without keys
    };
  });
}

async function handleAISettingsInline(req, res, context) {
  let localDb;
  try {
    console.log('[AI-Settings] Request:', req.method, req.query);
    const { userId, ok, err } = context;
    const { providers: listProviders } = req.query;

    // Get fresh DB connection for this handler
    localDb = await getDb();

    // GET: return current settings + provider list
    if (req.method === 'GET') {
      console.log('[AI-Settings] GET handler, listProviders:', listProviders);
      const providersWithStatus = getAvailableProviders();
      console.log('[AI-Settings] Providers count:', providersWithStatus.length);

      if (listProviders === 'true') {
        const configuredCount = providersWithStatus.filter(
          (p) => p.available
        ).length;
        const unconfiguredPaid = providersWithStatus
          .filter((p) => !p.available && !p.freeTier)
          .map((p) => p.name);

        return ok(res, {
          providers: providersWithStatus,
          freeTierProviders: providersWithStatus.filter((p) => p.freeTier),
          configuredCount,
          unconfiguredPaid,
          hasAnthropic:
            providersWithStatus.find((p) => p.key === 'anthropic')?.available ||
            false,
          hasOpenAI:
            providersWithStatus.find((p) => p.key === 'openai')?.available ||
            false,
          recommended: {
            free: 'openrouter',
            cheap: 'deepseek',
            tools: 'anthropic',
          },
        });
      }

      // Return user's saved settings from users.settings JSON column
      try {
        const [rows] = await localDb.execute(
          'SELECT settings FROM users WHERE id = ?',
          [userId]
        );
        let aiProviderSettings = {
          provider: 'openrouter',
          model: 'meta-llama/llama-3.2-3b-instruct:free',
          max_tokens: 1000,
          temperature: 0.7,
        };
        if (rows[0]?.settings) {
          const allSettings =
            typeof rows[0].settings === 'string'
              ? JSON.parse(rows[0].settings)
              : rows[0].settings;
          if (allSettings.ai_provider_settings) {
            aiProviderSettings = {
              ...aiProviderSettings,
              ...allSettings.ai_provider_settings,
            };
          }
        }
        console.log('[AI-Settings] Returning settings:', aiProviderSettings);
        return ok(res, {
          settings: aiProviderSettings,
          providers: providersWithStatus,
        });
      } catch (e) {
        console.error('[AI-Settings] GET DB error:', e.message);
        return ok(res, {
          settings: {
            provider: 'openrouter',
            model: 'meta-llama/llama-3.2-3b-instruct:free',
          },
          providers: providersWithStatus,
        });
      }
    }

    // PUT: save settings to users.settings JSON column (ai_provider_settings key)
    if (req.method === 'PUT') {
      if (!userId) return err(res, 'Unauthorised', 401);
      const { provider, model, max_tokens, temperature, api_key } =
        req.body || {};
      console.log('[AI-Settings] PUT:', {
        provider,
        model,
        max_tokens,
        temperature,
        hasKey: !!api_key,
      });

      try {
        // Read current settings
        const [rows] = await localDb.execute(
          'SELECT settings FROM users WHERE id = ?',
          [userId]
        );
        let allSettings = {};
        if (rows[0]?.settings) {
          allSettings =
            typeof rows[0].settings === 'string'
              ? JSON.parse(rows[0].settings)
              : rows[0].settings;
        }
        // Merge AI provider settings
        allSettings.ai_provider_settings = {
          provider: provider || 'openrouter',
          model: model || 'meta-llama/llama-3.2-3b-instruct:free',
          max_tokens: max_tokens || 1000,
          temperature: temperature ?? 0.7,
        };
        await localDb.execute('UPDATE users SET settings = ? WHERE id = ?', [
          JSON.stringify(allSettings),
          userId,
        ]);
        console.log('[AI-Settings] PUT success');
        return ok(res, {
          success: true,
          settings: allSettings.ai_provider_settings,
        });
      } catch (e) {
        console.error('[AI-Settings] PUT error:', e.message);
        return err(res, `Failed to save settings: ${e.message}`, 500);
      }
    }

    // DELETE: reset AI settings
    if (req.method === 'DELETE') {
      if (!userId) return err(res, 'Unauthorised', 401);
      try {
        const [rows] = await localDb.execute(
          'SELECT settings FROM users WHERE id = ?',
          [userId]
        );
        let allSettings = {};
        if (rows[0]?.settings) {
          allSettings =
            typeof rows[0].settings === 'string'
              ? JSON.parse(rows[0].settings)
              : rows[0].settings;
        }
        delete allSettings.ai_provider_settings;
        await localDb.execute('UPDATE users SET settings = ? WHERE id = ?', [
          JSON.stringify(allSettings),
          userId,
        ]);
        return ok(res, { success: true });
      } catch (e) {
        console.error('[AI-Settings] DELETE error:', e.message);
        return err(res, 'Failed to reset settings', 500);
      }
    }

    return err(res, 'Method not allowed', 405);
  } catch (e) {
    console.error('[AI-Settings] FATAL ERROR:', e.message);
    console.error(e.stack);
    return err(res, `AI Settings error: ${e.message}`, 500, {
      stack: e.stack?.split('\n').slice(0, 5).join('\n'),
    });
  } finally {
    if (localDb) {
      try {
        await localDb.end();
      } catch (_) {}
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════
export default async function handler(req, res) {
  console.log('[DATA-API]', req.method, req.url, req.query);
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { resource } = req.query;

  if (!resource) return err(res, 'resource parameter required');

  const handlerFn =
    HANDLERS[resource] ||
    (resource === 'user-ai-settings' ? () => null : undefined);
  if (!handlerFn) return err(res, 'Unknown resource', 400);

  // Auth-exempt resources (e.g. login/register) skip JWT check
  const isExempt = AUTH_EXEMPT.has(resource);
  const auth = getAuth(req);
  if (!auth && !isExempt) return err(res, 'Unauthorised', 401);

  // Rate limiting (use userId if available, else IP-based key)
  const rateLimitKey = auth?.userId || 'anonymous';
  if (!checkRateLimit(rateLimitKey)) {
    return err(res, 'Rate limit exceeded. Please try again later.', 429);
  }

  // Sanitize inputs
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }

  let db;
  try {
    db = await getDb();
    const context = {
      db,
      userId: auth?.userId || null,
      ok,
      err,
      safeJson,
      addPagination,
      formatPaginatedResponse,
    };
    // Handle user-ai-settings entirely inline (GET, PUT, DELETE)
    if (resource === 'user-ai-settings') {
      console.log('[DATA-API] Routing to inline handler for user-ai-settings');
      return handleAISettingsInline(req, res, context);
    }
    const result = await handlerFn(req, res, context);
    // If handler returns null, it didn't handle the request (shouldn't happen with proper routing)
    if (result === null) {
      return err(res, 'Resource handler returned no result', 500);
    }
  } catch (e) {
    console.error(`[DATA-API] ERROR [${resource}]:`, e.code, e.message);
    console.error(e.stack);
    return err(res, `Server error: ${e.message}`, 500, {
      code: e.code,
      stack: e.stack?.split('\n').slice(0, 5).join('\n'),
    });
  } finally {
    if (db) {
      try {
        await db.end();
      } catch (_) {}
    }
  }
}
