import { useState, useEffect, useRef } from 'react';
import { S, C } from '../../utils/constants.js';

/**
 * TextArea with line numbers and maxLength.
 * Props:
 *   value: string
 *   onChange: (value: string) => void
 *   lineNumbers: boolean (default true)
 *   maxLength: number (optional)
 *   placeholder: string (optional)
 *   style: object (optional)
 */
export default function TextArea({
  value,
  onChange,
  lineNumbers = true,
  maxLength,
  placeholder,
  style,
}) {
  const textareaRef = useRef(null);
  const lineNumbersRef = useRef(null);
  const [lines, setLines] = useState(() =>
    value ? value.split('\n').length : 1
  );

  useEffect(() => {
    setLines(value ? value.split('\n').length : 1);
  }, [value]);

  const handleChange = (e) => {
    onChange(e.target.value);
    // Update lines count if needed (optional, we can rely on the above effect)
  };

  const handleScroll = (e) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = e.target.scrollTop;
    }
  };

  // Calculate line numbers container width based on number of lines
  const lineNumberWidth = `${Math.max(20, lines.toString().length * 8 + 12)}px`;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        ...style,
      }}
    >
      {lineNumbers && (
        <div
          ref={lineNumbersRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            padding: '7px 10px',
            borderRight: `1px solid ${C.border}`,
            color: C.dim,
            fontFamily: C.mono,
            fontSize: 12,
            pointerEvents: 'none',
            width: lineNumberWidth,
            textAlign: 'right',
            overflow: 'hidden',
          }}
          onScroll={(e) => e.preventDefault()} // Prevent scroll propagation
        >
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} style={{ height: '1.4em' }}>
              {i + 1}
            </div>
          ))}
        </div>
      )}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onScroll={handleScroll}
        placeholder={placeholder}
        maxLength={maxLength}
        style={{
          width: '100%',
          padding: lineNumbers ? `7px 10px 7px ${lineNumberWidth}` : '7px 10px',
          border: `1px solid ${C.border}`,
          borderRadius: 6,
          background: '#0d1424',
          color: C.text,
          fontFamily: C.mono,
          fontSize: 12,
          resize: 'vertical',
          minHeight: 60,
          outline: 'none',
          boxSizing: 'border-box',
        }}
      />
    </div>
  );
}
