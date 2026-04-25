import React, { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import { token } from '../api.js';
import { REL_RELATIONS } from '../utils/relRegistry.js';

export default function RelExplorerPanel({ ctx }) {
  const { showToast } = ctx;

  const [health, setHealth] = useState(null);
  const [orphans, setOrphans] = useState([]);
  const [pruning, setPruning] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('health'); // health | orphans | pruning | graph

  // Filters for graph
  const [relationFilter, setRelationFilter] = useState('');
  const [minConfidence, setMinConfidence] = useState(0);
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [h, o, p] = await Promise.all([
        fetch('/api/data?resource=rel-explorer', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }).then((r) => r.json()),
        fetch('/api/data?resource=rel-explorer&action=orphans&limit=200', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }).then((r) => r.json()),
        fetch('/api/data?resource=rel-explorer&action=prune&threshold=0.5', {
          headers: { Authorization: `Bearer ${token.get()}` },
        }).then((r) => r.json()),
      ]);
      setHealth(h);
      setOrphans(o.orphans || []);
      setPruning(p.suggestions || []);
    } catch (e) {
      console.error('[REL Explorer] load error:', e);
      showToast('⚠ Failed to load graph data');
    } finally {
      setLoading(false);
    }
  };

  const loadGraph = async () => {
    const params = new URLSearchParams({
      action: 'graph',
      limit: 150,
      hideStale: 'false',
      ...(relationFilter && { relationType: relationFilter }),
      ...(minConfidence > 0 && { minConfidence: minConfidence }),
    });
    const res = await fetch(`/api/data?resource=rel-explorer&${params}`, {
      headers: { Authorization: `Bearer ${token.get()}` },
    });
    const json = await res.json();
    setGraphData({ nodes: json.nodes || [], links: json.links || [] });
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (activeTab === 'graph') loadGraph();
  }, [activeTab, relationFilter, minConfidence]);

  const getGradeEmoji = (grade) => {
    switch (grade) {
      case 'good':
        return '✅';
      case 'fair':
        return '⚠️';
      case 'poor':
        return '❌';
      default:
        return '❓';
    }
  };

  const getGradeColor = (grade) => {
    switch (grade) {
      case 'good':
        return C.green;
      case 'fair':
        return C.amber;
      case 'poor':
        return C.red;
      default:
        return C.dim;
    }
  };

  // Safe accessors for potentially missing data
  const grade = health?.grade || 'unknown';
  const stats = health?.stats || {};
  const orphanCount = health?.orphanCount ?? 0;
  const linkCount = health?.linkCount ?? 0;
  const healthScore = health?.healthScore ?? 0;

  const handlePruneLink = async (linkId) => {
    try {
      await fetch(`/api/data?resource=links&id=${linkId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token.get()}` },
      });
      showToast('✓ Link pruned');
      loadAll(); // refresh suggestions
    } catch (e) {
      showToast('⚠ Failed to prune link');
    }
  };

  if (loading) {
    return (
      <div style={{ color: C.dim, fontSize: 11 }}>Loading REL Explorer...</div>
    );
  }

  if (!health) {
    return (
      <div style={{ color: C.red, fontSize: 11 }}>
        Failed to load graph data.
      </div>
    );
  }

  return (
    <div>
      {/* HEADER */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
          🔗 REL Explorer
        </span>
        <button style={S.btn('ghost')} onClick={loadAll} disabled={loading}>
          ⟳ Refresh
        </button>
      </div>

      {/* TABS */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          marginBottom: 12,
          borderBottom: `1px solid ${C.border}`,
          paddingBottom: 6,
        }}
      >
        {['health', 'orphans', 'pruning', 'graph'].map((tab) => (
          <button
            key={tab}
            style={{
              fontSize: 10,
              padding: '4px 10px',
              background: activeTab === tab ? C.blue : 'transparent',
              color: activeTab === tab ? '#fff' : C.dim,
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
            }}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'health'
              ? '🏥 Health'
              : tab === 'orphans'
                ? '👻 Orphans'
                : tab === 'pruning'
                  ? '✂️ Prune'
                  : '🕸️ Graph'}
          </button>
        ))}
      </div>

      {/* CONTENT */}
      {activeTab === 'health' && (
        <div>
          {/* Health Score Card */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 16,
              background: C.card,
              borderRadius: 8,
              marginBottom: 12,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: `conic-gradient(${getGradeColor(grade)} ${healthScore * 3.6}deg, ${C.border} 0)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                fontWeight: 700,
                color: getGradeColor(grade),
              }}
            >
              {healthScore}
            </div>
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: getGradeColor(grade),
                }}
              >
                {getGradeEmoji(grade)} Graph Health: {grade.toUpperCase()}
              </div>
              <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>
                {stats.total ?? 0} total entities · {stats.withSummary ?? 0}{' '}
                with summaries · {stats.stale ?? 0} stale · {orphanCount}{' '}
                orphans
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 8,
            }}
          >
            <StatCard label="Total Entities" value={stats.total ?? 0} />
            <StatCard
              label="With Summary"
              value={stats.withSummary ?? 0}
              color={C.green}
            />
            <StatCard
              label="No Summary"
              value={stats.noSummary ?? 0}
              color={C.amber}
            />
            <StatCard label="Stale" value={stats.stale ?? 0} color={C.orange} />
            <StatCard
              label="Low Importance"
              value={stats.lowImportance ?? 0}
              color={C.red}
            />
            <StatCard label="Orphans" value={orphanCount} color={C.dim} />
            <StatCard label="Links" value={linkCount} />
          </div>
        </div>
      )}

      {activeTab === 'orphans' && (
        <div>
          <div style={{ marginBottom: 8, fontSize: 10, color: C.dim }}>
            Entities with no inbound or outbound links.
          </div>
          {orphans.length === 0 ? (
            <div style={{ color: C.green, fontSize: 11 }}>
              ✓ No orphans found — graph is well-connected.
            </div>
          ) : (
            <div style={{ maxHeight: 400, overflowY: 'auto' }}>
              {orphans.map((o) => (
                <div
                  key={o.uri}
                  style={{
                    padding: '8px 10px',
                    marginBottom: 4,
                    background: C.bg,
                    borderRadius: 4,
                    borderLeft: `2px solid ${C.gray}`,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 600, color: C.text }}>
                    {o.type}: {o.uri.split('/').pop()}
                  </div>
                  <div style={{ fontSize: 9, color: C.dim }}>
                    {o.l1_summary?.substring(0, 80) || 'No summary'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'pruning' && (
        <div>
          <div style={{ marginBottom: 8, fontSize: 10, color: C.dim }}>
            Links suggested for removal (low confidence or connecting to
            stale/orphan nodes).
          </div>
          {pruning.length === 0 ? (
            <div style={{ color: C.green, fontSize: 11 }}>
              ✓ No pruning suggestions — graph links look healthy.
            </div>
          ) : (
            <div style={{ maxHeight: 400, overflowY: 'auto' }}>
              {pruning.map((p) => (
                <div
                  key={p.id}
                  style={{
                    padding: '8px 10px',
                    marginBottom: 4,
                    background: C.bg,
                    borderRadius: 4,
                    borderLeft: `2px solid ${p.confidence < 0.5 ? C.red : C.amber}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                    }}
                  >
                    <div style={{ fontSize: 10 }}>
                      <span style={{ color: C.blue }}>{p.source_type}</span>
                      {' → '}
                      <span style={{ color: C.purple }}>{p.target_type}</span>
                      <span style={{ color: C.dim, marginLeft: 4 }}>
                        ({p.relation_type})
                      </span>
                    </div>
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 9,
                        padding: '2px 6px',
                      }}
                      onClick={() => handlePruneLink(p.id)}
                      title="Delete this link"
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>
                    {p.source_uri.split('/').pop()} →{' '}
                    {p.target_uri.split('/').pop()}
                  </div>
                  <div
                    style={{
                      fontSize: 8,
                      color: p.confidence < 0.5 ? C.red : C.amber,
                      marginTop: 2,
                    }}
                  >
                    {p.reason} · confidence: {(p.confidence * 100).toFixed(0)}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'graph' && (
        <div>
          {/* Filters */}
          <div
            style={{
              display: 'flex',
              gap: 8,
              marginBottom: 12,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <select
              style={S.sel}
              value={relationFilter}
              onChange={(e) => setRelationFilter(e.target.value)}
            >
              <option value="">All relation types</option>
              {Object.keys(REL_RELATIONS).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 9,
              }}
            >
              <label>Min confidence:</label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={minConfidence}
                onChange={(e) => setMinConfidence(parseFloat(e.target.value))}
              />
              <span style={{ color: C.dim }}>{minConfidence.toFixed(1)}</span>
            </div>
            <div style={{ fontSize: 9, color: C.dim }}>
              {graphData.nodes.length} nodes, {graphData.links.length} links
            </div>
          </div>

          {/* Simple node list + link table (no heavy visualization) */}
          <div style={{ maxHeight: 500, overflowY: 'auto' }}>
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  marginBottom: 4,
                  color: C.text,
                }}
              >
                Nodes
              </div>
              {graphData.nodes.slice(0, 50).map((n) => (
                <div
                  key={n.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '2px 8px',
                    margin: '2px',
                    background: C.bg,
                    borderRadius: 4,
                    fontSize: 9,
                    borderLeft: `2px solid ${n.state === 'active' ? C.green : n.state === 'stale' ? C.amber : C.dim}`,
                  }}
                >
                  <span
                    style={{ color: n.state === 'active' ? C.green : C.dim }}
                  >
                    ●
                  </span>
                  <span style={{ color: C.text }}>{n.label}</span>
                  <span style={{ color: C.dim, fontSize: 8 }}>({n.type})</span>
                </div>
              ))}
            </div>

            <div>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  marginBottom: 4,
                  color: C.text,
                }}
              >
                Links
              </div>
              {graphData.links.slice(0, 50).map((l, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '4px 8px',
                    fontSize: 9,
                    background: C.bg,
                    borderRadius: 4,
                    marginBottom: 2,
                  }}
                >
                  <span style={{ color: C.dim }}>
                    {l.source.split('/').pop()} → {l.target.split('/').pop()}
                  </span>
                  <span style={{ color: C.blue }}>{l.type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color = C.dim }) {
  return (
    <div
      style={{
        background: C.bg,
        padding: 10,
        borderRadius: 6,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 700, color: color || C.text }}>
        {value}
      </div>
      <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>{label}</div>
    </div>
  );
}
