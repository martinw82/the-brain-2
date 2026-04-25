import { C, S } from '../utils/constants.js';

/**
 * InnerTabContainer — Nested tab navigation within a main section
 *
 * Props:
 *   - tabs: array of { id, label, badge? }
 *   - activeTab: string (currently active inner tab ID)
 *   - onTabChange: (tabId) => void
 *   - children: React nodes (content for each tab, typically conditionally rendered by parent)
 */
export default function InnerTabContainer({
  tabs,
  activeTab,
  onTabChange,
  children,
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      {/* Inner tab bar */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          overflowX: 'auto',
          flexWrap: 'nowrap',
          paddingBottom: 4,
          borderBottom: `1px solid var(--border)`,
        }}
      >
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              style={{
                ...S.tab(isActive),
                fontSize: 10,
                padding: '4px 10px',
                flexShrink: 0,
              }}
              onClick={() => onTabChange(t.id)}
            >
              {t.label}
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  style={{
                    ...S.badge(C.red),
                    marginLeft: 4,
                    fontSize: 8,
                  }}
                >
                  {t.badge > 99 ? '99+' : t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Content area */}
      <div style={{ marginTop: 12 }}>{children}</div>
    </div>
  );
}
