/**
 * StepPropertiesPanel - Edit step properties in the workflow builder
 * Part of Phase 5: Workflow Builder UI
 */

import { useState, useEffect } from 'react';
import StepOutputsEditor from './StepOutputsEditor.jsx';
import CapabilitySelect from './CapabilitySelect.jsx';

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

export default function StepPropertiesPanel({ step, onUpdate, onDelete }) {
  const [localStep, setLocalStep] = useState(null);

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
