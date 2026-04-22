/**
 * Worker Management Page
 *
 * Full-page UI for managing worker connections.
 * Includes: list, create, edit, delete, and token generation.
 */

import { useState, useEffect } from 'react';
import { worker } from '../api.js';
import { C, S } from '../utils/constants.js';

const DEFAULT_CAPABILITIES = {
  'content.storyboard': {
    available: true,
    description: 'Generate storyboard JSON',
  },
  'asset.plan': { available: true, description: 'Source and download assets' },
  'video.render': { available: true, description: 'Remotion video rendering' },
  'content.publish': { available: true, description: 'Upload preparation' },
  'shell.execute': { available: true, description: 'General shell commands' },
  'file.write': { available: true, description: 'File operations' },
  'web.search': { available: true, description: 'Web research' },
};

export default function WorkerManagement() {
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [generatedToken, setGeneratedToken] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    worker_id: '',
    name: '',
    worker_type: 'dumb',
    connection_type: 'polling',
    http_url: '',
    capabilities: { ...DEFAULT_CAPABILITIES },
  });

  useEffect(() => {
    loadWorkers();
  }, []);

  const loadWorkers = async () => {
    try {
      setLoading(true);
      const data = await worker.list();
      setWorkers(data.workers || []);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const result = await worker.create(formData);
      if (result.success) {
        setGeneratedToken(result.token);
        setShowCreateModal(false);
        setShowTokenModal(true);
        loadWorkers();
      }
    } catch (e) {
      alert('Error creating worker: ' + e.message);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this worker?')) return;
    try {
      await worker.delete(id);
      loadWorkers();
    } catch (e) {
      alert('Error deleting worker: ' + e.message);
    }
  };

  const handleResetWorker = async (id, workerId) => {
    if (!confirm('Reset worker status to "online" and clear stuck job?'))
      return;
    try {
      await worker.update(id, { status: 'online', current_job_id: null });
      loadWorkers();
    } catch (e) {
      alert('Error resetting worker: ' + e.message);
    }
  };

  const handleGenerateToken = async (workerId) => {
    try {
      const result = await worker.generateToken(workerId);
      if (result.success) {
        setGeneratedToken(result.token);
        setSelectedWorker(workerId);
        setShowTokenModal(true);
      }
    } catch (e) {
      alert('Error generating token: ' + e.message);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return C.green;
      case 'busy':
        return C.blue;
      case 'offline':
        return C.red;
      default:
        return C.dim;
    }
  };

  const formatDate = (date) => {
    if (!date) return 'Never';
    return new Date(date).toLocaleString();
  };

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: C.dim }}>
        Loading workers...
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>
            Worker Management
          </h1>
          <p style={{ margin: '8px 0 0 0', color: C.dim, fontSize: 14 }}>
            Manage workers that execute workflow steps locally
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            padding: '10px 20px',
            background: C.blue,
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 14,
            fontWeight: 500,
          }}
        >
          + Register New Worker
        </button>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            padding: 16,
            background: 'rgba(239,68,68,0.1)',
            border: `1px solid ${C.red}`,
            borderRadius: 8,
            marginBottom: 24,
            color: C.red,
          }}
        >
          Error: {error}
        </div>
      )}

      {/* Workers List */}
      {workers.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: 60,
            background: C.surface,
            borderRadius: 12,
            border: `1px dashed ${C.border}`,
          }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>💻</div>
          <h3 style={{ margin: '0 0 8px 0', fontWeight: 500 }}>
            No workers registered
          </h3>
          <p style={{ color: C.dim, margin: 0 }}>
            Register a worker to execute workflow steps on your local machine
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {workers.map((w) => (
            <div
              key={w.id}
              style={{
                padding: 20,
                background: C.surface,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      marginBottom: 8,
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
                      {w.name}
                    </h3>
                    <span
                      style={{
                        padding: '4px 12px',
                        background: getStatusColor(w.status) + '20',
                        color: getStatusColor(w.status),
                        borderRadius: 12,
                        fontSize: 12,
                        fontWeight: 500,
                        textTransform: 'uppercase',
                      }}
                    >
                      {w.status}
                    </span>
                  </div>
                  <div
                    style={{
                      color: C.dim,
                      fontSize: 13,
                      fontFamily: 'monospace',
                    }}
                  >
                    ID: {w.worker_id}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {w.status === 'busy' && (
                    <button
                      onClick={() => handleResetWorker(w.id, w.worker_id)}
                      style={{
                        padding: '8px 16px',
                        background: 'transparent',
                        border: `1px solid ${C.amber}40`,
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontSize: 13,
                        color: C.amber,
                      }}
                    >
                      🔄 Reset
                    </button>
                  )}
                  <button
                    onClick={() => handleGenerateToken(w.worker_id)}
                    style={{
                      padding: '8px 16px',
                      background: 'transparent',
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 13,
                      color: C.dim,
                    }}
                  >
                    🔑 Token
                  </button>
                  <button
                    onClick={() => handleDelete(w.id)}
                    style={{
                      padding: '8px 16px',
                      background: 'transparent',
                      border: `1px solid ${C.red}40`,
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 13,
                      color: C.red,
                    }}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>

              {/* Capabilities */}
              <div style={{ marginTop: 16 }}>
                <div
                  style={{
                    fontSize: 12,
                    color: C.dim,
                    marginBottom: 8,
                    textTransform: 'uppercase',
                  }}
                >
                  Capabilities
                </div>
                {w.worker_type === 'smart' ? (
                  // Smart worker: show wildcard and opt-outs
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <span
                        style={{
                          padding: '4px 10px',
                          background: C.green + '15',
                          color: C.green,
                          borderRadius: 4,
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        * (universal)
                      </span>
                      <span style={{ fontSize: 12, color: C.dim }}>
                        Handles all job types by default
                      </span>
                    </div>
                    {Object.entries(w.capabilities || {}).some(
                      ([cap, config]) =>
                        cap !== '*' && config.available === false
                    ) && (
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <span style={{ fontSize: 11, color: C.dim }}>
                          Opt-outs:
                        </span>
                        {Object.entries(w.capabilities || {})
                          .filter(
                            ([cap, config]) =>
                              cap !== '*' && config.available === false
                          )
                          .map(([cap]) => (
                            <span
                              key={cap}
                              style={{
                                padding: '4px 10px',
                                background: C.red + '15',
                                color: C.red,
                                borderRadius: 4,
                                fontSize: 12,
                                textDecoration: 'line-through',
                              }}
                            >
                              {cap}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                ) : (
                  // Dumb worker: show explicit capabilities
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {Object.entries(w.capabilities || {}).map(
                      ([cap, config]) =>
                        config.available !== false && (
                          <span
                            key={cap}
                            style={{
                              padding: '4px 10px',
                              background: C.blue + '15',
                              color: C.blue,
                              borderRadius: 4,
                              fontSize: 12,
                            }}
                          >
                            {cap}
                          </span>
                        )
                    )}
                  </div>
                )}
              </div>

              {/* Connection Info */}
              <div
                style={{
                  marginTop: 16,
                  paddingTop: 16,
                  borderTop: `1px solid ${C.border}`,
                  display: 'flex',
                  gap: 24,
                  fontSize: 12,
                  color: C.dim,
                }}
              >
                <div>
                  Type:{' '}
                  <strong style={{ color: C.fg }}>
                    {w.connection_type || 'sse'}
                  </strong>
                </div>
                <div>
                  Worker Type:
                  <strong
                    style={{
                      color: w.worker_type === 'smart' ? C.green : C.dim,
                    }}
                  >
                    {w.worker_type === 'smart' ? '🧠 Smart' : '🤖 Dumb'}
                  </strong>
                </div>
                {w.http_url && (
                  <div>
                    URL: <strong style={{ color: C.fg }}>{w.http_url}</strong>
                  </div>
                )}
                <div>
                  Platform:{' '}
                  <strong style={{ color: C.fg }}>
                    {w.platform || 'unknown'}
                  </strong>
                </div>
                <div>
                  Last seen:{' '}
                  <strong style={{ color: C.fg }}>
                    {formatDate(w.last_seen)}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div style={modalOverlayStyle}>
          <div style={modalStyle}>
            <h2 style={{ margin: '0 0 20px 0' }}>Register New Worker</h2>
            <form onSubmit={handleCreate}>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Worker ID *</label>
                <input
                  type="text"
                  value={formData.worker_id}
                  onChange={(e) =>
                    setFormData({ ...formData, worker_id: e.target.value })
                  }
                  placeholder="e.g., openclaw-001"
                  style={inputStyle}
                  required
                />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Display Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="e.g., My OpenClaw Worker"
                  style={inputStyle}
                />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Connection Type</label>
                <select
                  value={formData.connection_type}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      connection_type: e.target.value,
                    })
                  }
                  style={inputStyle}
                >
                  <option value="polling">Polling (recommended)</option>
                  <option value="sse">Server-Sent Events</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Worker Type</label>
                <select
                  value={formData.worker_type}
                  onChange={(e) =>
                    setFormData({ ...formData, worker_type: e.target.value })
                  }
                  style={inputStyle}
                >
                  <option value="dumb">
                    🤖 Dumb - Explicit capabilities only
                  </option>
                  <option value="smart">
                    🧠 Smart - Universal with opt-outs
                  </option>
                </select>
                <div style={{ fontSize: 11, color: C.dim, marginTop: 4 }}>
                  {formData.worker_type === 'smart'
                    ? 'Smart workers handle ALL job types by default. Only opt-out capabilities you cannot support.'
                    : 'Dumb workers must explicitly list every capability they support.'}
                </div>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>HTTP URL (optional)</label>
                <input
                  type="text"
                  value={formData.http_url}
                  onChange={(e) =>
                    setFormData({ ...formData, http_url: e.target.value })
                  }
                  placeholder="e.g., http://192.168.1.100:3000"
                  style={inputStyle}
                />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={labelStyle}>
                  {formData.worker_type === 'smart'
                    ? 'Opt-out Capabilities (optional)'
                    : 'Capabilities'}
                </label>
                {formData.worker_type === 'smart' ? (
                  <>
                    <div
                      style={{
                        padding: '10px 12px',
                        background: C.green + '15',
                        borderRadius: 6,
                        marginBottom: 12,
                        fontSize: 13,
                        color: C.green,
                      }}
                    >
                      ✅ All job types are enabled by default. Uncheck
                      capabilities you cannot support.
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {Object.entries(DEFAULT_CAPABILITIES).map(
                        ([cap, config]) => (
                          <label
                            key={cap}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={
                                formData.capabilities[cap]?.available !== false
                              }
                              onChange={(e) =>
                                setFormData({
                                  ...formData,
                                  capabilities: {
                                    ...formData.capabilities,
                                    [cap]: {
                                      ...config,
                                      available: e.target.checked,
                                    },
                                  },
                                })
                              }
                            />
                            <span style={{ fontSize: 14 }}>
                              {cap}{' '}
                              <span style={{ color: C.dim }}>
                                ({config.description})
                              </span>
                              {!formData.capabilities[cap]?.available && (
                                <span style={{ color: C.red, marginLeft: 8 }}>
                                  — opted out
                                </span>
                              )}
                            </span>
                          </label>
                        )
                      )}
                    </div>
                  </>
                ) : (
                  <div
                    style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    {Object.entries(DEFAULT_CAPABILITIES).map(
                      ([cap, config]) => (
                        <label
                          key={cap}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={
                              formData.capabilities[cap]?.available !== false
                            }
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                capabilities: {
                                  ...formData.capabilities,
                                  [cap]: {
                                    ...config,
                                    available: e.target.checked,
                                  },
                                },
                              })
                            }
                          />
                          <span style={{ fontSize: 14 }}>
                            {cap}{' '}
                            <span style={{ color: C.dim }}>
                              ({config.description})
                            </span>
                          </span>
                        </label>
                      )
                    )}
                  </div>
                )}
              </div>
              <div
                style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}
              >
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  style={secondaryButtonStyle}
                >
                  Cancel
                </button>
                <button type="submit" style={primaryButtonStyle}>
                  Register Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Token Modal */}
      {showTokenModal && generatedToken && (
        <div style={modalOverlayStyle}>
          <div style={modalStyle}>
            <h2 style={{ margin: '0 0 20px 0' }}>🔑 Worker Token Generated</h2>
            <p style={{ color: C.dim, marginBottom: 16 }}>
              Copy this token and set it as <code>WORKER_TOKEN</code> in your
              worker environment:
            </p>
            <div
              style={{
                padding: 16,
                background: '#000',
                borderRadius: 8,
                fontFamily: 'monospace',
                fontSize: 12,
                wordBreak: 'break-all',
                marginBottom: 16,
                border: `1px solid ${C.border}`,
              }}
            >
              {generatedToken}
            </div>
            <div
              style={{
                padding: 12,
                background: C.amber + '15',
                borderRadius: 8,
                marginBottom: 20,
                fontSize: 13,
              }}
            >
              <strong>⚠️ Important:</strong> This token will only be shown once.
              Store it securely!
            </div>
            <div
              style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}
            >
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatedToken);
                  alert('Token copied to clipboard!');
                }}
                style={primaryButtonStyle}
              >
                📋 Copy Token
              </button>
              <button
                onClick={() => {
                  setShowTokenModal(false);
                  setGeneratedToken(null);
                }}
                style={secondaryButtonStyle}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Styles
const modalOverlayStyle = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: 'rgba(0,0,0,0.7)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: 20,
};

const modalStyle = {
  background: C.bg,
  padding: 28,
  borderRadius: 12,
  width: '100%',
  maxWidth: 500,
  maxHeight: '90vh',
  overflow: 'auto',
  border: `1px solid ${C.border}`,
};

const labelStyle = {
  display: 'block',
  marginBottom: 6,
  fontSize: 13,
  fontWeight: 500,
  color: C.fg,
};

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  background: C.surface,
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  color: C.fg,
  fontSize: 14,
  boxSizing: 'border-box',
};

const primaryButtonStyle = {
  padding: '10px 20px',
  background: C.blue,
  color: 'white',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 500,
};

const secondaryButtonStyle = {
  padding: '10px 20px',
  background: 'transparent',
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 14,
  color: C.dim,
};
