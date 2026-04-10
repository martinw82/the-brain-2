/**
 * Workflow Builder (Phase 5)
 * Visual drag-drop workflow template editor
 */

import { useState, useEffect, useCallback } from 'react';
import { workflows } from '../api.js';
import WorkflowCanvas from './WorkflowCanvas.jsx';
import StepPropertiesPanel from './StepPropertiesPanel.jsx';
import WorkflowImportExport from './WorkflowImportExport.jsx';
import WorkflowInputsEditor from './WorkflowInputsEditor.jsx';
import EdgeEditor from './EdgeEditor.jsx';
import WorkflowVersionHistory from './WorkflowVersionHistory.jsx';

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
  input: () => ({
    width: '100%',
    padding: '8px 10px',
    fontSize: 12,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 6,
    outline: 'none',
    boxSizing: 'border-box',
  }),
};

const DEFAULT_TEMPLATE = {
  name: 'New Workflow',
  description: '',
  icon: '🔄',
  steps: [],
  inputs: [],
  edges: [],
  is_system: false,
  is_active: true,
};

const DEFAULT_STEP = () => ({
  id: `step-${Date.now()}`,
  label: 'New Step',
  description: '',
  agent: 'brain',
  capability: '',
  auto_assign: false,
  worker_required: false,
  trust_gate: false,
  sop: '',
});

export default function WorkflowBuilder({ projectId, project, agents }) {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [selectedStepId, setSelectedStepId] = useState(null);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [error, setError] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [leftPanelTab, setLeftPanelTab] = useState('details'); // 'details' | 'inputs'
  const [rightPanelTab, setRightPanelTab] = useState('properties'); // 'properties' | 'versions'
  const [refreshKey, setRefreshKey] = useState(0); // For version history refresh

  // Load templates on mount
  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workflows.list();
      const templateList = res?.templates || [];
      setTemplates(templateList);

      // Auto-select first template if none selected
      if (!selectedTemplate && templateList.length > 0) {
        setSelectedTemplate(templateList[0]);
      }
    } catch (e) {
      console.error('[WorkflowBuilder] Failed to load templates:', e);
      setError('Failed to load workflows: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTemplate = (template) => {
    if (unsavedChanges) {
      if (!confirm('You have unsaved changes. Discard them?')) {
        return;
      }
    }
    setSelectedTemplate(template);
    setSelectedStepId(null);
    setUnsavedChanges(false);
  };

  const handleCreateNew = () => {
    if (unsavedChanges) {
      if (!confirm('You have unsaved changes. Discard them?')) {
        return;
      }
    }
    const newTemplate = {
      ...DEFAULT_TEMPLATE,
      id: `workflow-${Date.now()}`,
    };
    setSelectedTemplate(newTemplate);
    setSelectedStepId(null);
    setUnsavedChanges(true);
  };

  const handleUpdateTemplate = useCallback((updates) => {
    setSelectedTemplate((prev) => ({
      ...prev,
      ...updates,
    }));
    setUnsavedChanges(true);
  }, []);

  const handleUpdateStep = useCallback((stepId, updates) => {
    setSelectedTemplate((prev) => {
      const steps = prev.steps.map((s) =>
        s.id === stepId ? { ...s, ...updates } : s
      );
      return { ...prev, steps };
    });
    setUnsavedChanges(true);
  }, []);

  const handleAddStep = () => {
    const newStep = DEFAULT_STEP();
    setSelectedTemplate((prev) => ({
      ...prev,
      steps: [...prev.steps, newStep],
    }));
    setSelectedStepId(newStep.id);
    setUnsavedChanges(true);
  };

  const handleDeleteStep = (stepId) => {
    if (!confirm('Delete this step?')) return;
    setSelectedTemplate((prev) => ({
      ...prev,
      steps: prev.steps.filter((s) => s.id !== stepId),
    }));
    if (selectedStepId === stepId) {
      setSelectedStepId(null);
    }
    setUnsavedChanges(true);
  };

  const handleReorderSteps = (newSteps) => {
    setSelectedTemplate((prev) => ({
      ...prev,
      steps: newSteps,
    }));
    setUnsavedChanges(true);
  };

  const handleSave = async () => {
    if (!selectedTemplate) return;

    setError(null);
    try {
      // Validate
      if (!selectedTemplate.name?.trim()) {
        setError('Workflow name is required');
        return;
      }
      if (!selectedTemplate.steps?.length) {
        setError('At least one step is required');
        return;
      }

      const templateData = {
        id: selectedTemplate.id,
        name: selectedTemplate.name,
        description: selectedTemplate.description || '',
        icon: selectedTemplate.icon || '🔄',
        steps: JSON.stringify(selectedTemplate.steps),
        inputs: JSON.stringify(selectedTemplate.inputs || []),
        edges: JSON.stringify(selectedTemplate.edges || []),
        is_system: selectedTemplate.is_system || false,
        is_active: selectedTemplate.is_active !== false,
      };

      // Check if new or existing
      const existing = templates.find((t) => t.id === selectedTemplate.id);

      if (existing) {
        await workflows.update(selectedTemplate.id, templateData);
      } else {
        await workflows.create(templateData);
      }

      setUnsavedChanges(false);
      await loadTemplates();
      showToast('✓ Workflow saved');
    } catch (e) {
      console.error('[WorkflowBuilder] Save failed:', e);
      setError('Failed to save: ' + e.message);
    }
  };

  const handleDelete = async () => {
    if (!selectedTemplate) return;
    if (
      !confirm(
        `Delete workflow "${selectedTemplate.name}"? This cannot be undone.`
      )
    ) {
      return;
    }

    setError(null);
    try {
      await workflows.delete(selectedTemplate.id);
      setSelectedTemplate(null);
      setSelectedStepId(null);
      setUnsavedChanges(false);
      await loadTemplates();
      showToast('✓ Workflow deleted');
    } catch (e) {
      console.error('[WorkflowBuilder] Delete failed:', e);
      setError('Failed to delete: ' + e.message);
    }
  };

  const handleImport = (importedTemplate) => {
    // Generate new ID to avoid conflicts
    const newTemplate = {
      ...importedTemplate,
      id: `workflow-${Date.now()}`,
    };
    setSelectedTemplate(newTemplate);
    setSelectedStepId(null);
    setUnsavedChanges(true);
    setShowImportModal(false);
    showToast('✓ Workflow imported - save to persist');
  };

  const handleExport = () => {
    if (!selectedTemplate) return;

    const exportData = {
      name: selectedTemplate.name,
      description: selectedTemplate.description,
      icon: selectedTemplate.icon,
      steps: selectedTemplate.steps,
      inputs: selectedTemplate.inputs,
      edges: selectedTemplate.edges,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTemplate.name.toLowerCase().replace(/\s+/g, '-')}-workflow.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('✓ Workflow exported');
  };

  const selectedStep =
    selectedTemplate?.steps?.find((s) => s.id === selectedStepId) || null;

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
        Loading workflows...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div
        style={{
          ...S.card(true),
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={S.label(C.blue2)}>⚙️ Workflow Builder</span>
          {templates.length > 0 && (
            <select
              style={{
                padding: '4px 8px',
                fontSize: 11,
                background: C.bg,
                color: C.text,
                border: `1px solid ${C.border}`,
                borderRadius: 4,
                cursor: 'pointer',
                minWidth: 180,
              }}
              value={selectedTemplate?.id || ''}
              onChange={(e) => {
                const template = templates.find((t) => t.id === e.target.value);
                if (template) handleSelectTemplate(template);
              }}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.icon || '🔄'} {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={S.btn('ghost')} onClick={loadTemplates}>
            ↻ Refresh
          </button>
          <button style={S.btn('primary')} onClick={handleCreateNew}>
            + New Workflow
          </button>
        </div>
      </div>

      {/* Error display */}
      {error && (
        <div
          style={{
            ...S.card(false),
            borderColor: C.red,
            background: C.red + '10',
            color: C.red,
            fontSize: 12,
          }}
        >
          {error}
          <button
            style={{ ...S.btn('ghost'), marginLeft: 10, fontSize: 10 }}
            onClick={() => setError(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Main content */}
      {selectedTemplate ? (
        <div style={{ display: 'flex', flex: 1, gap: 12, overflow: 'hidden' }}>
          {/* Left: Template settings */}
          <div
            style={{
              width: 280,
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {/* Tab navigation */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
              <button
                style={{
                  ...S.btn(leftPanelTab === 'details' ? 'primary' : 'ghost'),
                  flex: 1,
                }}
                onClick={() => setLeftPanelTab('details')}
              >
                Details
              </button>
              <button
                style={{
                  ...S.btn(leftPanelTab === 'inputs' ? 'primary' : 'ghost'),
                  flex: 1,
                }}
                onClick={() => setLeftPanelTab('inputs')}
              >
                Inputs
              </button>
            </div>

            {/* Tab content */}
            {leftPanelTab === 'details' ? (
              <div style={S.card(false)}>
                <span style={S.label(C.dim)}>Workflow Details</span>
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div>
                    <label
                      style={{
                        fontSize: 10,
                        color: C.dim,
                        display: 'block',
                        marginBottom: 4,
                      }}
                    >
                      Name
                    </label>
                    <input
                      style={S.input()}
                      value={selectedTemplate.name || ''}
                      onChange={(e) =>
                        handleUpdateTemplate({ name: e.target.value })
                      }
                      placeholder="Workflow name"
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: 10,
                        color: C.dim,
                        display: 'block',
                        marginBottom: 4,
                      }}
                    >
                      Description
                    </label>
                    <textarea
                      style={{
                        ...S.input(),
                        minHeight: 60,
                        resize: 'vertical',
                      }}
                      value={selectedTemplate.description || ''}
                      onChange={(e) =>
                        handleUpdateTemplate({ description: e.target.value })
                      }
                      placeholder="What does this workflow do?"
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: 10,
                        color: C.dim,
                        display: 'block',
                        marginBottom: 4,
                      }}
                    >
                      Icon
                    </label>
                    <input
                      style={{ ...S.input(), width: 60, textAlign: 'center' }}
                      value={selectedTemplate.icon || '🔄'}
                      onChange={(e) =>
                        handleUpdateTemplate({ icon: e.target.value })
                      }
                      placeholder="🔄"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div style={S.card(false)}>
                <WorkflowInputsEditor
                  inputs={selectedTemplate.inputs || []}
                  onChange={(inputs) => handleUpdateTemplate({ inputs })}
                />
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                style={{ ...S.btn('primary'), flex: 1 }}
                onClick={handleSave}
                disabled={!unsavedChanges}
              >
                {unsavedChanges ? 'Save' : 'Saved'}
              </button>
              <button style={S.btn('ghost')} onClick={handleExport}>
                Export
              </button>
              <button
                style={{ ...S.btn('ghost'), color: C.red }}
                onClick={handleDelete}
              >
                🗑
              </button>
            </div>

            {/* Import/Export component */}
            <WorkflowImportExport
              onImport={handleImport}
              currentTemplate={selectedTemplate}
            />
          </div>

          {/* Center: Canvas */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              overflow: 'hidden',
            }}
          >
            <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
              <WorkflowCanvas
                steps={selectedTemplate.steps || []}
                selectedStepId={selectedStepId}
                onSelectStep={setSelectedStepId}
                onReorderSteps={handleReorderSteps}
                onAddStep={handleAddStep}
                onDeleteStep={handleDeleteStep}
              />
            </div>

            {/* Edge Editor */}
            <div style={{ ...S.card(false), marginTop: 12, flexShrink: 0 }}>
              <EdgeEditor
                edges={selectedTemplate.edges || []}
                steps={selectedTemplate.steps || []}
                onChange={(edges) => handleUpdateTemplate({ edges })}
              />
            </div>
          </div>

          {/* Right: Properties panel */}
          <div
            style={{
              width: 300,
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Tab navigation */}
            <div
              style={{
                display: 'flex',
                gap: 4,
                marginBottom: 10,
                flexShrink: 0,
              }}
            >
              <button
                style={{
                  ...S.btn(
                    rightPanelTab === 'properties' ? 'primary' : 'ghost'
                  ),
                  flex: 1,
                }}
                onClick={() => setRightPanelTab('properties')}
              >
                Properties
              </button>
              <button
                style={{
                  ...S.btn(rightPanelTab === 'versions' ? 'primary' : 'ghost'),
                  flex: 1,
                }}
                onClick={() => setRightPanelTab('versions')}
              >
                Versions
              </button>
            </div>

            {/* Tab content */}
            <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
              {rightPanelTab === 'properties' ? (
                <StepPropertiesPanel
                  step={selectedStep}
                  edges={selectedTemplate?.edges || []}
                  onUpdate={(updates) =>
                    selectedStep && handleUpdateStep(selectedStep.id, updates)
                  }
                  onDelete={() =>
                    selectedStep && handleDeleteStep(selectedStep.id)
                  }
                />
              ) : (
                <div style={S.card(false)}>
                  <WorkflowVersionHistory
                    templateId={selectedTemplate?.id}
                    onRollback={() => {
                      loadTemplates();
                      setRefreshKey((k) => k + 1);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* No template selected */
        <div
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={S.card(false)}>
            <span style={S.label(C.dim)}>No workflow selected</span>
            <p style={{ fontSize: 11, color: C.muted, margin: '8px 0' }}>
              Select a workflow from the list or create a new one to get
              started.
            </p>
            <button style={S.btn('primary')} onClick={handleCreateNew}>
              + Create New Workflow
            </button>
          </div>

          {/* Template list (when nothing selected) */}
          {templates.length > 0 && (
            <div style={S.card(false)}>
              <span style={S.label(C.dim)}>Available Workflows</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {templates.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => handleSelectTemplate(t)}
                    style={{
                      padding: '10px 12px',
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span style={{ fontSize: 18 }}>{t.icon || '🔄'}</span>
                    <div>
                      <div
                        style={{ fontSize: 12, color: C.text, fontWeight: 600 }}
                      >
                        {t.name}
                      </div>
                      <div style={{ fontSize: 9, color: C.dim }}>
                        {t.steps?.length || 0} steps
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Simple toast helper (would be replaced with proper toast in real app)
function showToast(message) {
  if (typeof window.showToast === 'function') {
    window.showToast(message);
  } else {
    console.log('[Toast]', message);
  }
}
