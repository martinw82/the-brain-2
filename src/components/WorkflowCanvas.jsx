/**
 * WorkflowCanvas - Drag-drop canvas for workflow step editing
 * Part of Phase 5: Workflow Builder UI
 */

import { useState, useCallback } from 'react';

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

const AGENT_ICONS = {
  brain: '🧠',
  worker: '⚙️',
  human: '👤',
};

const AGENT_COLORS = {
  brain: C.blue2,
  worker: C.purple,
  human: C.amber,
};

const EXECUTION_LOCATIONS = {
  brain: '🧠',
  worker: '⚙️',
  human: '👤',
};

const EXECUTION_COLORS = {
  brain: C.blue2,
  worker: C.purple,
  human: C.amber,
};

export default function WorkflowCanvas({
  steps = [],
  selectedStepId,
  onSelectStep,
  onReorderSteps,
  onAddStep,
  onDeleteStep,
}) {
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e, dropIndex) => {
    e.preventDefault();

    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }

    // Reorder steps
    const newSteps = [...steps];
    const [removed] = newSteps.splice(dragIndex, 1);
    newSteps.splice(dropIndex, 0, removed);

    onReorderSteps(newSteps);

    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <div
      style={{
        ...S.card(),
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <span style={S.label(C.dim)}>Steps</span>

      <div style={{ flex: 1, overflow: 'auto', minHeight: 200 }}>
        {steps.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: 40,
              color: C.muted,
              fontSize: 12,
            }}
          >
            No steps yet. Click "Add Step" to create your first step.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {steps.map((step, index) => (
              <div key={step.id}>
                {/* Connector line to previous step */}
                {index > 0 && (
                  <div
                    style={{
                      height: 20,
                      width: 2,
                      background: C.border,
                      marginLeft: 28,
                      marginBottom: 4,
                    }}
                  />
                )}

                {/* Step node */}
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  onClick={() => onSelectStep(step.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    border: `2px solid ${
                      selectedStepId === step.id
                        ? C.blue
                        : dragOverIndex === index
                          ? C.green
                          : C.border
                    }`,
                    borderRadius: 8,
                    background:
                      selectedStepId === step.id
                        ? C.blue + '15'
                        : dragIndex === index
                          ? C.dim + '30'
                          : 'transparent',
                    cursor: 'grab',
                    opacity: dragIndex === index ? 0.5 : 1,
                    transition: 'border-color 0.15s, background 0.15s',
                  }}
                >
                  {/* Drag handle */}
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: C.dim,
                      fontSize: 12,
                      cursor: 'grab',
                    }}
                  >
                    ⋮⋮
                  </div>

                  {/* Step number */}
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: C.border,
                      color: C.text,
                      fontSize: 10,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {index + 1}
                  </div>

                  {/* Step info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        color: C.text,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {step.label || 'Untitled Step'}
                    </div>
                    <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>
                      {step.description?.substring(0, 40) || 'No description'}
                      {step.description?.length > 40 && '...'}
                    </div>
                  </div>

                  {/* Agent type badge */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '2px 8px',
                      borderRadius: 4,
                      background: AGENT_COLORS[step.agent] + '20',
                      border: `1px solid ${AGENT_COLORS[step.agent]}40`,
                    }}
                  >
                    <span style={{ fontSize: 10 }}>
                      {AGENT_ICONS[step.agent] || '❓'}
                    </span>
                    <span
                      style={{
                        fontSize: 8,
                        color: AGENT_COLORS[step.agent],
                        fontWeight: 600,
                        textTransform: 'uppercase',
                      }}
                    >
                      {step.agent}
                    </span>
                  </div>

                  {/* Badges */}
                  <div style={{ display: 'flex', gap: 4 }}>
                    {step.trust_gate && (
                      <span
                        style={{
                          fontSize: 8,
                          padding: '2px 4px',
                          borderRadius: 3,
                          background: C.amber + '20',
                          color: C.amber,
                          fontWeight: 700,
                        }}
                      >
                        🛡️
                      </span>
                    )}
                    {step.execution_location && (
                      <span
                        style={{
                          fontSize: 8,
                          padding: '2px 4px',
                          borderRadius: 3,
                          background:
                            EXECUTION_COLORS[step.execution_location] + '20',
                          color: EXECUTION_COLORS[step.execution_location],
                          fontWeight: 700,
                        }}
                      >
                        {EXECUTION_LOCATIONS[step.execution_location]}
                      </span>
                    )}
                  </div>

                  {/* Delete button */}
                  <button
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: C.dim,
                      cursor: 'pointer',
                      padding: 4,
                      fontSize: 12,
                      borderRadius: 4,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteStep(step.id);
                    }}
                    title="Delete step"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add step button */}
      <div
        style={{
          marginTop: 12,
          borderTop: `1px solid ${C.border}`,
          paddingTop: 12,
        }}
      >
        <button
          style={{ ...S.btn('ghost'), width: '100%', borderStyle: 'dashed' }}
          onClick={onAddStep}
        >
          + Add Step
        </button>
      </div>

      {/* Instructions */}
      <div
        style={{ marginTop: 8, fontSize: 9, color: C.dim, textAlign: 'center' }}
      >
        Drag steps to reorder • Click to select • Edit properties on the right
      </div>
    </div>
  );
}
