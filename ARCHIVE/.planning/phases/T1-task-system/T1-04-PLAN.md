# T1-04: Task → Workflow Auto-Link

**Goal:** Automatically link tasks to matching workflows

**Current State:**

- Workflows exist in workflow_templates
- Tasks are standalone in REL
- No linking between Task and Workflow

**What needs to happen:**

## Step 1: Define link types

REL links already support this:

```
Task (URI) --depends_on--> Workflow (URI)
Task (URI) --triggers--> Workflow (URI)
```

## Step 2: Auto-link by domain matching

When Task is created:

- Check workflow_templates for matching domain
- Auto-create link if match found

Example:

- Task domain: "content" → links to Content Factory workflow

## Step 3: UI showing linked workflow

In task detail view:

- Show linked workflow
- Button: "Run workflow with this task"

## Step 4: Workflow completion → Task update

When workflow completes:

- Find linked Task
- Update status: pending → complete or create new

## Files to modify:

- `api/_lib/handlers/entities.js` — add auto-link on create
- `src/components/panels/BrainTabsPanel.jsx` — show links
- `src/genericWorkflowRunner.js` — update linked task on complete

## Success Criteria:\*\*

- [ ] Task with domain=content → links to Content workflow
- [ ] UI shows link between Task ↔ Workflow
- [ ] Running workflow updates linked task

---

**Verification:** Create task, verify link created, run workflow, verify task updated.
