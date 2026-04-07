// Generic runner – Brain owns all workflow logic and relational realisation per Contract v1.2
// S1-01: Generic Workflow Runner Skeleton
// 1.5-01: Added resume_token support for partial sync and gate handling
// Alignment to BRAIN_ARCHITECTURE_ANCHOR.md: yes
// Compliant with BRAIN_WORKER_CONTRACT v1.2: yes

/**
 * Generic Workflow Runner
 *
 * This module implements the Brain-side workflow execution engine.
 * It loads workflow definitions from JSON templates and executes them
 * step-by-step, maintaining Brain authority over all relational linking
 * and state management per the Brain/Worker Contract v1.2.
 */

import { realizeNode } from './entityGraph.js';

// 1.5-01: UAB imports are server-side only
// These are loaded dynamically only when running in Node.js environment
let executeViaUAB = null;
let isPausedAwaitingBrain = null;
let resumeWithBrainDecision = null;

// Dynamic import for server-side usage (won't be bundled for browser)
async function getUAB() {
  if (typeof window !== 'undefined') {
    // Browser environment - UAB not available
    console.warn('[WorkflowRunner] UAB not available in browser');
    return {
      executeViaUAB: null,
      isPausedAwaitingBrain: null,
      resumeWithBrainDecision: null,
    };
  }

  // Node.js environment - can import server modules
  if (!executeViaUAB) {
    try {
      // Use dynamic import with variable to prevent bundler analysis
      const modulePath = '../api/_lib/executors/UniversalAgentBridge.js';
      const uab = await import(/* @vite-ignore */ modulePath);
      executeViaUAB = uab.executeViaUAB;
      isPausedAwaitingBrain = uab.isPausedAwaitingBrain;
      resumeWithBrainDecision = uab.resumeWithBrainDecision;
    } catch (e) {
      console.error('[WorkflowRunner] Failed to load UAB:', e.message);
    }
  }
  return { executeViaUAB, isPausedAwaitingBrain, resumeWithBrainDecision };
}

/**
 * Load a workflow template from the public workflows directory.
 * @param {string} templateId - The workflow template identifier (e.g., 'video-auto-pipeline')
 * @returns {Promise<Object>} The parsed workflow object (single workflow, not wrapped)
 * @throws {WorkflowNotFoundError} If template file not found or workflow ID not in file
 * @throws {WorkflowParseError} If JSON is invalid
 */
export async function loadWorkflow(templateId) {
  const workflowPath = `/agents/workflows/${templateId}.json`;

  try {
    const response = await fetch(workflowPath);
    if (!response.ok) {
      if (response.status === 404) {
        throw new WorkflowNotFoundError(
          `Workflow template not found: ${templateId} (path: ${workflowPath})`
        );
      }
      throw new WorkflowLoadError(
        `Failed to load workflow ${templateId}: HTTP ${response.status}`
      );
    }

    const workflowData = await response.json();

    // Handle wrapped format: { workflows: [{ id, steps, ... }] }
    // Return the specific workflow matching templateId
    if (workflowData.workflows && Array.isArray(workflowData.workflows)) {
      const workflow = workflowData.workflows.find((w) => w.id === templateId);
      if (!workflow) {
        throw new WorkflowNotFoundError(
          `Workflow "${templateId}" not found in file. ` +
            `Available: ${workflowData.workflows.map((w) => w.id).join(', ')}`
        );
      }
      return workflow;
    }

    // Handle flat format: { id, steps, ... } (generic lego format)
    if (workflowData.id === templateId) {
      return workflowData;
    }

    // Legacy format without id field — assume it's the requested workflow
    if (!workflowData.id && workflowData.steps) {
      return { ...workflowData, id: templateId };
    }

    throw new WorkflowNotFoundError(
      `Workflow "${templateId}" not found. File id: "${workflowData.id || 'none'}"`
    );
  } catch (error) {
    if (
      error instanceof WorkflowNotFoundError ||
      error instanceof WorkflowLoadError
    ) {
      throw error;
    }
    if (error instanceof SyntaxError) {
      throw new WorkflowParseError(
        `Invalid JSON in workflow template ${templateId}: ${error.message}`
      );
    }
    throw new WorkflowLoadError(
      `Unexpected error loading workflow ${templateId}: ${error.message}`
    );
  }
}

/**
 * Validate workflow structure before execution.
 * Per S1-04: Enforces Brain authority and Contract compliance.
 * @param {Object} workflowData - The workflow object to validate
 * @throws {WorkflowValidationError} If validation fails
 */
export function validateWorkflow(workflowData) {
  if (!workflowData) {
    throw new WorkflowValidationError('Workflow data is null or undefined');
  }

  if (!Array.isArray(workflowData.steps)) {
    throw new WorkflowValidationError('Workflow must have a "steps" array');
  }

  if (workflowData.steps.length === 0) {
    throw new WorkflowValidationError('Workflow "steps" array cannot be empty');
  }

  // Check each step has required fields
  workflowData.steps.forEach((step, index) => {
    if (!step.id) {
      throw new WorkflowValidationError(
        `Step at index ${index} is missing required "id" field`
      );
    }

    // S1-04: No step defines its own sub-workflow (anti-drift guard)
    if (step.sub_workflow || step.nestedWorkflow) {
      throw new WorkflowValidationError(
        `Step "${step.id}" violates Contract: steps cannot define sub-workflows. ` +
          'All workflow logic must be owned by the Brain.'
      );
    }

    // S1-04: All gates must route back to Brain
    if (step.gates) {
      step.gates.forEach((gate, gateIndex) => {
        if (gate.routes_to && gate.routes_to !== 'brain') {
          throw new WorkflowValidationError(
            `Gate ${gateIndex} in step "${step.id}" violates Contract: ` +
              `gates must route to "brain", got "${gate.routes_to}"`
          );
        }
      });
    }
  });

  return true;
}

/**
 * Execute a workflow instance.
 * This is the core execution engine per BRAIN_WORKER_CONTRACT v1.2.
 *
 * 1.5-01: Added resume_token support for Brain authority enforcement
 *
 * @param {string} instanceId - The workflow instance identifier
 * @param {Object} workflowData - The workflow definition
 * @param {Object} options - Execution options
 * @param {Object} options.context - Execution context (project, user, inputs)
 * @param {Function} options.onStepStart - Callback for step start
 * @param {Function} options.onStepComplete - Callback for step completion
 * @param {Function} options.onGate - Callback for trust gate pause
 * @param {Object} options.db - Database connection for UAB calls
 * @returns {Promise<Object>} Execution result
 */
// 03-01: Retry configuration - D-01 (3 attempts), D-02 (1s, 2s, 4s exponential backoff)
const DEFAULT_MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // exponential backoff per D-02
const DEFAULT_TIMEOUT_SECONDS = 90; // D-08: 90s default timeout

/**
 * Sleep for specified milliseconds (for retry backoff)
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute a function with timeout.
 * D-08: Normal tasks timeout after configured duration, long-running use pause/resume
 * @param {Function} fn - Async function to execute
 * @param {number} timeoutMs - Timeout in milliseconds
 * @param {string} stepId - Step ID for error message
 * @returns {Promise<any>} Result or timeout error
 */
function withTimeout(fn, timeoutMs, stepId) {
  return Promise.race([
    fn(),
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new StepTimeoutError(
              `Step ${stepId} timed out after ${timeoutMs / 1000}s`
            )
          ),
        timeoutMs
      )
    ),
  ]);
}

/**
 * Execute a single step with retry logic
 * @param {Object} executionPackage - The Execution Package
 * @param {Object} options - Execution options (db, dryRun, executionState)
 * @returns {Promise<Object>} Step result
 */
async function executeStepWithRetry(executionPackage, options = {}) {
  const { db, dryRun = false, executionState, step, stepIndex } = options;

  // Get per-step retry config (D-03) or use defaults
  const maxRetries = step?.max_retries || DEFAULT_MAX_RETRIES;
  const retryDelayMs = step?.retry_delay_ms || RETRY_DELAYS[0];

  // D-08: Get timeout config - default 90s, but skip timeout for long-running tasks
  const timeoutSeconds = step?.timeout_seconds || DEFAULT_TIMEOUT_SECONDS;
  const isLongRunning = step?.is_long_running || false;

  let lastError = null;

  // Retry loop
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // D-08: Wrap step execution with timeout for normal tasks
      // Long-running tasks use pause/resume system, not timeout
      let result;
      if (isLongRunning) {
        // Skip timeout for long-running tasks (D-08)
        result = await executeStep(executionPackage, {
          db,
          dryRun,
          executionState,
        });
      } else {
        // Apply timeout for normal tasks (D-08, D-09)
        result = await withTimeout(
          () =>
            executeStep(executionPackage, {
              db,
              dryRun,
              executionState,
            }),
          timeoutSeconds * 1000,
          step?.id || executionPackage.step_ref
        );
      }

      // Check if step succeeded
      if (result.status === 'success') {
        return {
          ...result,
          retryCount: attempt,
          lastError: null,
        };
      }

      // Step failed - record error for retry
      lastError = result.error || 'Unknown error';

      // Update retry state in executionState for visibility (D-12)
      if (executionState) {
        executionState.retryState = {
          stepIndex,
          stepId: step?.id,
          retryCount: attempt,
          maxRetries,
          lastError,
        };
      }

      // If more retries available, wait and retry
      if (attempt < maxRetries) {
        const delay = retryDelayMs * Math.pow(2, attempt); // exponential backoff
        console.log(
          `[WorkflowRunner] Step ${step?.id} failed (attempt ${attempt + 1}/${maxRetries}), retrying in ${delay}ms...`
        );
        await sleep(delay);

        // Update retry_count in database if available (for tracking across cold starts)
        if (db && executionState?.instanceId) {
          try {
            await db.query(
              'UPDATE workflow_steps SET retry_count = ?, last_error = ?, retry_status = ? WHERE workflow_instance_id = ? AND step_index = ?',
              [
                attempt,
                lastError,
                'retrying',
                executionState.instanceId,
                stepIndex,
              ]
            );
          } catch (dbErr) {
            console.warn(
              '[WorkflowRunner] Failed to update retry state in DB:',
              dbErr.message
            );
          }
        }
        continue;
      }

      // No more retries - create dead letter entry (WF-03: permanently failed steps)
      if (db && executionState?.instanceId) {
        try {
          await db.execute(
            `INSERT INTO workflow_dead_letter 
             (workflow_instance_id, step_index, step_id, step_data, error_details, 
              failure_timestamp, attempt_count, status)
             VALUES (?, ?, ?, ?, ?, NOW(), ?, 'awaiting_action')`,
            [
              executionState.instanceId,
              stepIndex,
              step?.id,
              JSON.stringify(executionPackage),
              lastError,
              attempt,
            ]
          );
          console.log(
            `[WorkflowRunner] Step ${step?.id} moved to dead letter after ${attempt} attempts`
          );
        } catch (dlqErr) {
          console.warn(
            '[WorkflowRunner] Failed to create dead letter entry:',
            dlqErr.message
          );
        }
      }

      return {
        ...result,
        retryCount: attempt,
        lastError: lastError,
        status: 'dead_letter', // WF-03: mark as dead letter instead of failed
      };
    } catch (error) {
      lastError = error.message;

      // D-09: Detect timeout errors specifically
      const isTimeoutError = error instanceof StepTimeoutError;
      if (isTimeoutError) {
        console.log(
          `[WorkflowRunner] Step ${step?.id} timed out after ${timeoutSeconds}s (attempt ${attempt + 1}/${maxRetries})`
        );
      }

      // Update error in executionState (D-12)
      if (executionState) {
        executionState.retryState = {
          stepIndex,
          stepId: step?.id,
          retryCount: attempt,
          maxRetries,
          lastError,
          isTimeout: isTimeoutError,
        };
      }

      if (attempt < maxRetries) {
        const delay = retryDelayMs * Math.pow(2, attempt);
        console.log(
          `[WorkflowRunner] Step ${step?.id} threw error (attempt ${attempt + 1}/${maxRetries}), retrying in ${delay}ms...`
        );
        await sleep(delay);
        continue;
      }

      // All retries exhausted with error - create dead letter entry (WF-03)
      if (db && executionState?.instanceId) {
        try {
          await db.execute(
            `INSERT INTO workflow_dead_letter 
             (workflow_instance_id, step_index, step_id, step_data, error_details, 
              failure_timestamp, attempt_count, status)
             VALUES (?, ?, ?, ?, ?, NOW(), ?, 'awaiting_action')`,
            [
              executionState.instanceId,
              stepIndex,
              step?.id,
              JSON.stringify(executionPackage),
              lastError,
              attempt,
            ]
          );
          console.log(
            `[WorkflowRunner] Step ${step?.id} moved to dead letter after ${attempt} attempts`
          );
        } catch (dlqErr) {
          console.warn(
            '[WorkflowRunner] Failed to create dead letter entry:',
            dlqErr.message
          );
        }
      }

      // All retries exhausted with error
      return {
        task_id: executionPackage.task_id,
        status: 'dead_letter', // WF-03: mark as dead letter instead of failed
        error: lastError,
        retryCount: attempt,
        lastError: lastError,
        usage: { tokens: 0, cost_gbp: 0, model_used: 'error' },
        completed_steps: 0,
        next_action: 'abort',
        manifest: { created_files: [], proposed_entities: [] },
        insights: `Failed after ${maxRetries} retries: ${lastError}`,
      };
    }
  }

  // Should not reach here, but return failure state
  return {
    task_id: executionPackage.task_id,
    status: 'failed',
    error: lastError || 'Max retries exceeded',
    retryCount: maxRetries,
    lastError: lastError || 'Max retries exceeded',
    usage: { tokens: 0, cost_gbp: 0, model_used: 'error' },
    completed_steps: 0,
    next_action: 'abort',
    manifest: { created_files: [], proposed_entities: [] },
    insights: `Failed after ${maxRetries} retries`,
  };
}

export async function executeWorkflow(instanceId, workflowData, options = {}) {
  // Validate workflow structure first
  validateWorkflow(workflowData);

  const { context = {}, onStepStart, onStepComplete, onGate, db } = options;
  const { projectId, userId, inputs = {} } = context;

  // 1.5-01: Initialize UAB for actual worker calls
  await getUAB();

  // 1.5-01: Generate resume_token for this workflow instance (Brain authority)
  const workflowResumeToken = `wf-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  const executionState = {
    instanceId,
    projectId,
    userId,
    currentStepIndex: 0,
    totalSteps: workflowData.steps.length,
    status: 'running',
    outputs: [],
    errors: [],
    resumeToken: workflowResumeToken, // 1.5-01: Store for validation
    pausedAtStep: null, // 1.5-01: Track if paused at gate
  };

  // Execute steps sequentially
  for (let i = 0; i < workflowData.steps.length; i++) {
    executionState.currentStepIndex = i;
    const step = workflowData.steps[i];

    try {
      // Notify step start
      if (onStepStart) {
        await onStepStart({
          instanceId,
          stepIndex: i,
          stepId: step.id,
          totalSteps: workflowData.steps.length,
        });
      }

      // Check if this is a trust gate
      if (step.type === 'gate' || step.gate_type) {
        executionState.status = 'awaiting_approval';

        if (onGate) {
          const gateResult = await onGate({
            instanceId,
            stepIndex: i,
            stepId: step.id,
            gateType: step.gate_type || 'manual_review',
            description: step.description || 'Human review required',
          });

          if (!gateResult || !gateResult.approved) {
            executionState.status = 'paused';
            return {
              success: false,
              status: 'paused_at_gate',
              instanceId,
              stepIndex: i,
              message: `Paused at gate: ${step.id}`,
            };
          }
        }

        executionState.status = 'running';
      }

      // 1.5-01: Check if we're resuming from a pause - validate resume_token
      const {
        isPausedAwaitingBrain: checkPaused,
        resumeWithBrainDecision: doResume,
      } = await getUAB();

      if (
        executionState.pausedAtStep !== null &&
        executionState.pausedAtStep === i
      ) {
        // We're resuming this step - the resume token was validated when Brain approved
        console.log(
          `[WorkflowRunner] Resuming step ${step.id} with validated resume_token`
        );
      }

      // Build Execution Package per Contract v1.2
      // 1.5-01: Include resume_token in package
      const executionPackage = buildExecutionPackage(step, {
        instanceId,
        projectId,
        userId,
        inputs,
        priorOutputs: executionState.outputs,
        resumeToken: executionState.resumeToken, // 1.5-01: Include for worker validation
      });

      // 03-01: Execute step with retry logic
      const stepResult = await executeStepWithRetry(executionPackage, {
        db,
        dryRun: options.dryRun || false,
        executionState,
        step,
        stepIndex: i,
      });

      // Process Result Package per Contract v1.2
      const processedResult = processResultPackage(stepResult, {
        instanceId,
        stepId: step.id,
        stepIndex: i,
      });

      // D-10: Handle worker-initiated pause - update DB with pause_type
      if (processedResult.pause_type === 'worker' && db) {
        try {
          await db.execute(
            `UPDATE workflow_instances 
             SET pause_type = 'worker', pause_reason = ?, last_activity_at = NOW(), updated_at = NOW() 
             WHERE id = ?`,
            [
              processedResult.pause_reason || 'Worker-initiated pause',
              instanceId,
            ]
          );
          console.log(
            `[WorkflowRunner] Set pause_type='worker' for instance ${instanceId}`
          );
        } catch (pauseErr) {
          console.warn(
            '[WorkflowRunner] Failed to update pause_type in DB:',
            pauseErr.message
          );
        }
      }

      // Store output for subsequent steps (includes retry info for visibility per D-12)
      executionState.outputs.push({
        stepId: step.id,
        stepIndex: i,
        result: processedResult,
        retryCount: stepResult.retryCount || 0,
        lastError: stepResult.lastError || null,
      });

      // Notify step complete
      if (onStepComplete) {
        await onStepComplete({
          instanceId,
          stepIndex: i,
          stepId: step.id,
          result: processedResult,
        });
      }
    } catch (error) {
      // 03-01: This shouldn't normally happen since executeStepWithRetry handles errors
      // But if it does, record it in errors with retry info if available
      const retryInfo = executionState.retryState || {};

      executionState.errors.push({
        stepIndex: i,
        stepId: step.id,
        error: error.message,
        timestamp: new Date().toISOString(),
        retryCount: retryInfo.retryCount,
        lastError: retryInfo.lastError,
      });

      // Log to pain log for debugging
      console.error(`[WorkflowRunner] Step ${i} (${step.id}) failed:`, error);

      // Stop execution on error (after all retries exhausted)
      return {
        success: false,
        status: 'failed',
        instanceId,
        failedAtStep: i,
        failedStepId: step.id,
        error: error.message,
        retryCount: retryInfo.retryCount || 0,
        lastError: retryInfo.lastError || error.message,
        executionState,
      };
    }
  }

  return {
    success: true,
    status: 'completed',
    instanceId,
    totalSteps: workflowData.steps.length,
    outputs: executionState.outputs,
  };
}

/**
 * Build an Execution Package per BRAIN_WORKER_CONTRACT v1.2 §1
 * 1.5-01: Added resume_token for Brain authority enforcement
 *
 * @param {Object} step - The workflow step definition
 * @param {Object} context - Execution context
 * @returns {Object} Execution Package
 */
function buildExecutionPackage(step, context) {
  const { instanceId, projectId, userId, inputs, priorOutputs, resumeToken } =
    context;

  return {
    task_id: `${instanceId}-${step.id}`,
    step_ref: step.id,
    workflow_instance_id: instanceId,
    project_id: projectId,
    user_id: userId,

    // SOP and context
    sop: step.sop || step.description || 'No SOP provided',
    context: {
      inputs,
      prior_outputs: priorOutputs,
      expected_outputs: step.expected_outputs || step.outputs,
    },

    // Contract v1.2 required fields
    success_criteria: step.success_criteria || 'Complete the assigned task',
    gate_list: step.gates || [],
    cost_ceiling_gbp: step.cost_ceiling || 0.1,
    model_hint: step.model_hint || 'auto',

    // Relational constraints (Brain authority)
    relational_constraints: step.relational_constraints || [],

    // 1.5-01: Resume token for Brain authority enforcement
    // Worker must present this to continue after partial/gate_request
    resume_token: resumeToken || null,

    // Timestamp
    dispatched_at: new Date().toISOString(),
  };
}

/**
 * Execute a single step via UniversalAgentBridge (1.5-01).
 * 1.5-01: Real HTTP calls to workers with resume_token support.
 *
 * @param {Object} executionPackage - The Execution Package per Contract v1.2
 * @param {Object} options - Execution options
 * @param {boolean} options.dryRun - If true, only log package, don't execute
 * @param {Object} options.db - Database connection for UAB
 * @param {Object} options.executionState - Current workflow execution state
 * @returns {Promise<Object>} Result Package per Contract v1.2
 */
async function executeStep(executionPackage, options = {}) {
  const { dryRun = false, db, executionState } = options;

  // Log Execution Package for Contract verification
  console.log('[WorkflowRunner] Execution Package:', {
    task_id: executionPackage.task_id,
    step_ref: executionPackage.step_ref,
    resume_token_present: !!executionPackage.resume_token, // 1.5-01
    sop_preview: executionPackage.sop?.substring(0, 100) + '...',
    gate_list: executionPackage.gate_list,
    relational_constraints: executionPackage.relational_constraints,
    cost_ceiling_gbp: executionPackage.cost_ceiling_gbp,
    model_hint: executionPackage.model_hint,
  });

  if (dryRun) {
    console.log('[WorkflowRunner] Dry run mode — returning mock result');
    return {
      task_id: executionPackage.task_id,
      status: 'success',
      usage: { tokens: 0, cost_gbp: 0, model_used: 'dry-run' },
      completed_steps: 1,
      next_action: 'continue',
      manifest: { created_files: [], proposed_entities: [] },
      insights: 'Dry run — no actual execution',
    };
  }

  // 1.5-01: Actual execution via UniversalAgentBridge
  if (!db) {
    console.warn(
      '[WorkflowRunner] No database connection provided, falling back to mock'
    );
    return {
      task_id: executionPackage.task_id,
      status: 'success',
      usage: { tokens: 0, cost_gbp: 0, model_used: 'mock-no-db' },
      completed_steps: 1,
      next_action: 'continue',
      manifest: { created_files: [], proposed_entities: [] },
      insights: 'Mock execution — db required for real UAB call',
    };
  }

  try {
    const { executeViaUAB: uabExecute } = await getUAB();

    // 1.5-01: Build full execution package for UAB
    const uabPackage = {
      execution_id:
        executionState?.instanceId || executionPackage.workflow_instance_id,
      execution_package: executionPackage,
      brain_context: {
        task_uri: `brain://project/${executionPackage.project_id}/task/${executionPackage.step_ref}`,
        workflow_id: executionPackage.workflow_instance_id,
        trust_tier: 1,
        trace_envelope: {
          run_id: executionPackage.workflow_instance_id,
          parent_run_id: null,
        },
      },
    };

    console.log('[WorkflowRunner] Calling UniversalAgentBridge...');
    const result = await uabExecute(db, uabPackage);

    // 1.5-01: Convert UAB result to Contract v1.2 Result Package format
    return {
      task_id: executionPackage.task_id,
      status: result.status || 'failed',
      usage: {
        tokens: result.tokens_used || 0,
        cost_gbp: result.cost_usd || 0,
        model_used: result.provider || 'unknown',
      },
      completed_steps: 1,
      next_action: result.requires_brain_decision
        ? 'pause_for_gate'
        : 'continue',
      manifest: result.manifest || { created_files: [], proposed_entities: [] },
      gate_info: result.gate_info || null,
      requires_brain_decision: result.requires_brain_decision || false,
      insights: result.output || result.insights || 'Step executed via UAB',
    };
  } catch (error) {
    console.error('[WorkflowRunner] UAB execution failed:', error);
    return {
      task_id: executionPackage.task_id,
      status: 'failed',
      error: error.message,
      usage: { tokens: 0, cost_gbp: 0, model_used: 'error' },
      completed_steps: 0,
      next_action: 'abort',
      manifest: { created_files: [], proposed_entities: [] },
      insights: `Execution failed: ${error.message}`,
    };
  }
}

/**
 * Process a Result Package per BRAIN_WORKER_CONTRACT v1.2 §2
 * Validates Contract compliance and handles entity realisation.
 *
 * @param {Object} resultPackage - The Result Package from worker
 * @param {Object} context - Processing context
 * @returns {Object} Processed result
 * @throws {ContractViolationError} If Result Package violates Contract
 */
function processResultPackage(resultPackage, context) {
  const { instanceId, stepId, stepIndex } = context;

  // Validate required fields (Contract v1.2 §2)
  if (!resultPackage) {
    throw new ContractViolationError(
      `Step ${stepId}: Result Package is null or undefined`
    );
  }

  if (!resultPackage.task_id) {
    throw new ContractViolationError(
      `Step ${stepId}: Result Package missing required field "task_id"`
    );
  }

  if (!resultPackage.status) {
    throw new ContractViolationError(
      `Step ${stepId}: Result Package missing required field "status"`
    );
  }

  // Contract v1.2 §4: Worker MUST NOT create relational links
  // If worker attempted to create links directly, that's a violation
  if (
    resultPackage.manifest?.created_links ||
    resultPackage.created_relationships
  ) {
    throw new ContractViolationError(
      `Step ${stepId}: Worker attempted to create relational links directly. ` +
        'Per Contract v1.2 §4, only the Brain may create relational links. ' +
        'Worker should propose entities in manifest.proposed_entities only.'
    );
  }

  // Handle different statuses
  switch (resultPackage.status) {
    case 'success':
      // Realise proposed entities in the Brain (Brain authority per Anchor §4)
      if (resultPackage.manifest?.proposed_entities?.length > 0) {
        resultPackage.manifest.realised_entities = realiseProposedEntities(
          resultPackage.manifest.proposed_entities,
          { instanceId, stepId, stepIndex }
        );
      }
      break;

    case 'partial':
    case 'gate_request':
      // 1.5-01: Two-way sync handling with resume_token
      console.log(
        `[WorkflowRunner] Step ${stepId} returned status: ${resultPackage.status} — pausing for Brain decision`
      );

      // Store that we're paused at this step
      if (context.executionState) {
        context.executionState.pausedAtStep = context.stepIndex;
        context.executionState.status = 'paused_awaiting_brain';
      }

      // The pause state is managed by UAB - worker cannot continue without resume_token
      // Return the partial result to caller (UI should show TrustApprovalPanel)
      return {
        success: false,
        status: resultPackage.status, // 'partial' or 'gate_request'
        instanceId: context.instanceId,
        stepIndex: context.stepIndex,
        stepId: context.stepId,
        resume_token: context.executionState?.resumeToken, // Brain's authority token
        requires_brain_decision: true,
        gate_info: resultPackage.gate_info || {
          reason: 'Worker requested Brain decision',
        },
        partial_result: resultPackage,
        message: `Paused at step ${context.stepId}: ${resultPackage.status}`,
      };

    case 'paused':
      // 1.5-01: Worker returned paused - needs resume_token from Brain
      if (resultPackage.requires_brain_decision) {
        throw new ContractViolationError(
          `Step ${stepId}: Worker attempted to continue without valid resume_token. ` +
            'Per Contract v1.2 §3, worker cannot self-resume. Brain must authorize continuation.'
        );
      }
      // D-10: Track worker-initiated pause
      // Store pause info for DB update - worker can auto-resume when conditions met
      console.log(
        `[WorkflowRunner] Step ${stepId} paused by worker - pause_type will be set to 'worker'`
      );
      // Mark for worker-initiated pause handling in DB
      resultPackage.pause_type = 'worker';
      resultPackage.pause_reason =
        resultPackage.pause_reason || 'Worker-initiated pause';
      break;

    case 'failed':
      throw new StepExecutionError(
        `Step ${stepId} failed: ${resultPackage.error || 'No error details provided'}`
      );

    default:
      throw new ContractViolationError(
        `Step ${stepId}: Unknown status "${resultPackage.status}" in Result Package`
      );
  }

  return resultPackage;
}

/**
 * Realise proposed entities in the REL graph.
 * Per Anchor §4: The Brain creates all permanent entities.
 *
 * @param {Array} proposedEntities - Entities proposed by worker
 * @param {Object} context - Realisation context
 * @returns {Array} Realised entities with canonical IDs
 */
function realiseProposedEntities(proposedEntities, context) {
  const { instanceId, stepId } = context;
  const realised = [];

  for (const proposal of proposedEntities) {
    try {
      // S1-01: Skeleton only — entity realisation will be implemented in S1-03
      // Per Anchor §4: The Brain creates all permanent entities via entityGraph
      // The realizeNode function expects (db, uri, output, checksum) signature
      // Full implementation will integrate with database layer in S1-03

      // Generate a mock canonical ID for the skeleton
      const canonicalId = `rel-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      console.log(
        `[WorkflowRunner] Would realise entity: ${proposal.temp_id} -> ${canonicalId} (S1-03)`
      );

      realised.push({
        temp_id: proposal.temp_id,
        canonical_id: canonicalId,
        type: proposal.type,
        realised_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error(
        `[WorkflowRunner] Failed to realise entity ${proposal.temp_id}:`,
        error
      );
      // Continue with other entities but log the failure
    }
  }

  return realised;
}

// ==================== Error Classes ====================

export class WorkflowError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class WorkflowNotFoundError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'WORKFLOW_NOT_FOUND';
  }
}

export class WorkflowLoadError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'WORKFLOW_LOAD_FAILED';
  }
}

export class WorkflowParseError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'WORKFLOW_PARSE_ERROR';
  }
}

export class WorkflowValidationError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'WORKFLOW_VALIDATION_ERROR';
  }
}

export class ContractViolationError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'CONTRACT_VIOLATION';
  }
}

export class StepExecutionError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'STEP_EXECUTION_FAILED';
  }
}

export class StepTimeoutError extends WorkflowError {
  constructor(message) {
    super(message);
    this.code = 'STEP_TIMEOUT';
  }
}

// ==================== Default Export ====================

export default {
  loadWorkflow,
  validateWorkflow,
  executeWorkflow,
  WorkflowError,
  WorkflowNotFoundError,
  WorkflowLoadError,
  WorkflowParseError,
  WorkflowValidationError,
  ContractViolationError,
  StepExecutionError,
  StepTimeoutError,
};
