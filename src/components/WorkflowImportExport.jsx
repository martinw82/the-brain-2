/**
 * WorkflowImportExport - Import/export workflow templates as JSON
 * Part of Phase 5: Workflow Builder UI
 */

import { useState, useRef } from 'react';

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

// Required fields for import validation
const REQUIRED_FIELDS = ['name', 'steps'];

// Valid step fields for validation
const VALID_STEP_FIELDS = [
  'id',
  'label',
  'description',
  'agent',
  'capability',
  'auto_assign',
  'worker_required',
  'trust_gate',
  'sop',
];

export default function WorkflowImportExport({ onImport, currentTemplate }) {
  const [showImportModal, setShowImportModal] = useState(false);
  const [importData, setImportData] = useState(null);
  const [importError, setImportError] = useState(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const fileInputRef = useRef(null);

  // Save to REL on workflow import
  const saveToREL = async (wf) => {
    try {
      await fetch(`${window.location.origin}/api/data?resource=rel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uri: `workflow:${wf.id}`,
          name: wf.name,
          type: 'Note',
          domain: 'workflow',
          l1_summary: wf.name,
        }),
      });
    } catch (e) {
      console.error('[REL]', e.message);
    }
  };

  const validateImportData = (data) => {
    // Check required fields
    for (const field of REQUIRED_FIELDS) {
      if (!data[field]) {
        return `Missing required field: ${field}`;
      }
    }

    // Validate steps array
    if (!Array.isArray(data.steps)) {
      return 'steps must be an array';
    }

    if (data.steps.length === 0) {
      return 'At least one step is required';
    }

    // Validate each step
    for (let i = 0; i < data.steps.length; i++) {
      const step = data.steps[i];
      if (!step.id) {
        return `Step ${i + 1}: missing id`;
      }
      if (!step.label) {
        return `Step ${i + 1}: missing label`;
      }
    }

    return null; // Valid
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError(null);
    setImportData(null);

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // Validate
      const error = validateImportData(data);
      if (error) {
        setImportError(error);
        return;
      }

      setImportData(data);
      setPreviewMode(true);
    } catch (err) {
      setImportError('Invalid JSON file: ' + err.message);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importData) return;
    try {
      const res = await fetch(
        `${window.location.origin}/api/data?resource=workflows`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(importData),
        }
      );
      const saved = await res.json();
      await saveToREL(saved.template || importData);
      onImport(importData);
    } catch (e) {
      setImportError('Save failed: ' + e.message);
      return;
    }
    setShowImportModal(false);
    setImportData(null);
    setPasteText('');
    setPreviewMode(false);
  };

  const handleExportJSON = () => {
    if (!currentTemplate) return;
    const exportData = {
      id: currentTemplate.id,
      name: currentTemplate.name,
      description: currentTemplate.description,
      icon: currentTemplate.icon,
      steps: currentTemplate.steps,
      inputs: currentTemplate.inputs,
      edges: currentTemplate.edges,
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTemplate.id || 'workflow'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCancelImport = () => {
    setShowImportModal(false);
    setImportData(null);
    setImportError(null);
    setPreviewMode(false);
  };

  const handleCopyToClipboard = async () => {
    if (!currentTemplate) return;

    const exportData = {
      name: currentTemplate.name,
      description: currentTemplate.description,
      icon: currentTemplate.icon,
      steps: currentTemplate.steps,
      inputs: currentTemplate.inputs,
      edges: currentTemplate.edges,
    };

    try {
      await navigator.clipboard.writeText(JSON.stringify(exportData, null, 2));
      if (typeof window.showToast === 'function') {
        window.showToast('✓ Copied to clipboard');
      }
    } catch (err) {
      setImportError('Failed to copy: ' + err.message);
    }
  };

  return (
    <div style={S.card()}>
      <span style={S.label(C.dim)}>Import / Export</span>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Import button */}
        <button
          style={{ ...S.btn('ghost'), width: '100%' }}
          onClick={() => setShowImportModal(true)}
        >
          📥 Import Workflow
        </button>

        {/* Export button */}
        <button
          style={{ ...S.btn('ghost'), width: '100%' }}
          onClick={handleExportJSON}
          disabled={!currentTemplate}
        >
          📥 Export JSON
        </button>
      </div>

      {/* Import modal */}
      {showImportModal && (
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
                {previewMode ? 'Import Preview' : 'Import Workflow'}
              </span>
              <button style={S.btn('ghost')} onClick={handleCancelImport}>
                ✕
              </button>
            </div>

            {!previewMode ? (
              /* File upload */
              <div>
                <div
                  style={{
                    border: `2px dashed ${C.border}`,
                    borderRadius: 8,
                    padding: 30,
                    textAlign: 'center',
                    marginBottom: 16,
                  }}
                >
                  <div style={{ fontSize: 12, color: C.text, marginBottom: 8 }}>
                    Select a JSON workflow file
                  </div>
                  <div style={{ fontSize: 10, color: C.dim, marginBottom: 12 }}>
                    File must contain: name, steps (array)
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                    id="workflow-import-input"
                  />
                  <label
                    htmlFor="workflow-import-input"
                    style={{
                      ...S.btn('primary'),
                      display: 'inline-block',
                      cursor: 'pointer',
                    }}
                  >
                    Choose File
                  </label>
                </div>

                <button
                  style={{ ...S.btn('ghost'), width: '100%', marginTop: 12 }}
                  onClick={() => setPasteMode(!pasteMode)}
                >
                  {pasteMode ? '📁 From File' : '📋 Paste JSON'}
                </button>

                {pasteMode && (
                  <div style={{ marginTop: 12 }}>
                    <textarea
                      value={pasteText}
                      onChange={(e) => {
                        setPasteText(e.target.value);
                        if (!e.target.value.trim()) {
                          setImportData(null);
                          return;
                        }
                        try {
                          const d = JSON.parse(e.target.value);
                          const err = validateImportData(d);
                          if (err) {
                            setImportError(err);
                            setImportData(null);
                          } else {
                            setImportData(d);
                            setImportError(null);
                          }
                        } catch {
                          setImportError('Invalid JSON');
                          setImportData(null);
                        }
                      }}
                      placeholder="{...workflow JSON...}"
                      style={{
                        width: '100%',
                        height: 160,
                        background: C.bg,
                        color: C.text,
                        border: `1px solid ${importError ? C.red : C.border}`,
                        borderRadius: 6,
                        padding: 12,
                        fontSize: 11,
                        fontFamily: 'monospace',
                      }}
                    />
                    {importData && (
                      <button
                        style={{
                          ...S.btn('primary'),
                          width: '100%',
                          marginTop: 8,
                        }}
                        onClick={handleConfirmImport}
                      >
                        Import
                      </button>
                    )}
                  </div>
                )}

                {importError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      background: C.red + '15',
                      border: `1px solid ${C.red}`,
                      borderRadius: 6,
                      color: C.red,
                      fontSize: 11,
                    }}
                  >
                    {importError}
                  </div>
                )}
              </div>
            ) : (
              /* Preview */
              <div>
                <div
                  style={{
                    background: C.bg,
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    padding: 12,
                    marginBottom: 16,
                    maxHeight: 300,
                    overflow: 'auto',
                    fontSize: 10,
                    fontFamily: 'monospace',
                    color: C.text,
                  }}
                >
                  <div
                    style={{ fontWeight: 700, marginBottom: 8, color: C.blue2 }}
                  >
                    {importData.name}
                  </div>
                  {importData.description && (
                    <div style={{ color: C.muted, marginBottom: 8 }}>
                      {importData.description}
                    </div>
                  )}
                  <div style={{ color: C.dim }}>
                    {importData.steps.length} step(s)
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {importData.steps.map((step, i) => (
                      <div key={i} style={{ marginBottom: 4 }}>
                        {i + 1}. {step.label} ({step.agent})
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    style={{ ...S.btn('ghost'), flex: 1 }}
                    onClick={() => {
                      setPreviewMode(false);
                      setImportData(null);
                    }}
                  >
                    ← Back
                  </button>
                  <button
                    style={{ ...S.btn('primary'), flex: 1 }}
                    onClick={handleConfirmImport}
                  >
                    Import
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
