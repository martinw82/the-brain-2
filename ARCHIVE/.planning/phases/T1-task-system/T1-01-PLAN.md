# T1-01: TASKS.md ↔ REL Sync (Bidirectional)

**Goal:** Bidirectional sync between TASKS.md file and REL Task entities

**Current State:**

- `scripts/sync-tasks-to-file.js` exists — REL → TASKS.md (one direction)
- Missing: TASKS.md → REL (reverse sync on file edit)

**What needs to happen:**

## Step 1: Add parse function for TASKS.md → REL entities

Create function to parse TASKS.md markdown into task objects:

```
- [ ] Task description (domain:action_item)
- [x] Completed task
- [p] Priority task (domain:priority)
```

## Step 2: Hook into file save

In `api/projects.js` action=save-file:

- Detect if path === 'TASKS.md'
- Parse content → generate Task upserts
- Update `rel_entities` with type=Task

## Step 3: Test both directions

1. Create task in UI → check TASKS.md updates
2. Edit TASKS.md → check REL updates

## Files to modify:

- `api/projects.js` — add TASKS.md parse in save-file handler
- `src/utils/taskParser.js` — new file (or add to existing)

## Success Criteria:

- [ ] Create task in UI → appears in TASKS.md within 5 seconds
- [ ] Edit TASKS.md → reflects in REL Task entities
- [ ] Deleted `[ ]` → task status changes in REL
- [ ] `[x]` → status = complete in REL

---

**Verification:** Run test with both directions, check both DB and file.
