// api/_lib/executors/UniversalAgentBridge.js — Universal Agent Bridge (Phase 1 + S1-03 + 1.5-01)
// Brain OS v2.2
//
// Routes Execution Packages to capable workers.
// Creates/updates REL nodes on every handoff.
// Pre-execute: createNode pending
// Post-execute: realizeNode with output + generated_by edge
// S1-03: Added two-way sync for gate_request and partial statuses per Contract v1.2 §3
// 1.5-01: Added resume_token for Brain authority enforcement on pause/resume

import {
  createNode,
  realizeNode,
  linkNodes,
} from '../../../src/entityGraph.js';
import { checkGate } from '../trustLadder.js';
import { ClaudeCodeAdapter } from './ClaudeCodeAdapter.js';
import { OpenClawAdapter } from './OpenClawAdapter.js';
import { MCPAdapter } from './MCPAdapter.js';

// Worker adapter registry
const ADAPTERS = {
  cli_subprocess: ClaudeCodeAdapter,
  http: OpenClawAdapter,
  websocket: OpenClawAdapter, // backward compat — routes to HTTP adapter
  queue: OpenClawAdapter,
  mcp: MCPAdapter,
};

// S1-03: Two-way sync state tracking — ensures Brain authority at pause points
const TWO_WAY_SYNC_STATE = new Map(); // execution_id -> { status, paused_at, resume_token, context }

/**
 * Validate that the worker has the required capabilities.
 */
function validateCapabilities(workerCapabilities, requiredCapabilities) {
  if (!requiredCapabilities || requiredCapabilities.length === 0) return true;

  const caps = workerCapabilities || {};
  return requiredCapabilities.every((req) => {
    if (typeof req === 'string') {
      return caps[req] === true || caps[req] !== undefined;
    }
    return true;
  });
}

/**
 * Validate the execution package has a policy_id (MAPL stub).
 * In Phase 1, we only check presence. Full signing in Phase 6.
 */
function validatePolicy(executionPackage) {
  const policyId = executionPackage?.security?.policy_id;
  if (!policyId) {
    console.warn(
      '[UAB] Warning: Execution package missing policy_id. Allowing in Phase 1 (stub).'
    );
  }
  return true; // Phase 1: always allow, just warn
}

/**
 * Select the best available worker for the execution package.
 * Checks both worker_capabilities (persistent registry) and
 * worker_connections (active sessions), preferring active connections.
 */
async function selectWorker(db, requiredCapabilities) {
  // Check active connections first (more current)
  let connections = [];
  try {
    const [rows] = await db.execute(
      "SELECT *, 'http' as type FROM worker_connections WHERE status = 'online' ORDER BY last_seen DESC"
    );
    connections = rows;
  } catch {
    // worker_connections table may not exist yet
  }

  // Also check persistent registry
  const [workers] = await db.execute(
    "SELECT * FROM worker_capabilities WHERE status = 'online' ORDER BY last_seen DESC"
  );

  // Merge: active connections first, then persistent registry
  const seen = new Set();
  const merged = [];

  for (const conn of connections) {
    if (!seen.has(conn.worker_id)) {
      seen.add(conn.worker_id);
      merged.push(conn);
    }
  }
  for (const worker of workers) {
    if (!seen.has(worker.worker_id)) {
      seen.add(worker.worker_id);
      merged.push(worker);
    }
  }

  for (const worker of merged) {
    const caps =
      typeof worker.capabilities === 'string'
        ? JSON.parse(worker.capabilities)
        : worker.capabilities;

    if (validateCapabilities(caps, requiredCapabilities)) {
      return { ...worker, capabilities: caps };
    }
  }

  return null;
}

/**
 * S1-03: Realise proposed entities in the Brain.
 * Per Contract v1.2 §2: Workers propose, Brain realises.
 *
 * @param {object} db - Database connection
 * @param {Array} proposedEntities - Entities from Result Package manifest
 * @param {object} context - Realisation context
 * @returns {Array} Realised entities with canonical IDs
 */
async function realiseProposedEntities(db, proposedEntities, context) {
  const { taskUri, executionId, stepId } = context;
  const realised = [];

  if (!proposedEntities || proposedEntities.length === 0) {
    return realised;
  }

  console.log(
    `[UAB] Realising ${proposedEntities.length} proposed entities for ${executionId}`
  );

  for (const proposal of proposedEntities) {
    try {
      // Generate canonical ID — Brain authority per Anchor §4
      const canonicalId = `rel-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      // Create the entity node in REL graph
      const entityUri = proposal.uri || `${taskUri}/entity/${proposal.temp_id}`;
      await createNode(
        db,
        entityUri,
        proposal.type || 'entity',
        'project',
        'episodic',
        {
          temp_id: proposal.temp_id,
          canonical_id: canonicalId,
          name: proposal.name,
          content_hash: proposal.content_hash,
          created_from: executionId,
          step_id: stepId,
        }
      );

      // Link to the task that generated it
      await linkNodes(db, entityUri, taskUri, 'generated_by');

      realised.push({
        temp_id: proposal.temp_id,
        canonical_id: canonicalId,
        uri: entityUri,
        type: proposal.type,
        realised_at: new Date().toISOString(),
      });

      console.log(
        `[UAB] Realised entity: ${proposal.temp_id} -> ${canonicalId}`
      );
    } catch (error) {
      console.error(
        `[UAB] Failed to realise entity ${proposal.temp_id}:`,
        error
      );
      // Continue with other entities but log the failure
    }
  }

  return realised;
}

/**
 * S1-03: Store two-way sync state for paused workflows.
 * Brain authority: Worker cannot continue until Brain explicitly resumes.
 *
 * @param {string} executionId - Execution identifier
 * @param {object} state - Sync state to store
 */
function storeTwoWaySyncState(executionId, state) {
  TWO_WAY_SYNC_STATE.set(executionId, {
    ...state,
    paused_at: new Date().toISOString(),
    status: 'awaiting_brain_decision',
  });
  console.log(
    `[UAB] Two-way sync: Paused ${executionId}, awaiting Brain decision`
  );
}

/**
 * S1-03: Get two-way sync state.
 * @param {string} executionId - Execution identifier
 * @returns {object|null} Sync state or null
 */
export function getTwoWaySyncState(executionId) {
  return TWO_WAY_SYNC_STATE.get(executionId) || null;
}

/**
 * S1-03: Check if execution is paused awaiting Brain decision.
 * This is the flag/check ensuring worker cannot continue without Brain reply.
 *
 * @param {string} executionId - Execution identifier
 * @returns {boolean} True if paused awaiting Brain
 */
export function isPausedAwaitingBrain(executionId) {
  const state = TWO_WAY_SYNC_STATE.get(executionId);
  return !!(state && state.status === 'awaiting_brain_decision');
}

/**
 * S1-03 / 1.5-01: Resume a paused execution with Brain decision.
 * Only callable by Brain (via API or UI action).
 * Generates and stores resume_token for worker continuation authorization.
 *
 * @param {string} executionId - Execution identifier
 * @param {object} decision - Brain decision
 * @param {'continue'|'abort'|'modify'} decision.action - Brain's decision
 * @param {object} decision.context - Additional context for resume
 * @returns {object} Resume result
 */
export async function resumeWithBrainDecision(db, executionId, decision) {
  const state = TWO_WAY_SYNC_STATE.get(executionId);

  if (!state) {
    return { error: `No paused execution found for ${executionId}` };
  }

  if (state.status !== 'awaiting_brain_decision') {
    return {
      error: `Execution ${executionId} is not paused awaiting decision`,
    };
  }

  const { action, context = {} } = decision;

  console.log(
    `[UAB] Two-way sync: Brain decision received for ${executionId}: ${action}`
  );

  // 1.5-01: Generate resume token — proves Brain authorized continuation
  const resumeToken = `resume-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  if (action === 'abort') {
    // Clean up and mark as aborted
    TWO_WAY_SYNC_STATE.delete(executionId);

    await db.execute(
      `UPDATE workflow_instances SET status = 'aborted', pending_gate = NULL, resume_token = NULL WHERE id = ?`,
      [executionId]
    );

    return {
      status: 'aborted',
      execution_id: executionId,
      resume_token: null,
    };
  }

  if (action === 'continue' || action === 'modify') {
    // 1.5-01: Build next execution package with resume token included
    const nextExecutionPackage = buildNextExecutionPackage(
      state.original_package,
      state.partial_result,
      context,
      resumeToken // Include resume token in next package
    );

    // Update state with resume token — worker must present this to continue
    TWO_WAY_SYNC_STATE.set(executionId, {
      ...state,
      status: 'brain_approved_continue',
      resumed_at: new Date().toISOString(),
      resume_token: resumeToken,
      brain_context: context,
      next_execution_package: nextExecutionPackage,
    });

    // 1.5-01: Store resume_token in workflow_instances for persistence
    await db.execute(
      `UPDATE workflow_instances 
       SET pending_gate = NULL, 
           resume_token = ?,
           step_results = JSON_SET(COALESCE(step_results, '{}'), '$.last_resume_token', ?)
       WHERE id = ?`,
      [resumeToken, resumeToken, executionId]
    );

    return {
      status: 'resumed',
      execution_id: executionId,
      resume_token: resumeToken,
      next_execution_package: nextExecutionPackage,
    };
  }

  return { error: `Unknown action: ${action}` };
}

/**
 * S1-03 / 1.5-01: Build the next Execution Package for two-way sync continuation.
 * Includes resume token and any Brain-provided context updates.
 *
 * @param {object} originalPackage - Original Execution Package
 * @param {object} partialResult - Partial Result Package from worker
 * @param {object} brainDecision - Brain's decision context
 * @param {string} resumeToken - Brain-issued resume token (1.5-01)
 * @returns {object} Next Execution Package
 */
function buildNextExecutionPackage(
  originalPackage,
  partialResult,
  brainDecision,
  resumeToken
) {
  return {
    ...originalPackage,
    task_id: `${originalPackage.task_id}-continued`,
    prior_result: partialResult,
    brain_decision: brainDecision,
    resumed_at: new Date().toISOString(),
    // 1.5-01: Include resume token for worker to present on continuation
    resume_token: resumeToken,
    // Include realised entity IDs for worker reference
    realised_entities: partialResult.realised_entities || [],
  };
}

/**
 * Execute a task through the Universal Agent Bridge.
 *
 * @param {object} db - Database connection
 * @param {object} executionPackage - Full execution package (PRD format)
 * @returns {object} - Execution result with callback data
 */
export async function executeViaUAB(db, executionPackage) {
  const {
    execution_id,
    brain_context,
    execution_package: execPkg,
  } = executionPackage;

  const taskUri = brain_context?.task_uri;
  const dependsOn = brain_context?.depends_on || [];
  const outputUris = brain_context?.output_uris || [];
  const trustTier = brain_context?.trust_tier || 1;
  const traceEnvelope = brain_context?.trace_envelope || {};

  // 1.5-01: Validate resume_token if worker is presenting one (continuing after pause)
  const presentedToken = execPkg?.resume_token;
  const syncState = TWO_WAY_SYNC_STATE.get(execution_id);

  if (presentedToken && syncState) {
    // Worker is trying to continue - validate their resume_token
    if (syncState.status === 'brain_approved_continue') {
      if (presentedToken !== syncState.resume_token) {
        console.error(
          `[UAB] Invalid resume_token presented for ${execution_id}`
        );
        return {
          status: 'failed',
          error:
            'Invalid resume_token. Worker cannot continue without valid Brain-issued resume token.',
          execution_id,
          requires_brain_decision: true,
        };
      }
      // Token valid - clear the pause state and allow continuation
      console.log(
        `[UAB] Valid resume_token presented for ${execution_id} — allowing continuation`
      );
      TWO_WAY_SYNC_STATE.delete(execution_id);
    } else if (syncState.status === 'awaiting_brain_decision') {
      // Worker trying to continue but Brain hasn't approved yet
      return {
        status: 'paused',
        error:
          'Execution is paused awaiting Brain decision. Worker cannot continue without Brain authorization.',
        execution_id,
        requires_brain_decision: true,
      };
    }
  }

  // S1-03: Check if this execution is paused awaiting Brain decision
  if (isPausedAwaitingBrain(execution_id)) {
    return {
      status: 'paused',
      error:
        'Execution is paused awaiting Brain decision. Worker cannot continue without resume token.',
      execution_id,
      requires_brain_decision: true,
    };
  }

  // 1. Validate policy (MAPL stub)
  validatePolicy(executionPackage);

  // 2. Create pending REL node for the task
  if (taskUri) {
    try {
      await createNode(db, taskUri, 'task', 'project', 'trace', {
        execution_id,
        trace_envelope: traceEnvelope,
      });

      // Create depends_on edges
      for (const depUri of dependsOn) {
        try {
          await linkNodes(db, taskUri, depUri, 'depends_on');
        } catch {
          /* dependency node may not exist yet */
        }
      }
    } catch (e) {
      // Node may already exist — that's OK
      if (!e.message.includes('Duplicate')) throw e;
    }
  }

  // 3. Select a capable worker
  const requiredCaps = execPkg?.capabilities_required || [];
  const worker = await selectWorker(db, requiredCaps);

  if (!worker) {
    const error = `No online worker with capabilities: ${requiredCaps.join(', ')}`;
    return { status: 'failed', error, execution_id };
  }

  // 4. Get the adapter for this worker type
  const AdapterClass = ADAPTERS[worker.type];
  if (!AdapterClass) {
    return {
      status: 'failed',
      error: `No adapter for worker type: ${worker.type}`,
      execution_id,
    };
  }

  // 5. Execute via adapter
  const adapter = new AdapterClass(worker);
  adapter.db = db; // Pass db for queue-based dispatch
  const startTime = Date.now();

  let result;
  try {
    result = await adapter.execute(execPkg);
  } catch (e) {
    result = { status: 'failed', error: e.message };
  }

  const durationMs = Date.now() - startTime;

  // S1-03: Handle two-way sync statuses (gate_request, partial)
  if (result.status === 'gate_request' || result.status === 'partial') {
    console.log(
      `[UAB] Two-way sync triggered: ${result.status} for ${execution_id}`
    );

    // Realise any proposed entities in the Brain (Brain authority per Anchor §4)
    const realisedEntities = await realiseProposedEntities(
      db,
      result.manifest?.proposed_entities,
      { taskUri, executionId: execution_id, stepId: execPkg.step_ref }
    );

    // Build next Execution Package for when Brain resumes
    const nextExecutionPackage = buildNextExecutionPackage(execPkg, result, {});

    // 1.5-01: Generate a pause token for tracking this pause
    const pauseToken = `pause-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Store two-way sync state — worker cannot continue without Brain decision
    storeTwoWaySyncState(execution_id, {
      original_package: execPkg,
      partial_result: result,
      realised_entities: realisedEntities,
      next_execution_package: nextExecutionPackage,
      worker_id: worker.worker_id,
      task_uri: taskUri,
      gate_type: result.gate_type || 'manual_review',
      gate_reason:
        result.gate_reason ||
        result.insights ||
        'Worker requested Brain decision',
      pause_token: pauseToken, // 1.5-01: Track this pause
    });

    // 1.5-01: Update workflow_instance with pending gate info AND save state
    await db.execute(
      `UPDATE workflow_instances 
       SET pending_gate = ?, 
           status = 'paused',
           step_results = JSON_SET(COALESCE(step_results, '{}'), '$.pause_state', ?)
       WHERE id = ?`,
      [
        JSON.stringify({
          step_id: execPkg.step_ref,
          gate_type: result.gate_type || 'manual_review',
          reason: result.gate_reason || result.insights,
          paused_at: new Date().toISOString(),
          pause_token: pauseToken,
          // 1.5-01: Store minimal state for recovery
          workflow_state: {
            current_step: execPkg.step_ref,
            realised_entities_count: realisedEntities.length,
            worker_id: worker.worker_id,
          },
        }),
        execution_id,
      ]
    );

    // Log the pause
    await db.execute(
      `INSERT INTO execution_log (run_id, parent_run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, quality_score, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        traceEnvelope.run_id || execution_id,
        traceEnvelope.parent_run_id || null,
        brain_context?.workflow_id || null,
        worker.worker_id,
        result.provider || null,
        result.cost_gbp || 0,
        result.usage?.tokens || 0,
        durationMs,
        null,
        'paused_' + result.status,
      ]
    );

    // Return result indicating pause — UI should surface this via TrustApprovalPanel
    return {
      task_id: taskUri,
      run_id: traceEnvelope.run_id || execution_id,
      status: result.status, // 'gate_request' or 'partial'
      output: result.output || null,
      cost_usd: result.cost_gbp || 0,
      tokens_used: result.usage?.tokens || 0,
      duration_ms: durationMs,
      realised_entities: realisedEntities,
      requires_brain_decision: true,
      gate_info: {
        type: result.gate_type || 'manual_review',
        reason: result.gate_reason || result.insights,
        step_id: execPkg.step_ref,
      },
      worker_id: worker.worker_id,
      // S1-03: Worker cannot use this to continue — only Brain can resume via resumeWithBrainDecision()
    };
  }

  // 6. Log execution (for success/failed statuses)
  await db.execute(
    `INSERT INTO execution_log (run_id, parent_run_id, workflow_id, worker_id, provider, cost_usd, tokens_used, duration_ms, quality_score, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      traceEnvelope.run_id || execution_id,
      traceEnvelope.parent_run_id || null,
      brain_context?.workflow_id || null,
      worker.worker_id,
      result.provider || null,
      result.cost_usd || null,
      result.tokens_used || null,
      durationMs,
      result.quality_score || null,
      result.status || 'unknown',
    ]
  );

  // 7. Realise the REL node if successful
  if (result.status === 'success' && taskUri) {
    const checksum = result.output?.checksum || null;
    await realizeNode(db, taskUri, result.output, checksum);

    // Create output entities and generated_by edges
    for (const outUri of outputUris) {
      try {
        await createNode(db, outUri, 'asset', 'project', 'episodic', {
          generated_from: taskUri,
        });
        await linkNodes(db, outUri, taskUri, 'generated_by');
      } catch {
        /* may already exist */
      }
    }
  }

  // 8. Return callback-format result
  return {
    task_id: taskUri,
    run_id: traceEnvelope.run_id || execution_id,
    status: result.status || 'failed',
    output: result.output || null,
    cost_usd: result.cost_usd || 0,
    tokens_used: result.tokens_used || 0,
    duration_ms: durationMs,
    quality_score: result.quality_score || null,
    worker_id: worker.worker_id,
  };
}

/**
 * S1-03: Check if there are any paused executions awaiting Brain decision.
 * Used by TrustApprovalPanel to surface gates to user.
 *
 * @returns {Array} List of paused executions
 */
export function getPausedExecutions() {
  const paused = [];
  for (const [executionId, state] of TWO_WAY_SYNC_STATE.entries()) {
    if (state.status === 'awaiting_brain_decision') {
      paused.push({
        execution_id: executionId,
        paused_at: state.paused_at,
        gate_type: state.gate_type,
        gate_reason: state.gate_reason,
        worker_id: state.worker_id,
        task_uri: state.task_uri,
      });
    }
  }
  return paused;
}

/**
 * 1.5-01: Validate a resume token presented by a worker.
 * This enforces Brain authority — only Brain-issued tokens allow continuation.
 *
 * @param {string} executionId - Execution identifier
 * @param {string} token - Resume token presented by worker
 * @returns {object} Validation result
 */
export function validateResumeToken(executionId, token) {
  const state = TWO_WAY_SYNC_STATE.get(executionId);

  if (!state) {
    return {
      valid: false,
      error: 'No paused execution found for this ID',
      can_continue: false,
    };
  }

  if (state.status !== 'brain_approved_continue') {
    return {
      valid: false,
      error: 'Execution not approved for continuation by Brain',
      can_continue: false,
      status: state.status,
    };
  }

  if (state.resume_token !== token) {
    return {
      valid: false,
      error: 'Invalid resume token',
      can_continue: false,
    };
  }

  return {
    valid: true,
    can_continue: true,
    execution_id: executionId,
    resumed_at: state.resumed_at,
    brain_context: state.brain_context,
  };
}

export default {
  executeViaUAB,
  resumeWithBrainDecision,
  getTwoWaySyncState,
  isPausedAwaitingBrain,
  getPausedExecutions,
  validateResumeToken, // 1.5-01
};
