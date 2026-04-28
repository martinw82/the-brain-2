/**
 * WidgetRegistry — Central registry for all available dashboard widgets
 *
 * Widgets are registered here with metadata. New widgets can be added
 * without modifying Dashboard or WidgetContainer.
 *
 * Registry pattern:
 *   - component: React component (lazy-loaded optionally)
 *   - label: display name
 *   - icon: emoji or icon string
 *   - defaultVisible: whether shown by default
 *   - minUserRole: optional role gate (future)
 */

import NotificationWidget from './widgets/NotificationWidget.jsx';
import TodoSummaryWidget from './widgets/TodoSummaryWidget.jsx';
import QuickActionsWidget from './widgets/QuickActionsWidget.jsx';
import SynthesisStatusWidget from './widgets/SynthesisStatusWidget.jsx';

export const WIDGET_REGISTRY = {
  notifications: {
    component: NotificationWidget,
    label: 'Notifications',
    icon: '🔔',
    defaultVisible: true,
  },
  todoSummary: {
    component: TodoSummaryWidget,
    label: 'Tasks',
    icon: '✅',
    defaultVisible: true,
  },
  quickActions: {
    component: QuickActionsWidget,
    label: 'Quick Actions',
    icon: '⚡',
    defaultVisible: true,
  },
  synthesisStatus: {
    component: SynthesisStatusWidget,
    label: 'Synthesis Status',
    icon: '⚙️',
    defaultVisible: true,
  },
};

/**
 * Get widget config by ID
 */
export function getWidget(id) {
  return WIDGET_REGISTRY[id];
}

/**
 * Get all registered widget IDs in default visible order
 */
export function getDefaultOrder() {
  return Object.keys(WIDGET_REGISTRY).filter(
    (id) => WIDGET_REGISTRY[id].defaultVisible
  );
}

/**
 * Get default states object for all widgets
 */
export function getDefaultStates() {
  const states = {};
  for (const [id, config] of Object.entries(WIDGET_REGISTRY)) {
    states[id] = {
      collapsed: false,
      visible: config.defaultVisible ?? true,
    };
  }
  return states;
}

/**
 * Validate widget ID exists in registry
 */
export function isValidWidget(id) {
  return id in WIDGET_REGISTRY;
}

/**
 * Get all widget metadata (for settings panel)
 */
export function getAllWidgetMeta() {
  return Object.entries(WIDGET_REGISTRY).map(([id, config]) => ({
    id,
    label: config.label,
    icon: config.icon,
    defaultVisible: config.defaultVisible,
  }));
}
