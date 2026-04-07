/**
 * StepOutputsEditor - Editor for step output definitions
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

const FORMAT_OPTIONS = [
  { value: 'json', label: 'JSON' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'pdf', label: 'PDF' },
  { value: 'mp4', label: 'Video (MP4)' },
  { value: 'mp3', label: 'Audio (MP3)' },
  { value: 'image', label: 'Image' },
  { value: 'text', label: 'Text' },
  { value: 'csv', label: 'CSV' },
  { value: 'html', label: 'HTML' },
];

export default function StepOutputsEditor({ outputs = [], onChange }) {
  const [localOutputs, setLocalOutputs] = useState(outputs);

  // Sync with props
  useEffect(() => {
    setLocalOutputs(outputs || []);
  }, [outputs]);

  const handleAddOutput = () => {
    const newOutput = {
      id: `output-${Date.now()}`,
      name: '',
      path: '',
      format: 'json',
      required: false,
    };
    const updated = [...localOutputs, newOutput];
    setLocalOutputs(updated);
    onChange(updated);
  };

  const handleRemoveOutput = (outputId) => {
    const updated = localOutputs.filter((o) => o.id !== outputId);
    setLocalOutputs(updated);
    onChange(updated);
  };

  const handleUpdateOutput = (outputId, field, value) => {
    const updated = localOutputs.map((o) =>
      o.id === outputId ? { ...o, [field]: value } : o
    );
    setLocalOutputs(updated);
    onChange(updated);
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
        <span style={S.label(C.dim)}>Step Outputs</span>
        <button style={S.btn('ghost')} onClick={handleAddOutput}>
          + Add Output
        </button>
      </div>

      {localOutputs.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 12,
          }}
        >
          No outputs defined for this step
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {localOutputs.map((output, index) => (
            <div
              key={output.id}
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
                    Output Name
                  </label>
                  <input
                    style={S.input()}
                    value={output.name}
                    onChange={(e) =>
                      handleUpdateOutput(output.id, 'name', e.target.value)
                    }
                    placeholder="e.g., summary, analysis, video"
                  />
                </div>
                <button
                  style={{
                    ...S.btn('ghost'),
                    color: C.red,
                    padding: '6px 8px',
                  }}
                  onClick={() => handleRemoveOutput(output.id)}
                  title="Remove output"
                >
                  ✕
                </button>
              </div>

              <div style={{ marginBottom: 8 }}>
                <label
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    display: 'block',
                    marginBottom: 2,
                  }}
                >
                  Output Path Template
                </label>
                <input
                  style={S.input()}
                  value={output.path}
                  onChange={(e) =>
                    handleUpdateOutput(output.id, 'path', e.target.value)
                  }
                  placeholder="{project}/outputs/{step_id}/{name}.{format}"
                />
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      fontSize: 9,
                      color: C.dim,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    Format
                  </label>
                  <select
                    style={S.select()}
                    value={output.format}
                    onChange={(e) =>
                      handleUpdateOutput(output.id, 'format', e.target.value)
                    }
                  >
                    {FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '6px 10px',
                    border: `1px solid ${output.required ? C.green : C.border}`,
                    borderRadius: 4,
                    background: output.required
                      ? C.green + '10'
                      : 'transparent',
                    cursor: 'pointer',
                    fontSize: 9,
                    color: output.required ? C.green : C.text,
                    height: 32,
                    alignSelf: 'flex-end',
                  }}
                >
                  <input
                    type="checkbox"
                    style={{ marginRight: 6 }}
                    checked={output.required || false}
                    onChange={(e) =>
                      handleUpdateOutput(
                        output.id,
                        'required',
                        e.target.checked
                      )
                    }
                  />
                  Required
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
