import { useState } from 'react';
import { C, S } from '../utils/constants.js';
import { TagPill } from './UI/SmallComponents.jsx';

/**
 * BulkActionBar — shows when N items selected, offers tag/link actions.
 * Props:
 *   selectedCount: number
 *   onTagAction: () => void
 *   onLinkAction: () => void
 *   onClear: () => void
 *   disabled?: boolean (e.g., no tags available)
 */
export default function BulkActionBar({
  selectedCount,
  onTagAction,
  onLinkAction,
  onClear,
  disabled = false,
}) {
  const [showTagInput, setShowTagInput] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const handleTagSubmit = (e) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      onTagAction(tagInput.trim());
      setTagInput('');
      setShowTagInput(false);
    }
  };

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        background: C.surface,
        borderBottom: `1px solid ${C.border}`,
        padding: '8px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <span style={{ fontSize: 10, fontWeight: 700, color: C.text }}>
        {selectedCount} selected
      </span>
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          style={{
            ...S.btn('primary'),
            fontSize: 9,
            padding: '4px 10px',
          }}
          onClick={() => setShowTagInput(!showTagInput)}
          disabled={disabled}
        >
          Add Tag
        </button>
        {showTagInput && (
          <input
            style={{ ...S.input, width: 120, fontSize: 9 }}
            placeholder="tagname..."
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagSubmit}
            onBlur={() => {
              if (tagInput.trim()) {
                onTagAction(tagInput.trim());
                setTagInput('');
                setShowTagInput(false);
              } else {
                setShowTagInput(false);
              }
            }}
            autoFocus
          />
        )}
        <button
          style={{
            ...S.btn(),
            fontSize: 9,
            padding: '4px 10px',
          }}
          onClick={onLinkAction}
          disabled={disabled}
        >
          Create Link
        </button>
        <button
          style={{
            ...S.btn('ghost'),
            fontSize: 9,
            padding: '4px 10px',
            color: C.red,
          }}
          onClick={onClear}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
