import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'dashboard-widget-state';
const VERSION = 1;

// Default widget order and visibility from registry defaults
function getDefaultOrder(registry) {
  return Object.entries(registry)
    .filter(([, config]) => config.defaultVisible)
    .map(([id]) => id);
}

function getDefaultStates(registry) {
  const states = {};
  for (const [id, config] of Object.entries(registry)) {
    states[id] = {
      collapsed: false,
      visible: config.defaultVisible ?? true,
    };
  }
  return states;
}

// Migration logic — future-proof schema changes
function migrate(data, registry) {
  if (!data) return null;
  if (data.version === VERSION) return data;
  // Future migrations can be added here
  return null;
}

export default function useWidgetState(registry) {
  const defaultOrder = getDefaultOrder(registry);
  const defaultStates = getDefaultStates(registry);

  const [widgetOrder, setWidgetOrder] = useState(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.warn('[useWidgetState] Failed to parse saved state:', e);
    }
    const migrated = migrate(data, registry);
    return migrated?.order || defaultOrder;
  });

  const [widgetStates, setWidgetStates] = useState(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.warn('[useWidgetState] Failed to parse saved state:', e);
    }
    const migrated = migrate(data, registry);
    return migrated?.states || defaultStates;
  });

  // Persist on change
  useEffect(() => {
    const payload = {
      version: VERSION,
      order: widgetOrder,
      states: widgetStates,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [widgetOrder, widgetStates]);

  const reorderWidget = useCallback((fromIndex, toIndex) => {
    setWidgetOrder((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  }, []);

  const setWidgetOrderDirect = useCallback((order) => {
    setWidgetOrder(order);
  }, []);

  const toggleWidget = useCallback((widgetId) => {
    setWidgetStates((prev) => ({
      ...prev,
      [widgetId]: { ...prev[widgetId], collapsed: !prev[widgetId]?.collapsed },
    }));
  }, []);

  const setWidgetVisibility = useCallback((widgetId, visible) => {
    setWidgetStates((prev) => ({
      ...prev,
      [widgetId]: { ...prev[widgetId], visible },
    }));
  }, []);

  const resetToDefaults = useCallback(() => {
    setWidgetOrder(defaultOrder);
    setWidgetStates(defaultStates);
  }, [defaultOrder, defaultStates]);

  return {
    widgetOrder,
    widgetStates,
    reorderWidget,
    setWidgetOrder: setWidgetOrderDirect,
    toggleWidget,
    setWidgetVisibility,
    resetToDefaults,
  };
}
