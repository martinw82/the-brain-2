// src/components/ProviderDiagnostics.jsx — Provider Diagnostics Dashboard (Phase 8)
// Comprehensive dashboard for monitoring AI provider health and diagnosing issues

import React, { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import {
  providerDiagnostics,
  userAISettings,
  providerTest,
  dataApi,
} from '../api.js';

const STATUS_COLORS = {
  healthy: C.green,
  degraded: C.amber,
  down: C.red,
  no_key: C.muted,
  available: C.blue2,
  unknown: C.dim,
};

const STATUS_LABELS = {
  healthy: 'HEALTHY',
  degraded: 'DEGRADED',
  down: 'DOWN',
  no_key: 'NO KEY',
  available: 'AVAILABLE',
  unknown: 'UNKNOWN',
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
    <button
      onClick={onClick}
      style={{
        ...S.tab(active, C.blue2),
      }}
    >
      {label}
    </button>
  );
}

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
              ...S.btn(provider.enabled ? 'danger' : 'success'),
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
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: '#e2e8f0',
              fontFamily: C.mono,
            }}
          >
            {stats.totalCalls || 0}
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Total Calls
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color:
                stats.successRate >= 80
                  ? C.green
                  : stats.successRate >= 50
                    ? C.amber
                    : C.red,
              fontFamily: C.mono,
            }}
          >
            {stats.successRate ? `${stats.successRate}%` : '—'}
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Success Rate
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: '#e2e8f0',
              fontFamily: C.mono,
            }}
          >
            ${stats.totalCost?.toFixed(2) || '0.00'}
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Total Cost
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: '#e2e8f0',
              fontFamily: C.mono,
            }}
          >
            {stats.avgResponseTime || 0}ms
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
            Avg Latency
          </div>
        </div>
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
  if (loading) {
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading providers...
      </div>
    );
  }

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

function TestTab({ providers, loading }) {
  const [testResults, setTestResults] = useState({});
  const [testing, setTesting] = useState({});

  const testSingleProvider = async (providerId) => {
    setTesting((prev) => ({ ...prev, [providerId]: true }));
    try {
      const result = await providerDiagnostics.test(providerId);
      setTestResults((prev) => ({ ...prev, [providerId]: result }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { success: false, error: err.message },
      }));
    }
    setTesting((prev) => ({ ...prev, [providerId]: false }));
  };

  const testAll = async () => {
    for (const provider of providers || []) {
      await testSingleProvider(provider.id);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading...
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <div>
          <h3
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: '#e2e8f0',
              margin: 0,
              fontFamily: C.mono,
            }}
          >
            Live API Validation
          </h3>
          <p
            style={{
              fontSize: 10,
              color: C.muted,
              marginTop: 4,
              fontFamily: C.mono,
            }}
          >
            Test each provider with a live API call
          </p>
        </div>
        <button
          onClick={testAll}
          style={{ ...S.btn('primary'), minWidth: 140 }}
        >
          Test All ({providers?.length || 0})
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: 12,
        }}
      >
        {(providers || []).map((provider) => {
          const result = testResults[provider.id];
          const isTesting = testing[provider.id];

          return (
            <div
              key={provider.id}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 8,
                padding: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#e2e8f0',
                    fontFamily: C.mono,
                  }}
                >
                  {provider.name}
                </span>
                <button
                  onClick={() => testSingleProvider(provider.id)}
                  disabled={isTesting}
                  style={{
                    ...S.btn('ghost'),
                    fontSize: 9,
                    padding: '3px 8px',
                    minHeight: 28,
                  }}
                >
                  {isTesting ? 'Testing...' : 'Test'}
                </button>
              </div>

              {result && (
                <div style={{ fontSize: 10, fontFamily: C.mono }}>
                  <div
                    style={{
                      color: result.success ? C.green : C.red,
                      marginBottom: 4,
                    }}
                  >
                    {result.success
                      ? `✓ Success (${result.latency}ms)`
                      : `✗ Failed: ${result.error || 'Unknown error'}`}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HistoryTab({ loading }) {
  const [history, setHistory] = useState([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    providerDiagnostics
      .getHistory()
      .then((data) => {
        setHistory(data.history || []);
      })
      .catch(() => {
        setHistory([]);
      })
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

  if (fetching) {
    return (
      <div style={{ padding: 24, color: C.muted, textAlign: 'center' }}>
        Loading history...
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
                <th
                  style={{
                    textAlign: 'left',
                    padding: 12,
                    color: C.muted,
                    fontWeight: 400,
                  }}
                >
                  Date
                </th>
                <th
                  style={{
                    textAlign: 'right',
                    padding: 12,
                    color: C.muted,
                    fontWeight: 400,
                  }}
                >
                  Calls
                </th>
                <th
                  style={{
                    textAlign: 'right',
                    padding: 12,
                    color: C.muted,
                    fontWeight: 400,
                  }}
                >
                  Cost
                </th>
                <th
                  style={{
                    textAlign: 'right',
                    padding: 12,
                    color: C.muted,
                    fontWeight: 400,
                  }}
                >
                  Failures
                </th>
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
          Monitor AI provider health, view usage stats, and run diagnostics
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
        <TabButton
          active={activeTab === 'overview'}
          label="Overview"
          onClick={() => setActiveTab('overview')}
        />
        <TabButton
          active={activeTab === 'test'}
          label="Test"
          onClick={() => setActiveTab('test')}
        />
        <TabButton
          active={activeTab === 'history'}
          label="History"
          onClick={() => setActiveTab('history')}
        />
        <TabButton
          active={activeTab === 'synthesis'}
          label="Synthesis"
          onClick={() => setActiveTab('synthesis')}
        />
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

      {activeTab === 'test' && (
        <TestTab providers={providers} loading={loading} />
      )}

      {activeTab === 'history' && <HistoryTab loading={loading} />}

      {activeTab === 'synthesis' && <SynthesisTab />}
    </div>
  );
}

function SynthesisTab() {
  const [pending, setPending] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPending();
  }, []);

  const loadPending = async () => {
    setLoading(true);
    try {
      const r = await dataApi.getData('synthesis', { status: 'pending' });
      setPending(r.pending || 0);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const runSynthesis = async () => {
    setRunning(true);
    setResult(null);
    try {
      const r = await dataApi.getData('synthesis', { run: 'true' });
      setResult(r);
      await loadPending();
    } catch (e) {
      setResult({ error: e.message });
    }
    setRunning(false);
  };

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
          Synthesis Worker
        </h3>
        <p
          style={{
            fontSize: 10,
            color: C.muted,
            marginTop: 4,
            fontFamily: C.mono,
          }}
        >
          Process pending entities with LLM to generate L0/L1/L2 summaries
        </p>
      </div>

      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div>
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: '#e2e8f0',
                fontFamily: C.mono,
              }}
            >
              {loading ? '...' : pending}
            </div>
            <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
              Pending Synthesis
            </div>
          </div>
          <button
            onClick={runSynthesis}
            disabled={running || pending === 0}
            style={{
              ...S.btn('primary'),
              minWidth: 160,
            }}
          >
            {running ? 'Running...' : 'Run Synthesis'}
          </button>
        </div>
      </div>

{result && (
        <div
          style={{
            background: result.error ? `${C.red}18` : `${C.amber}18`,
            border: `1px solid ${result.error ? C.red : C.amber}`,
            borderRadius: 8,
            padding: 14,
            fontFamily: C.mono,
            fontSize: 11,
          }}
        >
          {result.error ? (
            <span style={{ color: C.red }}>✗ Error: {result.error}</span>
          ) : (
            <div>
              <div style={{ color: result.processed > 0 ? C.green : C.muted }}>
                ✓ Processed: {result.processed}, Skipped: {result.skipped}
              </div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>
                Uses browser LLM if available, falls back to light extraction
              </div>
            </div>
          )}
        </div>
      )}
        </div>
      )}

      <div style={{ marginTop: 24 }}>
        <p style={{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>
          Note: Synthesis requires LLM API keys. If no keys are available, it
          falls back to light extraction.
        </p>
      </div>
    </div>
  );
}
