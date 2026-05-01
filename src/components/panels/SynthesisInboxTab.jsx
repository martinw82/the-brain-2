import React, { useState, useEffect, useRef } from 'react';
import SmartDumpPanel from '../SmartDumpPanel.jsx';
import { smartDump } from '../../api.js';
import { S, C } from '../../utils/constants.js';

export default function SynthesisInboxTab() {
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [lastSync, setLastSync] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [toastError, setToastError] = useState(false);

  // Keep ref in sync with state
  useEffect(() => {
    syncingRef.current = syncing;
  }, [syncing]);

  const showToast = (msg, isError = false) => {
    setToastMsg(msg);
    setToastError(isError);
    setTimeout(() => {
      setToastMsg(null);
      setToastError(false);
    }, 3000);
  };

  const handleSyncNow = async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      await smartDump.syncTasksMd();
      setLastSync(new Date());
      showToast('TASKS.md synced successfully');
    } catch (err) {
      console.error('TASKS.md sync failed:', err);
      showToast('Sync failed: ' + (err?.message || 'unknown error'), true);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  };

  // Periodic autosync every 5 minutes
  useEffect(() => {
    const interval = setInterval(
      () => {
        handleSyncNow();
      },
      5 * 60 * 1000
    );
    return () => clearInterval(interval);
  }, []);

  return (
    <div
      style={{
        height: 'calc(100vh - 260px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
          padding: '4px 0',
          flexShrink: 0,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 12, color: C.text }}>
          Synthesis Inbox
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {lastSync && (
            <span style={{ fontSize: 8, color: C.dim }}>
              Last sync: {lastSync.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={handleSyncNow}
            disabled={syncing}
            style={{
              ...S.btn('primary'),
              background: syncing ? C.dim : C.blue,
              fontSize: 9,
              padding: '4px 10px',
              minHeight: 'auto',
            }}
          >
            {syncing ? '⟳ Syncing...' : '🔄 Sync Now'}
          </button>
        </div>
      </div>

      {/* Toast */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            background: toastError ? C.red : C.green,
            color: 'white',
            padding: '8px 12px',
            borderRadius: 4,
            fontSize: 10,
            zIndex: 9999,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <SmartDumpPanel isGlobalView={true} defaultTab="review" />
      </div>
    </div>
  );
}
