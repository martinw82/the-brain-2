/**
 * Trust Approval Panel (Phase 1)
 * Brain OS v2.2
 *
 * Unified approval inbox with project filters.
 * Shows pending trust gates, approve/reject/modify actions.
 */

import { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import PropTypes from 'prop-types';
import { TIER_LABELS } from '../config/trustLadder.js';
import { onTaskComplete } from '../workflows.js';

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

const tierColors = {
  1: C.amber,
  2: C.blue2,
  3: C.green,
};

/**
 * Parse a brain:// URI to extract the file path.
 * @param {string} uri - brain:// URI
 * @returns {string|null} - File path or null
 */
function parseBrainUri(uri) {
  if (!uri) return null;
  const match = uri.match(/^brain:\/\/project\/[^/]+\/file\/(.+)$/);
  return match ? match[1] : null;
}

/**
 * Parse pending gate JSON safely.
 * @param {string|object} pendingGate - Pending gate data
 * @returns {object|null} - Parsed gate data or null
 */
function parsePendingGate(pendingGate) {
  if (!pendingGate) return null;
  if (typeof pendingGate === 'object') return pendingGate;
  try {
    return JSON.parse(pendingGate);
  } catch {
    // If it's just a string (old format), return it as step_id
    return { step_id: pendingGate, step_label: pendingGate, output_uris: [] };
  }
}
export default function TrustApprovalPanel({
  token,
  projectFilter = null,
  onFileClick = null,
  onNavigateToProject = null,
}) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [decidingId, setDecidingId] = useState(null);
  const [notes, setNotes] = useState('');

  const fetchPending = useCallback(async () => {
    try {
      setLoading(true);
      const url = projectFilter
        ? `/api/data?resource=trust&project_id=${encodeURIComponent(projectFilter)}`
        : '/api/data?resource=trust';

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 429) {
        // Rate limited - keep existing data, don't show error
        setLoading(false);
        return;
      }

      if (!res.ok) throw new Error('Failed to fetch pending gates');
      const data = await res.json();
      setPending(data.pending || []);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, projectFilter]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  // Register global refresh function so WorkflowRunner can notify us
  useEffect(() => {
    window.refreshTrustPanel = () => {
      fetchPending();
    };
    return () => {
      delete window.refreshTrustPanel;
    };
  }, [fetchPending]);

  const handleDecision = async (item, decision) => {
    setDecidingId(item.instance_id);
    try {
      const gateData = parsePendingGate(item.pending_gate);

      // Step 1: Record the trust decision
      const res = await fetch('/api/data?resource=trust', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          workflow_id: item.workflow_id,
          run_id: item.instance_id,
          gate_name: gateData?.step_id || item.pending_gate,
          decision,
          notes: notes || null,
          instance_id: item.instance_id,
        }),
      });

      if (!res.ok) throw new Error('Decision failed');

      // Step 2: If approved, also notify the workflow runner to continue
      if (decision === 'approved') {
        // Find and complete the associated approval task
        try {
          const tasksRes = await fetch(
            `/api/data?resource=tasks&workflow_instance_id=${item.instance_id}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (tasksRes.ok) {
            const tasksData = await tasksRes.json();
            const approvalTask = tasksData.tasks?.find(
              (t) =>
                t.workflow_instance_id === item.instance_id &&
                t.status !== 'complete' &&
                t.status !== 'cancelled'
            );
            if (approvalTask) {
              // Complete the task to trigger workflow advancement
              await fetch(
                `/api/data?resource=tasks&id=${approvalTask.id}&action=complete`,
                {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    result_summary: notes || 'Approved via Trust Panel',
                  }),
                }
              );
              // Notify workflow runner
              await onTaskComplete(approvalTask.id);
            }
          }
        } catch (taskErr) {
          console.warn(
            '[TrustPanel] Failed to complete approval task:',
            taskErr
          );
          // Don't fail the whole approval if task completion fails
        }
      }

      setNotes('');
      await fetchPending();
    } catch (e) {
      setError(e.message);
    } finally {
      setDecidingId(null);
    }
  };

  const handleFileClick = (uri, projectId) => {
    const filePath = parseBrainUri(uri);
    if (filePath && onFileClick) {
      onFileClick(filePath);
    } else if (projectId && onNavigateToProject) {
      // Navigate to project and then the file
      onNavigateToProject(projectId, filePath);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 24, color: C.muted, fontFamily: 'monospace' }}>
        Loading pending approvals...
      </div>
    );
  }

  return (
    <div style={{ padding: 16, fontFamily: 'monospace' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <h3 style={{ margin: 0, color: C.text, fontSize: 14 }}>
          Trust Approval Queue
        </h3>
        <span
          style={{
            background: pending.length > 0 ? C.amber : C.dim,
            color: pending.length > 0 ? '#000' : C.muted,
            padding: '2px 8px',
            borderRadius: 10,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          {pending.length}
        </span>
        <button
          onClick={fetchPending}
          style={{
            marginLeft: 'auto',
            background: 'none',
            border: `1px solid ${C.border}`,
            color: C.muted,
            padding: '4px 10px',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 11,
          }}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div style={{ color: C.red, fontSize: 12, marginBottom: 12 }}>
          {error}
        </div>
      )}

      {pending.length === 0 && (
        <div
          style={{
            color: C.muted,
            fontSize: 12,
            textAlign: 'center',
            padding: 32,
          }}
        >
          No pending approvals. All clear.
        </div>
      )}

      {pending.map((item) => {
        const gateData = parsePendingGate(item.pending_gate);
        return (
          <div
            key={item.instance_id}
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              padding: 14,
              marginBottom: 10,
            }}
          >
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
                  background: tierColors[item.current_tier] || C.muted,
                  color: '#000',
                  padding: '1px 6px',
                  borderRadius: 4,
                  fontSize: 10,
                  fontWeight: 600,
                }}
              >
                Tier {item.current_tier} —{' '}
                {TIER_LABELS[item.current_tier] || 'Unknown'}
              </span>
              <span style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>
                {gateData?.step_label || gateData?.step_id || 'Unknown Step'}
              </span>
            </div>

            <div style={{ color: C.muted, fontSize: 11, marginBottom: 8 }}>
              Workflow: {item.workflow_id}
              {item.project_id && ` | Project: ${item.project_id}`}
              {` | Runs: ${item.run_count} | Approvals: ${item.approval_count}`}
              {gateData?.paused_at &&
                ` | Paused: ${new Date(gateData.paused_at).toLocaleString()}`}
            </div>

            {/* Output Files Section */}
            {gateData?.output_uris && gateData.output_uris.length > 0 ? (
              <div style={{ marginBottom: 12 }}>
                <div
                  style={{
                    color: C.muted,
                    fontSize: 10,
                    marginBottom: 4,
                    textTransform: 'uppercase',
                  }}
                >
                  Output Files ({gateData.output_uris.length}):
                </div>
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                >
                  {gateData.output_uris.map((uri, idx) => {
                    const filePath = parseBrainUri(uri);
                    const displayName = filePath
                      ? filePath.split('/').pop()
                      : uri;
                    return (
                      <div
                        key={idx}
                        onClick={() => handleFileClick(uri, item.project_id)}
                        style={{
                          color: C.blue2,
                          fontSize: 11,
                          cursor:
                            onFileClick || onNavigateToProject
                              ? 'pointer'
                              : 'default',
                          textDecoration:
                            onFileClick || onNavigateToProject
                              ? 'underline'
                              : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        title={filePath || uri}
                      >
                        <span>📄</span>
                        <span>{displayName}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div style={{ marginBottom: 12, color: C.amber, fontSize: 11 }}>
                ⚠️ No output files recorded for this step
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={decidingId === item.instance_id ? notes : ''}
                onChange={(e) => {
                  setDecidingId(item.instance_id);
                  setNotes(e.target.value);
                }}
                style={{
                  flex: 1,
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  color: C.text,
                  padding: '5px 8px',
                  borderRadius: 4,
                  fontSize: 11,
                  fontFamily: 'monospace',
                }}
              />
              <button
                onClick={() => handleDecision(item, 'approved')}
                disabled={decidingId === item.instance_id}
                style={{
                  background: C.green,
                  color: '#000',
                  border: 'none',
                  padding: '5px 12px',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                Approve
              </button>
              <button
                onClick={() => handleDecision(item, 'rejected')}
                disabled={decidingId === item.instance_id}
                style={{
                  background: C.red,
                  color: '#fff',
                  border: 'none',
                  padding: '5px 12px',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                Reject
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

TrustApprovalPanel.propTypes = {
  token: PropTypes.string.isRequired,
  projectFilter: PropTypes.string,
  onFileClick: PropTypes.func,
  onNavigateToProject: PropTypes.func,
};
