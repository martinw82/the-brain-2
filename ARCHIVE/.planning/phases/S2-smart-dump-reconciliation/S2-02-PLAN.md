# S2-02-PLAN.md — SmartDumpPanel UI

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 2/8  
**Type:** feature  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 2–3 days  
**Priority:** P0

---

## Objective

Build the SmartDumpPanel UI component — a 3-tab container (Capture, Queued, Review) that exposes the full smart dump intake pipeline: raw content capture with project selection, preview of extracted entities before creation, background processing queue, and human-in-the-loop review with confidence breakdown, project assignment, and bulk actions.

---

## Success Criteria

1. **Capture Tab:**
   - Monospace textarea with line numbers and char counter (max 50000)
   - Project dropdown (required; "No Project — Orphan Pool" is valid)
   - Source selector (manual / chat / email / meeting notes)
   - Tags input (tokenized, existing tags + new)
   - "Preview" button → calls `smartDump.preview()`; shows estimated chunks, cost, time, entity count, contradictions
   - "Capture" button → POST `brain-capture`; creates Chat entity with `status=pending_synthesis`

2. **Queued Tab:**
   - Auto-refreshing list (poll every 10s) of all user's `pending_synthesis` Chats
   - Each card: first 200 chars of `l0_raw`, source badge, chunk count, project tag
   - "Dismiss" (delete Chat + cascade derived)
   - "Process Now" (trigger `smartDump.runSynthesis(uri)` immediately)

3. **Review Tab:**
   - Filter bar: type (Task/Note/Goal/Metric/All), project (multi-select), confidence range slider, date range, search
   - Sort selector: confidence ↓, date ↓, type ↑
   - Bulk action bar (sticky bottom): Approve Selected, Dismiss Selected, Assign Project
   - Entity cards: Type icon + ConfidenceBadge (color-coded 0–1) + ContradictionBadge + NoProjectBadge; inline editable title; expandable description; "Origin" link (source file + line range); ConfidenceBreakdown on hover; ProjectAssigner; Action buttons [Approve] [Edit] [Dismiss] [Resolve Contradictions]
   - Editable fields: title inline, description textarea, tags tokenized, priority dropdown, project dropdown
   - Save → `smartDump.approveEntity(uri, edits)`
   - Dismiss → `smartDump.dismissEntity(uri)`

4. **Global views:**
   - Hub Editor → Dump tab: SmartDumpPanel with `initialProjectUri` pre-set, read-only project field, Review tab defaults to project-filtered
   - Brain → Work tab → SynthesisInboxTab: SmartDumpPanel global view; shows ALL pending across projects; project column in filters; badge count in nav

---

## Tasks

### S2-02-T1: Create SmartDumpPanel container with 3 tabs

**File:** `src/components/SmartDumpPanel.jsx` (NEW)

```jsx
export default function SmartDumpPanel({
  initialProjectUri,  // optional — pre-select project (Hub view)
  isHubView = false,
  isGlobalView = false,
  defaultTab = 'capture'
}) {
  const [activeTab, setActiveTab] = useState(defaultTab);

  return (
    <div className="smart-dump-panel">
      <TabBar active={activeTab} onChange={setActiveTab}>
        <Tab id="capture">Capture</Tab>
        <Tab id="queued">Queued <Badge count={pendingCount} /></Tab>
        <Tab id="review">Review <Badge count={reviewCount} /></Tab>
      </TabBar>

      {activeTab === 'capture' && <CaptureTab initialProjectUri={initialProjectUri} />}
      {activeTab === 'queued' && <QueuedTab />}
      {activeTab === 'review' && <ReviewTab isGlobal={isGlobalView} initialProject={initialProjectUri} />}
    </div>
  );
}
```

**State management:**
- `pendingCount` = GET `/api/data?resource=rel&status=pending_synthesis&type=Chat` (count only)
- `reviewCount` = GET `/api/data?resource=rel-review-queue&status=pending_review` (count only)
- Poll every 10s while tab active (use `useInterval`)

---

### S2-02-T2: Build CaptureTab component

**File:** `src/components/SmartDumpPanel/CaptureTab.jsx` (NEW)

**UI:**
```jsx
<div className="capture-tab">
  <label>Project (required)</label>
  <ProjectDropdown includeOrphan={true} value={projectUri} onChange={setProjectUri} />

  <label>Source</label>
  <SourceSelector value={source} onChange={setSource} options={['manual','chat','email','meeting']} />

  <label>Tags</label>
  <TagInput value={tags} onChange={setTags} />

  <label>Raw Content</label>
  <TextArea
    value={content}
    onChange={setContent}
    lineNumbers={true}
    maxLength={50000}
    placeholder="Paste chat log, email, meeting notes..."
  />
  <CharCount current={content.length} max={50000} />

  <button onClick={handlePreview} disabled={!content}>
    Preview Extraction
  </button>
  <button onClick={handleCapture} disabled={!content}>
    Capture
  </button>
</div>
```

**Logic:**
- `handlePreview()` → `smartDump.preview({ content, project_uri: projectUri })` → shows modal with:
  - Estimated chunks (ceil(len/2000))
  - Estimated cost ($0.002 × chunks)
  - Estimated time (2s × chunks)
  - Entity count preview (no actual extraction — backend estimates via lightweight model)
  - "Continue" → proceeds to capture
- `handleCapture()` → `smartDump.capture({ content, tags, project_uri: projectUri, source })`
  - On success: clear textarea, toast "Captured — processing in background", switch to Queued tab
  - On error: show error toast

---

### S2-02-T3: Build QueuedTab component

**File:** `src/components/SmartDumpPanel/QueuedTab.jsx` (NEW)

**Fetch:** `smartDump.getPending()` → array of Chat entities with `uri, name, l0_raw, status_detail, created_at, metadata`.

**Render:**
```jsx
{chats.map(chat => (
  <PendingChatCard key={chat.uri} chat={chat} onDismiss={dismiss} onProcessNow={processNow} />
))}
```

**PendingChatCard:**
- Preview: `l0_raw.substring(0,200)}...`
- Meta: `source: chat.metadata.source`, `chunks: chat.metadata.chunk_count || '?'`, `project: projectName`
- Dismiss button: DELETE `/api/data?resource=rel&uri=...` (cascade)
- Process Now: GET `/api/data?resource=synthesis&run=true&uri=${chat.uri}` → toast "Processing started"

**Polling:** `useInterval` every 10s refetches `getPending()` while tab active.

---

### S2-02-T4: Build ReviewTab with filter/sort/bulk

**File:** `src/components/SmartDumpPanel/ReviewTab.jsx` (NEW)

**State:**
```javascript
const [entities, setEntities] = useState([]);
const [filters, setFilters] = useState({
  type: 'all',  // 'Task','Note','Goal','Metric','all'
  project_uris: [],
  confidence_min: 0,
  confidence_max: 1,
  date_from: null,
  date_to: null,
  search: ''
});
const [sortBy, setSortBy] = useState('confidence_desc');
const [selected, setSelected] = useState(new Set());  // URIs
```

**Fetch:** `smartDump.getReviewQueue(filters)` → list of `rel_entities` with `status='pending_review'` and `status_detail='llm_extracted'` (or `'low_confidence'`, `'contradiction_flagged'`).

**FilterBar:**
- Type dropdown
- Project multi-select (async fetch from `rel_entities` type=Note domain=project)
- Confidence range slider (dual handle, 0–100 → 0.00–1.00)
- Date range pickers
- Search text (title + content)

**SortSelector:** Options:
- Confidence ↓ (`confidence DESC`)
- Confidence ↑ (`confidence ASC`)
- Date ↓ (`created_at DESC`)
- Date ↑ (`created_at ASC`)
- Type ↑ (`type ASC`)

**List:** `EntityApprovalCard` per entity.

**BulkActionBar** (show only if `selected.size > 0`):
- Sticky bottom bar, shows count: "3 selected"
- Buttons: [Approve Selected] [Dismiss Selected] [Assign Project → dropdown]
- Click → batch POST to `/api/data?resource=rel-approve` (action=approve/dismiss) + project assignment

---

### S2-02-T5: Build EntityApprovalCard

**File:** `src/components/SmartDumpPanel/EntityApprovalCard.jsx` (NEW)

**Header:**
```jsx
<div className="card-header">
  <TypeIcon type={entity.type} />
  <ConfidenceBadge value={entity.confidence} />  {/* color: ≥0.9 green, 0.7–0.89 yellow, <0.7 red */}
  {hasContradiction(entity) && <ContradictionBadge count={count} />}
  {!hasProject(entity) && <NoProjectBadge />}
</div>
```

**Body:**
- Title: `<EditableText value={entity.name} onSave={v => updateField('name', v)} />` (inline, double-click or edit button)
- Description: `<EditableTextarea value={entity.l2_insight} onSave={v => updateField('l2_insight', v)} />` (expandable)
- Origin: `metadata.source_file` + line range `metadata.line_start–line_end` → link to file in Hub (if file exists)
- ConfidenceBreakdown: hover tooltip showing `entity.metadata.confidence_factors` (clear_wording, explicit_type, context_richness, actionable_clarity) as sliders or numeric badges
- ProjectAssigner: dropdown of projects + "No Project". Change → POST `smartDump.approveEntity(uri, { project_uri: newUri })` (deferred until approve)
- Tags: `<TagInput value={entity.metadata.tags || []} onChange={tags => updateMetadata('tags', tags)} />`

**ActionBar:**
- [Approve] → `smartDump.approveEntity(uri, edits)`; on success: toast "Approved", remove from list
- [Edit] → expands full editor modal (all fields)
- [Dismiss] → confirm → `smartDump.dismissEntity(uri)`; remove from list
- [Resolve] → if contradiction flagged, opens `ContradictionResolutionModal` (see S2-03)

---

### S2-02-T6: Implement preview endpoint (backend)

**File:** `api/_lib/handlers/entities.js` or `api/data.js`

Add handler for `resource=smart-dump-preview` POST.

**Request:**
```json
{ "content": string, "project_uri": string|null, "options": { "include_contradictions": bool, "include_duplicates": bool, "confidence_threshold": 0.5 } }
```

**Response:**
```json
{
  "entities": [ /* estimated extraction count per type */ { "type": "Task", "count": 3 }, { "type": "Note", "count": 5 } ],
  "contradictions": "likely" | "unlikely",  // heuristic based on negation keyword count
  "duplicate_warnings": [ /* similar existing entity titles */ ],
  "estimated_chunks": 5,
  "estimated_cost": 0.10,
  "estimated_time_seconds": 12
}
```

**Implementation:** Heuristic only (no LLM call): count newlines → estimate chunks; scan for action verbs → estimate Task count; check for "but"/"however" → contradiction likely; quick title search → duplicates.

**Frontend:** `smartDump.preview()` in `src/api.js` calls this endpoint.

---

### S2-02-T7: Integrate into Hub Editor

**File:** `src/components/panels/BrainTabsPanel.jsx` (case 'dump')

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

Behavior:
- Capture tab: project pre-selected + read-only (passed via prop)
- Queued tab: shows only Chats with matching `project_uri`
- Review tab: defaults to filtering by that project; toggle "Show all projects" visible

**Badge:** Add count of `pending_review` items for this project to the Dump tab label:
```
[Dump <Badge count={reviewCount} />]
```

---

### S2-02-T8: Integrate into Synthesis Inbox Tab (global)

**File:** `src/components/panels/SynthesisInboxTab.jsx` (NEW or extend existing)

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

**Wire into BrainTabsPanel:**
```jsx
case 'work':
  // ... existing tabs
  case 'synthesis':
    return <SynthesisInboxTab />;
```

**Badge in main nav:** Add to Work tab label:
```
[Work <Badge count={globalPendingReview} />]
```
Where `globalPendingReview` = count of ALL `pending_review` entities across projects (fetched in BrainTabsPanel `useEffect`).

---

## Acceptance Criteria

| Criterion | Test |
|-----------|------|
| Capture tab UI renders | Open Hub → Dump tab; see textarea, project dropdown, buttons |
| Preview returns estimate | Click Preview → modal shows chunks/cost/time |
| Capture creates Chat | POST 200; Chat appears in Queued tab within 2s |
| Queued tab polls | Approve Chat in another window → disappears within 10s |
| Process Now runs worker | Click → spinner → success toast; entity appears in Review tab |
| Review tab filters work | Filter by project → list updates; by confidence → correct range |
| Bulk actions work | Select 3 → Approve → all 3 removed, tasks appear in TASKS.md |
| EntityApprovalCard editable | Edit title → Save → change persists in DB |
| Confidence factors visible | Hover confidence badge → tooltip with 4 factor sliders |
| Duplicate warning preview | Capture duplicate content → preview shows "similar entity exists" warning |
| Contradiction badge shown | If `entity_contradictions` exists for entity → red badge with count |
| Hub view pre-selects project | Hub → Dump tab → project dropdown locked to current hub |
| Hub Review tab defaults to project | Filter shows only this project's entities; toggle to show all |
| Global Synthesis tab available | Brain → Work → Synthesis tab exists; shows all projects' pending |
| Build passes | `npm run build` ✓ |
| Lint passes | `npm run lint` ✓ |

---

## Files to Create

- `src/components/SmartDumpPanel.jsx`
- `src/components/SmartDumpPanel/CaptureTab.jsx`
- `src/components/SmartDumpPanel/QueuedTab.jsx`
- `src/components/SmartDumpPanel/ReviewTab.jsx`
- `src/components/SmartDumpPanel/EntityApprovalCard.jsx`
- `src/components/SmartDumpPanel/PendingChatCard.jsx`
- `src/components/panels/SynthesisInboxTab.jsx`
- `prompts/synthesis_v4.md` (already in T1; verify exists)

---

## Files to Modify

- `src/api.js` (verify `smartDump` API complete from S2-00-T5)
- `src/components/panels/BrainTabsPanel.jsx` — add `case 'dump'` and `case 'synthesis'`
- `src/TheBrain.jsx` — ensure `updateReviewCount` wired to new badge (or use existing context)

---

## Dependencies

- **Requires:** S2-00 (schema, endpoints, API wrapper)
- **Blocks:** S2-03 (deduplication UI integration), S2-05 (Hub integration finalization)

---

## Testing Strategy

**Unit:** None (component-level)

**Integration:**
- Cypress: capture → preview → confirm → queued → process now → review → approve → task in TASKS.md
- Hub: open project → Dump tab → project locked → capture → review filtered to project
- Global: Work → Synthesis → shows all projects

**Manual:**
- Large dump (10000 chars) → preview cost accurate
- No-project dump → orphan badge, general domain
- Duplicate capture → duplicate warning in preview
- Contradiction injection (via test endpoint) → contradiction badge

---

## Notes

- Use existing UI libraries: `S.btn()`, `S.card()`, `S.input()` from `src/styles.js`
- Polling interval 10s; cancel on unmount
- Badge counts: show 0 only if >0 (UX convention)
- ProjectDropdown component exists; reuse from `AreaGoalPicker` or similar
- TagInput exists as `QuickTagRow`; reuse for entity-level tag editing
- "Process Now" button shows spinner while worker runs (poll synthesis-status endpoint)
- Review tab should show "No items" empty state with "Sync Now" CTA if queue stale

---

_Last updated: 2026-04-26_
