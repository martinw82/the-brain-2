import NotificationWidget from './widgets/NotificationWidget.jsx';
import TodoSummaryWidget from './widgets/TodoSummaryWidget.jsx';
import QuickActionsWidget from './widgets/QuickActionsWidget.jsx';
import { C } from '../utils/constants.js';

/**
 * Dashboard — Main landing view with layered complexity
 *
 * Shows high-level status: notifications, todo summary, quick actions.
 * T2-style tag input removed per U1 plan (simple default, expandable sections).
 */
export default function Dashboard({ onQuickAction }) {
  return (
    <div style={{ padding: 16, maxWidth: 800, margin: '0 auto' }}>
      {/* Welcome header */}
      <div style={{ marginBottom: 24 }}>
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

      {/* Widgets Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 16,
        }}
      >
        {/* Notifications */}
        <div style={{ gridColumn: 'span 1' }}>
          <NotificationWidget />
        </div>

        {/* Todo Summary */}
        <div style={{ gridColumn: 'span 1' }}>
          <TodoSummaryWidget />
        </div>

        {/* Quick Actions */}
        <div style={{ gridColumn: 'span 1' }}>
          <QuickActionsWidget onAction={onQuickAction} />
        </div>
      </div>

      {/* Placeholder for future expansions */}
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
