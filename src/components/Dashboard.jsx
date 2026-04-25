import { useState, useRef } from 'react';
import WidgetContainer from './WidgetContainer.jsx';
import WidgetDragHandle from './WidgetDragHandle.jsx';
import { WIDGET_REGISTRY, getAllWidgetMeta } from './WidgetRegistry.jsx';
import useWidgetState from '../hooks/useWidgetState.js';
import NotificationWidget from './widgets/NotificationWidget.jsx';
import TodoSummaryWidget from './widgets/TodoSummaryWidget.jsx';
import QuickActionsWidget from './widgets/QuickActionsWidget.jsx';
import { C } from '../utils/constants.js';

/**
 * Dashboard — Main landing view with modular, reorderable widgets
 *
 * Features:
 * - Drag-and-drop widget reordering
 * - Per-widget collapse state persistence
 * - Settings panel for widget visibility + reset
 * - All widgets registered via WidgetRegistry
 */
export default function Dashboard({ onQuickAction }) {
  const [showSettings, setShowSettings] = useState(false);
  const [draggedId, setDraggedId] = useState(null);
  const dragOverIndexRef = useRef(null);

  const {
    widgetOrder,
    widgetStates,
    reorderWidget,
    toggleWidget,
    setWidgetVisibility,
    resetToDefaults,
  } = useWidgetState(WIDGET_REGISTRY);

  // Get visible widgets in current order
  const visibleWidgets = widgetOrder
    .map((id, index) => ({
      id,
      config: WIDGET_REGISTRY[id],
      state: widgetStates[id],
      index,
    }))
    .filter((w) => w.state?.visible !== false);

  // Drag start handler
  const handleDragStart = (widgetId) => {
    setDraggedId(widgetId);
  };

  // Reorder called when dropped on target
  const handleReorder = (draggedId, targetId) => {
    const fromIndex = widgetOrder.indexOf(draggedId);
    const toIndex = widgetOrder.indexOf(targetId);
    if (fromIndex !== -1 && toIndex !== -1) {
      reorderWidget(fromIndex, toIndex);
    }
    setDraggedId(null);
    dragOverIndexRef.current = null;
  };

  // Drop zone visual feedback
  const handleDragOver = (widgetId) => {
    dragOverIndexRef.current = widgetId;
    // Force re-render for visual feedback
    setDraggedId((prev) => prev);
  };

  const isDragOver = (widgetId) =>
    draggedId &&
    draggedId !== widgetId &&
    dragOverIndexRef.current === widgetId;

  // Render settings panel
  const renderSettings = () => {
    if (!showSettings) return null;
    const meta = getAllWidgetMeta();

    return (
      <div
        style={{
          marginBottom: 24,
          padding: 16,
          background: 'rgba(255,255,255,0.03)',
          border: `1px solid ${C.border}`,
          borderRadius: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h3
            style={{ fontSize: 12, fontWeight: 700, color: C.text, margin: 0 }}
          >
            DASHBOARD SETTINGS
          </h3>
          <button
            onClick={() => setShowSettings(false)}
            style={{
              background: 'none',
              border: 'none',
              color: C.dim,
              cursor: 'pointer',
              fontSize: 16,
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ marginBottom: 12 }}>
          {meta.map(({ id, label, icon, defaultVisible }) => (
            <label
              key={id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 0',
                fontSize: 11,
                color: C.text,
              }}
            >
              <input
                type="checkbox"
                checked={widgetStates[id]?.visible ?? defaultVisible}
                onChange={(e) => setWidgetVisibility(id, e.target.checked)}
                style={{ accentColor: C.blue }}
              />
              <span>{icon}</span>
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button
          onClick={() => {
            if (confirm('Reset dashboard layout to defaults?')) {
              resetToDefaults();
            }
          }}
          style={{
            fontSize: 10,
            color: C.dim,
            background: 'none',
            border: `1px solid ${C.border}`,
            borderRadius: 4,
            padding: '4px 10px',
            cursor: 'pointer',
          }}
        >
          Reset to Defaults
        </button>
      </div>
    );
  };

  return (
    <div style={{ padding: 16, maxWidth: 800, margin: '0 auto' }}>
      {/* Welcome header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 800,
              color: C.text,
              marginBottom: 4,
            }}
          >
            Dashboard
          </h1>
          <p style={{ fontSize: 11, color: C.dim, margin: 0 }}>
            Overview • Notifications • Tasks • Quick actions
          </p>
        </div>
        <button
          onClick={() => setShowSettings(!showSettings)}
          title="Dashboard settings"
          style={{
            fontSize: 16,
            background: 'none',
            border: 'none',
            color: C.dim,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          ⚙️
        </button>
      </div>

      {renderSettings()}

      {/* Widgets Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 16,
        }}
      >
        {visibleWidgets.map(({ id, config, state, index }) => {
          const WidgetComponent = config.component;
          return (
            <div key={id} style={{ gridColumn: 'span 1' }}>
              <WidgetContainer
                widgetId={id}
                title={config.label}
                icon={config.icon}
                collapsed={state?.collapsed}
                onToggle={() => toggleWidget(id)}
                onReorder={handleReorder}
                isDragOver={isDragOver(id)}
              >
                {id === 'quickActions' ? (
                  <QuickActionsWidget onAction={onQuickAction} />
                ) : (
                  <WidgetComponent />
                )}
              </WidgetContainer>
            </div>
          );
        })}
      </div>

      {/* Placeholder for Smart Dump reconciliation */}
      <div
        style={{
          marginTop: 24,
          padding: 20,
          background: 'rgba(255,255,255,0.02)',
          border: `1px dashed ${C.border}`,
          borderRadius: 8,
          textAlign: 'center',
          fontSize: 10,
          color: C.muted,
        }}
      >
        <strong>Smart Dump</strong> reconciliation panel coming in next phase
        &mdash;{' '}
        <a href="#dump" style={{ color: C.blue }}>
          parse dumps, extract tasks, auto-categorize
        </a>
      </div>
    </div>
  );
}
