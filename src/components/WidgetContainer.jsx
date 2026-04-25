import { useState, useEffect } from 'react';
import { C, S } from '../../utils/constants.js';

/**
 * WidgetContainer — collapsible widget wrapper
 *
 * Props:
 * - title: string (widget header title)
 * - icon: string (emoji)
 * - count: optional number badge to display
 * - collapsed: boolean (initial state)
 * - onToggle: optional callback when collapsed state changes
 * - children: React node (expanded content)
 */
export default function WidgetContainer({
  title,
  icon,
  count,
  collapsed: initialCollapsed = false,
  onToggle,
  children,
}) {
  const storageKey = `widget-${title}`;
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem(storageKey);
    return saved !== null ? JSON.parse(saved) : initialCollapsed;
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(collapsed));
  }, [collapsed, storageKey]);

  const toggle = () => {
    setCollapsed((prev) => !prev);
    if (onToggle) onToggle(!collapsed);
  };

  return (
    <div style={{ marginBottom: 12 }}>
      {/* Header — always visible */}
      <div
        onClick={toggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
          padding: '8px 10px',
          background: 'rgba(255,255,255,0.03)',
          border: `1px solid ${C.border}`,
          borderRadius: 6,
          userSelect: 'none',
          transition: 'background 0.15s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
        }}
      >
        <span style={{ fontSize: 16 }}>{icon}</span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: C.muted,
          }}
        >
          {title}
        </span>
        {count !== undefined && count > 0 && (
          <span
            style={{
              ...S.badge(C.red),
              marginLeft: 'auto',
            }}
          >
            {count}
          </span>
        )}
        <span style={{ fontSize: 10, color: C.dim, marginLeft: 4 }}>
          {collapsed ? '▶' : '▼'}
        </span>
      </div>

      {/* Expanded content */}
      {!collapsed && (
        <div
          style={{
            marginTop: 6,
            padding: '10px',
            background: 'rgba(255,255,255,0.02)',
            border: `1px solid ${C.border}`,
            borderTop: 'none',
            borderBottomLeftRadius: 6,
            borderBottomRightRadius: 6,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
