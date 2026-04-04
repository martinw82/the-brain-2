// Generic runner – Brain owns all workflow logic and relational realisation per Contract v1.2
// S1-01: Generic Workflow Runner Skeleton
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
        throw new WorkflowNotFoundError(`Workflow template not found: ${templateId} (path: ${workflowPath})`);
      }
      throw new WorkflowLoadError(`Failed to load workflow ${templateId}: HTTP ${response.status}`);
    }
    
    const workflowData = await response.json();
    
    // Handle wrapped format: { workflows: [{ id, steps, ... }] }
    // Return the specific workflow matching templateId
    if (workflowData.workflows && Array.isArray(workflowData.workflows)) {
      const workflow = workflowData.workflows.find(w => w.id === templateId);
      if (!workflow) {
        throw new WorkflowNotFoundError(
          `Workflow "${templateId}" not found in file. ` +
          `Available: ${workflowData.workflows.map(w => w.id).join(', ')}`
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
    if (error instanceof WorkflowNotFoundError || error instanceof WorkflowLoadError) {
      throw error;
    }
    if (error instanceof SyntaxError) {
      throw new WorkflowParseError(`Invalid JSON in workflow template ${templateId}: ${error.message}`);
    }
    throw new WorkflowLoadError(`Unexpected error loading workflow ${templateId}: ${error.message}`);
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
      throw new WorkflowValidationError(`Step at index ${index} is missing required "id" field`);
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
 * @param {string} instanceId - The workflow instance identifier
 * @param {Object} workflowData - The workflow definition
 * @param {Object} options - Execution options
 * @param {Object} options.context - Execution context (project, user, inputs)
 * @param {Function} options.onStepStart - Callback for step start
 * @param {Function} options.onStepComplete - Callback for step completion
 * @param {Function} options.onGate - Callback for trust gate pause
 * @returns {Promise<Object>} Execution result
 */
export async function executeWorkflow(instanceId, workflowData, options = {}) {
  // Validate workflow structure first
  validateWorkflow(workflowData);
  
  const { context = {}, onStepStart, onStepComplete, onGate } = options;
  const { projectId, userId, inputs = {} } = context;
  
  const executionState = {
    instanceId,
    projectId,
    userId,
    currentStepIndex: 0,
    totalSteps: workflowData.steps.length,
    status: 'running',
    outputs: [],
    errors: []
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
          totalSteps: workflowData.steps.length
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
            description: step.description || 'Human review required'
          });
          
          if (!gateResult || !gateResult.approved) {
            executionState.status = 'paused';
            return {
              success: false,
              status: 'paused_at_gate',
              instanceId,
              stepIndex: i,
              message: `Paused at gate: ${step.id}`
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
        priorOutputs: executionState.outputs
      });
      
      // Execute step via UniversalAgentBridge (to be implemented in S1-03)
      // For now, this is a placeholder that will be connected to the actual bridge
      const stepResult = await executeStep(executionPackage);
      
      // Process Result Package per Contract v1.2
      const processedResult = processResultPackage(stepResult, {
        instanceId,
        stepId: step.id,
        stepIndex: i
      });
      
      // Store output for subsequent steps
      executionState.outputs.push({
        stepId: step.id,
        stepIndex: i,
        result: processedResult
      });
      
      // Notify step complete
      if (onStepComplete) {
        await onStepComplete({
          instanceId,
          stepIndex: i,
          stepId: step.id,
          result: processedResult
        });
      }
      
    } catch (error) {
      executionState.errors.push({
        stepIndex: i,
        stepId: step.id,
        error: error.message,
        timestamp: new Date().toISOString()
      });
      
      // Log to pain log for debugging
      console.error(`[WorkflowRunner] Step ${i} (${step.id}) failed:`, error);
      
      // Stop execution on error
      return {
        success: false,
        status: 'failed',
        instanceId,
        failedAtStep: i,
        failedStepId: step.id,
        error: error.message,
        executionState
      };
    }
  }
  
  return {
    success: true,
    status: 'completed',
    instanceId,
    totalSteps: workflowData.steps.length,
    outputs: executionState.outputs
  };
}

/**
 * Build an Execution Package per BRAIN_WORKER_CONTRACT v1.2 §1
 * @param {Object} step - The workflow step definition
 * @param {Object} context - Execution context
 * @returns {Object} Execution Package
 */
function buildExecutionPackage(step, context) {
  const { instanceId, projectId, userId, inputs, priorOutputs } = context;
  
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
      expected_outputs: step.expected_outputs || step.outputs
    },
    
    // Contract v1.2 required fields
    success_criteria: step.success_criteria || 'Complete the assigned task',
    gate_list: step.gates || [],
    cost_ceiling_gbp: step.cost_ceiling || 0.10,
    model_hint: step.model_hint || 'auto',
    
    // Relational constraints (Brain authority)
    relational_constraints: step.relational_constraints || [],
    
    // Timestamp
    dispatched_at: new Date().toISOString()
  };
}

/**
 * Execute a single step via UniversalAgentBridge (S1-03) or legacy fallback.
 * S1-01: Logs Execution Package for Contract verification, returns mock result.
 * S1-03: Will call UniversalAgentBridge with the execution package.
 * 
 * @param {Object} executionPackage - The Execution Package per Contract v1.2
 * @param {Object} options - Execution options
 * @param {boolean} options.dryRun - If true, only log package, don't execute
 * @returns {Promise<Object>} Result Package per Contract v1.2
 */
async function executeStep(executionPackage, options = {}) {
  const { dryRun = false } = options;
  
  // Log Execution Package for Contract verification (S1-01 TCP requirement)
  console.log('[WorkflowRunner] Execution Package:', {
    task_id: executionPackage.task_id,
    step_ref: executionPackage.step_ref,
    sop_preview: executionPackage.sop?.substring(0, 100) + '...',
    gate_list: executionPackage.gate_list,
    relational_constraints: executionPackage.relational_constraints,
    cost_ceiling_gbp: executionPackage.cost_ceiling_gbp,
    model_hint: executionPackage.model_hint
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
      insights: 'Dry run — S1-03 will implement actual execution'
    };
  }
  
  // S1-03: Call UniversalAgentBridge
  // For now, return success to allow workflow progression testing
  console.log('[WorkflowRunner] S1-03: UniversalAgentBridge integration pending');
  
  return {
    task_id: executionPackage.task_id,
    status: 'success',
    usage: { tokens: 0, cost_gbp: 0, model_used: 'mock-s1-01' },
    completed_steps: 1,
    next_action: 'continue',
    manifest: { created_files: [], proposed_entities: [] },
    insights: 'Step executed (S1-01 skeleton, S1-03 for actual execution)'
  };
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
  if (resultPackage.manifest?.created_links || resultPackage.created_relationships) {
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
      // S1-03: These statuses require two-way sync
      // For now, document that handling is pending
      console.log(`[WorkflowRunner] Step ${stepId} returned status: ${resultPackage.status} — two-way sync handling in S1-03`);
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
      
      console.log(`[WorkflowRunner] Would realise entity: ${proposal.temp_id} -> ${canonicalId} (S1-03)`);
      
      realised.push({
        temp_id: proposal.temp_id,
        canonical_id: canonicalId,
        type: proposal.type,
        realised_at: new Date().toISOString()
      });
      
    } catch (error) {
      console.error(`[WorkflowRunner] Failed to realise entity ${proposal.temp_id}:`, error);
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
  StepExecutionError
};
