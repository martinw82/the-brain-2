# T1-02: Task Scheduler (Due Dates)

**Goal:** Add due date support to Task entities with scheduling metadata

**Current State:**

- Tasks have no due date field
- No scheduling UI
- metadata JSON column exists but not used for scheduling

**What needs to happen:**

## Step 1: Add due_date to metadata schema

In REL Task entities, use metadata JSON:

```json
{
  "due_date": "2026-04-25",
  "reminder_days": 1,
  "priority": "high"
}
```

## Step 2: Add due date UI

In task creation/editing:

- Date picker for due_date
- Reminder toggle (reminder_days)
- Priority dropdown (low/medium/high/p0)

## Step 3: Query by due date

Add to `/api/data?resource=rel`:

- Filter: `due_before=2026-04-30`
- Sort: `due_date asc`

## Files to modify:

- `api/_lib/handlers/entities.js` — add due_date to Task insert
- `src/hooks/useTaskOps.js` — date picker in UI
- `src/components/panels/BrainTabsPanel.jsx` — schedule view

## Success Criteria:

- [ ] Tasks can have due_date in metadata
- [ ] Query returns overdue/upcoming tasks
- [ ] UI shows tasks sorted by due date

---

**Verification:** Create task with due date, query by date, verify returns.
