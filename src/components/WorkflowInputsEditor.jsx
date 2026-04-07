/**
 * WorkflowInputsEditor - Editor for workflow input parameters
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

const INPUT_TYPES = [
  { value: 'text', label: 'Text Input', icon: '📝' },
  { value: 'textarea', label: 'Text Area', icon: '📄' },
  { value: 'select', label: 'Dropdown', icon: '📋' },
  { value: 'multiselect', label: 'Multi-Select', icon: '☑️' },
  { value: 'checkbox', label: 'Checkbox', icon: '☑️' },
  { value: 'date', label: 'Date Picker', icon: '📅' },
];

export default function WorkflowInputsEditor({ inputs = [], onChange }) {
  const [localInputs, setLocalInputs] = useState(inputs);

  useEffect(() => {
    setLocalInputs(inputs || []);
  }, [inputs]);

  const handleAddInput = () => {
    const newInput = {
      id: `input-${Date.now()}`,
      field_name: '',
      label: '',
      type: 'text',
      required: false,
      default_value: '',
      options: [],
    };
    const updated = [...localInputs, newInput];
    setLocalInputs(updated);
    onChange(updated);
  };

  const handleRemoveInput = (inputId) => {
    const updated = localInputs.filter((i) => i.id !== inputId);
    setLocalInputs(updated);
    onChange(updated);
  };

  const handleUpdateInput = (inputId, field, value) => {
    const updated = localInputs.map((i) =>
      i.id === inputId ? { ...i, [field]: value } : i
    );
    setLocalInputs(updated);
    onChange(updated);
  };

  const handleAddOption = (inputId) => {
    const input = localInputs.find((i) => i.id === inputId);
    if (!input) return;
    const newOption = { value: '', label: '' };
    handleUpdateInput(inputId, 'options', [...input.options, newOption]);
  };

  const handleUpdateOption = (inputId, optionIndex, field, value) => {
    const input = localInputs.find((i) => i.id === inputId);
    if (!input) return;
    const newOptions = [...input.options];
    newOptions[optionIndex] = { ...newOptions[optionIndex], [field]: value };
    handleUpdateInput(inputId, 'options', newOptions);
  };

  const handleRemoveOption = (inputId, optionIndex) => {
    const input = localInputs.find((i) => i.id === inputId);
    if (!input) return;
    const newOptions = input.options.filter((_, i) => i !== optionIndex);
    handleUpdateInput(inputId, 'options', newOptions);
  };

  const generateSyntax = () => {
    if (localInputs.length === 0) return 'No inputs defined';
    const refs = localInputs.map(
      (i) => `{inputs.${i.field_name || 'field_name'}}`
    );
    return refs.join('\n');
  };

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
        <span style={S.label(C.dim)}>Workflow Inputs</span>
        <button style={S.btn('ghost')} onClick={handleAddInput}>
          + Add Input
        </button>
      </div>

      {localInputs.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 12,
          }}
        >
          No workflow inputs defined. Add inputs to allow users to provide
          parameters when running this workflow.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {localInputs.map((input, index) => (
            <div
              key={input.id}
              style={{
                background: C.bg,
                border: `1px solid ${C.border}`,
                borderRadius: 6,
                padding: 10,
              }}
            >
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      fontSize: 9,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    Field Name (ID)
                  </label>
                  <input
                    style={S.input()}
                    value={input.field_name}
                    onChange={(e) =>
                      handleUpdateInput(input.id, 'field_name', e.target.value)
                    }
                    placeholder="e.g., topic, niche, target_audience"
                  />
                </div>
                <button
                  style={{
                    ...S.btn('ghost'),
                    color: C.red,
                    padding: '6px 8px',
                  }}
                  onClick={() => handleRemoveInput(input.id)}
                  title="Remove input"
                >
                  ✕
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 2 }}>
                  <label
                    style={{
                      fontSize: 9,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    Label
                  </label>
                  <input
                    style={S.input()}
                    value={input.label}
                    onChange={(e) =>
                      handleUpdateInput(input.id, 'label', e.target.value)
                    }
                    placeholder="Display label"
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      fontSize: 9,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    Type
                  </label>
                  <select
                    style={S.select()}
                    value={input.type}
                    onChange={(e) =>
                      handleUpdateInput(input.id, 'type', e.target.value)
                    }
                  >
                    {INPUT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.icon} {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Options for select/multiselect */}
              {(input.type === 'select' || input.type === 'multiselect') && (
                <div style={{ marginBottom: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 4,
                    }}
                  >
                    <label style={{ fontSize: 9, color: C.dim }}>Options</label>
                    <button
                      style={S.btn('ghost')}
                      onClick={() => handleAddOption(input.id)}
                    >
                      + Add Option
                    </button>
                  </div>
                  {input.options?.map((opt, optIndex) => (
                    <div
                      key={optIndex}
                      style={{ display: 'flex', gap: 4, marginBottom: 4 }}
                    >
                      <input
                        style={{ ...S.input(), flex: 1 }}
                        value={opt.value}
                        onChange={(e) =>
                          handleUpdateOption(
                            input.id,
                            optIndex,
                            'value',
                            e.target.value
                          )
                        }
                        placeholder="Value"
                      />
                      <input
                        style={{ ...S.input(), flex: 1 }}
                        value={opt.label}
                        onChange={(e) =>
                          handleUpdateOption(
                            input.id,
                            optIndex,
                            'label',
                            e.target.value
                          )
                        }
                        placeholder="Label"
                      />
                      <button
                        style={{ ...S.btn('ghost'), color: C.red }}
                        onClick={() => handleRemoveOption(input.id, optIndex)}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Default value for text/textarea */}
              {(input.type === 'text' || input.type === 'textarea') && (
                <div style={{ marginBottom: 8 }}>
                  <label
                    style={{
                      fontSize: 9,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    Default Value
                  </label>
                  {input.type === 'textarea' ? (
                    <textarea
                      style={{ ...S.input(), minHeight: 40 }}
                      value={input.default_value || ''}
                      onChange={(e) =>
                        handleUpdateInput(
                          input.id,
                          'default_value',
                          e.target.value
                        )
                      }
                      placeholder="Default value"
                    />
                  ) : (
                    <input
                      style={S.input()}
                      value={input.default_value || ''}
                      onChange={(e) =>
                        handleUpdateInput(
                          input.id,
                          'default_value',
                          e.target.value
                        )
                      }
                      placeholder="Default value"
                    />
                  )}
                </div>
              )}

              {/* Required checkbox */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  fontSize: 9,
                  color: C.text,
                }}
              >
                <input
                  type="checkbox"
                  style={{ marginRight: 6 }}
                  checked={input.required || false}
                  onChange={(e) =>
                    handleUpdateInput(input.id, 'required', e.target.checked)
                  }
                />
                Required
              </label>
            </div>
          ))}
        </div>
      )}

      {/* Syntax preview */}
      {localInputs.length > 0 && (
        <div
          style={{
            marginTop: 12,
            padding: 10,
            background: C.bg,
            borderRadius: 6,
          }}
        >
          <span style={S.label(C.dim)}>Reference Syntax</span>
          <pre
            style={{
              fontSize: 10,
              color: C.blue2,
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              margin: '4px 0 0 0',
            }}
          >
            {generateSyntax()}
          </pre>
        </div>
      )}
    </div>
  );
}
