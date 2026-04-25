import { useState, useEffect } from 'react';
import WidgetContainer from '../WidgetContainer.jsx';
import { notifications as notificationsApi } from '../../api.js';
import { C, S } from '../../utils/constants.js';

export default function NotificationWidget() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    try {
      // Using notifications API - assumes endpoint exists
      const res = await notificationsApi.list({ limit: 20 });
      const items = res.notifications || [];
      setNotifications(items);
      setUnreadCount(items.filter((n) => !n.read).length);
    } catch (e) {
      console.error('[NotificationWidget] Failed to load:', e.message);
      // Fallback: empty
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (e) {
      console.error('[NotificationWidget] Mark read failed:', e.message);
    }
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error('[NotificationWidget] Mark all read failed:', e.message);
    }
  };

  return (
    <WidgetContainer
      title="Notifications"
      icon="🔔"
      count={unreadCount > 0 ? unreadCount : undefined}
    >
      {loading ? (
        <div
          style={{
            fontSize: 10,
            color: C.dim,
            textAlign: 'center',
            padding: 10,
          }}
        >
          Loading...
        </div>
      ) : notifications.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 10,
          }}
        >
          No notifications
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 8 }}>
            <button
              style={{ ...S.btn('ghost'), fontSize: 9, padding: '3px 8px' }}
              onClick={markAllRead}
            >
              ✓ Mark all read
            </button>
          </div>
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.read && markAsRead(n.id)}
              style={{
                padding: '6px 8px',
                marginBottom: 4,
                background: n.read ? 'transparent' : `${C.blue}08`,
                borderLeft: n.read
                  ? '2px solid transparent'
                  : `2px solid ${C.blue}`,
                borderRadius: 4,
                fontSize: 10,
                color: n.read ? C.muted : C.text,
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
              title={n.created_at}
            >
              <div style={{ fontWeight: 700, marginBottom: 2 }}>
                {n.type === 'task_due' && '📅'}
                {n.type === 'workflow_complete' && '✅'}
                {n.type === 'approval_needed' && '🔐'}
                {n.type === 'staging_ready' && '🌀'} {n.title}
              </div>
              {n.message && (
                <div style={{ color: C.dim, fontSize: 9 }}>{n.message}</div>
              )}
            </div>
          ))}
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <a
              href="#notifications"
              style={{ fontSize: 9, color: C.blue, textDecoration: 'none' }}
            >
              View all →
            </a>
          </div>
        </>
      )}
    </WidgetContainer>
  );
}
