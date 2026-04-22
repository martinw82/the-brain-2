import { useState, useEffect } from 'react';
import { notes } from '../api.js';

/**
 * NoteDetailPanel — Shows note details and entity link suggestions
 * Displays auto-generated relationship suggestions for the user to approve/reject.
 */
export default function NoteDetailPanel({ noteUri, onApprove, onReject }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (noteUri) {
      loadSuggestions();
    }
  }, [noteUri]);

  async function loadSuggestions() {
    if (!noteUri) return;

    setLoading(true);
    setError(null);
    try {
      const result = await notes.getLinkSuggestions(noteUri);
      setSuggestions(result.suggestions || []);
    } catch (e) {
      console.error('Failed to load link suggestions:', e);
      setError(e.message || 'Failed to load suggestions');
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(suggestion) {
    try {
      await notes.approveLink(
        noteUri,
        suggestion.uri,
        suggestion.relation_type
      );
      // Remove from suggestions list
      setSuggestions((prev) => prev.filter((s) => s.uri !== suggestion.uri));
      if (onApprove) onApprove(suggestion);
    } catch (e) {
      console.error('Failed to approve link:', e);
      setError('Failed to approve link');
    }
  }

  function handleReject(suggestion) {
    // Simply remove from local suggestions list
    setSuggestions((prev) => prev.filter((s) => s.uri !== suggestion.uri));
    if (onReject) onReject(suggestion);
  }

  if (!noteUri) {
    return (
      <div className="note-detail-panel">
        <p className="text-gray-500">Select a note to view details</p>
      </div>
    );
  }

  return (
    <div className="note-detail-panel p-4 border rounded">
      <h4 className="font-semibold mb-3">Related Entity Suggestions</h4>

      {loading && (
        <p className="text-sm text-gray-500">Loading suggestions...</p>
      )}

      {error && <p className="text-sm text-red-500">{error}</p>}

      {!loading && !error && suggestions.length === 0 && (
        <p className="text-sm text-gray-500">No suggestions found</p>
      )}

      {!loading && !error && suggestions.length > 0 && (
        <ul className="space-y-2">
          {suggestions.map((suggestion) => (
            <li
              key={suggestion.uri}
              className="flex items-center justify-between p-2 bg-gray-50 rounded"
            >
              <div>
                <span className="font-medium">{suggestion.type}:</span>{' '}
                {suggestion.name || suggestion.l1_summary}
                <span className="ml-2 text-xs text-gray-500">
                  ({Math.round(suggestion.score * 100)}% match)
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleApprove(suggestion)}
                  className="px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleReject(suggestion)}
                  className="px-3 py-1 text-sm bg-gray-300 rounded hover:bg-gray-400"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-gray-400">
        Suggestions are generated automatically based on content similarity,
        domain matches, and task mentions. Approve to create permanent links.
      </p>
    </div>
  );
}
