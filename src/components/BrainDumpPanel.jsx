import { useState } from 'react';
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
    <div className="dump-panel p-4">
      <h3 className="text-lg font-semibold mb-4">Chat Dump Analyzer</h3>

      <textarea
        className="w-full h-40 p-2 border rounded mb-4"
        value={dumpText}
        onChange={(e) => setDumpText(e.target.value)}
        placeholder="Paste chat dump or meeting notes here..."
        disabled={loading}
      />

      <div className="flex gap-2 mb-4">
        <button
          onClick={handleExtract}
          disabled={loading || !dumpText.trim()}
          className="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
        >
          {loading ? 'Extracting...' : 'Extract Entities'}
        </button>

        {extracted.length > 0 && (
          <button
            onClick={handleConfirm}
            className="px-4 py-2 bg-green-500 text-white rounded"
          >
            Confirm & Create ({extracted.length})
          </button>
        )}

        {extracted.length > 0 && (
          <button
            onClick={handleReject}
            className="px-4 py-2 bg-gray-300 rounded"
          >
            Clear
          </button>
        )}
      </div>

      {error && <div className="text-red-500 mb-4">{error}</div>}

      {extracted.length > 0 && !confirmed && (
        <div className="space-y-4">
          <h4 className="font-medium">Extracted Entities</h4>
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
        <div className="text-green-600">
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

  return (
    <div className="border rounded p-3">
      <div className="flex justify-between items-start mb-2">
        <div>
          <h5 className="font-medium">{entity.title || entity.l1_summary}</h5>
          {entity.l2_insight && (
            <p className="text-sm text-gray-600">{entity.l2_insight}</p>
          )}
        </div>
        <span className="text-sm bg-blue-100 px-2 py-1 rounded">
          {Math.round((entity.confidence || 0.7) * 100)}%
        </span>
      </div>

      {suggestions.length === 0 && entity.uri && (
        <button
          onClick={loadSuggestions}
          disabled={loading}
          className="text-sm text-blue-600 hover:underline"
        >
          {loading ? 'Loading...' : 'Suggest Projects'}
        </button>
      )}

      {suggestions.length > 0 && (
        <div className="mt-2">
          <span className="text-sm text-gray-500">Suggested projects:</span>
          <div className="flex gap-2 mt-1 flex-wrap">
            {suggestions.map((s) => (
              <button
                key={s.uri}
                onClick={() => handleSelectProject(s)}
                className="text-sm bg-green-100 hover:bg-green-200 px-2 py-1 rounded"
              >
                {s.name || s.l1_summary}
                <span className="ml-1 text-green-700">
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
