import { useState } from 'react';
import { C, S } from '../utils/constants.js';
import { extractDump, notes, linkNotes } from '../api.js';

/**
 * BrainDumpPanel — Chat dump analysis interface
 * Parses large dumps → extracts Note entities → suggests project matches
 */
export default function BrainDumpPanel() {
  const [dumpText, setDumpText] = useState('');
  const [extracted, setExtracted] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);

  async function handleExtract() {
    if (!dumpText.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const result = await extractDump(dumpText);

      if (result.error === 'cost_exceeded') {
        setError('Dump too large. Please reduce the text size.');
        return;
      }

      setExtracted(result.entities || []);
    } catch (e) {
      setError(e.message || 'Failed to extract entities');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (extracted.length === 0) return;

    setConfirmed(true);
    setDumpText('');
    setExtracted([]);
  }

  async function handleLinkNoteToProject(noteUri, projectUri) {
    try {
      await linkNotes(noteUri, projectUri);
      setExtracted((prev) => prev.filter((e) => e.uri !== noteUri));
    } catch (e) {
      console.error('Failed to link note:', e);
    }
  }

  function handleReject() {
    setExtracted([]);
    setConfirmed(false);
  }

  return (
    <div style={{ fontSize: 12, color: C.text }}>
      <h3
        style={{
          fontSize: 16,
          fontWeight: 600,
          marginBottom: 16,
          color: C.text,
        }}
      >
        Chat Dump Analyzer
      </h3>

      <textarea
        style={{
          ...S.input,
          height: 160,
          resize: 'vertical',
          marginBottom: 16,
        }}
        value={dumpText}
        onChange={(e) => setDumpText(e.target.value)}
        placeholder="Paste chat dump or meeting notes here..."
        disabled={loading}
      />

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          onClick={handleExtract}
          disabled={loading || !dumpText.trim()}
          style={{
            ...S.btn('primary'),
            opacity: loading || !dumpText.trim() ? 0.5 : 1,
            cursor: loading || !dumpText.trim() ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Extracting...' : 'Extract Entities'}
        </button>

        {extracted.length > 0 && (
          <button onClick={handleConfirm} style={S.btn('primary')}>
            Confirm & Create ({extracted.length})
          </button>
        )}

        {extracted.length > 0 && (
          <button onClick={handleReject} style={S.btn('ghost')}>
            Clear
          </button>
        )}
      </div>

      {error && <div style={{ color: C.red, marginBottom: 16 }}>{error}</div>}

      {extracted.length > 0 && !confirmed && (
        <div>
          <h4 style={{ fontWeight: 600, marginBottom: 12, color: C.text }}>
            Extracted Entities
          </h4>
          {extracted.map((entity) => (
            <EntityPreview
              key={entity.uri || entity.title}
              entity={entity}
              onLink={handleLinkNoteToProject}
            />
          ))}
        </div>
      )}

      {confirmed && (
        <div style={{ color: C.green, marginTop: 12 }}>
          ✓ {extracted.length} entities created and linked to projects
        </div>
      )}
    </div>
  );
}

function EntityPreview({ entity, onLink }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);

  async function loadSuggestions() {
    if (!entity.uri) return;

    setLoading(true);
    try {
      const result = await notes.suggestProjects(entity.uri);
      setSuggestions(result.suggestions || []);
    } catch (e) {
      console.error('Failed to load suggestions:', e);
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectProject(project) {
    await onLink(entity.uri, project.uri);
  }

  // Local styles
  const linkButtonStyle = {
    color: C.blue2,
    textDecoration: 'underline',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    fontSize: 11,
    padding: 0,
    display: 'inline',
  };

  const chipStyle = {
    ...S.badge(C.green),
    fontSize: 10,
    padding: '4px 10px',
    cursor: 'pointer',
    marginRight: 4,
    marginBottom: 4,
  };

  return (
    <div style={S.card(false)}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 8,
        }}
      >
        <div>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>
            {entity.title || entity.l1_summary}
          </div>
          {entity.l2_insight && (
            <div style={{ fontSize: 11, color: C.dim, marginTop: 2 }}>
              {entity.l2_insight}
            </div>
          )}
        </div>
        <span style={{ ...S.badge(C.blue2), fontSize: 10 }}>
          {Math.round((entity.confidence || 0.7) * 100)}%
        </span>
      </div>

      {suggestions.length === 0 && entity.uri && (
        <button
          onClick={loadSuggestions}
          disabled={loading}
          style={linkButtonStyle}
        >
          {loading ? 'Loading...' : 'Suggest Projects'}
        </button>
      )}

      {suggestions.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 11, color: C.dim, marginBottom: 4 }}>
            Suggested projects:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {suggestions.map((s) => (
              <button
                key={s.uri}
                onClick={() => handleSelectProject(s)}
                style={chipStyle}
              >
                {s.name || s.l1_summary}
                <span
                  style={{ marginLeft: 4, color: C.green, fontWeight: 600 }}
                >
                  {Math.round(s.score * 100)}%
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
