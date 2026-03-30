// api/data.js — Vercel serverless function (Refactored)
// Thin router that dispatches to handler modules

import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { getCorsHeaders } from './_lib/cors.js';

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
if (!JWT_SECRET) throw new Error('FATAL: JWT_SECRET environment variable is not set');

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
const RATE_LIMIT_MAX = 30;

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
    .replace(/(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)/gi, '')
    .replace(/(--|#|\/\*|\*\/)/g, '')
    .trim();
}

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeInput(value);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((v) => (typeof v === 'string' ? sanitizeInput(v) : v));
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
  'file_metadata': handleFiles,
  'file-summaries': handleFiles,
  scripts: handleFiles,
  
  // settings
  settings: handleSettings,
  'user-ai-settings': handleSettings,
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
const AI_PROVIDERS = [
  { key: 'anthropic', name: 'Anthropic (Claude)', freeTier: false, pricing: { input: 3, output: 15 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', context: 200000 }] },
  { key: 'openrouter', name: 'OpenRouter', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'meta-llama/llama-3.2-3b-instruct:free', name: 'Llama 3.2 3B (Free)', context: 128000, free: true }] },
  { key: 'google', name: 'Google (Gemini)', freeTier: true, pricing: { input: 0, output: 0 }, supportsTools: true, supportsStreaming: true, models: [{ id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash', context: 1000000, free: true }] },
  { key: 'deepseek', name: 'DeepSeek', freeTier: false, pricing: { input: 0.14, output: 0.28 }, supportsTools: false, supportsStreaming: true, models: [{ id: 'deepseek-chat', name: 'DeepSeek V3', context: 64000 }] },
];

function handleAISettingsInline(req, res, ok) {
  const { providers: listProviders } = req.query;
  if (listProviders === 'true') {
    return ok(res, {
      providers: AI_PROVIDERS,
      freeTierProviders: AI_PROVIDERS.filter(p => p.freeTier),
      recommended: { free: 'openrouter', cheap: 'deepseek', tools: 'anthropic' }
    });
  }
  return ok(res, { provider: null, settings: {}, providers: AI_PROVIDERS });
}

// ═══════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════
export default async function handler(req, res) {
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { resource } = req.query;
  
  // Handle user-ai-settings inline before registry check
  if (resource === 'user-ai-settings' && req.method === 'GET') {
    return handleAISettingsInline(req, res, ok);
  }
  if (!resource) return err(res, 'resource parameter required');

  const handlerFn = HANDLERS[resource];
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
    const context = { db, userId: auth?.userId || null, ok, err, safeJson, addPagination, formatPaginatedResponse };
    const result = await handlerFn(req, res, context);
    // If handler returns null, it didn't handle the request (shouldn't happen with proper routing)
    if (result === null) {
      return err(res, 'Resource handler returned no result', 500);
    }
  } catch (e) {
    console.error(`Data API error [${resource}]:`, e.code, e.message);
    console.error(e.stack);
    return err(res, `Server error: ${e.message}`, 500);
  } finally {
    if (db) await db.end();
  }
}
