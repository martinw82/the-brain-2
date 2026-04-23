/**
 * Workflow Runner (Phase 5.5)
 * Start and monitor workflow executions
 */

import { useState, useEffect } from 'react';
import {
  workflows,
  workflowInstances,
  tasks,
  projects as projectsApi,
} from '../api.js';
import {
  startWorkflow,
  onTaskComplete,
  getProgress,
  formatExecutionLog,
} from '../workflows.js';
import WorkerStatusPanel from './WorkerStatusPanel.jsx';

const C = {
  bg: '#070b14',
  surface: '#0a0f1e',
  border: '#0f1e3a',
  blue: '#1a4fd6',
  blue2: '#3b82f6',
  green: '#10b981',
  amber: '#f59e0b',
  red: '#ef4444',
  purple: '#6366f1',
  text: '#cbd5e1',
  muted: '#475569',
  dim: '#334155',
};

const S = {
  card: (hi, col) => ({
    background: C.surface,
    border: `1px solid ${hi ? col || C.blue : C.border}`,
    borderRadius: 8,
    padding: '14px 18px',
    marginBottom: 10,
  }),
  label: (col) => ({
    fontSize: 9,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: col || C.dim,
    marginBottom: 8,
    display: 'block',
  }),
  btn: (v = 'primary', c) => ({
    background:
      v === 'primary' ? c || C.blue : v === 'ghost' ? 'transparent' : '#0d1424',
    border: v === 'ghost' ? `1px solid ${C.border}` : 'none',
    color: v === 'success' ? C.green : v === 'danger' ? C.red : '#e2e8f0',
    borderRadius: 5,
    padding: '5px 12px',
    fontSize: 10,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    cursor: 'pointer',
    fontFamily: "'JetBrains Mono',monospace",
  }),
  badge: (c) => ({
    fontSize: 9,
    padding: '2px 6px',
    borderRadius: 3,
    background: `${c}18`,
    color: c,
    border: `1px solid ${c}35`,
    letterSpacing: '0.09em',
    fontWeight: 700,
  }),
};

const STATUS_COLORS = {
  pending: C.dim,
  running: C.blue,
  paused: C.amber,
  completed: C.green,
  failed: C.red,
  aborted: C.red,
  waiting_for_worker: C.amber,
};

export default function WorkflowRunner({ projectId, project, agents }) {
  const [templates, setTemplates] = useState([]);
  const [instances, setInstances] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [activeInstance, setActiveInstance] = useState(null);
  const [showStartModal, setShowStartModal] = useState(false);
  const [allProjects, setAllProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId);
  const [modalStep, setModalStep] = useState(1); // 1=pick workflow, 2=fill inputs
  const [inputValues, setInputValues] = useState({});
  const [pendingGates, setPendingGates] = useState([]);

  useEffect(() => {
    loadData();
    setSelectedProjectId(projectId);
  }, [projectId]);

  useEffect(() => {
    if (showStartModal) {
      setModalStep(1);
      setSelectedTemplate(null);
      setInputValues({});
      projectsApi.list().then((res) => {
        const projects = res?.projects || [];
        setAllProjects(projects);
        if (!selectedProjectId && projects.length > 0) {
          setSelectedProjectId(projects[0].id);
        }
      });
    }
  }, [showStartModal, selectedProjectId]);

  // Load pending trust gates on mount only (separate from loadData to avoid rate limits)
  const loadGates = async () => {
    try {
      const taskRes = await tasks.list({ assignee_type: 'human' });
      const allTasks = taskRes?.tasks || [];
      const pendingTasks = allTasks.filter(
        (t) =>
          t.workflow_instance_id &&
          t.status !== 'complete' &&
          t.status !== 'cancelled'
      );

      // Enrich tasks with workflow instance data to get output file links
      const enrichedTasks = await Promise.all(
        pendingTasks.map(async (task) => {
          try {
            const instRes = await workflowInstances.get(
              task.workflow_instance_id
            );
            const instance = instRes?.instance;
            if (instance?.pending_gate) {
              const gateData =
                typeof instance.pending_gate === 'string'
                  ? JSON.parse(instance.pending_gate)
                  : instance.pending_gate;
              return { ...task, gateData };
            }
          } catch (e) {
            console.warn(
              '[WorkflowRunner] Failed to load instance for task:',
              task.id
            );
          }
          return task;
        })
      );

      setPendingGates(enrichedTasks);
    } catch (e) {
      console.warn('Failed to load pending gates:', e);
    }
  };
  useEffect(() => {
    loadGates();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load templates
      const tmplRes = await workflows.list();
      setTemplates(tmplRes?.templates || []);

      // Load instances for this project
      if (projectId) {
        const instRes = await workflowInstances.list({ project_id: projectId });
        setInstances(instRes?.instances || []);
      }
    } catch (e) {
      console.error('Failed to load workflows:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTemplate = (template) => {
    setSelectedTemplate(template);
    // Parse inputs from template
    const inputs = (() => {
      try {
        const rawInputs = template.inputs;
        console.log(
          '[WorkflowRunner] Raw template.inputs:',
          rawInputs,
          'type:',
          typeof rawInputs
        );
        return typeof rawInputs === 'string'
          ? JSON.parse(rawInputs)
          : rawInputs || [];
      } catch (e) {
        console.error('[WorkflowRunner] Failed to parse inputs:', e);
        return [];
      }
    })();
    console.log(
      '[WorkflowRunner] Template selected:',
      template.id,
      'inputs:',
      inputs
    );
    if (inputs.length === 0) {
      // No inputs needed — start immediately
      console.log('[WorkflowRunner] No inputs needed, starting immediately');
      handleStart(template.id, {});
    } else {
      // Show input form
      console.log(
        '[WorkflowRunner] Showing input form for',
        inputs.length,
        'fields'
      );
      setModalStep(2);
    }
  };

  const handleStart = async (templateId, inputs) => {
    const targetProjectId = selectedProjectId || projectId;

    if (!targetProjectId) {
      showToast('⚠ Please select a project first');
      return;
    }

    try {
      // Build brief string from inputs for the agent
      const briefParts = Object.entries(inputs)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`);
      const brief = briefParts.join('\n');

      const result = await startWorkflow(templateId, targetProjectId, brief);
      if (result.success) {
        showToast(
          `✓ Workflow started: ${result.instance.template_name || result.instance.id}`
        );
        setShowStartModal(false);
        setModalStep(1);
        setSelectedTemplate(null);
        setInputValues({});
        await loadData();
        setActiveInstance(result.instance);
      } else {
        showToast(`✗ Failed to start: ${result.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error('Failed to start workflow:', e);
      showToast(`✗ Failed to start: ${e.message || 'Unknown error'}`);
    }
  };

  const handleControl = async (instanceId, action) => {
    try {
      let result;
      switch (action) {
        case 'pause':
          result = await workflowInstances.pause(instanceId);
          break;
        case 'resume':
          result = await workflowInstances.resume(instanceId);
          break;
        case 'abort':
          result = await workflowInstances.abort(instanceId);
          break;
        case 'delete':
          if (!confirm('Delete this workflow instance? This cannot be undone.'))
            return;
          result = await workflowInstances.delete(instanceId);
          break;
      }
      if (result?.success) {
        await loadData();
        if (action === 'delete' && activeInstance?.id === instanceId) {
          setActiveInstance(null);
        }
      }
    } catch (e) {
      console.error('Workflow control error:', e);
    }
  };

  const runningInstances = instances.filter((i) =>
    ['pending', 'running', 'paused'].includes(i.status)
  );
  const completedInstances = instances.filter((i) =>
    ['completed', 'failed', 'aborted'].includes(i.status)
  );

  return (
    <div>
      {/* Header */}
      <div
        style={{
          ...S.card(true),
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={S.label(C.blue2)}>⚙️ Workflows</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={S.btn('ghost')} onClick={loadData}>
            ↻ Refresh
          </button>
          <button
            style={S.btn('primary')}
            onClick={() => setShowStartModal(true)}
          >
            + Start Workflow
          </button>
        </div>
      </div>

      {/* Trust Gates — Pending Approvals (always visible) */}
      {pendingGates.length > 0 && (
        <div
          style={{
            ...S.card(false),
            borderColor: C.amber,
            background: C.amber + '08',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <span style={S.label(C.amber)}>
              Pending Approvals ({pendingGates.length})
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                style={{ ...S.btn('ghost'), fontSize: 8, padding: '2px 8px' }}
                onClick={loadGates}
              >
                Refresh
              </button>
              <button
                style={{
                  ...S.btn('ghost'),
                  fontSize: 8,
                  padding: '2px 8px',
                  color: C.red,
                }}
                onClick={async () => {
                  try {
                    // Clean up orphan tasks
                    await fetch(
                      '/api/data?resource=tasks&action=cleanup-orphans',
                      {
                        method: 'DELETE',
                        headers: {
                          Authorization:
                            'Bearer ' + localStorage.getItem('brain_token'),
                        },
                      }
                    );
                    // Clean up stale workflow instances (orphaned approvals)
                    const staleRes = await fetch(
                      '/api/data?resource=workflow-instances&action=cleanup-stale',
                      {
                        method: 'DELETE',
                        headers: {
                          Authorization:
                            'Bearer ' + localStorage.getItem('brain_token'),
                        },
                      }
                    );
                    const staleData = await staleRes.json();
                    const totalCleaned = staleData.deleted || 0;
                    showToast(`Cleaned ${totalCleaned} orphan approval(s)`);
                    await loadGates();
                    await loadData();
                    // Notify parent to refresh trust panel
                    if (window.refreshTrustPanel) {
                      window.refreshTrustPanel();
                    }
                  } catch (e) {
                    showToast(`Error: ${e.message}`);
                  }
                }}
              >
                Clean Orphans
              </button>
            </div>
          </div>
          {pendingGates.map((gate) => (
            <div
              key={gate.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                padding: '8px 10px',
                borderBottom: `1px solid ${C.border}`,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, color: C.text, fontWeight: 600 }}>
                  {gate.title}
                </div>
                <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
                  {gate.description?.substring(0, 80)}...
                </div>
                <div style={{ fontSize: 8, color: C.dim, marginTop: 2 }}>
                  Instance: {gate.workflow_instance_id}
                </div>
                {/* Output Files */}
                {gate.gateData?.output_uris &&
                  gate.gateData.output_uris.length > 0 && (
                    <div style={{ marginTop: 6 }}>
                      <div
                        style={{ fontSize: 8, color: C.dim, marginBottom: 2 }}
                      >
                        Files to review:
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        {gate.gateData.output_uris.map((uri, idx) => {
                          const match = uri.match(
                            /^brain:\/\/project\/[^/]+\/file\/(.+)$/
                          );
                          const filePath = match ? match[1] : uri;
                          const displayName = filePath.split('/').pop();
                          return (
                            <div
                              key={idx}
                              onClick={() => {
                                // Navigate to file in project
                                if (match && gate.project_id) {
                                  window.dispatchEvent(
                                    new CustomEvent('navigate-to-file', {
                                      detail: {
                                        projectId: gate.project_id,
                                        filePath,
                                      },
                                    })
                                  );
                                }
                              }}
                              style={{
                                fontSize: 9,
                                color: C.blue2,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                              title={filePath}
                            >
                              <span>📄</span>
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {displayName}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  style={{
                    ...S.btn('primary'),
                    background: C.green,
                    fontSize: 9,
                    padding: '4px 12px',
                  }}
                  onClick={async () => {
                    try {
                      await fetch(
                        `/api/data?resource=tasks&id=${gate.id}&action=complete`,
                        {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization:
                              'Bearer ' + localStorage.getItem('brain_token'),
                          },
                          body: JSON.stringify({
                            result_summary: 'Approved by user',
                          }),
                        }
                      );
                      await onTaskComplete(gate.id);
                      showToast('✓ Approved');
                      await loadGates();
                      await loadData();
                    } catch (e) {
                      showToast(`✗ Error: ${e.message}`);
                    }
                  }}
                >
                  ✓ Approve
                </button>
                <button
                  style={{
                    ...S.btn('ghost'),
                    color: C.red,
                    fontSize: 9,
                    padding: '4px 12px',
                  }}
                  onClick={async () => {
                    try {
                      await fetch(
                        `/api/data?resource=tasks&id=${gate.id}&action=block`,
                        {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization:
                              'Bearer ' + localStorage.getItem('brain_token'),
                          },
                          body: JSON.stringify({
                            reason: 'Rejected by user',
                          }),
                        }
                      );
                      showToast('Rejected');
                      await loadGates();
                      await loadData();
                    } catch (e) {
                      showToast(`✗ Error: ${e.message}`);
                    }
                  }}
                >
                  ✕ Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Running Instances */}
      {runningInstances.length > 0 && (
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>
            Running ({runningInstances.length})
          </span>
          {runningInstances.map((instance) => {
            const progress = getProgress(instance);
            return (
              <div
                key={instance.id}
                onClick={() => setActiveInstance(instance)}
                style={{
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: 12,
                  marginBottom: 8,
                  cursor: 'pointer',
                  background:
                    activeInstance?.id === instance.id
                      ? C.blue + '10'
                      : 'transparent',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                  >
                    <span style={{ fontSize: 16 }}>
                      {instance.template_icon}
                    </span>
                    <div>
                      <div
                        style={{ fontSize: 11, color: C.text, fontWeight: 600 }}
                      >
                        {instance.template_name}
                      </div>
                      <div style={{ fontSize: 8, color: C.dim }}>
                        Step {progress.current + 1} of {progress.total}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                  >
                    <span
                      style={S.badge(STATUS_COLORS[instance.status] || C.dim)}
                    >
                      {instance.status}
                    </span>
                    {instance.status === 'running' && (
                      <button
                        style={{
                          ...S.btn('ghost'),
                          fontSize: 8,
                          padding: '2px 6px',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleControl(instance.id, 'pause');
                        }}
                      >
                        ⏸
                      </button>
                    )}
                    {instance.status === 'paused' && (
                      <button
                        style={{
                          ...S.btn('ghost'),
                          fontSize: 8,
                          padding: '2px 6px',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleControl(instance.id, 'resume');
                        }}
                      >
                        ▶
                      </button>
                    )}
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 8,
                        padding: '2px 6px',
                        color: C.red,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleControl(instance.id, 'abort');
                      }}
                    >
                      ✕
                    </button>
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 8,
                        padding: '2px 6px',
                        color: C.red,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleControl(instance.id, 'delete');
                      }}
                      title="Delete instance"
                    >
                      🗑
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{ marginTop: 8 }}>
                  <div
                    style={{
                      height: 4,
                      background: C.border,
                      borderRadius: 2,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${progress.progress}%`,
                        background:
                          instance.status === 'paused' ? C.amber : C.blue,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: 8,
                      color: C.dim,
                      marginTop: 4,
                      textAlign: 'right',
                    }}
                  >
                    {progress.progress}%
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Worker Status Panel */}
      <WorkerStatusPanel projectId={projectId} />

      {/* Active Instance Detail */}
      {activeInstance && (
        <WorkflowInstanceDetail
          instance={activeInstance}
          agents={agents}
          onClose={() => setActiveInstance(null)}
        />
      )}

      {/* Completed Instances */}
      {completedInstances.length > 0 && (
        <div style={S.card(false)}>
          <span style={S.label(C.dim)}>
            History ({completedInstances.length})
          </span>
          <div style={{ maxHeight: 200, overflow: 'auto' }}>
            {completedInstances.map((instance) => (
              <div
                key={instance.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 0',
                  borderBottom: `1px solid ${C.border}`,
                  opacity: 0.7,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>{instance.template_icon}</span>
                  <div>
                    <span style={{ fontSize: 10, color: C.text }}>
                      {instance.template_name}
                    </span>
                    <div style={{ fontSize: 7, color: C.dim }}>
                      {instance.id}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      ...S.badge(STATUS_COLORS[instance.status] || C.dim),
                      fontSize: 8,
                    }}
                  >
                    {instance.status}
                  </span>
                  <button
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 8,
                      padding: '2px 6px',
                      color: C.red,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleControl(instance.id, 'delete');
                    }}
                    title="Delete instance"
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Start Modal */}
      {showStartModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            zIndex: 400,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: C.surface,
              border: `1px solid ${C.blue}`,
              borderRadius: 12,
              width: 480,
              maxWidth: '90vw',
              maxHeight: '80vh',
              overflow: 'auto',
              padding: 20,
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
                {modalStep === 1
                  ? 'Start Workflow'
                  : `Configure: ${selectedTemplate?.name || 'Workflow'}`}
              </span>
              <button
                style={S.btn('ghost')}
                onClick={() => setShowStartModal(false)}
              >
                ✕
              </button>
            </div>

            {/* Step 1: Select workflow */}
            {modalStep === 1 && (
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                {templates.map((template) => {
                  let steps = [];
                  try {
                    steps =
                      typeof template.steps === 'string'
                        ? JSON.parse(template.steps)
                        : template.steps || [];
                  } catch (e) {}

                  let inputs = [];
                  try {
                    inputs =
                      typeof template.inputs === 'string'
                        ? JSON.parse(template.inputs)
                        : template.inputs || [];
                  } catch (e) {}

                  return (
                    <div
                      key={template.id}
                      onClick={() => handleSelectTemplate(template)}
                      style={{
                        border: `1px solid ${C.border}`,
                        borderRadius: 6,
                        padding: 12,
                        cursor: 'pointer',
                        background: 'transparent',
                        transition: 'all 0.2s',
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.borderColor = C.blue)
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.borderColor = C.border)
                      }
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 24 }}>{template.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div
                            style={{
                              fontSize: 12,
                              color: C.text,
                              fontWeight: 600,
                            }}
                          >
                            {template.name}
                            {template.is_system && (
                              <span
                                style={{
                                  ...S.badge(C.purple),
                                  marginLeft: 8,
                                  fontSize: 8,
                                }}
                              >
                                SYSTEM
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 9,
                              color: C.muted,
                              marginTop: 2,
                            }}
                          >
                            {template.description}
                          </div>
                          <div
                            style={{ fontSize: 8, color: C.dim, marginTop: 4 }}
                          >
                            {steps.length} steps •{' '}
                            {steps.filter((s) => s.auto_assign).length}{' '}
                            auto-assigned
                            {inputs.length > 0 &&
                              ` • ${inputs.length} input(s) needed`}
                          </div>
                        </div>
                        <span style={{ fontSize: 16, color: C.blue }}>→</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Step 2: Fill in workflow inputs */}
            {modalStep === 2 && selectedTemplate && (
              <div>
                {/* Back button */}
                <button
                  style={{ ...S.btn('ghost'), marginBottom: 12, fontSize: 9 }}
                  onClick={() => setModalStep(1)}
                >
                  ← Back to workflows
                </button>

                {/* Project selector */}
                <div style={{ marginBottom: 12 }}>
                  <label
                    style={{
                      fontSize: 10,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 4,
                    }}
                  >
                    Project
                  </label>
                  <select
                    value={selectedProjectId || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      fontSize: 12,
                      background: C.bg,
                      color: C.text,
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      outline: 'none',
                    }}
                  >
                    {allProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dynamic input fields */}
                {(() => {
                  let inputs = [];
                  try {
                    inputs =
                      typeof selectedTemplate.inputs === 'string'
                        ? JSON.parse(selectedTemplate.inputs)
                        : selectedTemplate.inputs || [];
                  } catch (e) {}
                  return inputs;
                })().map((input) => (
                  <div key={input.key} style={{ marginBottom: 12 }}>
                    <label
                      style={{
                        fontSize: 10,
                        color: input.required ? C.amber : C.dim,
                        display: 'block',
                        marginBottom: 4,
                      }}
                    >
                      {input.label}
                      {input.required && ' *'}
                    </label>
                    {input.type === 'textarea' ? (
                      <textarea
                        value={inputValues[input.key] || ''}
                        onChange={(e) =>
                          setInputValues((prev) => ({
                            ...prev,
                            [input.key]: e.target.value,
                          }))
                        }
                        placeholder={input.placeholder || ''}
                        rows={3}
                        style={{
                          width: '100%',
                          padding: '6px 8px',
                          fontSize: 12,
                          background: C.bg,
                          color: C.text,
                          border: `1px solid ${C.border}`,
                          borderRadius: 6,
                          outline: 'none',
                          boxSizing: 'border-box',
                          resize: 'vertical',
                          fontFamily: 'inherit',
                        }}
                      />
                    ) : (
                      <input
                        type="text"
                        value={inputValues[input.key] || ''}
                        onChange={(e) =>
                          setInputValues((prev) => ({
                            ...prev,
                            [input.key]: e.target.value,
                          }))
                        }
                        placeholder={input.placeholder || ''}
                        style={{
                          width: '100%',
                          padding: '6px 8px',
                          fontSize: 12,
                          background: C.bg,
                          color: C.text,
                          border: `1px solid ${C.border}`,
                          borderRadius: 6,
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    )}
                  </div>
                ))}

                {/* Start button */}
                <button
                  style={{
                    ...S.btn('primary'),
                    width: '100%',
                    padding: '10px',
                    marginTop: 8,
                  }}
                  onClick={() => handleStart(selectedTemplate.id, inputValues)}
                >
                  Start {selectedTemplate.name}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Instance detail view
function WorkflowInstanceDetail({ instance, agents, onClose }) {
  const [logEntries, setLogEntries] = useState([]);

  useEffect(() => {
    setLogEntries(formatExecutionLog(instance.execution_log));
  }, [instance.execution_log]);

  let steps = [];
  try {
    steps =
      typeof instance.template_steps === 'string'
        ? JSON.parse(instance.template_steps)
        : instance.template_steps || [];
  } catch (e) {}

  const stepResults =
    typeof instance.step_results === 'string'
      ? JSON.parse(instance.step_results)
      : instance.step_results || {};

  const progress = getProgress(instance);

  return (
    <div style={S.card(true)}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 24 }}>{instance.template_icon}</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>
              {instance.template_name}
            </div>
            <div style={{ fontSize: 8, color: C.dim }}>{instance.id}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            style={{ ...S.btn('ghost'), fontSize: 9 }}
            onClick={() => window.location.reload()}
            title="Refresh"
          >
            Refresh
          </button>
          <button style={S.btn('ghost')} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      {/* Progress */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 9,
            color: C.dim,
            marginBottom: 4,
          }}
        >
          <span>Progress</span>
          <span>
            {progress.completed} / {progress.total} steps
          </span>
        </div>
        <div
          style={{
            height: 6,
            background: C.border,
            borderRadius: 3,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progress.progress}%`,
              background: instance.status === 'paused' ? C.amber : C.green,
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Steps */}
      <div style={{ marginBottom: 16 }}>
        <span style={S.label()}>Steps</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {steps.map((step, idx) => {
            const result = stepResults[`step_${step.id}`];
            const isCurrent = idx === instance.current_step_index;
            const isComplete = result?.status === 'complete';
            const isPending = idx > instance.current_step_index;
            const isWaitingForWorker =
              isCurrent &&
              step.worker_required &&
              instance.status === 'waiting_for_worker';

            return (
              <div
                key={step.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 5,
                  background: isCurrent
                    ? isWaitingForWorker
                      ? C.amber + '15'
                      : C.blue + '15'
                    : 'transparent',
                  border: `1px solid ${isCurrent ? (isWaitingForWorker ? C.amber : C.blue) : C.border}`,
                  opacity: isPending ? 0.5 : 1,
                }}
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: isComplete
                      ? C.green
                      : isCurrent
                        ? isWaitingForWorker
                          ? C.amber
                          : C.blue
                        : C.border,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    color: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {isComplete ? '✓' : isWaitingForWorker ? '⏳' : idx + 1}
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 10,
                      color: C.text,
                      fontWeight: isCurrent ? 600 : 400,
                    }}
                  >
                    {step.label}
                    {isWaitingForWorker && (
                      <span style={{ color: C.amber, marginLeft: 8 }}>
                        (Waiting for worker...)
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
                    {step.sop}
                  </div>
                  {step.capability && (
                    <div style={{ fontSize: 8, color: C.blue2, marginTop: 4 }}>
                      Needs: {step.capability}
                      {step.auto_assign && ' • Auto-assign'}
                      {step.worker_required && ' • Worker required'}
                    </div>
                  )}

                  {/* Output files for completed steps */}
                  {isComplete && result?.output_uris?.length > 0 && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: '6px 8px',
                        background: C.green + '10',
                        borderRadius: 4,
                        border: `1px solid ${C.green}20`,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 8,
                          color: C.green,
                          fontWeight: 600,
                          marginBottom: 4,
                        }}
                      >
                        Files Created ({result.output_uris.length})
                      </div>
                      {result.output_uris.map((uri, i) => (
                        <div
                          key={i}
                          style={{
                            fontSize: 9,
                            color: C.text,
                            fontFamily: 'monospace',
                          }}
                        >
                          {uri.split('/file/')[1] || uri}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Human approval buttons for trust gates */}
                  {isCurrent &&
                    !isComplete &&
                    (step.trust_gate || step.assignee === 'human') && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '10px 12px',
                          background: C.amber + '10',
                          border: `1px solid ${C.amber}40`,
                          borderRadius: 6,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 10,
                            color: C.amber,
                            fontWeight: 600,
                            marginBottom: 8,
                          }}
                        >
                          Review Required — approve to continue workflow
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            style={{
                              ...S.btn('primary'),
                              background: C.green,
                              padding: '6px 16px',
                            }}
                            onClick={async () => {
                              try {
                                // Find the task for this step
                                const taskRes = await tasks.list({
                                  workflow_instance_id: instance.id,
                                  workflow_step_id: step.id,
                                });
                                const stepTask = taskRes?.tasks?.[0];
                                if (!stepTask) {
                                  showToast('No task found for this step');
                                  return;
                                }
                                // Mark task as complete via action endpoint
                                await fetch(
                                  `/api/data?resource=tasks&id=${stepTask.id}&action=complete`,
                                  {
                                    method: 'PUT',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization:
                                        'Bearer ' +
                                        localStorage.getItem('brain_token'),
                                    },
                                    body: JSON.stringify({
                                      result_summary: 'Approved by user',
                                    }),
                                  }
                                );
                                await onTaskComplete(stepTask.id);
                                showToast('✓ Step approved, advancing...');
                                window.location.reload();
                              } catch (e) {
                                showToast(`✗ Error: ${e.message}`);
                              }
                            }}
                          >
                            ✓ Approve
                          </button>
                          <button
                            style={{
                              ...S.btn('ghost'),
                              color: C.red,
                              border: `1px solid ${C.red}40`,
                              padding: '6px 16px',
                            }}
                            onClick={async () => {
                              try {
                                const taskRes = await tasks.list({
                                  workflow_instance_id: instance.id,
                                  workflow_step_id: step.id,
                                });
                                const stepTask = taskRes?.tasks?.[0];
                                if (!stepTask) {
                                  showToast('No task found for this step');
                                  return;
                                }
                                await fetch(
                                  `/api/data?resource=tasks&id=${stepTask.id}&action=block`,
                                  {
                                    method: 'PUT',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization:
                                        'Bearer ' +
                                        localStorage.getItem('brain_token'),
                                    },
                                    body: JSON.stringify({
                                      reason: 'Rejected by user',
                                    }),
                                  }
                                );
                                showToast('Step rejected');
                                window.location.reload();
                              } catch (e) {
                                showToast(`✗ Error: ${e.message}`);
                              }
                            }}
                          >
                            ✕ Reject
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Execution Log */}
      <div>
        <span style={S.label()}>Execution Log</span>
        <div
          style={{
            background: C.bg,
            border: `1px solid ${C.border}`,
            borderRadius: 5,
            padding: 10,
            maxHeight: 250,
            overflow: 'auto',
            fontSize: 9,
            fontFamily: 'monospace',
          }}
        >
          {/* Step summary at top */}
          <div
            style={{
              marginBottom: 8,
              paddingBottom: 8,
              borderBottom: `1px solid ${C.border}`,
            }}
          >
            <div style={{ color: C.dim, marginBottom: 4 }}>
              Instance: {instance.id} | Status: {instance.status} | Step:{' '}
              {(instance.current_step_index || 0) + 1}/{steps.length}
            </div>
            {steps.map((step, idx) => {
              const result = stepResults[`step_${step.id}`];
              const done = result?.status === 'complete';
              const current = idx === instance.current_step_index;
              const isHuman =
                current &&
                (step.trust_gate || step.assignee === 'human') &&
                !done;
              const isActive = current && !done && !isHuman;
              return (
                <div
                  key={step.id}
                  style={{
                    marginBottom: 3,
                    color: done
                      ? C.green
                      : isHuman
                        ? C.amber
                        : isActive
                          ? C.blue
                          : C.dim,
                  }}
                >
                  {done ? '✓' : isHuman ? '⏸' : isActive ? '⟳' : '○'}{' '}
                  {step.label}
                  {result?.output_uris?.length > 0 &&
                    ` → ${result.output_uris.length} file(s)`}
                  {result?.completed_at &&
                    ` (${new Date(result.completed_at).toLocaleTimeString()})`}
                </div>
              );
            })}
          </div>

          {/* Generated log from step results */}
          {(() => {
            const generatedLog = [];
            for (const step of steps) {
              const result = stepResults[`step_${step.id}`];
              if (result) {
                const time = result.completed_at
                  ? new Date(result.completed_at).toLocaleTimeString()
                  : '';
                generatedLog.push({
                  time,
                  message: `Step "${step.label}" ${result.status}${result.output_uris?.length ? ` — ${result.output_uris.length} files created` : ''}`,
                  color: result.status === 'complete' ? C.green : C.amber,
                });
              }
            }

            // Show current executing step
            if (
              instance.status === 'running' &&
              steps[instance.current_step_index]
            ) {
              const curStep = steps[instance.current_step_index];
              generatedLog.push({
                time: new Date().toLocaleTimeString(),
                message: `Executing: "${curStep.label}" (${curStep.agent || 'human'})...`,
                color: C.blue,
              });
            }

            if (generatedLog.length === 0) {
              return (
                <span style={{ color: C.dim }}>
                  No execution data yet. Start a workflow to see progress.
                </span>
              );
            }

            return generatedLog.map((entry, i) => (
              <div key={i} style={{ marginBottom: 3, color: entry.color }}>
                {entry.time && (
                  <span style={{ color: C.dim }}>[{entry.time}] </span>
                )}
                {entry.message}
              </div>
            ));
          })()}
        </div>
      </div>
    </div>
  );
}

function showToast(msg) {
  // Use TheBrain's toast if available, otherwise console
  if (window.showToast) {
    window.showToast(msg);
  } else {
    console.log(msg);
  }
}
