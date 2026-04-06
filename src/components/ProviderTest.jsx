// src/components/ProviderTest.jsx — Provider Forensic Test Page (Sprint 1.6-01)
// Baseline diagnostic: sends test prompts to all providers, shows forensic results.

import React, { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import { userAISettings, providerTest } from '../api.js';

const STATUS_COLORS = {
  success: C.green,
  error: C.red,
  no_key: C.muted,
  testing: C.amber,
  pending: C.dim,
};

const STATUS_LABELS = {
  success: 'SUCCESS',
  error: 'ERROR',
  no_key: 'NO KEY',
  testing: 'TESTING...',
  pending: 'PENDING',
};

function StatusBadge({ status }) {
  const color = STATUS_COLORS[status] || C.dim;
  return (
    <span style={{
      padding: '3px 10px',
      background: `${color}20`,
      color,
      borderRadius: 10,
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
    }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function ProviderCard({ provider, result, onTestSingle, testing }) {
  const r = result || {};
  const status = testing ? 'testing' : (r.status || 'pending');

  return (
    <div style={{
      ...S.card(status === 'success'),
      opacity: status === 'pending' ? 0.6 : 1,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>
            {provider.name}
          </span>
          <span style={{ fontSize: 10, color: C.muted, marginLeft: 8 }}>
            {provider.key}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <StatusBadge status={status} />
          <button
            style={{ ...S.btn('ghost'), fontSize: 9, padding: '3px 8px', minHeight: 28 }}
            onClick={() => onTestSingle(provider.key)}
            disabled={testing}
          >
            {testing ? '...' : 'Test'}
          </button>
        </div>
      </div>

      {/* Model */}
      <div style={{ fontSize: 10, color: C.muted, marginBottom: 6 }}>
        Model: <span style={{ color: C.text }}>{r.model || provider.models?.[0]?.id || '—'}</span>
      </div>

      {/* Forensic details — only show after test */}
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
              <span style={{ color: C.text, wordBreak: 'break-all' }}>{r.url}</span>
            </div>
          )}
          {r.httpStatus !== null && r.httpStatus !== undefined && (
            <div>
              <span style={{ color: C.muted }}>HTTP: </span>
              <span style={{ color: r.httpStatus >= 200 && r.httpStatus < 300 ? C.green : C.red }}>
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
              <span style={{ color: C.text }}>in={r.tokenUsage.input} out={r.tokenUsage.output}</span>
            </div>
          )}
          {r.responseSnippet && (
            <div style={{ marginTop: 6, padding: 8, background: '#070b14', borderRadius: 4, maxHeight: 120, overflow: 'auto' }}>
              <span style={{ color: r.status === 'success' ? C.green : C.red, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {r.responseSnippet}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ProviderTest() {
  const [providers, setProviders] = useState([]);
  const [results, setResults] = useState({});
  const [testingProviders, setTestingProviders] = useState(new Set());
  const [testPrompt, setTestPrompt] = useState('Say hello in one sentence.');
  const [loading, setLoading] = useState(true);
  const [testingAll, setTestingAll] = useState(false);

  // Load provider list on mount
  useEffect(() => {
    userAISettings.getProviders().then(data => {
      if (data?.providers) {
        setProviders(data.providers);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const testSingleProvider = async (providerKey, model) => {
    setTestingProviders(prev => new Set([...prev, providerKey]));
    try {
      const result = await providerTest.test({
        provider: providerKey,
        model: model || undefined,
        prompt: testPrompt,
      });
      setResults(prev => ({ ...prev, [providerKey]: result }));
    } catch (err) {
      setResults(prev => ({
        ...prev,
        [providerKey]: {
          provider: providerKey,
          status: 'error',
          errorType: 'NETWORK_ERROR',
          responseSnippet: err.message,
          durationMs: 0,
        },
      }));
    }
    setTestingProviders(prev => {
      const next = new Set(prev);
      next.delete(providerKey);
      return next;
    });
  };

  const testAllProviders = async () => {
    setTestingAll(true);
    setResults({});

    // Fire all tests in parallel
    const promises = providers.map(p => testSingleProvider(p.key, p.models?.[0]?.id));
    await Promise.allSettled(promises);
    setTestingAll(false);
  };

  // Summary counts
  const totalTested = Object.keys(results).length;
  const successCount = Object.values(results).filter(r => r.status === 'success').length;
  const errorCount = Object.values(results).filter(r => r.status === 'error').length;
  const noKeyCount = Object.values(results).filter(r => r.status === 'no_key').length;

  if (loading) {
    return <div style={{ padding: 24, color: C.muted }}>Loading providers...</div>;
  }

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>
          Provider Test — Baseline Diagnostic
        </h2>
        <p style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
          Sprint 1.6-01: Send a test prompt to each provider. Cross-reference results with provider dashboards.
        </p>
      </div>

      {/* Controls */}
      <div style={{ ...S.card(), display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
        <label style={{ fontSize: 10, color: C.muted, whiteSpace: 'nowrap' }}>Test Prompt:</label>
        <input
          style={{ ...S.input, flex: 1, minWidth: 200 }}
          value={testPrompt}
          onChange={e => setTestPrompt(e.target.value)}
          placeholder="Enter test prompt..."
        />
        <button
          style={{ ...S.btn('primary'), minWidth: 140 }}
          onClick={testAllProviders}
          disabled={testingAll || providers.length === 0}
        >
          {testingAll ? 'Testing...' : `Test All (${providers.length})`}
        </button>
      </div>

      {/* Summary bar */}
      {totalTested > 0 && (
        <div style={{
          display: 'flex', gap: 16, marginBottom: 16, padding: '8px 14px',
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 11,
        }}>
          <span style={{ color: C.text }}>Tested: {totalTested}/{providers.length}</span>
          <span style={{ color: C.green }}>Success: {successCount}</span>
          <span style={{ color: C.red }}>Error: {errorCount}</span>
          <span style={{ color: C.muted }}>No Key: {noKeyCount}</span>
        </div>
      )}

      {/* Provider Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
        gap: 12,
      }}>
        {providers.map(p => (
          <ProviderCard
            key={p.key}
            provider={p}
            result={results[p.key]}
            testing={testingProviders.has(p.key)}
            onTestSingle={(key) => testSingleProvider(key, p.models?.[0]?.id)}
          />
        ))}
      </div>

      {providers.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
          No providers found. Check API connection.
        </div>
      )}
    </div>
  );
}
