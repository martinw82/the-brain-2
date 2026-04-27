import React, { useState, useEffect } from 'react';
import SmartDumpPanel from '../SmartDumpPanel.jsx';
import { smartDump } from '../../api.js';

// Global view of SmartDump – shows all pending synthesis and review across projects
export default function SynthesisInboxTab() {
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState(null);

  // Periodic sync every 5 minutes
  useEffect(() => {
    const interval = setInterval(
      () => {
        setSyncing(true);
        smartDump
          .syncTasksMd()
          .then(() => {
            setLastSync(new Date());
          })
          .catch((err) => {
            console.error('Periodic TASKS.md sync failed:', err);
          })
          .finally(() => {
            setSyncing(false);
          });
      },
      5 * 60 * 1000
    ); // 5 minutes

    return () => clearInterval(interval);
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const result = await smartDump.syncTasksMd();
      setLastSync(new Date());
      alert(`TASKS.md synced: ${result.message || 'OK'}`);
    } catch (err) {
      alert('Sync failed: ' + err.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div style={{ padding: '16px' }}>
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <button
          onClick={handleSyncNow}
          disabled={syncing}
          style={{
            padding: '6px 12px',
            background: syncing ? '#ccc' : '#007bff',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            cursor: syncing ? 'not-allowed' : 'pointer',
          }}
        >
          {syncing ? 'Syncing...' : 'Sync Now'}
        </button>
        {lastSync && (
          <span style={{ color: '#666', fontSize: '0.9em' }}>
            Last sync: {lastSync.toLocaleTimeString()}
          </span>
        )}
      </div>
      <SmartDumpPanel isGlobalView={true} defaultTab="review" />
    </div>
  );
}
