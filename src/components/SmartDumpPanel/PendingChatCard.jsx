import React, { useState } from 'react';
import { S, C } from '../../utils/constants.js';
import { token } from '../../api.js';

/**
 * PendingChatCard — represents a Chat entity awaiting synthesis.
 * Props:
 *   chat: object — the Chat entity (from rel_entities, type=Chat)
 *   onDismiss: (uri: string) => void
 *   onProcessNow: (uri: string) => void
 */
export default function PendingChatCard({ chat, onDismiss, onProcessNow }) {
  const { uri, name, l0_raw, metadata = {}, status_detail, created_at } = chat;
  const source = metadata.source || 'unknown';
  const chunkCount = metadata.chunk_count || '?';
  const projectName = metadata.project_name || 'No Project';
  const parseError = metadata.parse_error; // Show parse error prominently if present

  const [showInfo, setShowInfo] = useState(false);
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Truncate raw content for preview
  const preview = l0_raw
    ? l0_raw.substring(0, 200) + (l0_raw.length > 200 ? '...' : '')
    : '';

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/data?resource=synthesis-logs&chat_uri=${encodeURIComponent(uri)}&limit=20`,
        {
          headers: {
            Authorization: `Bearer ${token.get()}`,
          },
        }
      );
      const data = await res.json();
      setLogs(data.logs || []);
    } catch (e) {
      console.error('Failed to fetch logs:', e);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleInfoClick = () => {
    setShowInfo(true);
    if (logs.length === 0) fetchLogs();
  };

  const handleProcessNowClick = async () => {
    setProcessing(true);
    try {
      await onProcessNow(uri);
    } catch (err) {
      console.error('Process now failed:', err);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div style={{ ...S.card(false), borderLeft: `3px solid ${C.blue2}` }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 6,
        }}
      >
        <div>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{name || uri}</div>
          <div style={{ fontSize: 9, color: C.dim, marginBottom: 4 }}>
            <span style={{ marginRight: 8 }}>{source}</span>
            <span>{chunkCount} chunks</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 8, color: C.muted }}>
            {new Date(created_at).toLocaleString()}
          </div>
        </div>
      </div>
      <div
        style={{
          fontSize: 11,
          color: C.text,
          marginBottom: 8,
          lineHeight: 1.4,
        }}
      >
        {preview}
        {parseError && (
          <div
            style={{
              marginTop: 6,
              padding: 6,
              background: C.error + '15',
              borderLeft: `3px solid ${C.error}`,
              borderRadius: 3,
              fontSize: 10,
            }}
          >
            <strong style={{ color: C.error }}>Synthesis failed:</strong>{' '}
            {String(parseError).substring(0, 200)}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          onClick={handleProcessNowClick}
          disabled={processing}
          style={{
            ...S.btn('primary', C.blue2),
            opacity: processing ? 0.6 : 1,
            cursor: processing ? 'not-allowed' : 'pointer',
          }}
        >
          {processing ? 'Processing...' : 'Process Now'}
        </button>
        <button onClick={() => onDismiss(uri)} style={S.btn('ghost')}>
          Dismiss
        </button>
        <button onClick={handleInfoClick} style={S.btn('ghost')}>
          Info
        </button>
        {!projectName ||
          (projectName === 'No Project' && (
            <span style={{ ...S.label(), color: C.red }}>Orphan</span>
          ))}
      </div>

      {/* Info Modal */}
      {showInfo && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              ...S.card(true),
              width: '600px',
              maxHeight: '80vh',
              overflow: 'auto',
            }}
          >
            <h3 style={{ marginBottom: 12 }}>Synthesis Diagnostics</h3>
            <div style={{ marginBottom: 12 }}>
              <strong>URI:</strong> {uri}
              <br />
              <strong>Status:</strong> {status_detail}
              <br />
              <strong>Created:</strong> {new Date(created_at).toLocaleString()}
              <br />
            </div>

            <div style={{ marginBottom: 12 }}>
              <strong>Metadata (raw):</strong>
              <pre
                style={{
                  background: C.bg,
                  padding: 8,
                  borderRadius: 4,
                  fontSize: 10,
                  overflow: 'auto',
                  maxHeight: 150,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                }}
              >
                {JSON.stringify(metadata, null, 2)}
              </pre>
            </div>

            <div style={{ marginBottom: 12 }}>
              <strong>Raw Content Preview:</strong>
              <pre
                style={{
                  background: C.bg,
                  padding: 8,
                  borderRadius: 4,
                  fontSize: 10,
                  overflow: 'auto',
                  maxHeight: 150,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                }}
              >
                {l0_raw ? l0_raw.substring(0, 1000) : '(empty)'}
              </pre>
            </div>

            <div>
              <strong>Synthesis Logs:</strong>
              {loadingLogs ? (
                <div style={{ padding: 8 }}>Loading logs...</div>
              ) : logs.length === 0 ? (
                <div style={{ padding: 8, color: C.dim }}>
                  No logs found for this item.
                </div>
              ) : (
                <table
                  style={{
                    width: '100%',
                    fontSize: 10,
                    borderCollapse: 'collapse',
                  }}
                >
                  <thead>
                    <tr style={{ background: C.bg }}>
                      <th style={{ textAlign: 'left', padding: 4 }}>Phase</th>
                      <th style={{ textAlign: 'left', padding: 4 }}>Message</th>
                      <th style={{ textAlign: 'right', padding: 4 }}>
                        Dur (ms)
                      </th>
                      <th style={{ textAlign: 'left', padding: 4 }}>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log, i) => (
                      <tr
                        key={i}
                        style={{ borderBottom: `1px solid ${C.border}` }}
                      >
                        <td style={{ padding: 4 }}>{log.phase}</td>
                        <td style={{ padding: 4 }}>{log.message}</td>
                        <td style={{ textAlign: 'right', padding: 4 }}>
                          {log.duration_ms ?? '-'}
                        </td>
                        <td style={{ padding: 4, color: C.dim }}>
                          {new Date(log.created_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <button
                onClick={() => setShowInfo(false)}
                style={S.btn('primary')}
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
