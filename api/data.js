// api/data.js — Vercel serverless function (Refactored)
// Thin router that dispatches to handler modules

import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { readFileSync } from 'fs';
import { getCorsHeaders } from './_lib/cors.js';
import { encryptApiKey } from './_lib/crypto.js';

// ── HELPERS ───────────────────────────────────────────────────────────
// Helper to also write to REL (shadow copy for existing features)
async function captureToREL(
  db,
  { type, name, content, metadata = {}, area_uri, project_uri, userId }
) {
  const uri = `${type.toLowerCase()}:${Date.now()}`;

  await db.execute(
    `INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata) \n     VALUES (?, ?, ?, 'complete', ?, ?, ?)`,
    [
      uri,
      name,
      type,
      content,
      content.substring(0, 180),
      JSON.stringify({ ...metadata, source_table: type.toLowerCase() + 's' }),
    ]
  );

  // Link to area if specified
  if (area_uri) {
    await db.execute(
      `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'belongs_to')`,
      [uri, area_uri]
    );
  }

  // Link to project if specified
  if (project_uri) {
    await db.execute(
      `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'part_of')`,
      [uri, project_uri]
    );
  }

  return uri;
}

// Import handlers
import handleStaging from './_lib/handlers/staging.js';
import handleEntities from './_lib/handlers/entities.js';
import handleRelExplorer from './_lib/handlers/relExplorer.js';
import handleSessions from './_lib/handlers/sessions.js';
import handleAgentSessions from './_lib/handlers/agentSessions.js';
import handleTasks from './_lib/handlers/tasks.js';
import handleFiles from './_lib/handlers/files.js';
import handleSettings from './_lib/handlers/settings.js';
import handleSync from './_lib/handlers/sync.js';
import handleAdmin from './_lib/handlers/admin.js';
import handleWorkflows from './_lib/handlers/workflows.js';
import handleContentFactory from './_lib/handlers/contentFactory.js';
import handleCompetitionPipeline from './_lib/handlers/competitionPipeline.js';
import handleNotifications from './_lib/handlers/notifications.js';
import handleTrust from './_lib/handlers/trust.js';
import handleAuth from './_lib/handlers/auth.js';
import handleProjects from './projects.js';
import handleUpload from './_lib/handlers/upload.js';
import handleIntegrations from './_lib/handlers/integrations.js';
import handleNotes from './_lib/handlers/notes.js';
import handleSynthesisLogs from './_lib/handlers/synthesisLogs.js';
import handleRelApprove from './_lib/handlers/relApprove.js';
import handleSmartDumpPreview from './_lib/handlers/smartDumpPreview.js';
import handleRunSynthesis from './_lib/handlers/runSynthesis.js';
import handleProviders from './provider-diagnostics.js';
import {
  handleEntityContradictions,
  handleResolveContradiction,
  handlePendingContradictions,
} from './_lib/handlers/contradictions.js';
import handleSynthesisStatus from './_lib/handlers/synthesisStatus.js';
import { initStartup } from './_lib/startup.js';
import { ensureFileEntity } from './_lib/relTracking.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET)
  throw new Error('FATAL: JWT_SECRET environment variable is not set');

const SERVICE_TOKEN = process.env.BRAIN_CAPTURE_TOKEN;
const SERVICE_USER_ID = process.env.SERVICE_USER_ID;

// Lazy startup flag - runs orphan recovery once per instance
let startupRan = false;

function getDb() {
  const ssl =
    process.env.DB_SSL === 'false'
      ? undefined
      : {
          rejectUnauthorized: true,
          ...(process.env.DB_SSL_CA
            ? { ca: readFileSync(process.env.DB_SSL_CA, 'utf8') }
            : {}),
        };
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '4000'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl,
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
    query: `${query} LIMIT ${limit} OFFSET ${offset}`,
    params: params,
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
const RATE_LIMIT_MAX = 200; // raised from 100 for S2 testing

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
  const allowed = record.count <= RATE_LIMIT_MAX;
  if (!allowed) {
    console.log(
      `[RATE_LIMIT] User ${key || 'anonymous'} exceeded limit: ${record.count} requests in ${Math.round((now - record.windowStart) / 1000)}s`
    );
  }
  return allowed;
}

// ── INPUT SANITIZATION ──────────────────────────────────────
function sanitizeInput(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/(--|#|\/\*|\*\/)/g, '').trim();
}

// SQL keywords that should not be stripped from action/status fields
const PRESERVE_KEYWORDS = new Set([
  'action',
  'status',
  'decision',
  'type',
  'role',
]);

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
// These resources skip JWT check. Currently only 'auth' (login/register) is exempt.
// All other endpoints require either JWT (user) or service token (machine-to-machine).
const AUTH_EXEMPT = new Set(['auth', 'agents']);

// ── HANDLER REGISTRY ─────────────────────────────────────────
const HANDLERS = {
  // projects — standalone handler needs action param injected
  projects: async (req, res, ctx) => {
    if (req.method === 'GET' && !req.query.action) {
      req.query = { ...req.query, action: 'list' };
    }
    return handleProjects(req, res);
  },

  // staging & ideas
  staging: handleStaging,
  ideas: handleStaging,

  // entities
  rel: handleEntities,
  entity: handleEntities,
  'rel-entities': handleEntities,
  'rel-links': handleEntities,
  'smart-dump': handleEntities,
  synthesis: handleRunSynthesis,
  temporal: handleEntities,
  vector: handleEntities,
  'rel-explorer': handleRelExplorer,
  areas: handleEntities,
  goals: handleEntities,
  templates: handleEntities,
  contributions: handleEntities,
  tags: handleEntities,
  'rel-entity-tags': handleEntities,
  links: handleEntities,
  search: handleEntities,
  'rel-relationships': handleEntities,
  'workflow-entity': handleEntities,

  // synthesis logs
  'synthesis-logs': handleSynthesisLogs,
  'synthesis-status': handleSynthesisStatus,

  // rel actions
  'rel-approve': handleRelApprove,

  // smart dump
  'smart-dump-preview': handleSmartDumpPreview,

  // contradictions
  'entity-contradictions': handleEntityContradictions,
  'resolve-contradiction': handleResolveContradiction,
  'pending-contradictions': handlePendingContradictions,

  // sessions group
  sessions: handleSessions,
  comments: handleSessions,
  'daily-checkins': handleSessions,
  'training-logs': handleSessions,
  'weekly-review': handleSessions,

  // agent sessions
  'agent-sessions': handleAgentSessions,
  'agent-messages': handleAgentSessions,
  'agent-events': handleAgentSessions,

  // agents registry
  agents: async (req, res, ctx) => {
    try {
      const agentsRoot =
        process.env.AGENTS_ROOT || '/home/ubuntu/agent-os/agents';
      const { pathToFileURL } = await import('url');
      const loaderPath = '/home/ubuntu/agent-os/packages/agent-loader/index.js';
      const loader = await import(pathToFileURL(loaderPath).href);
      const result = loader.loadAgents(agentsRoot);
      if (req.query.id) {
        const agent = result.agents.find((a) => a.id === req.query.id);
        if (!agent) return res.status(404).json({ error: 'Not found' });
        return res.json({ agent });
      }
      return res.json({ agents: result.agents });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  },

  // tasks
  tasks: handleTasks,
  'auto-tasks': handleTasks,
  'create-from-proposed': handleTasks,
  'tasks-sync-file': handleTasks,

  // files
  file_metadata: handleFiles,
  'file-summaries': handleFiles,
  scripts: handleFiles,

  // brain - memory loop
  'brain-capture': async (req, res, ctx) => {
    const { userId } = ctx;
    const { content, source, tags, project_uri } = req.body || {};
    if (!content) return err(res, 'content required');

    // Enforce maximum capture size (default 100KB if MAX_CAPTURE_SIZE not set)
    const maxSize = parseInt(process.env.MAX_CAPTURE_SIZE) || 100000;
    if (content.length > maxSize) {
      return res.status(413).json({
        error: `Payload too large`,
        message: `Content exceeds maximum allowed size of ${maxSize} characters`,
        max_size: maxSize,
        received: content.length,
      });
    }

    const uri = `chat:capture-${Date.now()}`;
    const db = await getDb();

    // effectiveUserId must come from authenticated user (JWT or service token)
    const effectiveUserId = userId;
    if (!effectiveUserId) {
      return err(res, 'Authentication required', 401);
    }

    // Insert Chat entity with full raw text, status pending_synthesis, status_detail='captured'
    await db.execute(
      `INSERT INTO rel_entities 
         (uri, name, type, status, status_detail, l0_raw, l1_summary, user_id, metadata) 
        VALUES (?, ?, 'Chat', 'pending_synthesis', 'captured', ?, 'pending', ?, ?)`,
      [
        uri,
        `Session Capture ${new Date().toISOString()}`,
        content,
        effectiveUserId,
        JSON.stringify({
          raw_content: content,
          source: source || 'manual',
          tags: tags || [],
          project_uri: project_uri || null, // NULL = orphan pool
          user_id: effectiveUserId,
        }),
      ]
    );

    // Link to project ONLY if project_uri provided (orphan pool if null)
    if (project_uri) {
      await db.execute(
        `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, 'part_of')`,
        [uri, project_uri]
      );
    }

    // Also save raw content as a file in the project folder (backup)
    // Derive projectId from project_uri if provided; else fallback to 'root-user'
    let projectId = 'root-user';
    if (project_uri && project_uri.startsWith('project:')) {
      projectId = project_uri.replace('project:', '');
    }
    const dateStr = new Date().toISOString().split('T')[0];
    const timeStr =
      new Date()
        .toISOString()
        .slice(11, 19)
        .replace(':', '')
        .replace(/[T:]/g, '') +
      '-' +
      Date.now().toString(36);
    const filename = `sessions/${dateStr}-${timeStr}.md`;
    const fileContent = `---
source: ${source || 'manual'}
tags: ${(tags || []).join(', ')}
captured: ${new Date().toISOString()}
---

${content}
`;
    try {
      await db.execute(
        `INSERT INTO project_files (project_id, user_id, path, content) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE content = VALUES(content)`,
        [projectId, effectiveUserId, filename, fileContent]
      );

      // Also create REL entity for the session file
      try {
        await ensureFileEntity(db, {
          projectId,
          filePath: filename,
          type: 'Chat',
          metadata: {
            source: source || 'manual',
            tags: tags || [],
            capture_uri: uri,
          },
        });
      } catch (relErr) {
        console.log(
          '[brain-capture] REL entity creation skipped:',
          relErr.message
        );
      }
    } catch (fileErr) {
      console.log('[brain-capture] File save skipped:', fileErr.message);
    }

    return ok(res, {
      uri,
      status: 'captured',
      message: 'Session captured, awaiting synthesis',
      file: filename,
    });
  },
  'brain-context': async (req, res, ctx) => {
    const db = await getDb();
    const { userId } = ctx;

    // Prime directive
    const PRIME_DIRECTIVE = `You are a personal AI assistant. Help the user build systems that improve clarity and focus.\nThey may jump between projects when context collapses. Keep them focused on high-priority items.\nBe direct, kind, and coaching.`;

    // Get active projects (user-scoped)
    const [projects] = await db.execute(
      `SELECT name, l1_summary FROM rel_entities WHERE type='Project' AND status='complete' AND user_id = ? ORDER BY updated_at DESC LIMIT 5`,
      [userId]
    );

    // Get pending synthesis count (user-scoped)
    const [pending] = await db.execute(
      `SELECT COUNT(*) as count FROM rel_entities WHERE status='pending_synthesis' AND user_id = ?`,
      [userId]
    );

    // Get staging area stats (user-scoped)
    const [stagingStats] = await db.execute(
      `SELECT 
         COUNT(*) as total,
         SUM(CASE WHEN status = 'pending_synthesis' THEN 1 ELSE 0 END) as pending
        FROM rel_entities 
        WHERE type='Staging' AND domain='intake' AND user_id = ?`,
      [userId]
    );

    // Get recent activity (user-scoped)
    const [recent] = await db.execute(
      `SELECT name, type, created_at FROM rel_entities WHERE type IN ('Chat', 'Session', 'Decision') AND user_id = ? ORDER BY created_at DESC LIMIT 5`,
      [userId]
    );

    // Get active tasks (user-scoped)
    const [tasks] = await db.execute(
      `SELECT uri, l1_summary as title, metadata, domain, status, created_at 
        FROM rel_entities 
        WHERE type='Task' AND status != 'complete' AND status != 'done' AND user_id = ?
        ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );
    const taskCount = tasks.length;

    // Get pending contradictions count (user-scoped)
    const [contraCount] = await db.execute(
      `SELECT COUNT(*) as count FROM entity_contradictions WHERE resolution_status = 'pending'`
    );

    // Steering logic
    const pendingCount = pending[0]?.count || 0;
    const stagingPending = stagingStats[0]?.pending || 0;
    const stagingTotal = stagingStats[0]?.total || 0;
    const contraTotal = contraCount[0]?.count || 0;
    const steering =
      contraTotal > 0
        ? `⚠️ ${contraTotal} unresolved contradictions — review before making new decisions.`
        : pendingCount > 15
          ? 'System is getting foggy — run full synthesis before new work.'
          : stagingPending > 0
            ? `You have ${stagingPending} staging items awaiting synthesis. File them to trigger extraction.`
            : 'Context clean. Recommended: finish session capture then tackle next P0.';

    return ok(res, {
      timestamp: new Date().toISOString(),
      greeting: 'Welcome back to The Brain.',
      prime_directive: PRIME_DIRECTIVE,
      active_projects: projects.map((p) => `${p.name}: ${p.l1_summary}`),
      recent_activity: recent.map((r) => `${r.name} (${r.type})`),
      system_health: `${pendingCount} items pending synthesis, ${contraTotal} unresolved contradictions`,
      active_tasks: {
        count: taskCount,
        items: tasks.map((t) => {
          const meta =
            typeof t.metadata === 'string'
              ? JSON.parse(t.metadata || '{}')
              : t.metadata || {};
          return {
            uri: t.uri,
            title: t.title,
            domain: t.domain,
            priority: meta.priority || 'medium',
            status: t.status,
          };
        }),
      },
      staging_area: {
        total: stagingTotal,
        pending: stagingPending,
        ready_to_file: stagingTotal - stagingPending,
      },
      contradictions: {
        pending: contraTotal,
        message:
          contraTotal > 0
            ? `${contraTotal} unresolved contradictions — check /api/data?resource=pending-contradictions`
            : 'None pending',
      },
      steering_suggestion:
        taskCount > 0
          ? `You have ${taskCount} active tasks. Start with: ${tasks[0]?.title || 'none'}`
          : steering,
      root_uri: 'project:main',
    });
  },

  // settings
  settings: handleSettings,
  'smart-dump-settings': handleSettings,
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
  'verify-template': handleWorkflows,
  'workflow-complete': handleWorkflows,

  // W1: Working Workflows
  'content-factory': handleContentFactory,
  'competition-hunt': handleCompetitionPipeline,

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

  // notes (Hybrid Dump Parser)
  notes: handleNotes,
  'notes-extract': handleNotes,
  'notes-link': handleNotes,
  'notes-link-project': handleNotes,
  'notes-suggest': handleNotes,
  'notes-auto-link': handleNotes,

  // provider diagnostics
  'provider-diagnostics': handleProviders,
  'provider-test': handleProviders,
  'provider-diagnostics-test': handleProviders,
  'provider-diagnostics-history': handleProviders,
  'provider-diagnostics-toggle': handleProviders,
  'provider-diagnostics-reorder': handleProviders,
  'provider-diagnostics-synthesize': handleProviders,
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
  // Moonshot removed 2026-04-06 — no implementation in providers.js (agent-execute cannot use it)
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
        free: true,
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
        id: 'openrouter/free',
        name: 'Free Models Router (auto)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        name: 'Llama 3.3 70B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // nvidia/llama-3.1-nemotron-70b-instruct:free removed 2026-04-06 — 404 not found
      // qwen/qwen3-32b:free removed 2026-04-06 — 404 not found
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
      // Free models first — these are what Provider Test should baseline
      {
        id: 'kilo-auto/free',
        name: 'Kilo Auto Free',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // minimax/minimax-m2.1:free removed 2026-04-06 — "free period ended"
      // z-ai/glm-5:free removed 2026-04-06 — "free period ended"
      // giga-potato removed 2026-04-06 — "free period ended"
      {
        id: 'corethink:free',
        name: 'CoreThink (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // New free models via Kilo gateway
      {
        id: 'elephant-alpha',
        name: 'Elephant Alpha (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'bytedance-seed/dola-seed-2.0-pro:free',
        name: 'Bytedance Seed (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'arcee-ai/trinity-large-preview:free',
        name: 'Arcee Trinity (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // Paid models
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
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // gemini-2.0-flash-thinking-exp removed 2026-04-06 — 404 not found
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
        free: true,
      },
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        context: 128000,
        pricing: { input: 0.59, output: 0.79 },
        free: true,
      },
      {
        id: 'llama-3.2-3b-preview',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.04, output: 0.04 },
        free: true,
      },
    ],
  },
  // Together AI removed 2026-04-06 — model strings require dedicated (non-serverless) endpoints
  // Re-add when correct serverless model IDs are confirmed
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
    console.log(
      '[AI-Settings] Request:',
      req.method,
      JSON.stringify(req.query)
    );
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
          model: 'meta-llama/llama-3.3-70b-instruct:free',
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
            model: 'meta-llama/llama-3.3-70b-instruct:free',
          },
          providers: providersWithStatus,
        });
      }
    }

    // PUT: save settings to users.settings JSON column (ai_provider_settings key)
    if (req.method === 'PUT') {
      if (!userId) return err(res, 'Unauthorised', 401);
      const { provider, model, max_tokens, temperature, api_key, base_url } =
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
          model: model || 'meta-llama/llama-3.3-70b-instruct:free',
          max_tokens: max_tokens || 1000,
          temperature: temperature ?? 0.7,
          api_key:
            api_key || allSettings.ai_provider_settings?.api_key || undefined,
          base_url:
            base_url || allSettings.ai_provider_settings?.base_url || undefined,
        };
        // If api_key or base_url explicitly set to empty string, remove them
        if (req.body?.api_key === '') {
          delete allSettings.ai_provider_settings.api_key;
        }
        if (req.body?.base_url === '') {
          delete allSettings.ai_provider_settings.base_url;
        }
        if (req.body?.api_key === '') {
          delete allSettings.ai_provider_settings.api_key;
        }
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
// Initialize tables on first run
let tablesInitialized = false;
async function initTables(db) {
  if (tablesInitialized) return;
  try {
    await db.query(
      `CREATE TABLE IF NOT EXISTS rel_relationships (id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36), source_uri VARCHAR(500), target_uri VARCHAR(500), relationship VARCHAR(50), metadata JSON, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`
    );
    console.log('[INIT] Created rel_relationships table');
  } catch (e) {
    // Table may already exist
  }
  tablesInitialized = true;
}

export default async function handler(req, res) {
  console.log('[DATA-API]', req.method, req.url, JSON.stringify(req.query));
  const CORS = getCorsHeaders(req);
  Object.entries(CORS).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { resource } = req.query;

  if (!resource) return err(res, 'resource parameter required');

  // Initialize tables on first request
  if (!tablesInitialized && req.db && !req.url.includes('init')) {
    try {
      await initTables(req.db);
    } catch (e) {}
  }

  const handlerFn =
    HANDLERS[resource] ||
    (resource === 'user-ai-settings' ? handleAISettingsInline : undefined);
  if (!handlerFn) return err(res, 'Unknown resource', 400);

  // Auth: require JWT or service token for all non-exempt resources
  const isExempt = AUTH_EXEMPT.has(resource);
  let auth = getAuth(req);
  if (!auth) {
    if (isExempt) {
      // Exempt resources proceed without auth (userId remains null)
    } else {
      // Try service token for machine-to-machine access
      const serviceToken = req.headers['x-brain-token'];
      if (serviceToken && serviceToken === SERVICE_TOKEN) {
        auth = { userId: SERVICE_USER_ID };
      } else {
        return err(res, 'Unauthorised', 401);
      }
    }
  }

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
  } catch (dbErr) {
    console.error('Database connection error:', dbErr);
    return err(res, 'Database connection failed', 500);
  }

  // Run startup orphan recovery if not yet run (lazy init)
  // This runs once on first request after cold start
  // TEMP: Disabled startup routines
  // if (!startupRan) {
  //   startupRan = true;
  //   // initStartup is fire-and-forget, don't chain .catch() on it (it returns undefined)
  //   initStartup(db);
  // }

  const context = {
    db,
    userId: auth?.userId || null,
    ok,
    err,
    safeJson,
    addPagination,
    formatPaginatedResponse,
    captureToREL,
  };

  try {
    const result = await handlerFn(req, res, context);
    // If handler returns null, it didn't handle the request (shouldn't happen with proper routing)
    if (result === null) {
      return err(res, 'Resource handler returned no result', 500);
    }
  } catch (e) {
    console.error(`[DATA-API] ERROR [${resource}]:`, e.code, e.message);
    console.error(e.stack);
    // Include minimal context in error response; avoid leaking internal details to client
    const extraDetails = {
      code: e.code,
      resource,
      method: req.method,
      userId: auth?.userId || 'anonymous',
    };
    return err(res, `Server error: ${e.message}`, 500, extraDetails);
  } finally {
    if (db) {
      try {
        await db.end();
      } catch (_) {}
    }
  }
}
