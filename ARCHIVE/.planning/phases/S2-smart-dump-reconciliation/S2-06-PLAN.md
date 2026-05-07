# S2-06-PLAN.md — Settings, Monitoring & Revenue Guardrails

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 6/8  
**Type:** infrastructure  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 1 day  
**Priority:** P2

---

## Objective

Add user-configurable settings for synthesis behavior, monitoring dashboard widgets for queue health and cost, and daily cost cap enforcement to prevent runaway LLM spend.

---

## Success Criteria

1. Settings panel (or existing Settings page) exposes:
   - `synthesis_auto_run` (bool, default false)
   - `synthesis_batch_size` (int 1–50, default 10)
   - `synthesis_interval_minutes` (int 1–60, default 5)
   - `auto_approve_threshold_task` (decimal 0.5–1.0, default 0.90)
   - `auto_approve_threshold_note` (decimal, default 0.80)
   - `auto_approve_threshold_decision` (decimal, default 0.85)
   - `deduplication_window_days` (int 1–90, default 30)
   - `contradiction_detection` (bool, default true)
   - `tasks_md_sync_enabled` (bool, default true)
   - `tasks_md_sync_interval_minutes` (int 1–60, default 5)
   - `daily_cost_cap_usd` (decimal, default 5.00)

2. Dashboard widgets (Brain tab or Synthesis tab):
   - "Pending Synthesis: X" badge (Chats with `status='pending_synthesis'`)
   - "Review Queue: X" badge (entities with `status='pending_review'`)
   - "Last run: X minutes ago" (most recent `synthesis_audit.created_at`)
   - "Today's cost: $X.XX / $Y.YY" cap
   - Alert if backlog > 20 items (warning style)
   - Alert if daily cost cap > 80% (warning style)

3. Worker respects `daily_cost_cap_usd`:
   - At start of batch, sum `synthesis_audit` `run_duration_ms` × provider rate (or LLM token usage) for today
   - If projected batch cost would exceed remaining cap, skip batch and log warning
   - Cap stored in settings; editable

4. All settings persisted in `brain_state` table or `rel_entities` with type=Note domain=settings.

---

## Tasks

### S2-06-T1: Define settings schema & defaults

**File:** `src/lib/settingsSchema.js` (NEW)

```javascript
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
  deduplication_window_days: { min: 1, max: 365, type: 'int' },
  daily_cost_cap_usd: { min: 0, max: 1000, type: 'decimal' }
};
```

**Storage:** Use `rel_entities` with `type='Note'`, `domain='settings'`, `metadata->>'$.user_id'` as key. Or dedicated `brain_settings` table if exists. Check existing pattern: `brain_state` key-value store.

**Query API:**
```javascript
export async function getSettings(userId) {
  const [rows] = await db.execute(`
    SELECT metadata FROM rel_entities
    WHERE type='Note' AND domain='settings' AND metadata->>'$.user_id' = ?
    LIMIT 1
  `, [userId]);
  return rows[0] ? { ...DEFAULT_SETTINGS, ...rows[0].metadata } : DEFAULT_SETTINGS;
}

export async function updateSetting(userId, key, value) {
  // Upsert
  await db.execute(`
    INSERT INTO rel_entities (uri, name, type, domain, status, metadata)
    VALUES (?, 'Settings', 'Note', 'settings', 'active', ?)
    ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)
  `, [`settings:${userId}`, JSON.stringify({ ...current, [key]: value })]);
}
```

---

### S2-06-T2: Add Settings UI

**File:** Existing settings location (likely `src/components/SettingsModal.jsx` or `src/components/panels/SettingsTab.jsx`)

Add "Smart Dump" section with form fields:

```jsx
<Section title="Smart Dump Synthesis">
  <Toggle
    label="Auto-run synthesis worker"
    checked={settings.synthesis_auto_run}
    onChange={e => updateSetting('synthesis_auto_run', e.target.checked)}
    help="When enabled, worker runs automatically every N minutes"
  />
  <NumberInput
    label="Batch size"
    value={settings.synthesis_batch_size}
    min={1} max={50}
    onChange={v => updateSetting('synthesis_batch_size', v)}
  />
  <NumberInput
    label="Run interval (minutes)"
    value={settings.synthesis_interval_minutes}
    min={1} max={1440}
    onChange={v => updateSetting('synthesis_interval_minutes', v)}
  />
  <NumberInput
    label="Daily cost cap (USD)"
    value={settings.daily_cost_cap_usd}
    min={0} step={0.01}
    onChange={v => updateSetting('daily_cost_cap_usd', v)}
  />
</Section>

<Section title="Auto-Approval Thresholds">
  <Slider
    label="Tasks"
    value={settings.auto_approve_threshold_task}
    min={0.5} max={1.0} step={0.01}
    onChange={v => updateSetting('auto_approve_threshold_task', v)}
  />
  <Slider
    label="Notes"
    value={settings.auto_approve_threshold_note}
    ...
  />
  <Slider
    label="Decisions"
    value={settings.auto_approve_threshold_decision}
    ...
  />
</Section>

<Section title="Deduplication">
  <NumberInput
    label="Deduplication window (days)"
    value={settings.deduplication_window_days}
    min={1} max={365}
    onChange={v => updateSetting('deduplication_window_days', v)}
  />
</Section>

<Section title="TASKS.md Sync">
  <Toggle
    label="Enable TASKS.md sync"
    checked={settings.tasks_md_sync_enabled}
    onChange={v => updateSetting('tasks_md_sync_enabled', v)}
  />
  <NumberInput
    label="Sync interval (minutes)"
    value={settings.tasks_md_sync_interval_minutes}
    min={1} max={60}
    disabled={!settings.tasks_md_sync_enabled}
    onChange={v => updateSetting('tasks_md_sync_interval_minutes', v)}
  />
</Section>
```

**Validation:** On save, validate against `SETTINGS_SCHEMA` and show errors inline.

---

### S2-06-T3: Dashboard widgets — Synthesis status

**File:** `src/components/dashboard/SynthesisStatusWidget.jsx` (NEW or extend existing Dashboard widget set)

**Location:** Brain tab dashboard (top cards), OR SynthesisInboxTab header.

**Widget content:**
```jsx
<div className="status-widget">
  <div className="metric">
    <label>Pending Synthesis</label>
    <value>{pendingSynthesisCount}</value>
  </div>
  <div className="metric">
    <label>Review Queue</label>
    <value>{pendingReviewCount}</value>
  </div>
  <div className="metric">
    <label>Last run</label>
    <value>{lastRunAgo}</value>
  </div>
  <div className="metric">
    <label>Today's cost</label>
    <value className={costNearCap ? 'warning' : ''}>
      ${todayCost.toFixed(2)} / ${settings.daily_cost_cap_usd.toFixed(2)}
    </value>
  </div>
</div>
```

**Alerts:**
- If `pendingReviewCount > 20` → show warning banner "⚠️ Review queue has {count} items awaiting attention"
- If `todayCost / daily_cost_cap_usd > 0.8` → show warning banner "💰 Daily cost cap 80% reached ($X / $Y)"

**Data fetching:** Use existing `useCache()` or dedicated endpoint `/api/data?resource=synthesis-status` returning:
```json
{
  "pending_synthesis": 5,
  "pending_review": 12,
  "last_run_ago_minutes": 3,
  "today_cost_usd": 0.45,
  "daily_cap_usd": 5.00
}
```

Backend: single SQL query aggregating counts from `rel_entities`, `synthesis_audit`.

---

### S2-06-T4: Enforce daily cost cap in worker

**File:** `src/synthesisWorker.js` (UPDATE runSynthesisWorker)

At start of batch:
```javascript
const settings = await getSettings(userId);
const todayCost = await getTodayCost(); // SELECT COALESCE(SUM(estimated_cost_usd), 0) FROM synthesis_audit WHERE DATE(created_at)=CURDATE()
const remaining = settings.daily_cost_cap_usd - todayCost;

if (remaining <= 0) {
  console.warn(`[Synthesis] Daily cost cap reached ($${settings.daily_cost_cap_usd}). Skipping batch.`);
  return { skipped: batchSize, reason: 'cost_cap_reached' };
}

// Estimate cost: $0.002 per chunk (hardcoded for now; Phase 7 adds real token counting)
const estimatedChunks = rows.reduce((sum, row) => Math.ceil(row.l0_raw.length / 2000), 0);
const estimatedCost = estimatedChunks * 0.002;

if (estimatedCost > remaining) {
  console.warn(`[Synthesis] Batch cost $${estimatedCost} exceeds remaining $${remaining}. Skipping batch.`);
  return { skipped: batchSize, reason: 'cost_cap_exceeded' };
}
```

**Field:** Add `estimated_cost_usd` to `synthesis_audit` (insert now populate with actual = `estimatedCost` for now; real token cost coming in Phase 7).

---

### S2-06-T5: Settings persistence layer

**File:** `src/utils/settingsStore.js` (NEW) or extend existing state

```javascript
export const settingsStore = {
  async get(userId) {
    const key = `settings:${userId}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const settings = await getSettings(userId);
    cache.set(key, settings);
    return settings;
  },

  async set(userId, updates) {
    const current = await this.get(userId);
    const merged = { ...current, ...updates };
    // validate against SETTINGS_SCHEMA
    await updateSetting(userId, merged);
    cache.set(key, merged);
    // Emit event for live UI refresh
    window.dispatchEvent(new CustomEvent('settings-updated', { detail: merged }));
  }
};
```

**Hook:** `useSettings()` component hook subscribes to `'settings-updated'` events; auto-refreshes context.

---

### S2-06-T6: Monitor auto-approve thresholds effect

**Integration:** Worker already reads thresholds from settings (S2-01-T3 uses constant `AUTO_APPROVE_THRESHOLDS`). Change to dynamic:
```javascript
const settings = await getSettings(chat.user_id);
const threshold = settings[`auto_approve_threshold_${baseType.toLowerCase()}`] || 0.8;
const autoApprove = confidence >= threshold;
```

**Backwards-compatible:** When settings not yet migrated, fall back to defaults.

---

### S2-06-T7: Cost tracking accuracy (basic)

**Current:** Cost per chunk = $0.002 flat rate (estimate from spec).

**Implementation:** In `runSynthesisWorker`, after determining `chunks` count, calculate `estimatedChunks * 0.002`; store in `synthesis_audit.estimated_cost_usd`.

**Refinement in Phase 7:** Replace with real token counts from LLM provider.

---

### S2-06-T8: Dashboard widget — alert styling

**File:** `src/components/dashboard/SynthesisStatusWidget.jsx` (UPDATE)

Add warning banners:
```jsx
{costNearCap && (
  <div className="alert alert-warning">
    💰 Daily cost cap {Math.round(todayCost/settings.daily_cost_cap_usd*100)}% reached
  </div>
)}
{backlogHigh && (
  <div className="alert alert-warning">
    ⚠️ Review queue has {pendingReviewCount} items pending attention
  </div>
)}
```

Style: yellow background, icon, dismissable.

---

## Acceptance Criteria

| Criterion | Test |
|-----------|------|
| Settings page loads | Navigate to Settings → "Smart Dump" section visible; all fields with defaults |
| Setting persists | Change `synthesis_batch_size` → Save → reload page → value retained |
| Thresholds affect worker | Set `auto_approve_threshold_task=0.95` → capture task with 0.92 confidence → goes to `pending_review` (not auto-approved) |
| Dashboard widget shows counts | Pending = 3, Review = 7 → widget displays correctly |
| Cost cap enforced | Set cap $0.10, run batch estimated $0.20 → batch skipped, warning toast |
| Cost alert shown | Spend $4.00 of $5.00 → yellow warning banner |
| Backlog alert shown | 25 items pending → warning banner |
| Build passes | `npm run build` ✓ |
| Lint passes | `npm run lint` ✓ |

---

## Files to Create

- `src/lib/settingsSchema.js`
- `src/utils/settingsStore.js`
- `src/components/dashboard/SynthesisStatusWidget.jsx`
- (if needed) `src/components/SettingsSmartDumpSection.jsx`

---

## Files to Modify

- `src/synthesisWorker.js` — use settings thresholds + cost cap check
- `src/components/panels/BrainTabsPanel.jsx` or wherever Dashboard widgets are rendered — add SynthesisStatusWidget
- Existing Settings component — add Smart Dump section with form
- `api/data.js` (or new endpoint `/api/settings` GET/POST for authenticated user)

---

## Dependencies

- **Requires:** S2-00 (schema), S2-01 (worker), S2-02 (UI)
- **Blocked by:** none (can be done in parallel with S2-03–05)

---

## Testing Strategy

**Unit:**
- `getSettings()` / `updateSetting()` — CRUD to `rel_entities`
- Settings validation — out-of-range values rejected
- `DEFAULT_SETTINGS` — all keys present

**Integration:**
1. Change `auto_approve_threshold_task` to 0.95 → capture → preview shows task confidence 0.92 → approve → goes to `pending_review` (not auto-approved)
2. Set `daily_cost_cap_usd=0.05` → run batch of 10 chunks (est $0.20) → batch skipped; toast warning
3. Create 25 pending review entities → widget shows backlog warning

**Manual:**
- Check Dashboard widget updates in real-time (use polling or cache invalidation)
- Change settings on two screens → both see updated values within 5s (broadcast channel or SSE not needed; just next fetch)

---

## Notes

- Settings storage: Use `rel_entities` with `type='Note'`, `domain='settings'`, `metadata` JSON blob. Key on `metadata.user_id`. This reuses existing entity infrastructure.
- Batch cost estimate: $0.002/chunk is placeholder. In Phase 7 we'll replace with `llm.usage.prompt_tokens * rate`.
- Background worker auto-run (if `synthesis_auto_run=true`) uses `tasksMdSync` interval approach: `setInterval` at `synthesis_interval_minutes`; runs `runSynthesisWorker()` for all `pending_synthesis` Chats. Toggle off → clear interval.
- Widget refresh: Use same 10s interval as other dashboard metrics.
- Alert thresholds: backlog > 20 hardcoded for now; cost > 80% hardcoded. Could be settings in S3.

---

_Last updated: 2026-04-26_
