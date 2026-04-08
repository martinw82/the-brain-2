/**
 * EdgeEditor - Editor for workflow DAG edges
 * Part of Phase 5: Workflow Builder UI (05-02)
 */

import { useState, useEffect } from 'react';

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
    padding: '6px 8px',
    fontSize: 11,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 4,
    outline: 'none',
    boxSizing: 'border-box',
  }),
  select: () => ({
    width: '100%',
    padding: '6px 8px',
    fontSize: 11,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 4,
    outline: 'none',
    boxSizing: 'border-box',
    cursor: 'pointer',
  }),
  btn: (v = 'ghost') => ({
    background: v === 'primary' ? C.blue : 'transparent',
    border: `1px solid ${v === 'primary' ? C.blue : C.border}`,
    color: v === 'danger' ? C.red : C.text,
    borderRadius: 4,
    padding: '4px 8px',
    fontSize: 9,
    cursor: 'pointer',
  }),
};

const EDGE_TYPES = [
  {
    value: 'sequential',
    label: 'Sequential',
    icon: '→',
    description: 'Go to next step',
  },
  {
    value: 'conditional',
    label: 'Conditional',
    icon: '?',
    description: 'Branch based on condition',
  },
  {
    value: 'parallel_branch',
    label: 'Parallel Branch',
    icon: '⫷',
    description: 'Start multiple steps',
  },
  {
    value: 'parallel_merge',
    label: 'Parallel Merge',
    icon: '⫸',
    description: 'Wait for branches',
  },
  {
    value: 'trustgate',
    label: 'Trust Gate',
    icon: '🛡',
    description: 'Require human approval to continue',
  },
];

const OPERATORS = [
  { value: '==', label: 'equals' },
  { value: '!=', label: 'not equals' },
  { value: '>', label: 'greater than' },
  { value: '<', label: 'less than' },
  { value: '>=', label: 'greater or equal' },
  { value: '<=', label: 'less or equal' },
  { value: 'contains', label: 'contains' },
  { value: 'exists', label: 'exists' },
  { value: 'empty', label: 'is empty' },
];

export default function EdgeEditor({ edges = [], steps = [], onChange }) {
  const [localEdges, setLocalEdges] = useState(edges);
  const [showModal, setShowModal] = useState(false);
  const [editingEdge, setEditingEdge] = useState(null);

  useEffect(() => {
    setLocalEdges(edges || []);
  }, [edges]);

  const handleAddEdge = () => {
    setEditingEdge({
      id: `edge-${Date.now()}`,
      from_step_index: 0,
      to_step_index: 1,
      edge_type: 'sequential',
      condition: { path: '', operator: '==', value: '' },
    });
    setShowModal(true);
  };

  const handleEditEdge = (edge) => {
    setEditingEdge({ ...edge });
    setShowModal(true);
  };

  const handleDeleteEdge = (edgeId) => {
    if (!confirm('Delete this edge?')) return;
    const updated = localEdges.filter((e) => e.id !== edgeId);
    setLocalEdges(updated);
    onChange(updated);
  };

  const handleSaveEdge = () => {
    if (!editingEdge) return;

    // Validate
    if (editingEdge.from_step_index === editingEdge.to_step_index) {
      alert('From and To steps must be different');
      return;
    }

    const existingIndex = localEdges.findIndex((e) => e.id === editingEdge.id);
    let updated;
    if (existingIndex >= 0) {
      updated = [...localEdges];
      updated[existingIndex] = editingEdge;
    } else {
      updated = [...localEdges, editingEdge];
    }

    setLocalEdges(updated);
    onChange(updated);
    setShowModal(false);
    setEditingEdge(null);
  };

  const getStepLabel = (index) => {
    const step = steps[index];
    return step
      ? `${index + 1}. ${step.label || 'Untitled'}`
      : `Step ${index + 1}`;
  };

  const getEdgeTypeInfo = (type) =>
    EDGE_TYPES.find((t) => t.value === type) || EDGE_TYPES[0];

  return (
    <div style={{ marginTop: 12 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <span style={S.label(C.dim)}>Workflow Edges (DAG)</span>
        <button style={S.btn('ghost')} onClick={handleAddEdge}>
          + Add Edge
        </button>
      </div>

      {localEdges.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 12,
          }}
        >
          No edges defined. Add edges to create conditional or parallel flows.
          <div style={{ marginTop: 8, fontSize: 9, color: C.dim }}>
            (Sequential edges are automatic by default)
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {localEdges.map((edge) => {
            const edgeTypeInfo = getEdgeTypeInfo(edge.edge_type);
            return (
              <div
                key={edge.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  fontSize: 10,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span style={{ color: C.blue2 }}>
                    {getStepLabel(edge.from_step_index)}
                  </span>
                  <span style={{ color: C.dim }}>{edgeTypeInfo.icon}</span>
                  <span style={{ color: C.purple }}>
                    {getStepLabel(edge.to_step_index)}
                  </span>
                </div>
                <div
                  style={{
                    padding: '2px 6px',
                    borderRadius: 3,
                    background:
                      edgeTypeInfo.value === 'conditional'
                        ? C.amber + '20'
                        : C.dim + '20',
                    color:
                      edgeTypeInfo.value === 'conditional' ? C.amber : C.text,
                    fontSize: 8,
                  }}
                >
                  {edgeTypeInfo.label}
                </div>
                <button
                  style={{
                    ...S.btn('ghost'),
                    padding: '2px 6px',
                    fontSize: 10,
                  }}
                  onClick={() => handleEditEdge(edge)}
                >
                  ✎
                </button>
                <button
                  style={{
                    ...S.btn('ghost'),
                    color: C.red,
                    padding: '2px 6px',
                    fontSize: 10,
                  }}
                  onClick={() => handleDeleteEdge(edge.id)}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Edge edit modal */}
      {showModal && editingEdge && (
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
              width: 420,
              padding: 20,
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: C.text,
                marginBottom: 16,
              }}
            >
              {editingEdge.id.includes('edge-') &&
              !localEdges.find((e) => e.id === editingEdge.id)
                ? 'Add Edge'
                : 'Edit Edge'}
            </div>

            {/* Edge type */}
            <div style={{ marginBottom: 12 }}>
              <label
                style={{
                  fontSize: 9,
                  color: C.dim,
                  display: 'block',
                  marginBottom: 4,
                }}
              >
                Edge Type
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                {EDGE_TYPES.map((type) => (
                  <label
                    key={type.value}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      padding: '8px 6px',
                      border: `1px solid ${editingEdge.edge_type === type.value ? C.blue : C.border}`,
                      borderRadius: 6,
                      background:
                        editingEdge.edge_type === type.value
                          ? C.blue + '15'
                          : 'transparent',
                      cursor: 'pointer',
                      fontSize: 9,
                    }}
                  >
                    <input
                      type="radio"
                      style={{ display: 'none' }}
                      checked={editingEdge.edge_type === type.value}
                      onChange={() =>
                        setEditingEdge({
                          ...editingEdge,
                          edge_type: type.value,
                        })
                      }
                    />
                    <span style={{ fontSize: 14 }}>{type.icon}</span>
                    <span style={{ textAlign: 'center', marginTop: 2 }}>
                      {type.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Step selectors */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    display: 'block',
                    marginBottom: 4,
                  }}
                >
                  From Step
                </label>
                <select
                  style={S.select()}
                  value={editingEdge.from_step_index}
                  onChange={(e) =>
                    setEditingEdge({
                      ...editingEdge,
                      from_step_index: parseInt(e.target.value),
                    })
                  }
                >
                  {steps.map((step, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {step.label || 'Untitled'}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    display: 'block',
                    marginBottom: 4,
                  }}
                >
                  To Step
                </label>
                <select
                  style={S.select()}
                  value={editingEdge.to_step_index}
                  onChange={(e) =>
                    setEditingEdge({
                      ...editingEdge,
                      to_step_index: parseInt(e.target.value),
                    })
                  }
                >
                  {steps.map((step, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {step.label || 'Untitled'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Condition builder for conditional edges */}
            {editingEdge.edge_type === 'conditional' && (
              <div
                style={{
                  padding: 12,
                  background: C.bg,
                  borderRadius: 6,
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 9, color: C.amber, marginBottom: 8 }}>
                  Condition
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    style={{ ...S.input(), flex: 2 }}
                    value={editingEdge.condition?.path || ''}
                    onChange={(e) =>
                      setEditingEdge({
                        ...editingEdge,
                        condition: {
                          ...editingEdge.condition,
                          path: e.target.value,
                        },
                      })
                    }
                    placeholder="$.output.status"
                  />
                  <select
                    style={{ ...S.select(), flex: 1 }}
                    value={editingEdge.condition?.operator || '=='}
                    onChange={(e) =>
                      setEditingEdge({
                        ...editingEdge,
                        condition: {
                          ...editingEdge.condition,
                          operator: e.target.value,
                        },
                      })
                    }
                  >
                    {OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                  <input
                    style={{ ...S.input(), flex: 1 }}
                    value={editingEdge.condition?.value || ''}
                    onChange={(e) =>
                      setEditingEdge({
                        ...editingEdge,
                        condition: {
                          ...editingEdge.condition,
                          value: e.target.value,
                        },
                      })
                    }
                    placeholder="value"
                  />
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                style={{ ...S.btn('ghost'), flex: 1 }}
                onClick={() => setShowModal(false)}
              >
                Cancel
              </button>
              <button
                style={{ ...S.btn('primary'), flex: 1 }}
                onClick={handleSaveEdge}
              >
                Save Edge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
