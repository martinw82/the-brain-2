import { useEffect, useState } from 'react';
import WidgetContainer from '../WidgetContainer.jsx';
import { tasks as tasksApi } from '../../api.js';
import { C, S } from '../../utils/constants.js';

export default function TodoSummaryWidget() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      const res = await tasksApi.list({ status: 'active', limit: 50 });
      const items = res.tasks || [];
      setTasks(items);
    } catch (e) {
      console.error('[TodoSummaryWidget] load failed:', e.message);
    } finally {
      setLoading(false);
    }
  };

  const incomplete = tasks.filter((t) => t.status !== 'complete');
  const overdue = incomplete.filter(
    (t) => t.due_date && new Date(t.due_date) < new Date()
  );

  return (
    <WidgetContainer
      title="Todo Summary"
      icon="✅"
      count={incomplete.length > 0 ? incomplete.length : undefined}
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
          Loading tasks...
        </div>
      ) : incomplete.length === 0 ? (
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: 'center',
            padding: 10,
          }}
        >
          All caught up! 🎉
        </div>
      ) : (
        <>
          {overdue.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: C.red, fontSize: 9, fontWeight: 700 }}>
                ⚠️ {overdue.length} overdue
              </span>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {incomplete.slice(0, 7).map((t) => (
              <div
                key={t.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 8px',
                  background: 'rgba(255,255,255,0.02)',
                  border: `1px solid ${C.border}`,
                  borderRadius: 4,
                  fontSize: 10,
                }}
              >
                <input
                  type="checkbox"
                  checked={t.status === 'complete'}
                  onChange={() => {
                    if (t.status !== 'complete') {
                      tasksApi.complete(t.id);
                      setTasks((prev) =>
                        prev.map((task) =>
                          task.id === t.id
                            ? { ...task, status: 'complete' }
                            : task
                        )
                      );
                    }
                  }}
                  style={{ accentColor: C.green, width: 14, height: 14 }}
                />
                <div
                  style={{
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t.title}
                </div>
                {t.project_id && (
                  <span style={{ fontSize: 8, color: C.dim }}>
                    {t.project_id.slice(0, 6)}
                  </span>
                )}
              </div>
            ))}
          </div>
          {incomplete.length > 7 && (
            <div style={{ textAlign: 'center', marginTop: 8 }}>
              <a
                href="#tasks"
                style={{ fontSize: 9, color: C.blue, textDecoration: 'none' }}
              >
                +{incomplete.length - 7} more →
              </a>
            </div>
          )}
        </>
      )}
    </WidgetContainer>
  );
}
