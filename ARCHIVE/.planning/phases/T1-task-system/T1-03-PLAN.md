# T1-03: Multi-Source Task Aggregation

**Goal:** Unify task input from multiple sources

**Current State:**

- UI: Creates in `tasks` table
- File: TASKS.md in project folder
- Synthesis: Could extract tasks from content

**What needs to happen:**

## Step 1: Identify all task sources

| Source        | Current                | To Do                   |
| ------------- | ---------------------- | ----------------------- |
| My Tasks UI   | Creates in tasks table | Add to REL Task         |
| TASKS.md file | File in project        | Bidirectional (T1-01)   |
| Brain capture | Creates Note           | Extract task candidates |
| Synthesis     | May extract tasks      | Route to Task type      |

## Step 2: Create unified task query

Single endpoint to get tasks from all sources:

```javascript
GET /api/data?resource=rel&type=Task&aggregated=true
```

Returns tasks from:

- rel_entities with type=Task
- TASKS.md parsed entries
- Note entities with task-like domain

## Step 3: Deduplicate by l1_summary

When aggregating:

- Normalize task text (lowercase, trim)
- Dedupe via URI or hash

## Files to modify:

- `api/_lib/handlers/entities.js` — add aggregated task query
- `src/hooks/useTaskOps.js` — use aggregated source

## Success Criteria:

- [ ] Single query returns tasks from all sources
- [ ] UI shows unified task list
- [ ] Source tracking (where task came from)

---

**Verification:** Create tasks via UI and file, query aggregated, verify both show.
