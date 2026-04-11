# Phase 9 Test Guide - How to Test REL Features

**IMPORTANT: Most tests in v1.0-test-checklist.md are API tests, NOT UI tests.**

You won't see "new UI elements" because these features are **backend API endpoints** that you test via HTTP requests, not through the visual interface.

---

## Why You Can't See New UI Elements

The Phase 9 features are **backend services**, not visual components:

| Feature             | Where to Test                                         |
| ------------------- | ----------------------------------------------------- |
| Fast Capture API    | HTTP endpoint (`POST /api/data?resource=rel`)         |
| Smart Dump          | HTTP endpoint (`POST /api/data?resource=smart-dump`)  |
| Synthesis Worker    | HTTP endpoint (`GET /api/data?resource=synthesis`)    |
| Temporal Governance | HTTP endpoint (`GET /api/data?resource=temporal`)     |
| REL Explorer        | HTTP endpoint (`GET /api/data?resource=rel-explorer`) |

**There is no new dashboard UI for Phase 9.** You test by:

1. Making API calls (curl, Postman, or browser console)
2. Querying the database directly
3. The "project editor" workflow creates REL entities automatically

---

## Quick Test Commands (Using curl)

Replace `[YOUR_TOKEN]` with your actual JWT token from the app.

### 09-01: Fast Capture API (L0/L1/L2 Foundation)

```bash
# 1. Create a REL entity (short text + type = auto-complete)
curl -X POST "https://your-domain/api/data?resource=rel" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{"text": "Call with client on Friday", "type": "Note"}'

# 2. Create entity needing synthesis (long or no type)
curl -X POST "https://your-domain/api/data?resource=rel" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{"text": "This is a longer note that needs AI processing to extract the key points and create summaries at L0, L1, and L2 levels for proper hierarchical summarization."}'

# 3. Query all rel entities
curl "https://your-domain/api/data?resource=rel" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 4. Query by status (pending_synthesis)
curl "https://your-domain/api/data?resource=rel&status=pending_synthesis" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 5. Query by type (e.g., Note)
curl "https://your-domain/api/data?resource=rel&type=Note" \
  -H "Authorization: Bearer [YOUR_TOKEN]"
```

**What this tests:**

- ✓ Database has columns: `l0_summary`, `l1_operational`, `l2_full`, `status_detail`
- ✓ Short text + type → automatically `complete`
- ✓ Long text or no type → `pending_synthesis`
- ✓ Filtering by status and type works

### 09-02: Smart Dump

```bash
# 1. Pre-flight cost estimate (before running expensive operation)
curl "https://your-domain/api/data?resource=smart-dump&estimate=true&content=This+is+some+content+to+analyze" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 2. Confirm and run distiller dump
curl -X POST "https://your-domain/api/data?resource=smart-dump" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "your-project-id",
    "mode": "distiller",
    "content": "Big chunk of content...",
    "options": {
      "confirmed": true,
      "tokenBudget": 10000
    }
  }'

# 3. Structural dump (maps folders to REL)
curl -X POST "https://your-domain/api/data?resource=smart-dump" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "your-project-id",
    "mode": "structural",
    "directoryTree": {
      "name": "src",
      "children": [
        {"name": "utils", "children": []},
        {"name": "components", "children": []}
      ]
    }
  }'
```

**What this tests:**

- ✓ Cost estimation returns token count and USD
- ✓ Blocks execution without confirmation when over budget
- ✓ Structural mode creates `part_of` relationships
- ✓ Distiller mode chunks content with token budget

### 09-03: Synthesis Worker

```bash
# 1. Get pending count
curl "https://your-domain/api/data?resource=synthesis&status=pending" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 2. Run synthesis worker (process pending items)
curl "https://your-domain/api/data?resource=synthesis&run=true" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 3. Dry run (simulate without changing)
curl "https://your-domain/api/data?resource=synthesis&run=true&dry_run=true" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 4. Bulk approve trusted entities
curl -X POST "https://your-domain/api/data?resource=synthesis" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{"action": "bulk_approve", "trust_source": "manual"}'

# 5. Dismiss low importance
curl -X POST "https://your-domain/api/data?resource=synthesis" \
  -H "Authorization: Bearer [YOUR_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{"action": "dismiss_low"}'
```

**What this tests:**

- ✓ Pending items queue works
- ✓ Worker processes and generates L0/L1/L2 summaries
- ✓ Dry run mode works
- ✓ Bulk actions work

### 09-04: Temporal Governance

```bash
# 1. Check for stale entities
curl "https://your-domain/api/data?resource=temporal&check=stale" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 2. Check conflicts for a specific entity
curl "https://your-domain/api/data?resource=temporal&check=conflicts&uri=brain://rel/[ENTITY_ID]" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 3. Check if entity is time-sensitive
curl "https://your-domain/api/data?resource=temporal&check=sensitive&uri=brain://rel/[ENTITY_ID]" \
  -H "Authorization: Bearer [YOUR_TOKEN]"
```

**What this tests:**

- ✓ `valid_from` and `valid_until` columns exist
- ✓ Notes/Conversations go stale, Guidelines don't
- ✓ Conflict detection works (Outcome failed + Guideline active = conflict)

### 09-05: Vector Search

```bash
# 1. Check if vector search is enabled
curl "https://your-domain/api/data?resource=vector" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 2. Semantic search (when enabled)
curl "https://your-domain/api/data?resource=vector&q=client+meeting&mode=semantic" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 3. Hybrid search (default)
curl "https://your-domain/api/data?resource=vector&q=notes" \
  -H "Authorization: Bearer [YOUR_TOKEN]"
```

**What this tests:**

- ✓ Returns `enabled: false` by default
- ✓ When enabled: semantic search works

### 09-07: REL Explorer

```bash
# 1. Get graph data from specific entity
curl "https://your-domain/api/data?resource=rel-explorer&uri=brain://rel/[ENTITY_ID]&depth=2" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 2. Get graph stats
curl "https://your-domain/api/data?resource=rel-explorer&stats=true" \
  -H "Authorization: Bearer [YOUR_TOKEN]"

# 3. Hide stale nodes
curl "https://your-domain/api/data?resource=rel-explorer&hide_stale=true" \
  -H "Authorization: Bearer [YOUR_TOKEN]"
```

**What this tests:**

- ✓ Returns nodes/links with visual states
- ✓ Depth parameter limits hops
- ✓ Stats show counts by state

---

## Database Direct Tests

Some tests require direct SQL queries on the database:

```sql
-- Check rel_entities has L0/L1/L2 columns
SHOW COLUMNS FROM rel_entities LIKE '%_summary';

-- Check temporal columns exist
SHOW COLUMNS FROM rel_entity_links LIKE 'valid_%';

-- Query L0 populated
SELECT uri, l0_summary FROM rel_entities WHERE l0_summary IS NOT NULL LIMIT 5;

-- Query entities with full hierarchy
SELECT uri, l0_summary, l1_operational, l2_full
FROM rel_entities
WHERE l0_summary IS NOT NULL
LIMIT 5;
```

---

## What Each Test Item Means (Plain English)

### 09-01 Tests:

- "Migration 37 runs" = Database schema update completed
- "l0_summary column" = New column exists in database
- "POST creates entity" = API creates a new entry
- "GET returns entities" = List API works
- "Query by status" = Filtering works

### 09-02 Tests:

- "estimate=true" = Get cost before executing
- "requires_confirmation" = Blocks expensive operations
- "structural mode" = Converts folder structure to REL links
- "distiller mode" = Chunks large content

### 09-03 Tests:

- "run=true" = Triggers background worker
- "dry_run" = Simulates without changes
- "bulk_approve" = Approves multiple items at once
- "dismiss_low" = Marks low-value items as handled

### 09-04 Tests:

- "check=stale" = Finds old items
- "check=conflicts" = Finds conflicting rules
- "valid_until = NULL" = Never expires

### 09-07 Tests:

- "rel-explorer" = Graph visualization data
- "depth parameter" = Limits how many hops to show
- "stats=true" = Returns node counts by state

---

## Testing via Project Editor (Alternative)

When you use the **project editor "add file" workflow**, it automatically creates REL entities:

1. Open the project in the app
2. Add a new file/note
3. The file gets sync'd to `rel_entities` table
4. Check: `GET /api/data?resource=rel`

---

## Summary: Why No New UI?

Phase 9 is **backend hardening** - it adds:

- Better data storage (L0/L1/L2 summaries)
- Cost guardrails (prevent expensive operations)
- Background workers (auto-summarization)
- Temporal governance (expiry dates)
- Graph explorer API

**No UI changes were part of Phase 9.** The REL Explorer data appears in the existing graph visualization if it exists.

To verify Phase 9 works:

1. Run the curl commands above, OR
2. Add files via project editor and check via API, OR
3. Query the database directly

---

_Last updated: 2026-04-11_
