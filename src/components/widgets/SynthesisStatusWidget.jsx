import { useState, useEffect } from 'react';
import { C } from '../../utils/constants.js';

export default function SynthesisStatusWidget() {
  const [data, setData] = useState({
    pending_synthesis: 0,
    pending_review: 0,
    last_run_ago_minutes: null,
    today_cost_usd: 0,
    daily_cap_usd: 5.0,
  });
  const [error, setError] = useState(null);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const response = await fetch('/api/data?resource=synthesis-status');
      if (!response.ok) throw new Error('Failed to fetch');
      const result = await response.json();
      setData(result);
      setError(null);
    } catch (e) {
      console.error('[SynthesisStatusWidget] Error:', e.message);
      setError(e.message);
    }
  };

  // Derived state
  const costNearCap =
    data.daily_cap_usd > 0 && data.today_cost_usd / data.daily_cap_usd > 0.8;
  const backlogHigh = data.pending_review > 20;
  const lastRunAgo =
    data.last_run_ago_minutes !== null
      ? `${data.last_run_ago_minutes} min ago`
      : 'never';

  if (error) {
    return (
      <div className="status-widget" style={{ color: C.dim, fontSize: 9 }}>
        Error loading synthesis status
      </div>
    );
  }

  return (
    <div className="status-widget">
      {backlogHigh && (
        <div className="alert alert-warning">
          ⚠️ Review queue has {data.pending_review} items pending attention
        </div>
      )}
      {costNearCap && (
        <div className="alert alert-warning">
          💰 Daily cost cap{' '}
          {Math.round((data.today_cost_usd / data.daily_cap_usd) * 100)}%
          reached
        </div>
      )}
      <div className="metric">
        <label>Pending Synthesis</label>
        <value>{data.pending_synthesis}</value>
      </div>
      <div className="metric">
        <label>Review Queue</label>
        <value>{data.pending_review}</value>
      </div>
      <div className="metric">
        <label>Last run</label>
        <value>{lastRunAgo}</value>
      </div>
      <div className="metric">
        <label>Today's cost</label>
        <value className={costNearCap ? 'warning' : ''}>
          ${data.today_cost_usd.toFixed(2)} / ${data.daily_cap_usd.toFixed(2)}
        </value>
      </div>
    </div>
  );
}
