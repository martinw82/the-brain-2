import React from 'react';
import { S, C } from '../../utils/constants.js';

/**
 * CharCount component to show current length and max length.
 * Props:
 *   current: number (current character count)
 *   max: number (maximum allowed)
 *   style: object (optional)
 */
export default function CharCount({ current, max, style }) {
  const percent = current / max;
  const color = percent > 0.9 ? C.red : percent > 0.75 ? C.amber : C.text;

  return (
    <div
      style={{
        ...S.label(),
        color,
        fontSize: 10,
        ...style,
      }}
    >
      {current} / {max}
    </div>
  );
}
