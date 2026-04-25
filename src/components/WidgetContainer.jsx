import { useState, useEffect } from 'react';
import WidgetDragHandle from './WidgetDragHandle.jsx';
import { C, S } from '../utils/constants.js';

/**
 * WidgetContainer — collapsible widget wrapper with optional drag handle
 *
 * Props:
 * - title: string (widget header title)
 * - icon: string (emoji)
 * - count: optional number badge
 * - collapsed: boolean (initial state)
 * - onToggle: optional callback when collapsed state changes
 * - children: React node (expanded content)
 * - widgetId: optional string — if provided, enables drag handle and drop targeting
 * - onReorder: optional (draggedId, targetIndex) => void — called when drop occurs
 * - isDragOver: optional boolean — visual feedback when a widget is being dragged over this container
 */
export default function WidgetContainer({
  title,
  icon,
  count,
  collapsed: initialCollapsed = false,
  onToggle,
  children,
  widgetId,
  onReorder,
  isDragOver = false,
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

  // Drag-and-drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (!onReorder || !widgetId) return;
    const draggedId = e.dataTransfer.getData('text/plain');
    // Dashboard will compute correct target index based on this container's position
    onReorder(draggedId, widgetId);
  };

  return (
    <div
      style={{ marginBottom: 12 }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Header — always visible */}
      <div
        onClick={toggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
          padding: '8px 10px',
          background: isDragOver
            ? 'rgba(255,255,255,0.12)'
            : 'rgba(255,255,255,0.03)',
          border: `1px solid ${isDragOver ? C.blue : C.border}`,
          borderRadius: 6,
          userSelect: 'none',
          transition: 'background 0.15s, border-color 0.15s',
        }}
        onMouseEnter={(e) => {
          if (!isDragOver) {
            e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isDragOver) {
            e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
          }
        }}
      >
        {widgetId && (
          <div style={{ marginRight: 4 }}>
            <WidgetDragHandle widgetId={widgetId} />
          </div>
        )}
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
