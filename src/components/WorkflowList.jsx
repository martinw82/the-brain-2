// WorkflowList — filterable list of workflow instances with inline pause/resume actions
import { useState } from 'react';
import { C, S } from '../utils/constants.js';
import { token } from '../api.js';
import WorkflowStatusBadge from './WorkflowStatusBadge.jsx';

// Format relative time (e.g., "3 mins ago")
function formatRelativeTime(dateStr) {
  if (!dateStr) return 'Never';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export default function WorkflowList({ instances, onStatusChange }) {
  const [actionLoading, setActionLoading] = useState({});

  // Sort: running first, then paused, then awaiting_approval, then completed/failed by updated_at desc
  const sorted = [...instances].sort((a, b) => {
    const order = { running: 0, paused: 1, awaiting_approval: 2 };
    const aOrder = order[a.status] ?? 3;
    const bOrder = order[b.status] ?? 3;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
  });

  const handleAction = async (instanceId, action) => {
    setActionLoading((prev) => ({ ...prev, [instanceId]: action }));
    try {
      const res = await fetch(
        `/api/data?resource=workflow-instances&id=${instanceId}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token.get()}`,
          },
          body: JSON.stringify({ action }),
        }
      );
      if (!res.ok) throw new Error('Action failed');
      if (onStatusChange) onStatusChange();
    } catch (e) {
      console.error('Workflow action error:', e);
      alert(`Failed to ${action} workflow`);
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[instanceId];
        return next;
      });
    }
  };

  const handleDelete = async (instanceId) => {
    if (!confirm('Delete this workflow instance? This cannot be undone.'))
      return;
    setActionLoading((prev) => ({ ...prev, [instanceId]: 'delete' }));
    try {
      const res = await fetch(
        `/api/data?resource=workflow-instances&id=${instanceId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token.get()}` },
        }
      );
      if (!res.ok) throw new Error('Delete failed');
      if (onStatusChange) onStatusChange();
    } catch (e) {
      console.error('Delete error:', e);
      alert('Failed to delete instance');
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[instanceId];
        return next;
      });
    }
  };

  if (instances.length === 0) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: C.dim }}>
        No workflows found
      </div>
    );
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 11,
        }}
      >
        <thead>
          <tr style={{ borderBottom: `1px solid ${C.border}` }}>
            {[
              'Name',
              'Project',
              'Status',
              'Step',
              'Last Activity',
              'Actions',
            ].map((h) => (
              <th
                key={h}
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  color: C.dim,
                  fontSize: 9,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((instance) => (
            <tr
              key={instance.id}
              style={{ borderBottom: `1px solid ${C.border}` }}
            >
              <td style={{ padding: '10px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>{instance.template_icon || '?'}</span>
                  <span>{instance.template_name || instance.id}</span>
                </div>
              </td>
              <td style={{ padding: '10px 12px', color: C.muted }}>
                {instance.project_id || '-'}
              </td>
              <td style={{ padding: '10px 12px' }}>
                <WorkflowStatusBadge
                  status={instance.status}
                  stale={
                    instance.status === 'running' &&
                    instance.last_activity_at &&
                    new Date() - new Date(instance.last_activity_at) >
                      5 * 60 * 1000
                  }
                />
              </td>
              <td style={{ padding: '10px 12px', color: C.muted }}>
                {instance.current_step_index ?? 0}
                {instance.template_steps?.length
                  ? ` / ${instance.template_steps.length}`
                  : ''}
              </td>
              <td style={{ padding: '10px 12px', color: C.muted }}>
                {formatRelativeTime(instance.last_activity_at)}
              </td>
              <td style={{ padding: '10px 12px' }}>
                {instance.status === 'running' && (
                  <button
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 9,
                      padding: '4px 8px',
                    }}
                    onClick={() => handleAction(instance.id, 'pause')}
                    disabled={!!actionLoading[instance.id]}
                  >
                    {actionLoading[instance.id] ? '...' : 'Pause'}
                  </button>
                )}
                {instance.status === 'paused' && (
                  <button
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 9,
                      padding: '4px 8px',
                    }}
                    onClick={() => handleAction(instance.id, 'resume')}
                    disabled={!!actionLoading[instance.id]}
                  >
                    {actionLoading[instance.id] ? '...' : 'Resume'}
                  </button>
                )}
                {instance.status === 'running' &&
                  instance.last_activity_at &&
                  new Date() - new Date(instance.last_activity_at) >
                    5 * 60 * 1000 && (
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 9,
                        padding: '4px 8px',
                      }}
                      onClick={() => handleAction(instance.id, 'resume')}
                      disabled={!!actionLoading[instance.id]}
                      title="Resume orphaned workflow"
                    >
                      {actionLoading[instance.id] ? '...' : 'Resume'}
                    </button>
                  )}
                <button
                  style={{
                    ...S.btn('ghost'),
                    fontSize: 9,
                    padding: '4px 8px',
                    color: C.red,
                  }}
                  onClick={() => handleDelete(instance.id)}
                  disabled={!!actionLoading[instance.id]}
                  title="Delete instance"
                >
                  {actionLoading[instance.id] === 'delete' ? '...' : '🗑'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
