import { C } from '../../utils/constants.js';
import WidgetContainer from '../WidgetContainer.jsx';

const ACTIONS = [
  { label: 'New Task', icon: '📝', action: 'new-task', color: C.blue },
  { label: 'Capture File', icon: '📥', action: 'capture', color: C.green },
  { label: 'Start Session', icon: '⏱', action: 'session', color: C.amber },
  { label: 'Parse Dump', icon: '🧠', action: 'dump', color: C.purple },
  { label: 'Quick Note', icon: '📌', action: 'note', color: C.red2 },
  { label: 'Settings', icon: '⚙️', action: 'settings', color: C.dim },
];

export default function QuickActionsWidget({ onAction }) {
  return (
    <WidgetContainer title="Quick Actions" icon="⚡">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 8,
        }}
      >
        {ACTIONS.map((a) => (
          <button
            key={a.action}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              background: 'rgba(255,255,255,0.04)',
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.text,
              fontSize: 10,
              cursor: 'pointer',
              fontFamily: C.mono,
              transition: 'all 0.15s',
            }}
            onClick={() => {
              if (onAction) onAction(a.action);
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = `${a.color}15`;
              e.currentTarget.style.borderColor = `${a.color}40`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
              e.currentTarget.style.borderColor = C.border;
            }}
          >
            <span style={{ fontSize: 16 }}>{a.icon}</span>
            <span>{a.label}</span>
          </button>
        ))}
      </div>
    </WidgetContainer>
  );
}
