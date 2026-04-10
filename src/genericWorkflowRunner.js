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

// 04-02: DAG Execution Engine imports and helpers
// D-01: JSONPath condition evaluation
let JSONPath = null;
async function getJSONPath() {
  if (!JSONPath) {
    try {
      JSONPath = (await import('jsonpath-plus')).JSONPath;
    } catch (e) {
      console.warn(
        '[WorkflowRunner] JSONPath not available, using fallback evaluation'
      );
    }
  }
  return JSONPath;
}

// D-04: CycleDetectedError for runtime cycle detection
export class CycleDetectedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CycleDetectedError';
    this.code = 'CYCLE_DETECTED';
  }
}

/**
 * Load workflow edges from database
 * @param {Object} db - Database connection
 * @param {string} workflowTemplateId - The workflow template ID
 * @returns {Promise<Array>} Array of edge objects
 */
export async function loadWorkflowEdges(db, workflowTemplateId) {
  if (!db) {
    console.warn('[WorkflowRunner] No DB, returning empty edges');
    return [];
  }

  try {
    const [edges] = await db.execute(
      `SELECT from_step_index, to_step_index, condition, edge_type 
       FROM workflow_edges WHERE workflow_template_id = ?`,
      [workflowTemplateId]
    );
    return edges.map((e) => ({
      from_step_index: e.from_step_index,
      to_step_index: e.to_step_index,
      condition: e.condition
        ? typeof e.condition === 'string'
          ? JSON.parse(e.condition)
          : e.condition
        : null,
      edge_type: e.edge_type,
    }));
  } catch (err) {
    console.warn(
      '[WorkflowRunner] Could not load workflow_edges:',
      err.message
    );
    return [];
  }
}

/**
 * Evaluate a condition against step outputs (D-01: JSONPath)
 * @param {Object} stepOutputs - Map of step_id to output
 * @param {Object} condition - { path, operator, value }
 * @returns {boolean} Result of condition evaluation
 */
export function evaluateCondition(stepOutputs, condition) {
  if (!condition || !condition.path) {
    return true; // No condition = unconditional edge
  }

  const { path, operator, value } = condition;

  // Find the step output to evaluate
  // Path format: "$.step1.output.status" - extract step ID from path
  const pathMatch = path.match(/^\$\.step(\d+)\.output/);
  if (!pathMatch) {
    console.warn('[WorkflowRunner] Invalid condition path format:', path);
    return false;
  }

  const stepIndex = parseInt(pathMatch[1], 10) - 1; // step1 = index 0
  const stepOutput = stepOutputs[stepIndex];

  if (!stepOutput || !stepOutput.result) {
    return false;
  }

  // Extract value using JSONPath
  let extractedValue = null;
  const jp = JSONPath || getJSONPath();
  if (jp) {
    try {
      const results = jp({ path: path, json: stepOutput.result });
      extractedValue = results && results.length > 0 ? results[0] : null;
    } catch (jpErr) {
      console.warn(
        '[WorkflowRunner] JSONPath evaluation error:',
        jpErr.message
      );
    }
  } else {
    // Fallback: simple property access
    const props = path.replace(/^\$\./, '').split('.');
    let obj = stepOutput.result;
    for (const prop of props) {
      if (obj && typeof obj === 'object') {
        obj = obj[prop];
      } else {
        obj = undefined;
        break;
      }
    }
    extractedValue = obj;
  }

  // Compare with operator
  switch (operator) {
    case '==':
    case '===':
      return extractedValue == value;
    case '!=':
    case '!==':
      return extractedValue != value;
    case '>':
      return Number(extractedValue) > Number(value);
    case '<':
      return Number(extractedValue) < Number(value);
    case 'contains':
      return String(extractedValue).includes(String(value));
    case 'exists':
      return extractedValue !== undefined && extractedValue !== null;
    default:
      console.warn('[WorkflowRunner] Unknown operator:', operator);
      return false;
  }
}

/**
 * Build execution graph from steps and edges
 * @param {Array} steps - Array of step definitions
 * @param {Array} edges - Array of edge objects
 * @returns {Object} Adjacency list
 */
export function buildExecutionGraph(steps, edges) {
  const graph = {};
  steps.forEach((_, index) => {
    graph[index] = [];
  });

  edges.forEach((edge) => {
    if (graph[edge.from_step_index] !== undefined) {
      graph[edge.from_step_index].push(edge);
    }
  });

  return graph;
}

/**
 * Get next steps based on current step and outputs
 * @param {number} currentStepIndex - Current step index
 * @param {Array} edges - Array of edges
 * @param {Object} stepOutputs - Map of step index to output
 * @returns {Array} Array of next step indices or special objects for trustgate
 */
export function getNextSteps(currentStepIndex, edges, stepOutputs) {
  const outgoingEdges = edges.filter(
    (e) => e.from_step_index === currentStepIndex
  );
  const nextSteps = [];

  for (const edge of outgoingEdges) {
    // For sequential edges, always include
    if (edge.edge_type === 'sequential' || !edge.edge_type) {
      nextSteps.push(edge.to_step_index);
    }
    // For conditional edges, evaluate condition
    else if (edge.edge_type === 'conditional') {
      if (evaluateCondition(stepOutputs, edge.condition)) {
        nextSteps.push(edge.to_step_index);
      }
    }
    // Trustgate edge - return special indicator for human approval
    else if (edge.edge_type === 'trustgate') {
      nextSteps.push({
        type: 'trustgate',
        to_step_index: edge.to_step_index,
        edge: edge,
      });
    }
    // parallel_branch and parallel_merge handled separately
  }

  return nextSteps;
}

/**
 * Execute parallel branch steps concurrently (D-02: wait for all)
 * @param {Object} workflow - Workflow definition
 * @param {Array} stepIndices - Array of step indices to execute in parallel
 * @param {Object} options - Execution options
 * @returns {Promise<Array>} Array of step results
 */
export async function executeParallelBranch(workflow, stepIndices, options) {
  const { db, context, onStepStart, onStepComplete, executionState } = options;

  const stepPromises = stepIndices.map(async (stepIndex) => {
    const step = workflow.steps[stepIndex];

    if (onStepStart) {
      await onStepStart({
        instanceId: executionState?.instanceId,
        stepIndex,
        stepId: step.id,
        totalSteps: workflow.steps.length,
        branchType: 'parallel',
      });
    }

    const executionPackage = buildExecutionPackage(step, {
      instanceId: executionState?.instanceId,
      projectId: context?.projectId,
      userId: context?.userId,
      inputs: context?.inputs || {},
      priorOutputs: executionState?.outputs || [],
      resumeToken: executionState?.resumeToken,
    });

    const stepResult = await executeStepWithRetry(executionPackage, {
      db,
      dryRun: options.dryRun || false,
      executionState,
      step,
      stepIndex,
    });

    if (onStepComplete) {
      await onStepComplete({
        instanceId: executionState?.instanceId,
        stepIndex,
        stepId: step.id,
        result: stepResult,
        branchType: 'parallel',
      });
    }

    return { stepIndex, stepId: step.id, result: stepResult };
  });

  // D-02: Wait for all - all must complete or branch fails
  const results = await Promise.all(stepPromises);

  // Check if any failed
  const failures = results.filter(
    (r) => r.result.status === 'failed' || r.result.status === 'dead_letter'
  );
  if (failures.length > 0) {
    throw new StepExecutionError(
      `Parallel branch failed: ${failures.map((f) => f.stepId).join(', ')}`
    );
  }

  return results;
}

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

  // 04-02: Load workflow edges for DAG execution (D-03: separate edge table)
  const workflowEdges = await loadWorkflowEdges(db, workflowData.id);
  const hasDAG = workflowEdges && workflowEdges.length > 0;

  const executionState = {
    instanceId,
    projectId,
    userId,
    currentStepIndex: 0,
    totalSteps: workflowData.steps.length,
    status: 'running',
    outputs: {},
    errors: [],
    resumeToken: workflowResumeToken, // 1.5-01: Store for validation
    pausedAtStep: null, // 1.5-01: Track if paused at gate
    executionPath: [], // 04-02: Track execution path for debugging (D-05)
    executingSteps: new Set(), // 04-02: D-04 runtime cycle detection
    parallelContext: {}, // 04-02: Parallel branch coordination
  };

  // 04-02: Build execution graph if DAG present
  const executionGraph = hasDAG
    ? buildExecutionGraph(workflowData.steps, workflowEdges)
    : null;

  // 04-02: Determine next steps based on current state
  const getNextStepIndices = (currentIndex) => {
    if (!hasDAG) {
      // No DAG: simple sequential execution
      return currentIndex + 1 < workflowData.steps.length
        ? [currentIndex + 1]
        : [];
    }
    // DAG: use graph traversal with conditions
    return getNextSteps(currentIndex, workflowEdges, executionState.outputs);
  };

  // 04-02: Find parallel branch steps
  const findParallelBranch = (stepIndex) => {
    if (!hasDAG) return null;
    const branchEdges = workflowEdges.filter(
      (e) =>
        e.from_step_index === stepIndex && e.edge_type === 'parallel_branch'
    );
    if (branchEdges.length === 0) return null;
    // Get all steps in the parallel branch
    return branchEdges.map((e) => e.to_step_index);
  };

  // 04-02: Find parallel merge point
  const findMergePoint = (branchSteps) => {
    if (!hasDAG || !branchSteps || branchSteps.length === 0) return null;
    // Find an edge with edge_type='parallel_merge' targeting one of the branch ends
    const mergeEdge = workflowEdges.find(
      (e) =>
        e.edge_type === 'parallel_merge' &&
        branchSteps.includes(e.from_step_index)
    );
    return mergeEdge ? mergeEdge.to_step_index : null;
  };

  // 04-02: Execute a single step with DAG support
  const executeStepDAG = async (stepIndex) => {
    const step = workflowData.steps[stepIndex];

    // D-04: Runtime cycle detection - check if step already executing
    if (executionState.executingSteps.has(stepIndex)) {
      throw new CycleDetectedError(
        `Step ${stepIndex} (${step.id}) already executing - cycle detected`
      );
    }
    executionState.executingSteps.add(stepIndex);

    try {
      // Notify step start
      if (onStepStart) {
        await onStepStart({
          instanceId,
          stepIndex,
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
            stepIndex,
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
              stepIndex,
              message: `Paused at gate: ${step.id}`,
            };
          }
        }

        executionState.status = 'running';
      }

      // Build Execution Package per Contract v1.2
      const executionPackage = buildExecutionPackage(step, {
        instanceId,
        projectId,
        userId,
        inputs,
        priorOutputs: Object.values(executionState.outputs).map(
          (o) => o.result
        ),
        resumeToken: executionState.resumeToken,
      });

      // ECI-01: Inject REL context for brain/AI steps
      let relContext = null;
      const isBrainStep =
        step.execution_location === 'brain' || step.type === 'brain';
      if (isBrainStep && db && step.rel_context_template) {
        try {
          const { getContextForStep, getSuccessfulWorkflowPatterns } =
            await import('./entityGraph.js');

          // Get main context from REL graph
          const contextData = await getContextForStep(db, step, inputs);

          // Get "what worked before" patterns (ECI-02)
          let whatWorkedBefore = null;
          if (step.capability) {
            const patterns = await getSuccessfulWorkflowPatterns(
              db,
              step.capability,
              5
            );
            if (patterns.length > 0) {
              whatWorkedBefore = patterns.map((p) => ({
                workflow_id: p.workflow_id,
                success_rate: p.success_rate,
              }));
            }
          }

          relContext = {
            entities: contextData.json,
            natural_summary: contextData.summary,
            provenance: {
              query_template: step.rel_context_template,
              entities_retrieved: contextData.provenance.entities_retrieved,
              query_paths: contextData.provenance.query_paths,
            },
            what_worked_before: whatWorkedBefore,
          };

          // Attach to execution package
          executionPackage.rel_context = relContext;

          console.log('[WorkflowRunner] Injected REL context:', {
            entities: contextData.provenance.entities_retrieved,
            has_what_worked_before: !!whatWorkedBefore,
          });
        } catch (err) {
          console.warn(
            '[WorkflowRunner] Failed to inject REL context:',
            err.message
          );
        }
      }

      // Execute step with retry logic
      const stepResult = await executeStepWithRetry(executionPackage, {
        db,
        dryRun: options.dryRun || false,
        executionState,
        step,
        stepIndex,
      });

      // Process Result Package per Contract v1.2
      const processedResult = processResultPackage(stepResult, {
        instanceId,
        stepId: step.id,
        stepIndex,
      });

      // D-10: Handle worker-initiated pause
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
        } catch (pauseErr) {
          console.warn(
            '[WorkflowRunner] Failed to update pause_type in DB:',
            pauseErr.message
          );
        }
      }

      // Store output (using object for indexed access)
      executionState.outputs[stepIndex] = {
        stepId: step.id,
        stepIndex,
        result: processedResult,
        retryCount: stepResult.retryCount || 0,
        lastError: stepResult.lastError || null,
        // ECI-03: Store provenance data with step output
        rel_context: relContext,
      };

      // 04-02: Log execution path (D-05: execution visibility)
      executionState.executionPath.push({
        step_index: stepIndex,
        step_id: step.id,
        timestamp: new Date().toISOString(),
        status: processedResult.status,
      });

      // Notify step complete
      if (onStepComplete) {
        await onStepComplete({
          instanceId,
          stepIndex,
          stepId: step.id,
          result: processedResult,
        });
      }

      return { success: true, result: processedResult };
    } catch (error) {
      executionState.errors.push({
        stepIndex,
        stepId: step.id,
        error: error.message,
        timestamp: new Date().toISOString(),
      });

      console.error(
        `[WorkflowRunner] Step ${stepIndex} (${step.id}) failed:`,
        error
      );
      throw error;
    } finally {
      // D-04: Remove from executing steps
      executionState.executingSteps.delete(stepIndex);
    }
  };

  // Main execution loop - DAG traversal
  let currentStepIndex = 0;
  let completed = false;

  while (!completed && currentStepIndex < workflowData.steps.length) {
    // Execute current step
    const stepResult = await executeStepDAG(currentStepIndex);

    if (!stepResult.success) {
      // Paused or failed
      return {
        success: false,
        status: stepResult.status,
        instanceId,
        failedAtStep: currentStepIndex,
        executionPath: executionState.executionPath,
        error: stepResult.message,
      };
    }

    // 04-02: Check for parallel branches
    const parallelSteps = findParallelBranch(currentStepIndex);
    if (parallelSteps && parallelSteps.length > 0) {
      console.log(
        `[WorkflowRunner] Executing parallel branch from step ${currentStepIndex}`
      );

      // Execute parallel branch (D-02: wait for all)
      const branchResults = await executeParallelBranch(
        workflowData,
        parallelSteps,
        {
          db,
          context,
          onStepStart,
          onStepComplete,
          executionState,
          dryRun: options.dryRun || false,
        }
      );

      // Record parallel branch in execution path
      executionState.executionPath.push({
        branch_id: `branch-${currentStepIndex}`,
        steps: parallelSteps,
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        status: 'completed',
      });

      // Find merge point and continue from there
      const mergePoint = findMergePoint(parallelSteps);
      if (mergePoint !== null) {
        currentStepIndex = mergePoint;
      } else {
        // No explicit merge - continue to next step after branch
        currentStepIndex =
          getNextStepIndices(currentStepIndex)[0] || currentStepIndex + 1;
      }
    } else {
      // 04-02: Get next step based on DAG or sequential
      const nextSteps = getNextStepIndices(currentStepIndex);

      // Handle trustgate edges - pause for human approval
      const trustgateEdge = nextSteps.find(
        (ns) => typeof ns === 'object' && ns.type === 'trustgate'
      );
      if (trustgateEdge) {
        // Invoke onGate callback for human approval
        if (onGate) {
          executionState.status = 'awaiting_approval';

          const gateResult = await onGate({
            instanceId,
            stepIndex: currentStepIndex,
            stepId: workflowData.steps[currentStepIndex].id,
            gateType: 'trustgate_edge',
            description: 'Human approval required to continue to next step',
          });

          if (!gateResult || !gateResult.approved) {
            // Gate rejected - check on_failure config
            const step = workflowData.steps[currentStepIndex];
            const onFailure = step.on_failure || {};

            if (onFailure.on_failure === 'nuke') {
              // Abandon branch - complete workflow
              console.log(
                `[WorkflowRunner] Trustgate rejected, nuking branch path`
              );
              return {
                success: false,
                status: 'branch_nuked',
                instanceId,
                failedAtStep: currentStepIndex,
                executionPath: executionState.executionPath,
                message: 'Branch abandoned at trustgate',
              };
            } else if (onFailure.on_failure === 'retry') {
              // Retry branch X times
              const maxRetries = onFailure.retry_count || 3;
              const retryDelayMs = onFailure.retry_delay_ms || 5000;

              console.log(
                `[WorkflowRunner] Trustgate rejected, retrying branch (${maxRetries} attempts)`
              );

              // Log retry event
              executionState.executionPath.push({
                step_index: currentStepIndex,
                event: 'trustgate_rejected_retry',
                retry_config: { maxRetries, retryDelayMs },
                timestamp: new Date().toISOString(),
              });

              executionState.status = 'running';
              // Continue execution - will retry from current step
              continue;
            }

            // Default: pause at gate
            executionState.status = 'paused';
            return {
              success: false,
              status: 'paused_at_trustgate',
              instanceId,
              failedAtStep: currentStepIndex,
              executionPath: executionState.executionPath,
              message: `Paused at trustgate edge: step ${workflowData.steps[currentStepIndex].id}`,
            };
          }

          // Gate approved - continue to next step
          executionState.status = 'running';

          // Log approval event
          executionState.executionPath.push({
            step_index: currentStepIndex,
            event: 'trustgate_approved',
            timestamp: new Date().toISOString(),
          });
        }

        // Move to the trustgate's target step
        currentStepIndex = trustgateEdge.to_step_index;
        continue;
      }

      if (nextSteps.length > 0) {
        // Handle both numeric indices and trustgate objects
        const nextStep = nextSteps[0];
        currentStepIndex =
          typeof nextStep === 'object' ? nextStep.to_step_index : nextStep;
      } else {
        completed = true;
      }
    }
  }

  // 04-02: Update execution_path in database (D-05: execution visibility)
  if (db && instanceId) {
    try {
      await db.execute(
        `UPDATE workflow_instances SET execution_path = ?, parallel_context = ?, updated_at = NOW() WHERE id = ?`,
        [
          JSON.stringify(executionState.executionPath),
          JSON.stringify(executionState.parallelContext),
          instanceId,
        ]
      );
    } catch (pathErr) {
      console.warn(
        '[WorkflowRunner] Failed to update execution_path:',
        pathErr.message
      );
    }
  }

  return {
    success: true,
    status: 'completed',
    instanceId,
    totalSteps: workflowData.steps.length,
    outputs: Object.values(executionState.outputs),
    executionPath: executionState.executionPath,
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
  loadWorkflowEdges,
  evaluateCondition,
  buildExecutionGraph,
  getNextSteps,
  executeParallelBranch,
  WorkflowError,
  WorkflowNotFoundError,
  WorkflowLoadError,
  WorkflowParseError,
  WorkflowValidationError,
  ContractViolationError,
  StepExecutionError,
  StepTimeoutError,
  CycleDetectedError,
};
