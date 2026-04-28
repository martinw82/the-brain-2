import { useState, useEffect } from 'react';
import { C, S } from '../../utils/constants.js';
import { smartDumpSettings } from '../../api.js';
import { DEFAULT_SETTINGS } from '../../lib/settingsSchema.js';

const SmartDumpSettingsTab = () => {
  const [settings, setSettings] = useState({
    synthesis_auto_run: false,
    synthesis_batch_size: 10,
    synthesis_interval_minutes: 5,
    auto_approve_threshold_task: 0.9,
    auto_approve_threshold_note: 0.8,
    auto_approve_threshold_decision: 0.85,
    deduplication_window_days: 30,
    contradiction_detection: true,
    tasks_md_sync_enabled: true,
    tasks_md_sync_interval_minutes: 5,
    daily_cost_cap_usd: 5.0,
  });
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await smartDumpSettings.get();
      if (data?.settings) {
        setSettings((prev) => ({ ...prev, ...data.settings }));
      }
    } catch (e) {
      console.error('[Smart Dump Settings] Error loading:', e.message);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await smartDumpSettings.update(settings);
      if (result?.success) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } catch (e) {
      console.error('[Smart Dump Settings] Save error:', e.message);
      setError(e.message || 'Failed to save settings');
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const renderNumberField = (key, label, min, max, step = 1, suffix = '') => (
    <div key={key}>
      <span style={{ ...S.label(C.blue), fontSize: 8 }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          type="number"
          style={{ ...S.input, flex: 1 }}
          value={settings[key]}
          onChange={(e) => updateSetting(key, Number(e.target.value))}
          min={min}
          max={max}
          step={step}
        />
        {suffix && <span style={{ fontSize: 9, color: C.dim }}>{suffix}</span>}
      </div>
    </div>
  );

  const renderSlider = (key, label, min, max, step = 0.01) => (
    <div key={key}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: 2,
        }}
      >
        <span style={{ fontSize: 8 }}>{label}</span>
        <span style={{ fontSize: 8, color: C.dim, fontFamily: 'monospace' }}>
          {(settings[key] * 100).toFixed(0)}%
        </span>
      </div>
      <input
        type="range"
        style={{ width: '100%', accentColor: C.blue }}
        value={settings[key]}
        onChange={(e) => updateSetting(key, Number(e.target.value))}
        min={min}
        max={max}
        step={step}
      />
    </div>
  );

  const renderToggle = (key, label, help) => (
    <div
      key={key}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
      }}
    >
      <div>
        <div style={{ fontSize: 9, fontWeight: 500 }}>{label}</div>
        {help && (
          <div style={{ fontSize: 7, color: C.dim, marginTop: 2 }}>{help}</div>
        )}
      </div>
      <button
        style={{
          ...S.btn(settings[key] ? 'success' : 'ghost'),
          fontSize: 8,
          padding: '4px 12px',
          minWidth: 60,
        }}
        onClick={() => updateSetting(key, !settings[key])}
      >
        {settings[key] ? 'ON' : 'OFF'}
      </button>
    </div>
  );

  return (
    <div style={{ padding: 16 }}>
      <div style={{ marginBottom: 16 }}>
        <h3
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: C.text,
            marginBottom: 4,
          }}
        >
          ⚙️ Smart Dump Synthesis Settings
        </h3>
        <p style={{ fontSize: 9, color: C.dim, margin: 0 }}>
          Configure automatic synthesis, approval thresholds, cost caps, and
          monitoring.
        </p>
      </div>

      {error && (
        <div
          style={{
            padding: 8,
            background: '#fef2f2',
            border: '1px solid #fca5a5',
            borderRadius: 4,
            marginBottom: 12,
            fontSize: 9,
            color: '#dc2626',
          }}
        >
          ⚠️ {error}
        </div>
      )}

      {saved && (
        <div
          style={{
            padding: 8,
            background: '#f0fdf4',
            border: '1px solid #86efac',
            borderRadius: 4,
            marginBottom: 12,
            fontSize: 9,
            color: '#16a34a',
          }}
        >
          ✓ Settings saved successfully
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Synthesis Behavior */}
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>Synthesis Behavior</span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              marginTop: 8,
            }}
          >
            {renderNumberField('synthesis_batch_size', 'Batch Size', 1, 50, 1)}
            {renderNumberField(
              'synthesis_interval_minutes',
              'Run Interval (min)',
              1,
              1440,
              1
            )}
          </div>
          {renderToggle(
            'synthesis_auto_run',
            'Auto-run synthesis worker',
            'When enabled, worker runs automatically every N minutes'
          )}
        </div>

        {/* Auto-Approval Thresholds */}
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>Auto-Approval Thresholds</span>
          <div style={{ fontSize: 8, color: C.dim, marginBottom: 8 }}>
            Entities with confidence ≥ threshold are auto-approved; others
            require review.
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              marginTop: 8,
            }}
          >
            {renderSlider(
              'auto_approve_threshold_task',
              'Tasks',
              0.5,
              1.0,
              0.01
            )}
            {renderSlider(
              'auto_approve_threshold_note',
              'Notes',
              0.0,
              1.0,
              0.01
            )}
            {renderSlider(
              'auto_approve_threshold_decision',
              'Decisions',
              0.0,
              1.0,
              0.01
            )}
          </div>
        </div>

        {/* Deduplication & Contradiction */}
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>Deduplication & Contradiction</span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              marginTop: 8,
            }}
          >
            {renderNumberField(
              'deduplication_window_days',
              'Dedup Window (days)',
              1,
              365,
              1
            )}
          </div>
          {renderToggle(
            'contradiction_detection',
            'Enable contradiction detection',
            'Flag conflicting entities for manual review'
          )}
        </div>

        {/* TASKS.md Sync */}
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>TASKS.md Sync</span>
          {renderToggle(
            'tasks_md_sync_enabled',
            'Enable TASKS.md sync',
            'Automatically update project TASKS.md files'
          )}
          <div
            style={{
              opacity: settings.tasks_md_sync_enabled ? 1 : 0.5,
              marginTop: 8,
            }}
          >
            {renderNumberField(
              'tasks_md_sync_interval_minutes',
              'Sync interval (minutes)',
              1,
              60,
              1
            )}
          </div>
        </div>

        {/* Cost Guardrails */}
        <div style={S.card(false)}>
          <span style={S.label(C.blue)}>Cost Guardrails</span>
          <div style={{ fontSize: 8, color: C.dim, marginBottom: 8 }}>
            Daily spending limit for synthesis operations. Estimated cost:
            $0.002 per chunk.
          </div>
          {renderNumberField(
            'daily_cost_cap_usd',
            'Daily Cost Cap (USD)',
            0,
            1000,
            0.01,
            'USD/day'
          )}
        </div>

        {/* Save Button */}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button
            style={{ ...S.btn('primary'), flex: 1, background: C.blue }}
            onClick={handleSave}
            disabled={loading}
          >
            {loading ? '⏳ Saving...' : saved ? '✓ Saved!' : '💾 Save Settings'}
          </button>
        </div>

        {/* LastSaved timestamp */}
        {saved && (
          <div style={{ fontSize: 8, color: C.dim, textAlign: 'center' }}>
            Settings updated {new Date().toLocaleTimeString()}
          </div>
        )}
      </div>
    </div>
  );
};

export default SmartDumpSettingsSection;
