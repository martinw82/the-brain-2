/**
 * WorkflowVersionHistory - Version history panel with rollback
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

export default function WorkflowVersionHistory({ templateId, onRollback }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState(null);

  const loadVersions = async () => {
    if (!templateId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/data?resource=workflows&action=versions&template_id=${templateId}`
      );
      const data = await res.json();
      setVersions(data.versions || []);
    } catch (e) {
      console.error('[WorkflowVersionHistory] Failed to load:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVersions();
  }, [templateId]);

  const handleRollback = async (version) => {
    if (
      !confirm(
        `Rollback to version ${version.version}? Current changes will be lost.`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(
        `/api/data?resource=workflows&action=rollback&template_id=${templateId}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version_id: version.id }),
        }
      );
      const data = await res.json();
      if (data.success) {
        alert(`Rolled back to version ${version.version}`);
        if (onRollback) {
          onRollback();
        }
        loadVersions();
      } else {
        alert('Rollback failed: ' + data.error);
      }
    } catch (e) {
      console.error('[WorkflowVersionHistory] Rollback failed:', e);
      alert('Rollback failed');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Unknown';
    const d = new Date(dateStr);
    return (
      d.toLocaleDateString() +
      ' ' +
      d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  };

  if (!templateId) {
    return (
      <div
        style={{
          padding: 12,
          textAlign: 'center',
          color: C.muted,
          fontSize: 10,
        }}
      >
        Save the workflow first to track versions
      </div>
    );
  }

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
        <span style={S.label(C.dim)}>Version History</span>
        <button
          style={S.btn('ghost')}
          onClick={loadVersions}
          disabled={loading}
        >
          ↻
        </button>
      </div>

      {loading ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 12,
          }}
        >
          Loading versions...
        </div>
      ) : versions.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 12,
          }}
        >
          No versions saved yet. Save the workflow to create a version.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {versions.map((version) => (
            <div
              key={version.id}
              style={{
                padding: '8px 10px',
                background:
                  selectedVersion?.id === version.id ? C.blue + '15' : C.bg,
                border: `1px solid ${selectedVersion?.id === version.id ? C.blue : C.border}`,
                borderRadius: 6,
                cursor: 'pointer',
              }}
              onClick={() => setSelectedVersion(version)}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <span
                    style={{ fontSize: 11, fontWeight: 700, color: C.blue2 }}
                  >
                    v{version.version}
                  </span>
                  <span style={{ fontSize: 9, color: C.dim, marginLeft: 8 }}>
                    {formatDate(version.created_at)}
                  </span>
                </div>
                <button
                  style={{ ...S.btn('ghost'), fontSize: 8, padding: '2px 6px' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRollback(version);
                  }}
                >
                  Rollback
                </button>
              </div>
              {version.change_summary && (
                <div style={{ fontSize: 9, color: C.muted, marginTop: 4 }}>
                  {version.change_summary}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
