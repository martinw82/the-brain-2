export const DEFAULT_SETTINGS = {
  synthesis_auto_run: false,
  synthesis_batch_size: 10,
  synthesis_interval_minutes: 5,
  auto_approve_threshold_task: 0.90,
  auto_approve_threshold_note: 0.80,
  auto_approve_threshold_decision: 0.85,
  deduplication_window_days: 30,
  contradiction_detection: true,
  tasks_md_sync_enabled: true,
  tasks_md_sync_interval_minutes: 5,
  daily_cost_cap_usd: 5.00
};

export const SETTINGS_SCHEMA = {
  // Validation via AJV or simple runtime checks
  synthesis_batch_size: { min: 1, max: 50, type: 'int' },
  synthesis_interval_minutes: { min: 1, max: 1440, type: 'int' },
  auto_approve_threshold_task: { min: 0.5, max: 1.0, type: 'decimal' },
  auto_approve_threshold_note: { min: 0.0, max: 1.0, type: 'decimal' },
  auto_approve_threshold_decision: { min: 0.0, max: 1.0, type: 'decimal' },
  deduplication_window_days: { min: 1, max: 365, type: 'int' },
  daily_cost_cap_usd: { min: 0, max: 1000, type: 'decimal' }
};