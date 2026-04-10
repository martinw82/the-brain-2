/**
 * StepPropertiesPanel - Edit step properties in the workflow builder
 * Part of Phase 5: Workflow Builder UI
 */

import { useState, useEffect } from 'react';
import StepOutputsEditor from './StepOutputsEditor.jsx';
import CapabilitySelect from './CapabilitySelect.jsx';
import { userAISettings } from '../api.js';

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
  card: () => ({
    background: C.surface,
    border: `1px solid ${C.border}`,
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
  select: () => ({
    width: '100%',
    padding: '8px 10px',
    fontSize: 12,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 6,
    outline: 'none',
    boxSizing: 'border-box',
    cursor: 'pointer',
  }),
  checkbox: () => ({
    marginRight: 8,
    cursor: 'pointer',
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
};

const EXECUTION_LOCATIONS = [
  { value: 'brain', label: '🧠 Brain', description: 'AI execution in Brain' },
  { value: 'worker', label: '⚙️ Worker', description: 'Background worker' },
  {
    value: 'human',
    label: '👤 Human',
    description: 'Manual task requiring human',
  },
];

export default function StepPropertiesPanel({
  step,
  onUpdate,
  onDelete,
  edges = [],
}) {
  const [localStep, setLocalStep] = useState(null);
  const [availableProviders, setAvailableProviders] = useState([]);
  const [tokenEstimate, setTokenEstimate] = useState({
    input: 1000,
    output: 500,
  });

  // Extract branch paths from parallel_branch edges
  const branchPaths = edges
    .filter((e) => e.edge_type === 'parallel_branch')
    .map((e) => e.branch_name || e.id)
    .filter((v, i, a) => a.indexOf(v) === i);

  const hasBranches = branchPaths.length > 0;

  // Load available providers for brain steps
  useEffect(() => {
    if (localStep?.execution_location === 'brain') {
      userAISettings
        .getProviders()
        .then((data) => {
          const providers = data?.providers || data || [];
          setAvailableProviders(Array.isArray(providers) ? providers : []);
        })
        .catch(() => setAvailableProviders([]));
    } else {
      setAvailableProviders([]);
    }
  }, [localStep?.execution_location]);

  // Calculate estimated cost based on selected provider and token estimates
  const calculateCost = () => {
    const providerKey = localStep?.preferred_provider;
    let inputRate = 0;
    let outputRate = 0;

    // Default rates (free tier average)
    const defaultRates = { input: 0, output: 0 };

    if (providerKey && providerKey !== 'default') {
      const provider = availableProviders.find(
        (p) => (p.key || p.id) === providerKey
      );
      if (provider?.pricing) {
        inputRate = provider.pricing.input || 0;
        outputRate = provider.pricing.output || 0;
      } else if (provider?.models?.length > 0) {
        // Use first model's pricing
        inputRate = provider.models[0].pricing?.input || 0;
        outputRate = provider.models[0].pricing?.output || 0;
      }
    }

    const inputCost = (tokenEstimate.input * inputRate) / 1000000;
    const outputCost = (tokenEstimate.output * outputRate) / 1000000;
    return (inputCost + outputCost).toFixed(4);
  };

  // Sync local state with props
  useEffect(() => {
    if (step) {
      setLocalStep(step);
    } else {
      setLocalStep(null);
    }
  }, [step]);

  const handleChange = (field, value) => {
    const updated = { ...localStep, [field]: value };
    setLocalStep(updated);
    onUpdate(updated);
  };

  const handleCheckboxChange = (field) => {
    const updated = { ...localStep, [field]: !localStep[field] };
    setLocalStep(updated);
    onUpdate(updated);
  };

  if (!localStep) {
    return (
      <div style={S.card()}>
        <span style={S.label(C.dim)}>Step Properties</span>
        <div
          style={{
            textAlign: 'center',
            padding: 40,
            color: C.muted,
            fontSize: 11,
          }}
        >
          Select a step to edit its properties
        </div>
        <div style={{ fontSize: 9, color: C.dim, textAlign: 'center' }}>
          Click on a step in the canvas to select it
        </div>
      </div>
    );
  }

  return (
    <div style={S.card()}>
      <span style={S.label(C.blue2)}>Step Properties</span>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Step ID (read-only) */}
        <div>
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Step ID
          </label>
          <input
            style={{ ...S.input(), opacity: 0.6 }}
            value={localStep.id}
            readOnly
          />
        </div>

        {/* Step Label */}
        <div>
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Label *
          </label>
          <input
            style={S.input()}
            value={localStep.label || ''}
            onChange={(e) => handleChange('label', e.target.value)}
            placeholder="Step name"
          />
        </div>

        {/* Description */}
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
            style={{ ...S.input(), minHeight: 60, resize: 'vertical' }}
            value={localStep.description || ''}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="What does this step do?"
          />
        </div>

        {/* Execution Location */}
        <div>
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Execution Location
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            {EXECUTION_LOCATIONS.map((loc) => (
              <label
                key={loc.value}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  padding: '8px 6px',
                  border: `1px solid ${
                    localStep.execution_location === loc.value
                      ? C.blue
                      : C.border
                  }`,
                  borderRadius: 6,
                  background:
                    localStep.execution_location === loc.value
                      ? C.blue + '15'
                      : 'transparent',
                  cursor: 'pointer',
                  fontSize: 9,
                  color:
                    localStep.execution_location === loc.value
                      ? C.blue2
                      : C.text,
                }}
              >
                <input
                  type="radio"
                  name="execution_location"
                  style={{ display: 'none' }}
                  checked={localStep.execution_location === loc.value}
                  onChange={() => handleChange('execution_location', loc.value)}
                />
                <span style={{ fontSize: 14, marginBottom: 2 }}>
                  {loc.label.split(' ')[0]}
                </span>
                <span style={{ fontSize: 8, textAlign: 'center' }}>
                  {loc.label.split(' ').slice(1).join(' ')}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Preferred Provider (Brain only) */}
        {localStep.execution_location === 'brain' && (
          <div>
            <label
              style={{
                fontSize: 10,
                color: C.dim,
                display: 'block',
                marginBottom: 4,
              }}
            >
              Preferred Provider
            </label>
            <select
              style={S.select()}
              value={localStep.preferred_provider || 'default'}
              onChange={(e) =>
                handleChange('preferred_provider', e.target.value)
              }
            >
              <option value="default">Default (System)</option>
              {availableProviders.map((p) => (
                <option key={p.key || p.id || p.name} value={p.key || p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div style={{ fontSize: 8, color: C.muted, marginTop: 4 }}>
              Select a specific provider or use system default
            </div>
          </div>
        )}

        {/* Cost Estimation (Brain only) */}
        {localStep.execution_location === 'brain' && (
          <div
            style={{
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              padding: 10,
              background: C.bg,
            }}
          >
            <div
              style={{
                fontSize: 9,
                color: C.green,
                marginBottom: 8,
                letterSpacing: '0.05em',
              }}
            >
              💰 COST ESTIMATE
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: 8,
                    color: C.dim,
                    display: 'block',
                    marginBottom: 2,
                  }}
                >
                  Est. Input Tokens
                </label>
                <input
                  type="number"
                  style={{ ...S.input(), fontSize: 11, padding: '6px 8px' }}
                  value={tokenEstimate.input}
                  onChange={(e) =>
                    setTokenEstimate((prev) => ({
                      ...prev,
                      input: parseInt(e.target.value) || 0,
                    }))
                  }
                  min={0}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 8,
                    color: C.dim,
                    display: 'block',
                    marginBottom: 2,
                  }}
                >
                  Est. Output Tokens
                </label>
                <input
                  type="number"
                  style={{ ...S.input(), fontSize: 11, padding: '6px 8px' }}
                  value={tokenEstimate.output}
                  onChange={(e) =>
                    setTokenEstimate((prev) => ({
                      ...prev,
                      output: parseInt(e.target.value) || 0,
                    }))
                  }
                  min={0}
                />
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 10px',
                background: C.surface,
                borderRadius: 4,
              }}
            >
              <span style={{ fontSize: 10, color: C.text }}>
                Estimated Cost:
              </span>
              <span style={{ fontSize: 14, color: C.green, fontWeight: 600 }}>
                ${calculateCost()}
              </span>
            </div>
            <div
              style={{
                fontSize: 7,
                color: C.dim,
                marginTop: 6,
                textAlign: 'center',
              }}
            >
              Based on {localStep.preferred_provider || 'default'} rates
            </div>
          </div>
        )}

        {/* REL Context Configuration (Brain only) */}
        {localStep.execution_location === 'brain' && (
          <div
            style={{
              border: `1px solid ${C.purple}40`,
              borderRadius: 6,
              padding: 12,
              background: C.bg,
              marginTop: 8,
            }}
          >
            <div
              style={{
                fontSize: 9,
                color: C.purple,
                marginBottom: 10,
                letterSpacing: '0.05em',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              🔗 REL CONTEXT
              <span
                style={{
                  fontSize: 7,
                  background: C.purple + '30',
                  padding: '2px 6px',
                  borderRadius: 3,
                }}
              >
                ECI-01
              </span>
            </div>

            {/* Enable toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <input
                type="checkbox"
                style={{ ...S.checkbox(), width: 16, height: 16 }}
                checked={!!localStep.rel_context_enabled}
                onChange={(e) =>
                  handleChange('rel_context_enabled', e.target.checked)
                }
              />
              <label
                style={{
                  fontSize: 11,
                  color: C.text,
                  marginLeft: 8,
                  cursor: 'pointer',
                }}
              >
                Enable REL Context Injection
              </label>
            </div>

            {localStep.rel_context_enabled && (
              <div>
                {/* Tags input */}
                <div style={{ marginBottom: 10 }}>
                  <label
                    style={{
                      fontSize: 8,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 4,
                    }}
                  >
                    Query Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    style={{ ...S.input(), fontSize: 11 }}
                    placeholder="input_type, target_audience, project_type"
                    value={
                      localStep.rel_context_template?.tags?.join(', ') || ''
                    }
                    onChange={(e) =>
                      handleChange('rel_context_template', {
                        ...(localStep.rel_context_template || {}),
                        tags: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </div>

                {/* Related entities limit */}
                <div style={{ marginBottom: 10 }}>
                  <label
                    style={{
                      fontSize: 8,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 4,
                    }}
                  >
                    Max Related Entities
                  </label>
                  <input
                    type="number"
                    style={{ ...S.input(), fontSize: 11, width: 80 }}
                    min={0}
                    max={50}
                    value={
                      localStep.rel_context_template?.related_entities || 5
                    }
                    onChange={(e) =>
                      handleChange('rel_context_template', {
                        ...(localStep.rel_context_template || {}),
                        related_entities: parseInt(e.target.value) || 5,
                      })
                    }
                  />
                </div>

                {/* Options */}
                <div style={{ display: 'flex', gap: 12 }}>
                  <label
                    style={{
                      fontSize: 10,
                      color: C.text,
                      display: 'flex',
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      style={{ ...S.checkbox() }}
                      checked={
                        localStep.rel_context_template?.include_lineage !==
                        false
                      }
                      onChange={(e) =>
                        handleChange('rel_context_template', {
                          ...(localStep.rel_context_template || {}),
                          include_lineage: e.target.checked,
                        })
                      }
                    />
                    Include Lineage
                  </label>
                  <label
                    style={{
                      fontSize: 10,
                      color: C.text,
                      display: 'flex',
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      style={{ ...S.checkbox() }}
                      checked={
                        localStep.rel_context_template?.include_metadata !==
                        false
                      }
                      onChange={(e) =>
                        handleChange('rel_context_template', {
                          ...(localStep.rel_context_template || {}),
                          include_metadata: e.target.checked,
                        })
                      }
                    />
                    Include Metadata
                  </label>
                </div>

                {/* Tooltip */}
                <div
                  style={{
                    fontSize: 8,
                    color: C.dim,
                    marginTop: 10,
                    padding: 8,
                    background: C.surface,
                    borderRadius: 4,
                    lineHeight: 1.4,
                  }}
                >
                  💡 Use tags to query entities with specific labels. The REL
                  graph will return matching entities, their relationships, and
                  lineage for AI context.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Capability */}
        <div>
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Capability Requirement
          </label>
          <CapabilitySelect
            value={localStep.capability || ''}
            onChange={(value) => handleChange('capability', value)}
          />
        </div>

        {/* SOP / Instructions */}
        <div>
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'block',
              marginBottom: 4,
            }}
          >
            SOP / Instructions
          </label>
          <textarea
            style={{
              ...S.input(),
              minHeight: 80,
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
            value={localStep.sop || ''}
            onChange={(e) => handleChange('sop', e.target.value)}
            placeholder="Standard operating procedure for this step..."
          />
        </div>

        {/* Toggles */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
          }}
        >
          {/* Auto-assign */}
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 10px',
              border: `1px solid ${localStep.auto_assign ? C.green : C.border}`,
              borderRadius: 6,
              background: localStep.auto_assign
                ? C.green + '10'
                : 'transparent',
              cursor: 'pointer',
              fontSize: 10,
              color: localStep.auto_assign ? C.green : C.text,
            }}
          >
            <input
              type="checkbox"
              style={S.checkbox()}
              checked={localStep.auto_assign || false}
              onChange={() => handleCheckboxChange('auto_assign')}
            />
            Auto-assign
          </label>
        </div>

        {/* Trust Gate */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 10px',
            border: `1px solid ${localStep.trust_gate ? C.amber : C.border}`,
            borderRadius: 6,
            background: localStep.trust_gate ? C.amber + '10' : 'transparent',
            cursor: 'pointer',
            fontSize: 10,
            color: localStep.trust_gate ? C.amber : C.text,
          }}
        >
          <input
            type="checkbox"
            style={S.checkbox()}
            checked={localStep.trust_gate || false}
            onChange={() => handleCheckboxChange('trust_gate')}
          />
          🛡️ Trust Gate (require approval to continue)
        </label>

        {/* Branch Path (only shown when workflow has parallel branches) */}
        {hasBranches && (
          <div>
            <label
              style={{
                fontSize: 10,
                color: C.dim,
                display: 'block',
                marginBottom: 4,
              }}
            >
              Branch Path
            </label>
            <select
              style={S.select()}
              value={localStep.branch_path || 'main'}
              onChange={(e) => handleChange('branch_path', e.target.value)}
            >
              <option value="main">Main flow</option>
              {branchPaths.map((path) => (
                <option key={path} value={path}>
                  🔀 {path}
                </option>
              ))}
            </select>
            <div style={{ fontSize: 8, color: C.muted, marginTop: 4 }}>
              Assign this step to a specific branch path
            </div>
          </div>
        )}

        {/* Step Outputs */}
        <div
          style={{
            borderTop: `1px solid ${C.border}`,
            paddingTop: 12,
            marginTop: 4,
          }}
        >
          <StepOutputsEditor
            outputs={localStep.outputs || []}
            onChange={(outputs) => handleChange('outputs', outputs)}
          />
        </div>

        {/* Delete button */}
        <div style={{ marginTop: 8 }}>
          <button
            style={{
              ...S.btn('ghost'),
              width: '100%',
              color: C.red,
              borderColor: C.red + '40',
            }}
            onClick={onDelete}
          >
            🗑 Delete Step
          </button>
        </div>
      </div>
    </div>
  );
}
