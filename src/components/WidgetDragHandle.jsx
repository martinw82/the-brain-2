/**
 * WidgetDragHandle — Drag handle for reordering dashboard widgets
 *
 * Props:
 *   - widgetId: string (identifier for the dragged widget)
 *   - style: optional additional styles
 */

export default function WidgetDragHandle({ widgetId, style }) {
  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', widgetId);
    e.dataTransfer.effectAllowed = 'move';
    // Set drag image feedback
    e.currentTarget.style.opacity = '0.5';
  };

  const handleDragEnd = (e) => {
    e.currentTarget.style.opacity = '1';
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 20,
        height: 20,
        cursor: 'grab',
        color: '#666',
        fontSize: 12,
        userSelect: 'none',
        borderRadius: 3,
        transition: 'background 0.1s',
        ...style,
      }}
      title="Drag to reorder"
    >
      ⋮⋮
    </div>
  );
}
