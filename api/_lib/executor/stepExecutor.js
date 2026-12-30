// api/_lib/executor/stepExecutor.js — Server-side autonomous step executor (A1)
//
// Turns the browser-driven workflow loop (src/workflows.js) into an always-on
// server loop. Brain authority is preserved: the executor only reads state from
// the DB, dispatches worker jobs (bound via job_queue.workflow_id), consumes
// results, evaluates gates, and advances current_step_index.
//
// Modes are honoured via the user's assistance_mode (src/modeHelper.js):
//   workflow_advance: coach=auto, assistant=auto, silent=manual

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { resolveAgentForStep } from '../agentRegistry.js';
import { notifyGate } from '../notify.js';

const API_SELF_URL = process.env.BRAIN_API_SELF_URL || 'http://127.0.0.1:3100';
const JWT_SECRET = process.env.JWT_SECRET;
const AGENT_STEP_TIMEOUT_MS = parseInt(
  process.env.AGENT_STEP_TIMEOUT_MS || '90000',
  10
);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workflow_templates (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(36) DEFAULT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    icon VARCHAR(8) DEFAULT '🔄',
    category VARCHAR(64) DEFAULT 'custom',
    steps JSON NOT NULL,
    inputs JSON DEFAULT NULL,
    triggers JSON DEFAULT NULL,
    version INT DEFAULT 1,
    is_system BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_workflow_templates_category (category),
    INDEX idx_workflow_templates_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS workflow_versions (
    id VARCHAR(64) PRIMARY KEY,
    workflow_template_id VARCHAR(64) NOT NULL,
    version INT NOT NULL,
    name VARCHAR(255),
    description TEXT,
    icon VARCHAR(8),
    steps JSON,
    inputs JSON,
    edges JSON,
    change_summary TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_workflow_versions_template (workflow_template_id),
    INDEX idx_workflow_versions_version (version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS workflow_instances (
    id VARCHAR(36) PRIMARY KEY,
    workflow_template_id VARCHAR(64) NOT NULL,
    project_id VARCHAR(64) DEFAULT NULL,
    user_id VARCHAR(36) NOT NULL,
    status ENUM('pending','running','paused','completed','failed','aborted','waiting_for_worker','awaiting_approval','revision_needed') DEFAULT 'pending',
    current_step_index INT DEFAULT 0,
    step_results JSON,
    execution_log TEXT,
    inputs JSON DEFAULT NULL,
    started_by ENUM('user','ai','trigger') DEFAULT 'user',
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME DEFAULT NULL,
    estimated_completion DATETIME DEFAULT NULL,
    trust_tier INT DEFAULT 1,
    pending_gate TEXT DEFAULT NULL,
    resume_token VARCHAR(64) DEFAULT NULL,
    worker_routing_log JSON DEFAULT NULL,
    last_activity_at DATETIME DEFAULT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_workflow_instances_status (status),
    INDEX idx_workflow_instances_project (project_id),
    INDEX idx_workflow_instances_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
];

const JOB_QUEUE_COLUMNS = [
  ['workflow_id', 'VARCHAR(64) NULL'],
  ['workflow_step_index', 'INT NULL'],
  ['task_id', 'VARCHAR(64) NULL'],
  ['project_id', 'VARCHAR(36) NULL'],
  ['consumed_at', 'TIMESTAMP NULL DEFAULT NULL'],
];

const TEMPLATE_COLUMNS = [['icon', "VARCHAR(8) DEFAULT '🔄'"]];

const AUTO_ADVANCE = { coach: true, assistant: true, silent: false };

function safeParse(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export async function ensureExecutorSchema(db) {
  const created = [];
  const [existingRows] = await db.execute(
    'SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()'
  );
  const existing = new Set(existingRows.map((r) => r.t.toLowerCase()));
  for (const sql of SCHEMA) {
    const name = sql.match(/workflow_\w+/)[0];
    const wasPresent = existing.has(name.toLowerCase());
    try {
      await db.execute(sql);
      if (!wasPresent) created.push(name);
    } catch (e) {
      console.error('[Executor] schema error:', e.message);
    }
  }
  for (const [name, def] of JOB_QUEUE_COLUMNS) {
    try {
      await db.execute(`ALTER TABLE job_queue ADD COLUMN ${name} ${def}`);
    } catch (e) {
      if (!/duplicate column/i.test(e.message)) {
        console.error(`[Executor] alter job_queue.${name}:`, e.message);
      }
    }
  }
  for (const [name, def] of TEMPLATE_COLUMNS) {
    try {
      await db.execute(
        `ALTER TABLE workflow_templates ADD COLUMN ${name} ${def}`
      );
    } catch (e) {
      if (!/duplicate column/i.test(e.message)) {
        console.error(
          `[Executor] alter workflow_templates.${name}:`,
          e.message
        );
      }
    }
  }
  try {
    await db.execute(
      'CREATE INDEX idx_job_queue_workflow ON job_queue (workflow_id, workflow_step_index)'
    );
  } catch {
    /* index already exists */
  }
  return created;
}

export async function getUserMode(db, userId) {
  try {
    const [rows] = await db.execute('SELECT settings FROM users WHERE id = ?', [
      userId,
    ]);
    if (!rows.length) return 'coach';
    const settings = safeParse(rows[0].settings, {});
    const mode = settings.assistance_mode;
    return mode === 'assistant' || mode === 'silent' ? mode : 'coach';
  } catch {
    return 'coach';
  }
}

function mintUserJwt(userId) {
  if (!JWT_SECRET) return null;
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30m' });
}

function isAgentStep(step) {
  return (
    step?.execution_location === 'brain' &&
    (Boolean(step.agent) || Boolean(step.capability))
  );
}

function extractExpectedOutputs(sop) {
  if (!sop) return [];
  return [...sop.matchAll(/Output:\s*([^\s,;]+)/g)].map((m) => m[1]);
}

function collectPreviousOutputs(stepResults) {
  const uris = [];
  for (const r of Object.values(stepResults || {})) {
    if (Array.isArray(r?.output_uris)) uris.push(...r.output_uris);
  }
  return uris;
}

async function reloadInstance(db, id) {
  const [rows] = await db.execute(
    `SELECT wi.*, wt.steps AS template_steps, wt.inputs AS template_inputs
       FROM workflow_instances wi
       JOIN workflow_templates wt ON wi.workflow_template_id = wt.id
      WHERE wi.id = ?`,
    [id]
  );
  return rows[0] || null;
}

function isGate(step) {
  if (!step) return false;
  if (step.trust_gate === true || step.type === 'gate' || step.gate_type) {
    return true;
  }
  if (step.approval_required === true) return true;
  if (Array.isArray(step.gates)) {
    return step.gates.some(
      (g) =>
        g &&
        g.type === 'trust' &&
        (g.tier === 'T1' || g.risk_category === 'HIGH')
    );
  }
  return false;
}

function isWorkerStep(step) {
  return (
    step?.worker_required === true || step?.execution_location === 'worker'
  );
}

function resolvePayload(step, inputs) {
  const base = safeParse(step.payload, {});
  const topic = (inputs?.topic || 'untitled')
    .replace(/\s+/g, '-')
    .toLowerCase();
  const date = new Date().toISOString().split('T')[0];
  const walk = (val) => {
    if (typeof val === 'string') {
      return val
        .replace(/\{business_type\}/g, inputs?.business_type || '')
        .replace(/\{location\}/g, inputs?.location || '')
        .replace(/\{topic\}/g, topic)
        .replace(/\{date\}/g, date);
    }
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = walk(v);
      return out;
    }
    return val;
  };
  return walk(base);
}

async function logLine(db, instanceId, message) {
  try {
    await db.execute(
      'UPDATE workflow_instances SET execution_log = CONCAT(COALESCE(execution_log, ""), ?) WHERE id = ?',
      [`[executor ${new Date().toISOString()}] ${message}\n`, instanceId]
    );
  } catch {
    /* best effort */
  }
}

export async function loadRunnableInstances(db, limit = 25) {
  const lim = Math.max(1, Math.min(1000, parseInt(limit, 10) || 25));
  const [rows] = await db.execute(
    `SELECT wi.*, wt.steps AS template_steps, wt.inputs AS template_inputs
       FROM workflow_instances wi
       JOIN workflow_templates wt ON wi.workflow_template_id = wt.id
      WHERE wi.status IN ('running','waiting_for_worker')
      ORDER BY wi.updated_at ASC
      LIMIT ${lim}`
  );
  return rows;
}

async function finishInstance(db, inst, reason) {
  await db.execute(
    "UPDATE workflow_instances SET status = 'completed', completed_at = NOW(), updated_at = NOW() WHERE id = ?",
    [inst.id]
  );
  await logLine(db, inst.id, `Workflow completed (${reason})`);
}

// Pick the next step: first undone step whose depends_on are all complete.
// Falls back to the first undone step (avoids deadlock on unmet/typo'd deps).
// Exported so the trust resume path advances with the same DAG rules.
export function computeNextIndex(steps, stepResults) {
  const done = new Set(Object.keys(stepResults));
  for (let i = 0; i < steps.length; i++) {
    if (done.has(steps[i].id)) continue;
    const deps = Array.isArray(steps[i].depends_on) ? steps[i].depends_on : [];
    if (deps.every((d) => done.has(d))) return i;
  }
  for (let i = 0; i < steps.length; i++) {
    if (!done.has(steps[i].id)) return i;
  }
  return steps.length;
}

async function advanceStep(db, inst, steps, stepIndex, outcome, auto) {
  const step = steps[stepIndex];
  const stepResults = safeParse(inst.step_results, {});
  stepResults[step.id] = {
    step_id: step.id,
    status: outcome.status,
    outputs: outcome.outputs ?? null,
    output_uris: outcome.output_uris || [],
    error: outcome.error || null,
    completed_at: new Date().toISOString(),
  };
  const nextIndex = computeNextIndex(steps, stepResults);
  const done = nextIndex >= steps.length;
  await db.execute(
    `UPDATE workflow_instances
        SET current_step_index = ?, step_results = ?, status = ?,
            completed_at = CASE WHEN ? THEN NOW() ELSE completed_at END,
            last_activity_at = NOW(), updated_at = NOW()
      WHERE id = ?`,
    [
      nextIndex,
      JSON.stringify(stepResults),
      done ? 'completed' : auto ? 'running' : 'waiting_for_worker',
      done ? 1 : 0,
      inst.id,
    ]
  );
  await logLine(
    db,
    inst.id,
    `Step ${step.id}: ${outcome.status} -> index ${nextIndex}${done ? ' (final)' : ''}`
  );
  return { nextIndex, done };
}

async function consumeBoundJob(db, inst, steps, stepIndex, auto) {
  const [rows] = await db.execute(
    `SELECT * FROM job_queue
      WHERE workflow_id = ? AND workflow_step_index = ?
        AND status IN ('completed','failed') AND consumed_at IS NULL
      ORDER BY completed_at DESC LIMIT 1`,
    [inst.id, stepIndex]
  );
  if (!rows.length) return null;

  const job = rows[0];
  const result = safeParse(job.result, {});
  let outputUris = Array.isArray(result?.output_uris)
    ? result.output_uris
    : result?.output_uris
      ? [result.output_uris]
      : [];
  // The worker result API registers REL URIs but does not echo them back into
  // job_queue.result; derive them from result.files so downstream steps see them.
  if (
    outputUris.length === 0 &&
    Array.isArray(result?.files) &&
    inst.project_id
  ) {
    outputUris = result.files
      .filter((f) => f && f.path)
      .map((f) => `brain://project/${inst.project_id}/file/${f.path}`);
  }

  await advanceStep(
    db,
    inst,
    steps,
    stepIndex,
    {
      status: job.status === 'completed' ? 'complete' : 'failed',
      outputs: result,
      output_uris: outputUris,
      error: job.error_message || null,
    },
    auto
  );

  await db.execute('UPDATE job_queue SET consumed_at = NOW() WHERE id = ?', [
    job.id,
  ]);

  return {
    action: 'advanced_from_worker',
    jobId: job.job_id,
    status: job.status,
  };
}

// Execute a brain/agent step by reusing the existing agent runtime over HTTP.
async function executeAgentStep(db, inst, step) {
  const token = mintUserJwt(inst.user_id);
  if (!token)
    throw new Error('JWT_SECRET not configured; cannot run agent step');
  const stepResults = safeParse(inst.step_results, {});
  // A3: resolve step.agent / step.capability via the registry so agent-execute
  // receives the canonical frontmatter id (falls back to the raw refs).
  const agent = resolveAgentForStep(step);
  const body = {
    agent_id: (agent && agent.id) || step.agent || step.capability || undefined,
    project_id: inst.project_id || undefined,
    message: step.sop || step.label || 'Complete the assigned step.',
    context: {
      workflow: {
        step_id: step.id,
        step_label: step.label,
        sop: step.sop || '',
        expected_outputs: extractExpectedOutputs(step.sop),
        previous_outputs: collectPreviousOutputs(stepResults),
      },
    },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AGENT_STEP_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_SELF_URL}/api/agent-execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`agent-execute ${res.status}: ${txt.slice(0, 200)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function findActiveJob(db, instanceId, stepIndex) {
  const [rows] = await db.execute(
    `SELECT job_id FROM job_queue
      WHERE workflow_id = ? AND workflow_step_index = ?
        AND status IN ('pending','assigned','running')
      ORDER BY created_at DESC LIMIT 1`,
    [instanceId, stepIndex]
  );
  return rows[0] || null;
}

async function dispatchWorkerStep(db, inst, step, stepIndex) {
  const jobId = crypto.randomUUID();
  const inputs = safeParse(inst.inputs, {});
  const payload = {
    ...resolvePayload(step, inputs),
    workflow_instance_id: inst.id,
    project_id: inst.project_id,
    step_id: step.id,
    step_label: step.label,
    sop: step.sop || '',
    sequence: step.sequence || null,
  };
  const jobType = step.capability || 'shell.execute';

  await db.execute(
    `INSERT INTO job_queue
       (job_id, user_id, job_type, status, priority, payload,
        workflow_id, workflow_step_index, project_id, created_at)
     VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, NOW())`,
    [
      jobId,
      inst.user_id,
      jobType,
      5,
      JSON.stringify(payload),
      inst.id,
      stepIndex,
      inst.project_id,
    ]
  );

  await db.execute(
    "UPDATE workflow_instances SET status = 'waiting_for_worker', last_activity_at = NOW(), updated_at = NOW() WHERE id = ?",
    [inst.id]
  );
  await logLine(
    db,
    inst.id,
    `Dispatched worker job ${jobId} (${jobType}) for step ${step.id}`
  );
  return { job_id: jobId };
}

async function findStepTask(db, instanceId, stepId) {
  const [rows] = await db.execute(
    `SELECT * FROM tasks
      WHERE workflow_instance_id = ? AND workflow_step_id = ?
        AND status <> 'cancelled'
      ORDER BY created_at DESC LIMIT 1`,
    [instanceId, stepId]
  );
  return rows[0] || null;
}

async function createStepTask(db, inst, step, { approval = false } = {}) {
  const id = crypto.randomUUID();
  await db.execute(
    `INSERT INTO tasks
       (id, user_id, project_id, title, description, assignee_type, assignee_id,
        priority, status, workflow_instance_id, workflow_step_id, assigned_by, created_at)
     VALUES (?, ?, ?, ?, ?, 'human', 'user', ?, 'pending', ?, ?, 'workflow', NOW())`,
    [
      id,
      inst.user_id,
      inst.project_id,
      approval ? `Approve: ${step.label}` : step.label,
      step.sop ||
        (approval
          ? `Review and approve: ${step.label}`
          : `Complete: ${step.label}`),
      approval ? 'high' : 'medium',
      inst.id,
      step.id,
    ]
  );
  return { id };
}

async function pauseAtGate(db, inst, step, stepIndex) {
  const pending = {
    step_id: step.id,
    step_label: step.label,
    paused_at: new Date().toISOString(),
  };
  await db.execute(
    `UPDATE workflow_instances
        SET status = 'awaiting_approval', pending_gate = ?, current_step_index = ?,
            last_activity_at = NOW(), updated_at = NOW()
      WHERE id = ?`,
    [JSON.stringify(pending), stepIndex, inst.id]
  );
  const existing = await findStepTask(db, inst.id, step.id);
  if (!existing) await createStepTask(db, inst, step, { approval: true });
  await logLine(db, inst.id, `Paused at gate: ${step.id}`);

  // A5: in-app notification + optional Telegram/mobile push. Never throws.
  const notified = await notifyGate(db, inst, step);
  if (notified?.notificationId || notified?.telegram) {
    await logLine(
      db,
      inst.id,
      `Gate notified: notification=${notified.notificationId ? 'yes' : 'no'} telegram=${
        notified.telegram ? 'yes' : 'no'
      }`
    );
  }
}

// Process a single step of one instance. Returns an action describing what it
// did; actions in CONTINUE_ACTIONS advance the instance and warrant another pass.
async function stepOnce(db, inst) {
  const steps = safeParse(inst.template_steps, []);
  const stepIndex = inst.current_step_index || 0;

  if (stepIndex >= steps.length) {
    await finishInstance(db, inst, 'no remaining steps');
    return { action: 'completed' };
  }

  const step = steps[stepIndex];

  const consumed = await consumeBoundJob(db, inst, steps, stepIndex, true);
  if (consumed) return consumed;

  const mode = await getUserMode(db, inst.user_id);
  const auto = AUTO_ADVANCE[mode] !== false;
  if (!auto) return { action: 'skipped_manual_mode', mode };

  if (isGate(step)) {
    await pauseAtGate(db, inst, step, stepIndex);
    return { action: 'gated', step: step.id };
  }

  if (isWorkerStep(step)) {
    const existing = await findActiveJob(db, inst.id, stepIndex);
    if (existing) return { action: 'waiting_worker' };
    const job = await dispatchWorkerStep(db, inst, step, stepIndex);
    return { action: 'dispatched', jobId: job.job_id };
  }

  const existingTask = await findStepTask(db, inst.id, step.id);
  if (existingTask && existingTask.status === 'complete') {
    await advanceStep(
      db,
      inst,
      steps,
      stepIndex,
      {
        status: 'complete',
        output_uris: safeParse(existingTask.output_uris, []),
      },
      true
    );
    return { action: 'advanced_from_task', taskId: existingTask.id };
  }

  if (isAgentStep(step)) {
    if (existingTask)
      return { action: 'waiting_task', taskId: existingTask.id };
    try {
      const result = await executeAgentStep(db, inst, step);
      const uris = Array.isArray(result?.output_uris) ? result.output_uris : [];
      await advanceStep(
        db,
        inst,
        steps,
        stepIndex,
        {
          status: 'complete',
          output_uris: uris,
          outputs: {
            files_created: result?.files_created || 0,
            provider: result?.provider,
          },
        },
        true
      );
      return {
        action: 'agent_advanced',
        step: step.id,
        files: result?.files_created || 0,
      };
    } catch (e) {
      await logLine(db, inst.id, `Agent step ${step.id} failed: ${e.message}`);
      const task = await createStepTask(db, inst, step);
      return {
        action: 'agent_failed_task_created',
        step: step.id,
        error: e.message,
        taskId: task.id,
      };
    }
  }

  if (existingTask) {
    return { action: 'waiting_task', taskId: existingTask.id };
  }

  const task = await createStepTask(db, inst, step);
  await db.execute(
    'UPDATE workflow_instances SET last_activity_at = NOW() WHERE id = ?',
    [inst.id]
  );
  await logLine(db, inst.id, `Created task for step ${step.id}`);
  return { action: 'task_created', taskId: task.id };
}

const CONTINUE_ACTIONS = new Set([
  'advanced_from_worker',
  'advanced_from_task',
  'agent_advanced',
]);

export async function processInstance(db, inst) {
  const actions = [];
  let current = inst;
  for (let guard = 0; guard < 50; guard++) {
    let r;
    try {
      r = await stepOnce(db, current);
    } catch (e) {
      console.error(`[Executor] instance ${inst.id} step error:`, e.message);
      return { instance: inst.id, action: 'error', error: e.message, actions };
    }
    actions.push(r.action);
    if (!CONTINUE_ACTIONS.has(r.action)) {
      return { instance: inst.id, ...r, actions };
    }
    current = await reloadInstance(db, inst.id);
    if (!current || current.status !== 'running') {
      return { instance: inst.id, ...r, actions };
    }
  }
  return { instance: inst.id, action: 'loop_guard', actions };
}

export async function runExecutorOnce(db, opts = {}) {
  const instances = await loadRunnableInstances(db, opts.limit || 25);
  const results = [];
  for (const inst of instances) {
    try {
      results.push(await processInstance(db, inst));
    } catch (e) {
      console.error(`[Executor] instance ${inst.id} error:`, e.message);
      results.push({ instance: inst.id, action: 'error', error: e.message });
    }
  }
  return results;
}
