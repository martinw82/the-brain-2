/**
 * Workflow Execution Engine (Phase 5.5)
 * Orchestrates multi-step workflows by creating tasks
 */

// Simple toast notification (uses TheBrain's global or console fallback)
function toast(message, type = 'error') {
  if (window.showToast) {
    window.showToast(message);
  }
  console[type === 'error' ? 'error' : 'warn'](`[Workflow] ${message}`);
}

import {
  workflowInstances,
  tasks,
  workflows as workflowsApi,
  agentExecution,
  workflowJob,
} from './api.js';
import { selectAgent, buildAgentPrompt } from './agents.js';

/**
 * Resolve template variables in output path patterns.
 * Patterns use {topic}, {date}, {run_id} placeholders.
 */
function resolveOutputPaths(expectedOutputs, workflowInputs, instanceId) {
  if (!expectedOutputs || expectedOutputs.length === 0) return [];

  const date = new Date().toISOString().split('T')[0];
  const topic = (workflowInputs?.topic || 'untitled')
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toLowerCase();
  const runId = instanceId ? instanceId.slice(0, 8) : '';

  return expectedOutputs.map((pattern) =>
    pattern
      .replace('{topic}', topic)
      .replace('{date}', date)
      .replace('{run_id}', runId)
  );
}

/**
 * Resolve template variables ({variable}) in a payload object
 * using workflow inputs. Recursively walks strings in the payload.
 */
function resolvePayloadVariables(payload, workflowInputs, instanceId) {
  if (!payload || typeof payload !== 'object') return payload;

  const date = new Date().toISOString().split('T')[0];
  const runId = instanceId ? instanceId.slice(0, 8) : '';

  const resolve = (val) => {
    if (typeof val === 'string') {
      return val
        .replace(/\{business_type\}/g, workflowInputs?.business_type || '')
        .replace(/\{location\}/g, workflowInputs?.location || '')
        .replace(
          /\{topic\}/g,
          (workflowInputs?.topic || 'untitled')
            .replace(/\s+/g, '-')
            .toLowerCase()
        )
        .replace(/\{date\}/g, date)
        .replace(/\{run_id\}/g, runId)
        .replace(/\{workflow_id\}/g, instanceId || '');
    }
    if (Array.isArray(val)) return val.map(resolve);
    if (val && typeof val === 'object') {
      const result = {};
      for (const [k, v] of Object.entries(val)) result[k] = resolve(v);
      return result;
    }
    return val;
  };

  return resolve(payload);
}

/**
 * Queue a job for worker execution (local resources like Remotion)
 * @param {object} instance - Workflow instance
 * @param {object} step - Step definition
 * @param {number} stepIndex - Step index
 */
async function queueWorkerJob(instance, step, stepIndex) {
  try {
    console.log(
      `[Workflow] Step ${stepIndex + 1} requires worker, queuing job...`
    );

    // Determine job type from step
    const jobType = step.capability || 'shell.execute';

    // Build payload based on job type
    let payload = {};

    if (jobType === 'video.render') {
      // For video rendering, we need storyboard JSON
      // This would come from previous step outputs
      payload = {
        storyboard_json: step.storyboard_json || {},
        output_format: 'mp4',
        output_resolution: '1080p',
      };
    } else {
      // Generic shell execution
      payload = step.payload || {};
    }

    // Resolve template variables ({business_type}, {location}, etc.)
    // from workflow inputs so the worker receives concrete values
    const workflowInputs = instance.inputs || {};
    payload = resolvePayloadVariables(payload, workflowInputs, instance.id);

    // Always pass workflow context so the worker can query Brain for details
    payload.workflow_instance_id = instance.id;
    payload.project_id = instance.project_id;

    // Queue the job
    const result = await workflowJob.queue({
      workflow_id: instance.id,
      task_id: null, // No task for worker jobs
      project_id: instance.project_id,
      job_type: jobType,
      payload,
      priority: 5,
    });

    if (result.success) {
      console.log(`[Workflow] Job queued: ${result.job_id}`);

      // Start polling for job completion
      pollWorkerJob(instance.id, step.id, result.job_id);
    } else {
      console.error(`[Workflow] Failed to queue job:`, result.error);

      // If no worker available, mark step as waiting
      await workflowInstances.updateStatus(instance.id, {
        current_step_index: stepIndex,
        status: 'waiting_for_worker',
        step_status: {
          [step.id]: {
            status: 'waiting',
            message: 'No worker available. Start a Spine worker to continue.',
          },
        },
      });
    }
  } catch (e) {
    console.error('[Workflow] Queue worker job error:', e);
  }
}

/**
 * Poll for worker job completion
 */
async function pollWorkerJob(instanceId, stepId, jobId) {
  const maxAttempts = 3600; // 1 hour at 1 poll per second
  let attempts = 0;

  const poll = async () => {
    attempts++;

    if (attempts > maxAttempts) {
      console.error(`[Workflow] Job ${jobId} timed out`);
      return;
    }

    try {
      const status = await workflowJob.status(jobId);

      if (status.status === 'completed') {
        console.log(`[Workflow] Job ${jobId} completed`);

        // Save output to workflow instance
        await workflowInstances.completeStep(instanceId, {
          step_id: stepId,
          status: 'complete',
          outputs: status.result,
        });

        // Advance workflow
        const instanceResult = await workflowInstances.get(instanceId);
        if (instanceResult?.instance) {
          const instance = instanceResult.instance;

          // Parse steps from template
          let steps = [];
          try {
            steps =
              typeof instance.template_steps === 'string'
                ? JSON.parse(instance.template_steps)
                : instance.template_steps || [];
          } catch (e) {
            console.error('[Workflow] Failed to parse template steps:', e);
          }

          const currentStepIndex = instance.current_step_index || 0;
          const nextIndex = getNextStep(instance, steps, currentStepIndex);

          console.log(
            `[Workflow] Advancing from step ${currentStepIndex} to ${nextIndex}`
          );

          if (nextIndex !== null) {
            await executeStep(instanceId, nextIndex);
          } else {
            console.log(`[Workflow] No more steps, workflow complete`);
          }
        }

        return;
      } else if (status.status === 'failed') {
        console.error(`[Workflow] Job ${jobId} failed:`, status.error);

        await workflowInstances.completeStep(instanceId, {
          step_id: stepId,
          status: 'failed',
          error: status.error,
        });

        return;
      }

      // Still pending/running, poll again
      setTimeout(poll, 2000);
    } catch (e) {
      console.error(`[Workflow] Poll error for job ${jobId}:`, e);
      setTimeout(poll, 5000); // Retry with backoff
    }
  };

  // Start polling
  poll();
}

/**
 * Start a new workflow instance
 * @param {string} templateId - Workflow template ID
 * @param {string} projectId - Project ID
 * @returns {Promise<object>} - Created instance
 */
export async function startWorkflow(templateId, projectId, brief = '') {
  console.log(
    `[Workflow] Starting workflow: template=${templateId}, project=${projectId}, brief=${brief?.substring(0, 80)}`
  );

  // Parse brief into inputs (topic, niche, audience)
  const inputs = {};
  if (brief) {
    // Try to extract topic: value, niche: value, audience: value patterns
    const topicMatch = brief.match(/topic:\s*([^\n]+)/i);
    const nicheMatch = brief.match(/niche:\s*([^\n]+)/i);
    const audienceMatch = brief.match(/audience:\s*([^\n]+)/i);

    if (topicMatch) inputs.topic = topicMatch[1].trim();
    if (nicheMatch) inputs.niche = nicheMatch[1].trim();
    if (audienceMatch) inputs.audience = audienceMatch[1].trim();

    // If no structured data but brief exists, use first line as topic
    if (!inputs.topic && brief.trim()) {
      inputs.topic = brief.split('\n')[0].trim().substring(0, 100);
    }
  }

  console.log(`[Workflow] Parsed inputs:`, inputs);

  // Create instance with inputs
  const result = await workflowInstances.start(templateId, projectId, inputs);

  if (result.success && result.instance) {
    console.log(`[Workflow] Instance created: ${result.instance.id}`);

    // Set instance status to running
    try {
      await workflowInstances.resume(result.instance.id);
      console.log(`[Workflow] Instance ${result.instance.id} set to running`);
    } catch (e) {
      console.warn('[Workflow] Failed to set instance to running:', e);
    }

    // Execute first step (pass brief as context)
    await executeStep(result.instance.id, 0, { brief });
  } else {
    console.error('[Workflow] Failed to create instance:', result);
  }

  return result;
}

/**
 * Execute a workflow step
 * @param {string} instanceId - Workflow instance ID
 * @param {number} stepIndex - Step index to execute
 */
export async function executeStep(instanceId, stepIndex, stepContext = {}) {
  console.log(
    `[Workflow] executeStep: instance=${instanceId}, stepIndex=${stepIndex}`
  );
  try {
    // Get instance details
    const instanceResult = await workflowInstances.get(instanceId);
    if (!instanceResult?.instance) {
      console.error('[Workflow] Instance not found:', instanceId);
      return;
    }

    const instance = instanceResult.instance;
    console.log(
      `[Workflow] Instance loaded: status=${instance.status}, project=${instance.project_id}`
    );

    // Parse steps from template
    let steps = [];
    try {
      steps =
        typeof instance.template_steps === 'string'
          ? JSON.parse(instance.template_steps)
          : instance.template_steps || [];
    } catch (e) {
      console.error('[Workflow] Failed to parse steps:', e);
      return;
    }

    console.log(
      `[Workflow] Parsed ${steps.length} steps, executing step ${stepIndex + 1}`
    );

    if (stepIndex >= steps.length) {
      // Workflow complete
      await workflowInstances.completeStep(instanceId, { steps });
      return;
    }

    const step = steps[stepIndex];

    // If coming from a trust gate (status is awaiting_approval), reset to running
    // so the UI shows the current task properly
    if (instance.status === 'awaiting_approval' && !step.trust_gate) {
      console.log(
        `[Workflow] Resuming from trust gate, resetting status to running`
      );
      await workflowInstances.update(instanceId, {
        status: 'running',
        pending_gate: null,
      });
    }

    // Determine assignee
    let assigneeType = 'human';
    let assigneeId = 'user';

    if (step.agent) {
      // Pipeline defines a specific agent ID — use it directly
      assigneeType = 'agent';
      assigneeId = step.agent;
      console.log(
        `[Workflow] Step ${stepIndex + 1}: Using specified agent ${assigneeId}`
      );
    } else if (step.capability && step.auto_assign) {
      // Find agent by capability
      console.log(
        `[Workflow] Step ${stepIndex + 1}: Searching for agent with capability ${step.capability}`
      );
      const agent = await selectAgent(step.capability, {
        projectId: instance.project_id,
      });
      if (agent) {
        assigneeType = 'agent';
        assigneeId = agent.id;
        console.log(
          `[Workflow] Step ${stepIndex + 1}: Found agent ${assigneeId} for ${step.capability}`
        );
      } else {
        console.warn(
          `[Workflow] Step ${stepIndex + 1}: No agent found for capability ${step.capability} — falling back to human`
        );
      }
    }

    // ── Trust Gate Check ──
    // If this step has a trust gate, pause the workflow for human review BEFORE creating task
    if (step.trust_gate) {
      console.log(
        `[Workflow] Step ${stepIndex + 1} is a trust gate, pausing workflow`
      );

      // Get output URIs from previous step results
      let outputUris = [];
      try {
        const stepResults =
          typeof instance.step_results === 'string'
            ? JSON.parse(instance.step_results)
            : instance.step_results || {};

        // Find the previous step's output URIs
        const prevStepIndex = stepIndex - 1;
        if (prevStepIndex >= 0) {
          const prevStep = steps[prevStepIndex];
          const prevResult = stepResults[prevStep?.id];
          if (prevResult?.output_uris) {
            outputUris = Array.isArray(prevResult.output_uris)
              ? prevResult.output_uris
              : [prevResult.output_uris];
          }
        }
      } catch (e) {
        console.warn(
          '[Workflow] Could not parse step results for trust gate:',
          e
        );
      }

      const pendingGateData = {
        step_id: step.id,
        step_label: step.label,
        output_uris: outputUris,
        paused_at: new Date().toISOString(),
      };

      // Pause workflow BEFORE creating the approval task
      await workflowInstances.update(instanceId, {
        status: 'awaiting_approval',
        pending_gate: JSON.stringify(pendingGateData),
        current_step_index: stepIndex,
      });

      console.log(
        `[Workflow] Paused at trust gate: ${step.id} (instance: ${instanceId})`
      );

      // Create the human approval task (but workflow is now paused)
      const taskResult = await tasks.create({
        project_id: instance.project_id,
        title: step.label,
        description: step.sop || `Review and approve: ${step.label}`,
        assignee_type: 'human',
        assignee_id: 'user',
        priority: 'high',
        workflow_instance_id: instanceId,
        workflow_step_id: step.id,
      });

      if (taskResult.success) {
        console.log(
          `[Workflow] Trust gate approval task created: ${taskResult.id}`
        );
      }

      return { status: 'awaiting_approval', gate: step.id };
    }

    // Check if step requires worker execution (local resources like Remotion)
    // 1.5-01: Support both legacy 'worker_required' flag and new 'execution_location' field
    const isWorkerStep =
      step.worker_required === true || step.execution_location === 'worker';

    if (isWorkerStep) {
      console.log(
        `[Workflow] Step ${stepIndex + 1} (${step.id}) routed to WORKER (execution_location: ${step.execution_location || 'legacy worker_required'})`
      );
      // Queue job for worker instead of creating agent task
      await queueWorkerJob(instance, step, stepIndex);
      return;
    } else {
      console.log(
        `[Workflow] Step ${stepIndex + 1} (${step.id}) routed to BRAIN (execution_location: ${step.execution_location || 'brain'})`
      );
    }

    // Create task for this step
    console.log(
      `[Workflow] Creating task: title="${step.label}", assignee=${assigneeType}:${assigneeId}`
    );
    const taskResult = await tasks.create({
      project_id: instance.project_id,
      title: step.label,
      description: step.sop || `Complete workflow step: ${step.label}`,
      assignee_type: assigneeType,
      assignee_id: assigneeId,
      priority: 'medium',
      workflow_instance_id: instanceId,
      workflow_step_id: step.id,
    });

    if (taskResult.success) {
      console.log(
        `[Workflow] Step ${stepIndex + 1} task created: ${taskResult.id}`
      );

      // If assigned to agent and auto_assign, trigger execution (Phase 5.6)
      if (assigneeType === 'agent' && step.auto_assign) {
        try {
          // Build workflow context so the agent knows what to do and what files to create
          const briefPrefix = stepContext.brief
            ? `Topic/Brief from user: ${stepContext.brief}\n\n`
            : '';
          const stepMessage = step.sop
            ? `${briefPrefix}Workflow Step: ${step.label}\n\nInstructions:\n${step.sop}${step.outputs ? `\n\nExpected output files: ${step.outputs.join(', ')}` : ''}`
            : `${briefPrefix}Complete workflow step: ${step.label}`;

          console.log(
            `[Workflow] Executing agent step: ${step.label} (agent: ${assigneeId})`
          );
          console.log(`[Workflow] Step SOP: ${step.sop?.substring(0, 100)}...`);
          console.log(
            `[Workflow] Expected outputs: ${step.outputs?.join(', ') || 'none'}`
          );

          // Resolve output paths with template variables
          const workflowInputs = instance.inputs || {};
          const resolvedOutputs = resolveOutputPaths(
            step.outputs || [],
            workflowInputs,
            instance.id
          );

          // Get previous step outputs for context
          let previousOutputs = [];
          try {
            const stepResults =
              typeof instance.step_results === 'string'
                ? JSON.parse(instance.step_results)
                : instance.step_results || {};

            // Find outputs from previous steps
            for (const [stepId, result] of Object.entries(stepResults)) {
              if (result.output_uris && Array.isArray(result.output_uris)) {
                previousOutputs.push(...result.output_uris);
              }
            }
          } catch (e) {
            console.warn('[Workflow] Could not parse step results:', e);
          }

          // Build message with previous outputs context
          let fullMessage = stepMessage;
          if (previousOutputs.length > 0) {
            fullMessage += `\n\n## Previous Step Outputs\nYou can read these files for context:\n`;
            previousOutputs.forEach((uri) => {
              const fileName = uri.split('/file/').pop() || uri;
              fullMessage += `- ${fileName}\n`;
            });
          }

          // Extract topic from workflow inputs for file naming
          const topic = workflowInputs?.topic || 'untitled';

          const execResult = await agentExecution.execute({
            task_id: taskResult.id,
            project_id: instance.project_id,
            agent_id: assigneeId,
            message: fullMessage,
            context: {
              workflow: {
                step_id: step.id,
                step_label: step.label,
                topic: topic,
                sop: step.sop || '',
                expected_outputs: resolvedOutputs,
                workflow_instance_id: instance.id,
                agent: step.agent || assigneeId,
                previous_outputs: previousOutputs,
              },
            },
          });

          console.log(
            `[Workflow] Agent response: success=${execResult.success}, iterations=${execResult.iterations}, files=${execResult.files_created || 0}`
          );

          if (execResult.success) {
            // Agent finished — complete the step regardless of whether it called mark_complete
            if (execResult.provider_warnings?.length > 0) {
              toast(
                `⚠ Provider warnings: ${execResult.provider_warnings.join('; ')}`,
                'warn'
              );
            }
            await onTaskComplete(taskResult.id);
          } else {
            const errMsg = execResult.error || 'Unknown error';
            toast(`✗ Agent failed: ${step.label} — ${errMsg}`);
            console.warn(
              `[Workflow] Agent execution did not return success:`,
              execResult
            );
          }
          // 'preview' (assistant mode) or 'blocked' → UI handles via polling
        } catch (execErr) {
          console.error(
            `[Workflow] Agent execution failed for step ${stepIndex + 1}:`,
            execErr
          );
          toast(
            `✗ Agent error on "${step.label}": ${execErr.message || 'Unknown error'}`
          );
        }
      } else if (assigneeType === 'human') {
        console.log(
          `[Workflow] Step ${stepIndex + 1}: Human task created, waiting for manual completion`
        );
      }
    } else {
      console.error('[Workflow] Failed to create task:', taskResult);
    }
  } catch (e) {
    console.error('[Workflow] Execute step error:', e);
  }
}

/**
 * Handle task completion and advance workflow
 * @param {string} taskId - Completed task ID
 */
export async function onTaskComplete(taskId) {
  console.log(`[Workflow] onTaskComplete called for task: ${taskId}`);
  try {
    // Get task details
    const taskResult = await tasks.get(taskId);
    console.log(
      `[Workflow] Task result:`,
      JSON.stringify(taskResult).substring(0, 200)
    );
    if (!taskResult?.task?.workflow_instance_id) {
      console.log(`[Workflow] Task ${taskId} not part of a workflow, skipping`);
      return; // Not part of a workflow
    }

    const task = taskResult.task;
    const instanceId = task.workflow_instance_id;
    console.log(
      `[Workflow] Completing step for instance ${instanceId}, task status: ${task.status}`
    );

    // Get instance
    const instanceResult = await workflowInstances.get(instanceId);
    if (!instanceResult?.instance) {
      console.error(`[Workflow] Instance ${instanceId} not found`);
      return;
    }

    const instance = instanceResult.instance;

    // Parse steps
    let steps = [];
    try {
      steps =
        typeof instance.template_steps === 'string'
          ? JSON.parse(instance.template_steps)
          : instance.template_steps || [];
    } catch (e) {
      console.error('[Workflow] Failed to parse template steps:', e);
      return;
    }

    // Complete current step
    const currentStepIndex = instance.current_step_index || 0;
    console.log(
      `[Workflow] Current step index: ${currentStepIndex}, total steps: ${steps.length}`
    );

    // Capture output URIs from task record
    let outputUris = [];
    try {
      outputUris = task.output_uris
        ? typeof task.output_uris === 'string'
          ? JSON.parse(task.output_uris)
          : task.output_uris
        : [];
    } catch {
      /* ignore parse errors */
    }

    console.log(
      `[Workflow] Step output URIs: ${outputUris.length > 0 ? outputUris.join(', ') : 'none'}`
    );

    // Store step results with output URIs for trust gate access
    const currentStep = steps[currentStepIndex];
    if (currentStep) {
      try {
        const existingResults =
          typeof instance.step_results === 'string'
            ? JSON.parse(instance.step_results)
            : instance.step_results || {};

        existingResults[currentStep.id] = {
          status: 'complete',
          completed_at: new Date().toISOString(),
          output_uris: outputUris,
          task_id: taskId,
        };

        await workflowInstances.update(instanceId, {
          step_results: JSON.stringify(existingResults),
        });
      } catch (e) {
        console.warn('[Workflow] Failed to update step results:', e);
      }
    }

    await workflowInstances.completeStep(instanceId, {
      steps,
      step_id: task.workflow_step_id,
      task_id: taskId,
      status: 'complete',
      completed_at: new Date().toISOString(),
      output_uris: outputUris,
    });

    // Advance to next step (via helper for future branching/conditions)
    const nextStepIndex = getNextStep(instance, steps, currentStepIndex);
    if (nextStepIndex !== null && nextStepIndex < steps.length) {
      console.log(
        `[Workflow] Advancing from step ${currentStepIndex + 1} to step ${nextStepIndex + 1}`
      );
      await executeStep(instanceId, nextStepIndex);
    } else {
      console.log(
        `[Workflow] Instance ${instanceId} completed all ${steps.length} steps`
      );
    }
  } catch (e) {
    console.error('[Workflow] On task complete error:', e);
  }
}

/**
 * Determine next step index after completing a step.
 * Currently sequential; designed as the extension point for
 * future condition evaluation, parallel step groups, and branching.
 * @param {object} instance - Workflow instance
 * @param {Array} steps - Step definitions array
 * @param {number} completedStepIndex - Index of the just-completed step
 * @returns {number|null} - Next step index, or null if workflow is done
 */
export function getNextStep(instance, steps, completedStepIndex) {
  // Future: evaluate step.condition, step.parallel, step.wait_for here
  const next = completedStepIndex + 1;
  return next < steps.length ? next : null;
}

/**
 * Resume a workflow after trust gate approval.
 * Called by the trust approval handler.
 * @param {string} instanceId - Workflow instance ID
 * @returns {Promise<object>} - Result of resumption
 */
export async function resumeWorkflow(instanceId) {
  console.log(`[Workflow] Resuming workflow: ${instanceId}`);

  try {
    // Get current instance
    const instanceResult = await workflowInstances.get(instanceId);
    if (!instanceResult?.instance) {
      console.error(`[Workflow] Instance ${instanceId} not found`);
      return { error: 'Instance not found' };
    }

    const instance = instanceResult.instance;
    if (instance.status !== 'awaiting_approval') {
      console.warn(
        `[Workflow] Instance ${instanceId} not awaiting approval (status: ${instance.status})`
      );
      return {
        error: `Instance not awaiting approval (status: ${instance.status})`,
      };
    }

    // Parse pending gate to get step info
    let pendingGate = null;
    try {
      pendingGate =
        typeof instance.pending_gate === 'string'
          ? JSON.parse(instance.pending_gate)
          : instance.pending_gate;
    } catch (e) {
      console.warn('[Workflow] Could not parse pending_gate:', e);
    }

    // Mark the trust gate step as complete in step_results
    if (pendingGate?.step_id) {
      try {
        const existingResults =
          typeof instance.step_results === 'string'
            ? JSON.parse(instance.step_results)
            : instance.step_results || {};

        existingResults[pendingGate.step_id] = {
          status: 'complete',
          completed_at: new Date().toISOString(),
          approved: true,
          output_uris: pendingGate.output_uris || [],
        };

        await workflowInstances.update(instanceId, {
          step_results: JSON.stringify(existingResults),
        });
      } catch (e) {
        console.warn('[Workflow] Failed to update step results on resume:', e);
      }
    }

    // Clear the gate and resume
    await workflowInstances.update(instanceId, {
      status: 'running',
      pending_gate: null,
    });

    console.log(
      `[Workflow] Instance ${instanceId} resumed, advancing to next step`
    );

    // Advance to next step (current step index is the trust gate step)
    const currentStepIndex = instance.current_step_index || 0;

    // Parse steps
    let steps = [];
    try {
      steps =
        typeof instance.template_steps === 'string'
          ? JSON.parse(instance.template_steps)
          : instance.template_steps || [];
    } catch (e) {
      console.error('[Workflow] Failed to parse template steps:', e);
      return { error: 'Failed to parse steps' };
    }

    const nextStepIndex = getNextStep(instance, steps, currentStepIndex);
    if (nextStepIndex !== null && nextStepIndex < steps.length) {
      await executeStep(instanceId, nextStepIndex);
      return { success: true, status: 'resumed', next_step: nextStepIndex };
    } else {
      console.log(`[Workflow] Instance ${instanceId} has no more steps`);
      return { success: true, status: 'completed' };
    }
  } catch (e) {
    console.error('[Workflow] Resume workflow error:', e);
    return { error: e.message };
  }
}

/**
 * Get workflow progress summary
 * @param {object} instance - Workflow instance
 * @returns {object} - Progress summary
 */
export function getProgress(instance) {
  try {
    const steps =
      typeof instance.template_steps === 'string'
        ? JSON.parse(instance.template_steps)
        : instance.template_steps || [];

    const stepResults =
      typeof instance.step_results === 'string'
        ? JSON.parse(instance.step_results)
        : instance.step_results || {};

    const totalSteps = steps.length;
    const completedSteps = Object.values(stepResults).filter(
      (r) => r.status === 'complete'
    ).length;
    const progress =
      totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

    return {
      total: totalSteps,
      completed: completedSteps,
      current: instance.current_step_index || 0,
      progress,
      remaining: totalSteps - completedSteps,
    };
  } catch (e) {
    return { total: 0, completed: 0, current: 0, progress: 0, remaining: 0 };
  }
}

/**
 * Seed system workflows on first run
 * This would be called during app initialization
 */
export async function seedSystemWorkflows() {
  const WORKFLOW_FILES = [
    '/agents/workflows/system-workflows.json',
    '/agents/workflows/video-auto-pipeline.json',
    '/agents/workflows/b2b-outreach-system.json',
    '/agents/workflows/competition-batch-submit.json',
    '/agents/workflows/inbound-management.json',
    '/agents/workflows/scraping-pipeline.json',
    '/agents/workflows/quick-video.json',
  ];

  try {
    // Always re-seed system workflows (upsert handles duplicates)
    // This ensures templates are updated when new fields (like inputs) are added
    let seeded = 0;
    for (const file of WORKFLOW_FILES) {
      try {
        const response = await fetch(file);
        if (!response.ok) continue;
        const data = await response.json();
        for (const wf of data.workflows || []) {
          await workflowsApi.create({ ...wf, is_system: true });
          seeded++;
        }
      } catch (e) {
        console.warn('[Workflow] Failed to load', file, e.message);
      }
    }

    if (seeded > 0) {
      console.log(`[Workflow] Seeded/updated ${seeded} system workflow(s)`);
    } else {
      console.log('[Workflow] No system workflows found');
    }
  } catch (e) {
    console.error('[Workflow] Failed to seed workflows:', e);
  }
}

/**
 * Format execution log for display
 * @param {string} logText - Raw execution log
 * @returns {array} - Formatted log entries
 */
export function formatExecutionLog(logText) {
  if (!logText) return [];

  return logText
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      // Parse timestamp: 2026-03-15T10:30:00Z: Message
      const match = line.match(
        /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z):\s*(.+)$/
      );
      if (match) {
        return {
          timestamp: match[1],
          message: match[2],
          time: new Date(match[1]).toLocaleTimeString(),
        };
      }
      return { message: line, time: null };
    });
}

export default {
  startWorkflow,
  executeStep,
  onTaskComplete,
  getProgress,
  seedSystemWorkflows,
  formatExecutionLog,
};

// Re-export generic workflow runner functions (S1-01)
export {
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
} from './genericWorkflowRunner.js';
