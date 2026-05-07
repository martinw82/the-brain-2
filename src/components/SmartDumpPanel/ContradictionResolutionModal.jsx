import React, { useState, useEffect } from 'react';
import { S, C } from '../../utils/constants.js';
import { smartDump } from '../../api.js';

/**
 * ContradictionResolutionModal — resolve a contradiction between two entities.
 * Props:
 *   contradiction: object — the contradiction record (id, entity_a_uri, entity_b_uri, type, severity, description)
 *   onResolve: async (data: { contradiction_id, resolution_strategy, resolution_notes }) => void
 *   onClose: () => void
 */
export default function ContradictionResolutionModal({
  contradiction,
  onResolve,
  onClose,
}) {
  const {
    id,
    entity_a_uri: aUri,
    entity_b_uri: bUri,
    type,
    severity,
    description,
  } = contradiction;
  const [entityA, setEntityA] = useState(null);
  const [entityB, setEntityB] = useState(null);
  const [strategy, setStrategy] = useState('keep_a');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchEntities() {
      try {
        const [aRes, bRes] = await Promise.all([
          smartDump.getEntity(aUri),
          smartDump.getEntity(bUri),
        ]);
        if (!cancelled) {
          setEntityA(aRes.entity);
          setEntityB(bRes.entity);
        }
      } catch (e) {
        if (!cancelled) {
          setError('Failed to load entity details');
          setLoading(false);
        }
      }
    }
    fetchEntities();
    return () => {
      cancelled = true;
    };
  }, [aUri, bUri]);

  const handleResolve = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await onResolve({
        contradiction_id: id,
        resolution_strategy: strategy,
        resolution_notes: notes,
      });
      // onClose will be called by parent after successful resolve
    } catch (e) {
      setError(e.message || 'Resolution failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}
      >
        <div style={{ background: C.surface, padding: 20, borderRadius: 8 }}>
          Loading entities...
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 20,
          maxWidth: 700,
          width: '90%',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ marginTop: 0, marginBottom: 12 }}>
          Resolve Contradiction
        </h3>

        <div
          style={{
            marginBottom: 16,
            padding: 8,
            background: `${C.amber}22`,
            borderRadius: 4,
          }}
        >
          <div>
            <strong>Type:</strong> {type} (severity: {severity})
          </div>
          <div>
            <strong>Description:</strong> {description}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, marginBottom: 20 }}>
          {/* Entity A */}
          <div
            style={{
              flex: 1,
              border: `1px solid ${C.border}`,
              padding: 12,
              borderRadius: 6,
            }}
          >
            <h4 style={{ margin: '0 0 8px 0' }}>Entity A</h4>
            {entityA ? (
              <>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {entityA.name || entityA.uri}
                </div>
                <div style={{ fontSize: 12, color: C.dim, marginBottom: 4 }}>
                  {entityA.type}
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.4, marginBottom: 8 }}>
                  {entityA.l2_insight?.substring(0, 200) ||
                    entityA.l1_summary?.substring(0, 200) ||
                    'No description'}
                </div>
                <div style={{ fontSize: 11, color: C.blue2 }}>
                  Confidence: {Math.round((entityA.confidence || 0) * 100)}%
                </div>
              </>
            ) : (
              <div>Loading...</div>
            )}
          </div>

          {/* Entity B */}
          <div
            style={{
              flex: 1,
              border: `1px solid ${C.border}`,
              padding: 12,
              borderRadius: 6,
            }}
          >
            <h4 style={{ margin: '0 0 8px 0' }}>Entity B</h4>
            {entityB ? (
              <>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {entityB.name || entityB.uri}
                </div>
                <div style={{ fontSize: 12, color: C.dim, marginBottom: 4 }}>
                  {entityB.type}
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.4, marginBottom: 8 }}>
                  {entityB.l2_insight?.substring(0, 200) ||
                    entityB.l1_summary?.substring(0, 200) ||
                    'No description'}
                </div>
                <div style={{ fontSize: 11, color: C.blue2 }}>
                  Confidence: {Math.round((entityB.confidence || 0) * 100)}%
                </div>
              </>
            ) : (
              <div>Loading...</div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <strong>Resolution strategy:</strong>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              marginTop: 8,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="radio"
                name="strategy"
                value="keep_a"
                checked={strategy === 'keep_a'}
                onChange={() => setStrategy('keep_a')}
              />
              Keep Entity A (dismiss B)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="radio"
                name="strategy"
                value="keep_b"
                checked={strategy === 'keep_b'}
                onChange={() => setStrategy('keep_b')}
              />
              Keep Entity B (dismiss A)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="radio"
                name="strategy"
                value="merge"
                checked={strategy === 'merge'}
                onChange={() => setStrategy('merge')}
              />
              Merge (combine content, keep A, dismiss B)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="radio"
                name="strategy"
                value="dismiss_both"
                checked={strategy === 'dismiss_both'}
                onChange={() => setStrategy('dismiss_both')}
              />
              Dismiss Both (neither valid)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="radio"
                name="strategy"
                value="ignore"
                checked={strategy === 'ignore'}
                onChange={() => setStrategy('ignore')}
              />
              Ignore (no action; just mark resolved)
            </label>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', marginBottom: 4 }}>
            Notes (optional):
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={{ ...S.input, width: '100%' }}
            placeholder="Explain your resolution reasoning..."
          />
        </div>

        {error && (
          <div style={{ color: C.red, marginBottom: 12 }}>Error: {error}</div>
        )}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={submitting}
            style={{ ...S.btn('ghost') }}
          >
            Cancel
          </button>
          <button
            onClick={handleResolve}
            disabled={submitting}
            style={{ ...S.btn('primary') }}
          >
            {submitting ? 'Resolving...' : 'Resolve'}
          </button>
        </div>
      </div>
    </div>
  );
}
