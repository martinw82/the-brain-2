import { useState } from 'react';
import { S, C } from '../utils/constants.js';
import { TagPill } from './UI/SmallComponents.jsx';

/**
 * TagInput — tokenized input for tags.
 * Props:
 *   value: string[] — array of tag strings
 *   onChange: (tags: string[]) => void — called when tags change
 *   placeholder: string (optional)
 *   style: object (optional)
 */
export default function TagInput({ value, onChange, placeholder, style }) {
  const [input, setInput] = useState('');

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && input.trim()) {
      e.preventDefault();
      const trimmed = input.trim();
      // Avoid duplicates
      if (!value.includes(trimmed)) {
        onChange([...value, trimmed]);
      }
      setInput('');
    }
  };

  const handleRemove = (tagToRemove) => {
    onChange(value.filter((tag) => tag !== tagToRemove));
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6,
        alignItems: 'center',
        minHeight: 44,
        ...style,
      }}
    >
      {value.map((tag, idx) => (
        <TagPill
          key={idx}
          tag={{
            name: tag,
            color: C.blue2, // Use a consistent color for tags
          }}
          onRemove={() => handleRemove(tag)}
        />
      ))}
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || 'Add tag...'}
        style={{
          ...S.input,
          flexGrow: 1,
          minWidth: 80,
        }}
      />
    </div>
  );
}
