// src/components/ProviderDiagnostics.jsx — Provider Diagnostics Dashboard
// Merged: working ProviderTest per-model cards + fixed Synthesis with server-side LLM cascade
// Phase 8 + Phase 9 unified diagnostics suite

import React, { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import {
  providerDiagnostics,
  userAISettings,
  providerTest,
  dataApi,
  token,
} from '../api.js';

// ── SHARED COMPONENTS ─────────────────────────────────────────

const STATUS_COLORS = {
  // Overview statuses
  healthy: C.green,
  degraded: C.amber,
  down: C.red,
  no_key: C.muted,
  available: C.blue2,
  unknown: C.dim,
  // Test statuses (from ProviderTest)
  success: C.green,
  error: C.red,
  testing: C.amber,
  pending: C.dim,
};

const STATUS_LABELS = {
  healthy: 'HEALTHY',
  degraded: 'DEGRADED',
  down: 'DOWN',
  no_key: 'NO KEY',
  available: 'AVAILABLE',
  unknown: 'UNKNOWN',
  success: 'SUCCESS',
  error: 'ERROR',
  testing: 'TESTING...',
  pending: 'PENDING',
};

function StatusBadge({ status }) {
  const color = STATUS_COLORS[status] || C.dim;
  return (
    <span
      style={{
        padding: '2px 8px',
        background: `${color}18`,
        color,
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        fontFamily: C.mono,
      }}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function TabButton({ active, label, onClick }) {
  return (
    <button onClick={onClick} style={{ ...S.tab(active, C.blue2) }}>
      {label}
    </button>
  );
}

// ── OVERVIEW TAB ─────────────────────────────────────────────

function ProviderCard({ provider, onTest, onToggle, testing, toggling }) {
  const stats = provider.stats || {};
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: 16,
        marginBottom: 12,
        opacity: provider.enabled === false ? 0.6 : 1,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: '#e2e8f0',
                fontFamily: C.mono,
              }}
            >
              {provider.name}
            </span>
            <StatusBadge status={provider.status} />
          </div>
          <div
            style={{
              fontSize: 10,
              color: C.muted,
              marginTop: 4,
              fontFamily: C.mono,
            }}
          >
            {provider.models} model{provider.models !== 1 ? 's' : ''}
            {provider.freeTier && (
              <span style={{ color: C.green, marginLeft: 8 }}>FREE TIER</span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => onTest(provider.id)}
            disabled={testing}
            style={{
              ...S.btn('primary'),
              fontSize: 9,
              padding: '4px 10px',
              minHeight: 32,
            }}
          >
            {testing ? 'Testing...' : 'Test'}
          </button>
          <button
            onClick={() => onToggle(provider.id, !provider.enabled)}
            disabled={toggling}
            style={{
              ...S.btn(provider.enabled ? 'danger' : 'ghost'),
              fontSize: 9,
              padding: '4px 10px',
              minHeight: 32,
            }}
          >
            {provider.enabled ? 'Disable' : 'Enable'}
          </button>
        </div>
      </div>

      {provider.lastTest && (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            marginBottom: 12,
            fontFamily: C.mono,
          }}
        >
          Last test: {provider.lastTest.success ? '✓ Success' : '✗ Failed'}
          {provider.lastTest.latency && ` (${provider.lastTest.latency}ms)`}
          {' — '}
          {new Date(provider.lastTest.timestamp).toLocaleString()}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 12,
        }}
      >
        {[
          {
            label: 'Total Calls',
            value: stats.totalCalls || 0,
            color: '#e2e8f0',
          },
          {
            label: 'Success Rate',
            value: stats.successRate ? `${stats.successRate}%` : '—',
            color:
              stats.successRate >= 80
                ? C.green
                : stats.successRate >= 50
                  ? C.amber
                  : C.red,
          },
          {
            label: 'Total Cost',
            value: `$${stats.totalCost?.toFixed(2) || '0.00'}`,
            color: '#e2e8f0',
          },
          {
            label: 'Avg Latency',
            value: `${stats.avgResponseTime || 0}ms`,
            color: '#e2e8f0',
          },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ textAlign: 'center' }}>
            <div
              style={{
                fontSize: 16,
                fontWeight: 700,
                color,
                fontFamily: C.mono,
              }}
            >
              {value}
            </div>
            <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
              {label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OverviewTab({
  providers,
  loading,
  onTest,
  onToggle,
  testing,
  toggling,
}) {
  if (loading)
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading providers...
      </div>
    );
  if (!providers || providers.length === 0) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
        No providers found. Check API connection.
      </div>
    );
  }
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h3
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: '#e2e8f0',
            margin: 0,
            fontFamily: C.mono,
          }}
        >
          Provider Overview
        </h3>
        <p
          style={{
            fontSize: 10,
            color: C.muted,
            marginTop: 4,
            fontFamily: C.mono,
          }}
        >
          Monitor all configured providers and their current health status
        </p>
      </div>
      {providers.map((provider) => (
        <ProviderCard
          key={provider.id}
          provider={provider}
          onTest={onTest}
          onToggle={onToggle}
          testing={testing === provider.id}
          toggling={toggling === provider.id}
        />
      ))}
    </div>
  );
}

// ── TEST TAB — uses working ProviderTest per-model card pattern ──

function ModelCard({ card, result, onTest, testing }) {
  const r = result || {};
  const status = testing ? 'testing' : r.status || 'pending';

  return (
    <div
      style={{
        ...S.card(status === 'success'),
        opacity: status === 'pending' ? 0.6 : 1,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <div>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>
            {card.providerName}
          </span>
          <span style={{ fontSize: 10, color: C.muted, marginLeft: 8 }}>
            {card.providerKey}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <StatusBadge status={status} />
          <button
            style={{
              ...S.btn('ghost'),
              fontSize: 9,
              padding: '3px 8px',
              minHeight: 28,
            }}
            onClick={() => onTest(card)}
            disabled={testing}
          >
            {testing ? '...' : 'Test'}
          </button>
        </div>
      </div>

      {/* Model info */}
      <div style={{ fontSize: 10, color: C.muted, marginBottom: 6 }}>
        Model:{' '}
        <span style={{ color: C.text }}>
          {card.model.name || card.model.id}
        </span>
        {card.model.free && (
          <span style={{ color: C.green, marginLeft: 6 }}>(FREE)</span>
        )}
      </div>
      <div
        style={{
          fontSize: 9,
          color: C.dim,
          marginBottom: 6,
          fontFamily: C.mono,
        }}
      >
        {card.model.id}
      </div>

      {/* Forensic details — only after test */}
      {r.status && (
        <div style={{ fontSize: 10, lineHeight: 1.6, fontFamily: C.mono }}>
          {r.keyPrefix && (
            <div>
              <span style={{ color: C.muted }}>Key: </span>
              <span style={{ color: C.text }}>{r.keyPrefix}</span>
            </div>
          )}
          {r.url && (
            <div>
              <span style={{ color: C.muted }}>URL: </span>
              <span style={{ color: C.text, wordBreak: 'break-all' }}>
                {r.url}
              </span>
            </div>
          )}
          {r.httpStatus != null && (
            <div>
              <span style={{ color: C.muted }}>HTTP: </span>
              <span
                style={{
                  color:
                    r.httpStatus >= 200 && r.httpStatus < 300 ? C.green : C.red,
                }}
              >
                {r.httpStatus}
              </span>
            </div>
          )}
          {r.durationMs > 0 && (
            <div>
              <span style={{ color: C.muted }}>Duration: </span>
              <span style={{ color: C.text }}>{r.durationMs}ms</span>
            </div>
          )}
          {r.errorType && (
            <div>
              <span style={{ color: C.muted }}>Error type: </span>
              <span style={{ color: C.red }}>{r.errorType}</span>
            </div>
          )}
          {r.tokenUsage && (
            <div>
              <span style={{ color: C.muted }}>Tokens: </span>
              <span style={{ color: C.text }}>
                in={r.tokenUsage.input} out={r.tokenUsage.output}
              </span>
            </div>
          )}
          {r.responseSnippet && (
            <div
              style={{
                marginTop: 6,
                padding: 8,
                background: '#070b14',
                borderRadius: 4,
                maxHeight: 120,
                overflow: 'auto',
              }}
            >
              <span
                style={{
                  color: r.status === 'success' ? C.green : C.red,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {r.responseSnippet}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TestTab() {
  const [providers, setProviders] = useState([]);
  const [results, setResults] = useState({});
  const [testingCards, setTestingCards] = useState(new Set());
  const [testPrompt, setTestPrompt] = useState('Say hello in one sentence.');
  const [loading, setLoading] = useState(true);
  const [testingAll, setTestingAll] = useState(false);
  const [freeOnly, setFreeOnly] = useState(true);

  useEffect(() => {
    userAISettings
      .getProviders()
      .then((data) => {
        if (data?.providers) setProviders(data.providers);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  // Flatten providers × models into per-model test cards
  const allCards = providers.flatMap((p) =>
    (p.models || []).map((m) => ({
      providerKey: p.key,
      providerName: p.name,
      model: m,
      cardKey: `${p.key}:${m.id}`,
    }))
  );
  const visibleCards = freeOnly
    ? allCards.filter((c) => c.model.free)
    : allCards;

  const testSingleCard = async (card) => {
    const key = card.cardKey;
    console.log('[ProviderDiag] Starting test for', key);
    setTestingCards((prev) => new Set([...prev, key]));
    try {
      console.log('[ProviderDiag] Calling providerTest.test for', key);
      const result = await providerTest.test({
        provider: card.providerKey,
        model: card.model.id,
        prompt: testPrompt,
      });
      console.log(
        '[ProviderDiag] Result for',
        key,
        'status:',
        result?.status || result?.success
      );
      setResults((prev) => ({ ...prev, [key]: result }));
    } catch (err) {
      console.error('[ProviderDiag] Error for', key, err);
      setResults((prev) => ({
        ...prev,
        [key]: {
          provider: card.providerKey,
          model: card.model.id,
          status: 'error',
          errorType: 'NETWORK_ERROR',
          responseSnippet: err.message,
          durationMs: 0,
        },
      }));
    } finally {
      setTestingCards((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const testAllCards = async () => {
    setTestingAll(true);
    setResults({});
    await Promise.allSettled(visibleCards.map((c) => testSingleCard(c)));
    setTestingAll(false);
  };

  const totalTested = Object.keys(results).length;
  const successCount = Object.values(results).filter(
    (r) => r.status === 'success'
  ).length;
  const errorCount = Object.values(results).filter(
    (r) => r.status === 'error'
  ).length;
  const noKeyCount = Object.values(results).filter(
    (r) => r.status === 'no_key'
  ).length;

  if (loading)
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading providers...
      </div>
    );

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h3
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: '#e2e8f0',
            margin: 0,
            fontFamily: C.mono,
          }}
        >
          Live API Validation — Per-Model Cards
        </h3>
        <p
          style={{
            fontSize: 10,
            color: C.muted,
            marginTop: 4,
            fontFamily: C.mono,
          }}
        >
          Forensic test: sends prompt to each provider+model combo, shows full
          HTTP diagnostics
        </p>
      </div>

      {/* Controls */}
      <div
        style={{
          ...S.card(),
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <label style={{ fontSize: 10, color: C.muted, whiteSpace: 'nowrap' }}>
          Test Prompt:
        </label>
        <input
          style={{ ...S.input, flex: 1, minWidth: 200 }}
          value={testPrompt}
          onChange={(e) => setTestPrompt(e.target.value)}
          placeholder="Enter test prompt..."
        />
        <label
          style={{
            fontSize: 10,
            color: C.muted,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={freeOnly}
            onChange={(e) => setFreeOnly(e.target.checked)}
          />
          Free only
        </label>
        <button
          style={{ ...S.btn('primary'), minWidth: 140 }}
          onClick={testAllCards}
          disabled={testingAll || visibleCards.length === 0}
        >
          {testingAll ? 'Testing...' : `Test All (${visibleCards.length})`}
        </button>
      </div>

      {/* Summary bar */}
      {totalTested > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 16,
            marginBottom: 16,
            padding: '8px 14px',
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 6,
            fontSize: 11,
          }}
        >
          <span style={{ color: C.text }}>
            Tested: {totalTested}/{visibleCards.length}
          </span>
          <span style={{ color: C.green }}>Success: {successCount}</span>
          <span style={{ color: C.red }}>Error: {errorCount}</span>
          <span style={{ color: C.muted }}>No Key: {noKeyCount}</span>
        </div>
      )}

      {/* Per-model cards grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
          gap: 12,
        }}
      >
        {visibleCards.map((card) => (
          <ModelCard
            key={card.cardKey}
            card={card}
            result={results[card.cardKey]}
            testing={testingCards.has(card.cardKey)}
            onTest={testSingleCard}
          />
        ))}
      </div>

      {visibleCards.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
          {freeOnly
            ? 'No free models found. Uncheck "Free only" to see all models.'
            : 'No providers found.'}
        </div>
      )}
    </div>
  );
}

// ── HISTORY TAB ───────────────────────────────────────────────

function HistoryTab() {
  const [history, setHistory] = useState([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    providerDiagnostics
      .getHistory()
      .then((data) => setHistory(data.history || []))
      .catch(() => setHistory([]))
      .finally(() => setFetching(false));
  }, []);

  const groupedByDate = history.reduce((acc, entry) => {
    const date = new Date(entry.date).toLocaleDateString();
    if (!acc[date]) acc[date] = { calls: 0, cost: 0, failures: 0 };
    acc[date].calls += entry.calls;
    acc[date].cost += entry.cost;
    acc[date].failures += entry.failures;
    return acc;
  }, {});

  const sortedDates = Object.keys(groupedByDate).sort(
    (a, b) => new Date(b) - new Date(a)
  );

  if (fetching)
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading history...
      </div>
    );

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h3
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: '#e2e8f0',
            margin: 0,
            fontFamily: C.mono,
          }}
        >
          Usage History
        </h3>
        <p
          style={{
            fontSize: 10,
            color: C.muted,
            marginTop: 4,
            fontFamily: C.mono,
          }}
        >
          Historical usage statistics and trends
        </p>
      </div>

      {sortedDates.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
          No usage history yet. Test providers to start tracking.
        </div>
      ) : (
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontFamily: C.mono,
              fontSize: 12,
            }}
          >
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                {['Date', 'Calls', 'Cost', 'Failures'].map((h, i) => (
                  <th
                    key={h}
                    style={{
                      textAlign: i === 0 ? 'left' : 'right',
                      padding: 12,
                      color: C.muted,
                      fontWeight: 400,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedDates.map((date) => {
                const day = groupedByDate[date];
                return (
                  <tr
                    key={date}
                    style={{ borderBottom: `1px solid ${C.border}` }}
                  >
                    <td style={{ padding: 12, color: '#e2e8f0' }}>{date}</td>
                    <td
                      style={{
                        padding: 12,
                        textAlign: 'right',
                        color: '#e2e8f0',
                      }}
                    >
                      {day.calls}
                    </td>
                    <td
                      style={{
                        padding: 12,
                        textAlign: 'right',
                        color: '#e2e8f0',
                      }}
                    >
                      ${day.cost.toFixed(2)}
                    </td>
                    <td
                      style={{
                        padding: 12,
                        textAlign: 'right',
                        color: day.failures > 0 ? C.red : C.green,
                      }}
                    >
                      {day.failures}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── SYNTHESIS TAB — server-side LLM cascade, verbose logging ──

function RELTEntriesTab() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    loadEntries();
  }, []);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const r = await dataApi.getData('entity', { limit: 20 });
      const ents = r.entities || r.rows || [];
      setEntries(Array.isArray(ents) ? ents.slice(0, 20) : []);
    } catch (e) {
      console.error('[RELTEntriesTab] load error:', e);
    }
    setLoading(false);
  };

  const fetchLogs = async (chatUri) => {
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/data?resource=synthesis-logs&uri=${encodeURIComponent(chatUri)}&limit=20`,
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

  const handleInfoClick = (entry) => {
    setSelectedEntry(entry);
    if (entry.type === 'Chat') {
      fetchLogs(entry.uri);
    } else {
      setLogs([]);
    }
  };

  const getStatusColor = (s) => {
    if (s === 'complete' || s === 'done') return C.green;
    if (s === 'pending_synthesis') return C.amber;
    if (s === 'error') return C.red;
    return C.muted;
  };

  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: 16,
      }}
    >
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0' }}>
          Latest 20 REL Entries
        </div>
        <button
          onClick={loadEntries}
          disabled={loading}
          style={{ ...S.btn('ghost'), fontSize: 10 }}
        >
          {loading ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>
      {loading ? (
        <div style={{ color: C.muted, fontSize: 11 }}>Loading...</div>
      ) : entries.length === 0 ? (
        <div style={{ color: C.muted, fontSize: 11 }}>No entries found</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {entries.map((e, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                gap: 8,
                fontSize: 10,
                fontFamily: C.mono,
                padding: '4px 8px',
                background: i % 2 === 0 ? C.bg : 'transparent',
                borderRadius: 4,
                alignItems: 'center',
              }}
            >
              <span style={{ color: C.muted, width: 30 }}>{i + 1}.</span>
              <span style={{ color: C.blue, width: 80, flexShrink: 0 }}>
                {e.type || 'unknown'}
              </span>
              <span
                style={{
                  color: getStatusColor(e.status),
                  width: 100,
                  flexShrink: 0,
                }}
              >
                {e.status || 'none'}
              </span>
              <span
                style={{
                  color: '#e2e8f0',
                  flex: 1,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {e.name || e.uri || e.l1_summary || '(no name)'}
              </span>
              <span style={{ color: C.muted, flexShrink: 0 }}>
                {e.created_at ? new Date(e.created_at).toLocaleString() : ''}
              </span>
              <button
                onClick={() => handleInfoClick(e)}
                style={{ ...S.btn('ghost'), fontSize: 9, padding: '2px 6px' }}
              >
                Info
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Info Modal */}
      {selectedEntry && (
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
              width: '700px',
              maxHeight: '80vh',
              overflow: 'auto',
            }}
          >
            <h3 style={{ marginBottom: 12 }}>Entity Diagnostics</h3>
            <div style={{ marginBottom: 12 }}>
              <strong>URI:</strong> {selectedEntry.uri}
              <br />
              <strong>Type:</strong> {selectedEntry.type}
              <br />
              <strong>Status:</strong> {selectedEntry.status} /{' '}
              {selectedEntry.status_detail || '—'}
              <br />
              <strong>Created:</strong>{' '}
              {selectedEntry.created_at
                ? new Date(selectedEntry.created_at).toLocaleString()
                : '—'}
              <br />
            </div>

            <div style={{ marginBottom: 12 }}>
              <strong>Metadata:</strong>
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
                {JSON.stringify(selectedEntry.metadata || {}, null, 2)}
              </pre>
            </div>

            {selectedEntry.l0_raw && (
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
                  {selectedEntry.l0_raw.substring(0, 1000)}
                </pre>
              </div>
            )}

            {selectedEntry.type === 'Chat' && (
              <div>
                <strong>Synthesis Logs:</strong>
                {loadingLogs ? (
                  <div style={{ padding: 8 }}>Loading logs...</div>
                ) : logs.length === 0 ? (
                  <div style={{ padding: 8, color: C.dim }}>
                    No logs found for this Chat.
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
                        <th style={{ textAlign: 'left', padding: 4 }}>
                          Message
                        </th>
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
            )}

            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <button
                onClick={() => setSelectedEntry(null)}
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

function LogLine({ line }) {
  const isSuccess = line.includes('✓') || line.includes('SUCCESS');
  const isError =
    line.includes('✗') || line.includes('ERROR') || line.includes('FAIL');
  const isInfo = line.includes('[INFO]') || line.startsWith('  ');
  const isWarn = line.includes('[WARN]') || line.includes('fallback');

  const color = isSuccess
    ? C.green
    : isError
      ? C.red
      : isWarn
        ? C.amber
        : isInfo
          ? C.muted
          : '#e2e8f0';

  return (
    <div
      style={{
        color,
        fontSize: 10,
        lineHeight: 1.7,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-all',
      }}
    >
      {line}
    </div>
  );
}

function SynthesisTab() {
  const [status, setStatus] = useState(null);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [testText, setTestText] = useState(
    'The Brain is a personal AI orchestration OS that manages projects, workflows, ideas, and all assets through a relational knowledge graph. It uses LLM synthesis to extract structured entities from raw chat transcripts and session logs, creating a searchable knowledge base.'
  );
  const [useCustomPrompt, setUseCustomPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');

  const loadStatus = async () => {
    setLoading(true);
    try {
      const r = await dataApi.getData('synthesis-status');
      setStatus(r);
    } catch (e) {
      console.error('[SynthesisTab] load status error:', e);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const addLog = (line) => setLogs((prev) => [...prev, line]);

  // ── Section 1: Run the live synthesis queue ───────────────────
  const runQueue = async () => {
    setRunning(true);
    setResult(null);
    setLogs([]);

    const beforePending = status?.pending_synthesis || 0;
    addLog(`[${new Date().toISOString()}] Triggering synthesis worker...`);
    addLog(`[INFO] Pending before run: ${beforePending}`);
    addLog('');

    try {
      const r = await dataApi.getData('synthesis', { run: 'true' });

      if (r.async) {
        addLog('[INFO] Worker fired asynchronously. Polling for completion...');
        addLog('');

        // Poll synthesis-status every 3s until pending drops
        let attempts = 0;
        const maxAttempts = 20; // 60s max wait
        let currentStatus = status;

        while (attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 3000));
          attempts++;
          const s = await dataApi.getData('synthesis-status');
          currentStatus = s;

          const processed = beforePending - (s.pending_synthesis || 0);
          addLog(
            `  [poll ${attempts}] pending: ${s.pending_synthesis}, processed: ${Math.max(0, processed)}`
          );

          if (
            s.pending_synthesis === 0 ||
            s.pending_synthesis < beforePending
          ) {
            break;
          }
        }

        addLog('');
        const processed = Math.max(
          0,
          beforePending - (currentStatus.pending_synthesis || 0)
        );
        if (processed > 0) {
          addLog(`✓ Done — ${processed} entities processed`);
          setResult({ success: true, processed });
        } else if (beforePending === 0) {
          addLog('ℹ No pending entities to process');
          setResult({ success: true, processed: 0, note: 'empty queue' });
        } else {
          addLog('⚠ Worker may still be running. Check status again.');
          setResult({
            success: false,
            error: 'Timed out waiting for completion',
          });
        }

        setStatus(currentStatus);
      }
    } catch (e) {
      addLog(`✗ Error: ${e.message}`);
      setResult({ error: e.message });
    }

    await loadStatus();
    setRunning(false);
  };

  // ── Section 2: Dry-run synthesis test ─────────────────────────
  const runDryRun = async () => {
    setRunning(true);
    setResult(null);
    setLogs([]);

    addLog(`[${new Date().toISOString()}] Starting dry-run synthesis test`);
    addLog(`[INFO] Test text: ${testText.length} chars`);
    if (useCustomPrompt)
      addLog(`[INFO] Using custom prompt (${customPrompt.length} chars)`);
    addLog('[INFO] Cascade: server-side FREE_CASCADE (50+ models)');
    addLog('');

    try {
      const params = { run: 'true', dryRun: 'true', text: testText };
      if (useCustomPrompt && customPrompt) {
        params.customPrompt = customPrompt;
      }

      const data = await dataApi.getData('synthesis', params);

      if (data.log && Array.isArray(data.log)) {
        data.log.forEach((line) => addLog(line));
      }

      addLog('');
      if (data.success) {
        if (data.parsed) {
          addLog('✓ Parsed Result:');
          addLog(`  L1 Summary: ${data.parsed.l1_summary || 'N/A'}`);
          addLog(`  Entities: ${(data.parsed.rel_entities || []).length}`);
          addLog(
            `  Relationships: ${(data.parsed.relationships || []).length}`
          );
        }
        addLog('');
        addLog(`  Raw response (${data.response?.length || 0} chars):`);
        addLog(`  ${data.response}`);
        setResult({
          success: true,
          latency: data.totalTime,
          response: data.response,
        });
      } else {
        addLog(`✗ Cascade failed: ${data.error || 'All providers failed'}`);
        setResult({ success: false, error: data.error });
      }
    } catch (e) {
      addLog(`✗ Error: ${e.message}`);
      setResult({ error: e.message });
    }
    setRunning(false);
  };

  return (
    <div>
      {/* ── Status strip ── */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 14,
          marginBottom: 16,
          display: 'flex',
          gap: 24,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        {loading ? (
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Loading...
          </div>
        ) : status ? (
          <>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color:
                    (status.pending_synthesis || 0) > 0 ? C.amber : C.green,
                  fontFamily: C.mono,
                }}
              >
                {status.pending_synthesis || 0}
              </div>
              <div style={{ fontSize: 9, color: C.muted, fontFamily: C.mono }}>
                Pending
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: (status.pending_review || 0) > 0 ? C.blue2 : C.green,
                  fontFamily: C.mono,
                }}
              >
                {status.pending_review || 0}
              </div>
              <div style={{ fontSize: 9, color: C.muted, fontFamily: C.mono }}>
                Review
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 600,
                  color: C.text,
                  fontFamily: C.mono,
                }}
              >
                {status.last_run_ago_minutes != null
                  ? `${status.last_run_ago_minutes}m`
                  : '—'}
              </div>
              <div style={{ fontSize: 9, color: C.muted, fontFamily: C.mono }}>
                Last Run
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 600,
                  color: status.cost_near_cap ? C.amber : C.text,
                  fontFamily: C.mono,
                }}
              >
                ${(status.today_cost_usd || 0).toFixed(3)}
              </div>
              <div style={{ fontSize: 9, color: C.muted, fontFamily: C.mono }}>
                Cost / ${status.daily_cap_usd || 5} cap
              </div>
            </div>
            <button
              onClick={loadStatus}
              disabled={loading}
              style={{ ...S.btn('ghost'), minWidth: 60, marginLeft: 'auto' }}
            >
              ↻
            </button>
          </>
        ) : (
          <div style={{ fontSize: 10, color: C.red, fontFamily: C.mono }}>
            Failed to load status
          </div>
        )}
      </div>

      {/* ── Section 1: Run Synthesis Queue ── */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <div style={{ marginBottom: 10 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: '#e2e8f0',
              fontFamily: C.mono,
              marginBottom: 4,
            }}
          >
            Run Synthesis Queue
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Triggers the live synthesis pipeline to process all pending Chat
            entities using the production cascade
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            onClick={runQueue}
            disabled={running}
            style={{ ...S.btn('primary'), minWidth: 180 }}
          >
            {running ? 'Running...' : `Run Synthesis Queue`}
          </button>
          {(status?.pending_synthesis || 0) > 0 && (
            <span style={{ fontSize: 10, color: C.amber, fontFamily: C.mono }}>
              {status.pending_synthesis} entities waiting
            </span>
          )}
        </div>
      </div>

      {/* ── Section 2: Test Synthesis (Dry Run) ── */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <div style={{ marginBottom: 10 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: '#e2e8f0',
              fontFamily: C.mono,
              marginBottom: 4,
            }}
          >
            Test Synthesis (Dry Run)
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Runs the production cascade against custom text — no database
            writes. Full debug trace.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <textarea
            style={{
              ...S.input,
              flex: 1,
              minWidth: 240,
              minHeight: 100,
              resize: 'vertical',
              fontFamily: C.mono,
              fontSize: 10,
            }}
            value={testText}
            onChange={(e) => setTestText(e.target.value)}
            placeholder="Paste content to test synthesis extraction..."
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button
              onClick={runDryRun}
              disabled={running}
              style={{ ...S.btn('primary'), minWidth: 160 }}
            >
              {running ? 'Running...' : 'Run Dry-Run Test'}
            </button>
          </div>
        </div>

        {/* Custom Prompt Editor */}
        <div
          style={{
            marginBottom: 6,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: 10,
            background: '#0a0f1a',
          }}
        >
          <label
            style={{
              fontSize: 10,
              color: C.dim,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <input
              type="checkbox"
              checked={useCustomPrompt}
              onChange={(e) => setUseCustomPrompt(e.target.checked)}
              style={{ width: 14, height: 14 }}
            />
            <span style={{ color: useCustomPrompt ? C.green : C.dim }}>
              Use Custom Synthesis Prompt
            </span>
          </label>
          {useCustomPrompt && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea
                style={{
                  width: '100%',
                  minHeight: 120,
                  background: '#070b14',
                  border: `1px solid ${C.border}`,
                  borderRadius: 4,
                  padding: 8,
                  color: C.text,
                  fontFamily: C.mono,
                  fontSize: 10,
                  resize: 'vertical',
                }}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Enter custom system prompt (replaces the default synthesis prompt)..."
              />
              <button
                onClick={runDryRun}
                disabled={running}
                style={{
                  ...S.btn('secondary'),
                  minWidth: 200,
                  alignSelf: 'flex-end',
                }}
              >
                {running ? 'Running...' : 'Run With Custom Prompt'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Log output ── */}
      {logs.length > 0 && (
        <div
          style={{
            background: '#070b14',
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: 14,
            marginBottom: 16,
            maxHeight: 2000,
            overflow: 'auto',
            fontFamily: C.mono,
          }}
        >
          <div
            style={{
              fontSize: 9,
              color: C.muted,
              marginBottom: 8,
              letterSpacing: '0.1em',
            }}
          >
            ── DIAGNOSTIC LOG ──
          </div>
          {logs.map((line, i) => (
            <LogLine key={i} line={line} />
          ))}
        </div>
      )}

      {/* ── Result summary ── */}
      {result && !running && (
        <div
          style={{
            background: result.success ? `${C.green}12` : `${C.red}12`,
            border: `1px solid ${result.success ? C.green : C.red}`,
            borderRadius: 8,
            padding: 14,
            fontFamily: C.mono,
            fontSize: 11,
          }}
        >
          {result.error ? (
            <span style={{ color: C.red }}>✗ {result.error}</span>
          ) : (
            <span style={{ color: C.green }}>
              ✓{' '}
              {result.processed
                ? `Queue: ${result.processed} entities processed`
                : `Test complete (${result.latency}ms)`}
            </span>
          )}
        </div>
      )}

      {/* ── Notes ── */}
      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: `${C.blue2}10`,
          border: `1px solid ${C.blue2}30`,
          borderRadius: 6,
        }}
      >
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            fontFamily: C.mono,
            lineHeight: 1.8,
          }}
        >
          <div style={{ color: C.blue2, fontWeight: 600, marginBottom: 4 }}>
            HOW THIS WORKS
          </div>
          <div>
            • <strong style={{ color: '#e2e8f0' }}>Run Synthesis Queue</strong>{' '}
            — triggers the live pipeline on pending Chat entities. Async — polls
            status for completion.
          </div>
          <div>
            •{' '}
            <strong style={{ color: '#e2e8f0' }}>
              Test Synthesis (Dry Run)
            </strong>{' '}
            — runs the same production cascade against test text. No DB writes.
            Full debug trace.
          </div>
          <div>
            • <strong style={{ color: '#e2e8f0' }}>Custom Prompt</strong> —
            overrides the default synthesis prompt for experimental testing.
          </div>
          <div>
            • Cascade uses the unified FREE_CASCADE (50+ models across 6
            providers) from <code style={{ color: C.green }}>llmCaller.js</code>
            . Same code path as production.
          </div>
        </div>
      </div>
    </div>
  );
}

// ── MAIN COMPONENT ────────────────────────────────────────────

export default function ProviderDiagnostics() {
  const [activeTab, setActiveTab] = useState('overview');
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(null);
  const [toggling, setToggling] = useState(null);

  useEffect(() => {
    loadProviders();
  }, []);

  const loadProviders = async () => {
    setLoading(true);
    try {
      const data = await providerDiagnostics.getAll();
      setProviders(data.providers || []);
    } catch (err) {
      console.error('Failed to load providers:', err);
    }
    setLoading(false);
  };

  const handleTest = async (providerId) => {
    setTesting(providerId);
    try {
      await providerDiagnostics.test(providerId);
      await loadProviders();
    } catch (err) {
      console.error('Test failed:', err);
    }
    setTesting(null);
  };

  const handleToggle = async (providerId, enabled) => {
    setToggling(providerId);
    try {
      await providerDiagnostics.toggle(providerId, enabled);
      await loadProviders();
    } catch (err) {
      console.error('Toggle failed:', err);
    }
    setToggling(null);
  };

  const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'test', label: 'Test' },
    { id: 'history', label: 'History' },
    { id: 'synthesis', label: 'Synthesis' },
    { id: 'rel-entries', label: 'REL Entries' },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
      <div style={{ marginBottom: 20 }}>
        <h1
          style={{
            fontSize: 20,
            fontWeight: 700,
            color: '#e2e8f0',
            margin: 0,
            fontFamily: C.mono,
          }}
        >
          Provider Diagnostics
        </h1>
        <p
          style={{
            fontSize: 11,
            color: C.muted,
            marginTop: 4,
            fontFamily: C.mono,
          }}
        >
          Monitor AI provider health, run forensic tests, view usage stats,
          diagnose synthesis
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 4,
          marginBottom: 24,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        {TABS.map((tab) => (
          <TabButton
            key={tab.id}
            active={activeTab === tab.id}
            label={tab.label}
            onClick={() => setActiveTab(tab.id)}
          />
        ))}
      </div>

      {activeTab === 'overview' && (
        <OverviewTab
          providers={providers}
          loading={loading}
          onTest={handleTest}
          onToggle={handleToggle}
          testing={testing}
          toggling={toggling}
        />
      )}
      {activeTab === 'test' && <TestTab />}
      {activeTab === 'history' && <HistoryTab />}
      {activeTab === 'synthesis' && <SynthesisTab />}
      {activeTab === 'rel-entries' && <RELTEntriesTab />}
    </div>
  );
}
