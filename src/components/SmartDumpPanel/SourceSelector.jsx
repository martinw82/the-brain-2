import React from 'react';
import { S } from '../../utils/constants.js';

/**
 * SourceSelector — simple dropdown for selecting the source of the content.
 * Props:
 *   value: string — current selected source
 *   onChange: (value: string) => void
 *   options: string[] — array of source options (e.g., ['manual','chat','email','meeting'])
 *   style: object (optional)
 */
export default function SourceSelector({ value, onChange, options, style }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ ...S.sel, ...style }}
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt.charAt(0).toUpperCase() + opt.slice(1)}
        </option>
      ))}
    </select>
  );
}
