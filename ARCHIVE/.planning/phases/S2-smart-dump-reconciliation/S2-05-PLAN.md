# S2-05-PLAN.md — Hub & Global Integration

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 5/8  
**Type:** integration  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 1 day  
**Priority:** P1

---

## Objective

Wire SmartDumpPanel into the Hub Editor (per-project Dump tab) and the Brain Work tab (global Synthesis Inbox). Add badge counts to navigation labels, ensure correct filtering by project, and validate end-to-end workflow from capture → review → approval → task creation → TASKS.md sync.

---

## Success Criteria

1. **Hub Integration:**
   - Hub Editor shows new "Dump" tab alongside Files, Staging, Ideas, Review
   - Dump tab renders `<SmartDumpPanel initialProjectUri={brainUri} isHubView={true} defaultTab="capture" />`
   - Project field in Capture tab is pre-selected, read-only
   - Queued tab shows only Chats with matching `project_uri`
   - Review tab defaults to filtering by this project; toggle "Show all" clears project filter
   - Dump tab badge shows count of `pending_review` entities for this project

2. **Global Synthesis Inbox:**
   - Brain → Work tab gains "Synthesis" inner tab
   - Renders `<SmartDumpPanel isGlobalView={true} defaultTab="review" />`
   - Shows ALL `pending_review` entities across all projects
   - Project column visible in filter pane; default "All projects"
   - Work tab badge shows total count of ALL pending review items

3. **Workflows:**
   - Capture in Hub → Chat created with `metadata.project_uri` set → appears in Queued → Process Now → Review tab (pre-filtered) → Approve Task → appears in project's TASKS.md within 2s
   - Capture in global Synthesis → no project (orphan pool) → Review shows "No Project" badge → user assigns project during approval → Task created in selected project → TASKS.md updates
   - Bulk approve from global → tasks routed to correct projects

4. **Navigation counts:**
   - `BrainTabsPanel` context `updateReviewCount` called when items enter/leave `pending_review` state
   - Badges show 0 only if count > 0 (UX: show nothing for zero)

---

## Tasks

### S2-05-T1: Add Dump tab to Hub Editor

**File:** `src/components/panels/BrainTabsPanel.jsx` (UPDATE `case 'hub'`)

Inside Hub view (already has case for files, staging, ideas, review), add:
```jsx
case 'dump':
  return (
    <SmartDumpPanel
      initialProjectUri={`brain://project/${hubId}`}
      isHubView={true}
      defaultTab="capture"
    />
  );
```

**Tab label:** `Dump {pendingCount ? <Badge count={pendingCount} /> : null}`

Fetch `pendingCount` = count of `pending_review` entities where `metadata->>'$.project_uri' = ?` (per-project). Use existing `useTaskOps` or new `useSmartDumpStats` hook.

---

### S2-05-T2: Ensure CaptureTab respects pre-selected project

**File:** `src/components/SmartDumpPanel/CaptureTab.jsx` (UPDATE)

Prop `initialProjectUri` → state `projectUri` initialized to that value.

If `isHubView` (or `initialProjectUri` present):
- `<ProjectDropdown disabled={true} />` (read-only)
- Hide "No Project" option (since per-project capture requires project context) — or allow? Spec says Project dropdown *required* but "No Project" is valid option globally. In Hub view, default to locked project URI; if user really wants orphan, they must use global Synthesis tab. So: Hub → project locked, no "No Project".

---

### S2-05-T3: QueuedTab filtering by project

**File:** `src/components/SmartDumpPanel/QueuedTab.jsx` (UPDATE)

Existing `smartDump.getPending()` returns all user's pending Chats. Add optional filter:
- If `initialProjectUri` prop provided → filter client-side by `chat.metadata.project_uri === initialProjectUri`
- Or add backend filter: `GET /api/data?resource=rel&status=pending_synthesis&type=Chat&project_uri=...`

Implementation: in `useEffect` fetch, pass `projectUri` prop to fetcher.

---

### S2-05-T4: ReviewTab default project filter (Hub view)

**File:** `src/components/SmartDumpPanel/ReviewTab.jsx` (UPDATE)

Prop: `initialProject` (URI or null).

On mount:
- If `initialProject` provided, set `filters.project_uris = [initialProject]`
- Show toggle "Show all projects" above filter bar; when ON, clears `project_uris` filter

**UX:** Locked project label with [×] clear button unless `isGlobalView`.

---

### S2-05-T5: Add global Synthesis tab to Work tab

**File:** `src/components/panels/BrainTabsPanel.jsx` (UPDATE `case 'work'`)

```
case 'synthesis':
  return <SynthesisInboxTab />;
```

Add tab label before or after existing Work tabs (Staging, Ideas, Review depending on design order):
```
[Work
  Staging
  Ideas
  Review
  Synthesis <Badge count={globalPendingReviewCount} />
]
```

**Badge count:** Fetch count of ALL entities with `status='pending_review'` (any type) across all projects. Place in `BrainTabsPanel` or parent Brain state. Hook: `useEffect` counts `rel_entities` WHERE `status='pending_review'`; update `synthesisInboxCount` in context.

---

### S2-05-T6: Create SynthesisInboxTab component

**File:** `src/components/panels/SynthesisInboxTab.jsx` (NEW)

```jsx
export default function SynthesisInboxTab() {
  return (
    <SmartDumpPanel
      isGlobalView={true}
      defaultTab="review"
    />
  );
}
```

No additional logic needed — `SmartDumpPanel` handles global fetching when `isGlobalView` and no `initialProjectUri`.

---

### S2-05-T7: Verify end-to-end Hub flow

**Manual QA checklist in Hub:**
1. Open Hub → Editor tab → switch to "Dump"
2. Project pre-selected (read-only)
3. Paste large chat log (>5000 chars) → Preview → estimates chunks
4. Capture → Chat created; redirect to Queued; item appears
5. Wait ~10s for worker auto-run (or click "Process Now")
6. Switch to Review tab → entity appears under "Pending Review"
7. Approve → Task created in backend → check project's TASKS.md file (via file tree or Hub → Files) shows task in Pending section within 2s
8. Task also appears in Brain → Tasks tab (since unified)

**Edge case:**
- Capture in global Synthesis (no project) → item appears in global Review → Approve → project assignment dropdown visible → select project → task appears in that project's TASKS.md

---

### S2-05-T8: Badge count refresh strategy

**Problem:** Badges on tabs need to stay up-to-date as synthesis worker runs.

**Solution:** 
- `BrainTabsPanel` already has periodic refresh (every 10–30s). Ensure it queries `rel_entities` counts for `pending_review` (global and per-project).
- When `SmartDumpPanel` mounts, it also polls for counts; propagate up via context `updateReviewCount(projectId, count)`.
- Use existing `useCache()` hook to auto-refresh on `rel_entities` mutations (after approve/dismiss).

---

## Acceptance Criteria

| Criterion | Test |
|-----------|------|
| Dump tab in Hub | Hub → Editor → Dump tab visible; CaptureTab renders |
| Project locked in Hub Dump | Project dropdown disabled; value set to current hub project |
| Queued tab filters to Hub project | Capture in Hub → Queued shows only that project's Chats (if multiple projects' Chats exist, only matching shown) |
| Review tab defaults to Hub project | Open Review → filter shows project pre-selected |
| "Show all" toggle works | Toggle ON → filter cleared; shows all projects |
| Synthesis tab in Work | Work tab → Synthesis inner tab visible; badge count non-zero if pending exists |
| Global view shows all | Items from multiple projects appear in same list; project column visible |
| Badge count accurate | Count matches DB query `SELECT COUNT(*) FROM rel_entities WHERE status='pending_review'` |
| Approve in Hub → TASKS.md updates | Approve Task in Hub Review → TASKS.md in that project's file tree shows task in Pending within 2s |
| Approve in global → routing works | Approve no-project entity, assign project → task appears in assigned project's TASKS.md |
| Build passes | `npm run build` ✓ |
| Lint passes | `npm run lint` ✓ |

---

## Files to Create

- `src/components/panels/SynthesisInboxTab.jsx`

---

## Files to Modify

- `src/components/panels/BrainTabsPanel.jsx` — add `case 'dump'` (Hub) and `case 'synthesis'` (Work) with proper badges
- `src/components/SmartDumpPanel/CaptureTab.jsx` — support locked project
- `src/components/SmartDumpPanel/QueuedTab.jsx` — filter by `initialProjectUri`
- `src/components/SmartDumpPanel/ReviewTab.jsx` — default project filter + "Show all" toggle
- `src/TheBrain.jsx` or context — ensure counts propagate to tab badges (likely already via `useTaskOps`)

---

## Dependencies

- **Requires:** S2-00 (endpoints), S2-01 (worker), S2-02 (SmartDumpPanel)
- **Blocked by:** S2-04 (TASKS.md sync — needed to verify task appears in file)

---

## Testing Strategy

**Integration (Cypress):**
1. `cy.visit('/hub/123')` → click Dump tab → verify project locked
2. Paste dump → Capture → Queued → Process Now → Review → Approve → assert task in `TASKS.md` via files API
3. Global: `cy.visit('/work')` → click Synthesis → verify list includes project items + orphans
4. Badge count: capture new item → badge increments within 2s

**Manual:**
- Hub project A: capture → only A's Chats in Queued
- Hub project B: capture → only B's Chats in Queued
- Global Synthesis: both A and B appear
- Approve in Hub → task goes to A's TASKS.md
- Approve in Global (orphan, assign to B) → task goes to B's TASKS.md

---

## Notes

- `initialProjectUri` format: `brain://project/<uuid>` — pass directly; `SmartDumpPanel` uses for metadata and filter
- Per-project `pending_review` count query:
  ```sql
  SELECT COUNT(*) FROM rel_entities
  WHERE status='pending_review'
    AND metadata->>'$.project_uri' = ?
  ```
- Global count: omit `project_uri` filter
- Consider caching counts in React context (`BrainContext`) to avoid repeated DB hits per tab switch
- If `SmartDumpPanel` polls every 10s for its own data, badge counts can be updated through the same interval (lift state up to `BrainTabsPanel`)

---

_Last updated: 2026-04-26_
