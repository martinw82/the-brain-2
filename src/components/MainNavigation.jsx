import { C, S } from '../utils/constants.js';

/**
 * MainNavigation — Top-level navigation bar for the Brain UI
 *
 * Props:
 *   - activeTab: string (current main tab ID)
 *   - onTabChange: (tabId) => void
 *   - tabs: array of { id, label, icon, title?, badge? } (optional, defaults to standard MAIN_TABS)
 *   - isMobile: boolean (optional, defaults to false)
 */
export default function MainNavigation({
  activeTab,
  onTabChange,
  tabs,
  isMobile = false,
}) {
  // Default tab configuration (6 main sections)
  const defaultTabs = [
    { id: 'command', icon: '⚡', label: 'Command', title: 'Command' },
    { id: 'work', icon: '🗂', label: 'Work', title: 'Work' },
    { id: 'automate', icon: '🤖', label: 'Automate', title: 'Automate' },
    { id: 'ideas', icon: '💡', label: 'Ideas', title: 'Ideas' },
    { id: 'brain', icon: '🧠', label: 'Brain', title: 'Brain' },
    { id: 'settings', icon: '⚙️', label: 'Settings', title: 'Settings' },
  ];

  const resolvedTabs = tabs || defaultTabs;

  return (
    <div
      style={{
        display: 'flex',
        gap: 0,
        overflowX: isMobile ? 'auto' : 'visible',
        flexWrap: isMobile ? 'nowrap' : 'wrap',
        WebkitOverflowScrolling: 'touch',
        borderBottom: `1px solid ${isMobile ? 'transparent' : C.border}`,
      }}
    >
      {resolvedTabs.map((t) => {
        const isActive = activeTab === t.id;
        return (
          <button
            key={t.id}
            title={t.title || t.label}
            style={{
              ...S.tab(isActive),
              flexShrink: isMobile ? 0 : 'auto',
              padding: isMobile ? '10px 16px' : '7px 13px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
            onClick={() => onTabChange(t.id)}
          >
            <span style={{ fontSize: 16 }}>{t.icon}</span>
            {!isMobile && <span>{t.label}</span>}
            {t.badge !== undefined && t.badge > 0 && (
              <span
                style={{
                  ...S.badge(C.red),
                  marginLeft: 4,
                  fontSize: 9,
                  minWidth: 16,
                }}
              >
                {t.badge > 99 ? '99+' : t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
