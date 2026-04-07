// WorkflowsPage — page wrapper with data fetching and filter controls
import { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import { token } from '../api.js';
import WorkflowList from '../components/WorkflowList.jsx';

const FILTERS = [
  { id: 'all', label: 'All', query: '' },
  { id: 'running', label: 'Running', query: '&status=running' },
  { id: 'paused', label: 'Paused', query: '&status=paused' },
  { id: 'completed', label: 'Completed', query: '&status=completed' },
  { id: 'failed', label: 'Failed', query: '&status=failed' },
  { id: 'orphaned', label: 'Orphaned', query: '&stale=true' },
];

export default function WorkflowsPage() {
  const [filter, setFilter] = useState('all');
  const [instances, setInstances] = useState([]);
  const [counts, setCounts] = useState({ running: 0, paused: 0, orphaned: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchInstances = async (filterId = 'all') => {
    setLoading(true);
    setError('');
    try {
      const filt = FILTERS.find((f) => f.id === filterId);
      const res = await fetch(
        `/api/data?resource=workflow-instances${filt?.query || ''}`,
        { headers: { Authorization: `Bearer ${token.get()}` } }
      );
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      setInstances(data.instances || []);
    } catch (e) {
      console.error('Fetch error:', e);
      setError('Failed to load workflows');
    } finally {
      setLoading(false);
    }
  };

  const fetchCounts = async () => {
    try {
      const [running, paused, orphaned] = await Promise.all([
        fetch('/api/data?resource=workflow-instances&status=running', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }),
        fetch('/api/data?resource=workflow-instances&status=paused', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }),
        fetch('/api/data?resource=workflow-instances&stale=true', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }),
      ]);
      const [runningData, pausedData, orphanedData] = await Promise.all([
        running.json(),
        paused.json(),
        orphaned.json(),
      ]);
      setCounts({
        running: runningData.instances?.length || 0,
        paused: pausedData.instances?.length || 0,
        orphaned: orphanedData.instances?.length || 0,
      });
    } catch (e) {
      console.error('Count fetch error:', e);
    }
  };

  useEffect(() => {
    fetchInstances(filter);
    fetchCounts();
  }, []);

  const handleFilterChange = (filterId) => {
    setFilter(filterId);
    fetchInstances(filterId);
  };

  const handleStatusChange = () => {
    fetchInstances(filter);
    fetchCounts();
  };

  return (
    <div style={{ padding: 16 }}>
      {/* Summary bar */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          marginBottom: 16,
          padding: '12px 16px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
        }}
      >
        <div style={{ fontSize: 10, color: C.dim }}>SUMMARY</div>
        <div style={{ display: 'flex', gap: 12, fontSize: 11 }}>
          <span>
            <span style={{ color: C.blue2, fontWeight: 700 }}>
              {counts.running}
            </span>
            <span style={{ color: C.dim }}> Running</span>
          </span>
          <span>
            <span style={{ color: C.amber, fontWeight: 700 }}>
              {counts.paused}
            </span>
            <span style={{ color: C.dim }}> Paused</span>
          </span>
          <span>
            <span style={{ color: C.red, fontWeight: 700 }}>
              {counts.orphaned}
            </span>
            <span style={{ color: C.dim }}> Orphaned</span>
          </span>
        </div>
      </div>

      {/* Filter tabs */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          marginBottom: 16,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        {FILTERS.map((f) => (
          <button
            key={f.id}
            style={S.tab(filter === f.id, filter === f.id ? C.blue2 : C.dim)}
            onClick={() => handleFilterChange(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {error && (
        <div
          style={{
            padding: 24,
            textAlign: 'center',
            color: C.red,
            background: `${C.red}10`,
            borderRadius: 8,
          }}
        >
          {error}{' '}
          <button
            style={{ ...S.btn('ghost'), marginLeft: 8 }}
            onClick={() => fetchInstances(filter)}
          >
            Retry
          </button>
        </div>
      )}
      {loading && (
        <div style={{ padding: 24, textAlign: 'center', color: C.dim }}>
          Loading workflows...
        </div>
      )}
      {!loading && !error && instances.length === 0 && (
        <div style={{ padding: 24, textAlign: 'center', color: C.dim }}>
          No workflows found
        </div>
      )}
      {!loading && !error && instances.length > 0 && (
        <WorkflowList
          instances={instances}
          onStatusChange={handleStatusChange}
        />
      )}
    </div>
  );
}
