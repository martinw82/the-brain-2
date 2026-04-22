# Testing Checklist — V2.0 Features

> **Created:** 2026-04-22
>
> Use this list to verify all new features work correctly.

---

## Phase T1: Task System

### T1-01: TASKS.md ↔ REL Sync

- [ ] Create a task in the UI → appears in REL as type=Task
- [ ] Edit the task → syncs back to UI
- [ ] Edit TASKS.md file → syncs to REL entities

### T1-02: Task Scheduler

- [ ] Create task with due date → shows in task list
- [ ] Due date appears in metadata.due_date

### T1-03: Multi-source Tasks

- [ ] Create task from UI → creates Task entity
- [ ] Create task from synthesis → creates Task entity

### T1-04: Task → Workflow Auto-link

- [ ] Create task → auto-links to related workflows by domain

---

## Phase S1: Intelligent Sorting

### S1-01: Hybrid Dump Parser

- [ ] Paste large text into BrainDumpPanel → extracts entities
- [ ] Chunks for large text (1000+ chars) work
- [ ] Cost warning shows for very large dumps

### S1-02: Project Suggestion Engine

- [ ] Create Note → shows project suggestions
- [ ] Suggestions have relevance scores (0-100%)
- [ ] Click suggestion → links note to project
- [ ] Note domain updates to match project

### S1-03: Auto-categorize Staging

- [ ] Move file from staging → creates Note entity
- [ ] Note has correct domain (chat_dump, idea, insight, decision)
- [ ] Ideas/insights marked as pending_synthesis
- [ ] Confidence shows in metadata

### S1-04: Content → REL Entity Linking

- [ ] Create Note → auto-links to related entities
- [ ] Links appear in NoteDetailPanel
- [ ] Can approve/reject suggestions

---

## Phase W1: Working Workflows

### W1-01: YouTube Pipeline E2E

- [ ] `verify-template` loads video-auto-pipeline
- [ ] Start workflow → first agent runs
- [ ] Workflow complete → creates Asset entity
- [ ] Asset linked to campaign/project

### W1-02: Content Factory

- [ ] Start content-factory workflow
- [ ] Pipeline runs research → write → optimize → package
- [ ] Creates Campaign + Asset + Note

### W1-03: Competition Hunter

- [ ] Start competition-hunt workflow
- [ ] Creates Campaign entity
- [ ] Creates Task for competition research

### W1-04: Workflow Metrics

- [ ] Workflow complete → creates Task entity
- [ ] Workflow complete → creates Metric entity
- [ ] Task → Metric link created

---

## Quick Test Commands

```bash
# Test Note extraction
curl -X POST "http://localhost:5173/api/data?resource=notes-extract" \
  -H "Content-Type: application/json" \
  -d '{"text": "[10:00] Alice: We should prioritize the AI integration"}'

# Test project suggestions
curl "http://localhost:5173/api/data?resource=notes-suggest&note_id=note:123"

# Test workflow template
curl "http://localhost:5173/api/data?resource=verify-template&id=video-auto-pipeline"

# Test auto-categorize
# (move file from staging, check rel_entities for new Note)

# Test workflow complete
curl -X POST "http://localhost:5173/api/data?resource=workflow-complete" \
  -H "Content-Type: application/json" \
  -d '{"workflow_instance_id": "inst-123", "template_id": "video-auto-pipeline"}'
```

---

## What to Test First (Priority Order)

1. **Dump Parser** — Paste chat, extract entities
2. **Auto-categorize** — Move file from staging
3. **Project Suggestions** — Create note, see suggestions
4. **Workflows** — Run a simple workflow start→complete

---

## Issues to Report

If something doesn't work, note:

- What you tried to do
- Expected result vs actual
- Any error messages
- Console/network tab details

---

_Updated: 2026-04-22_
