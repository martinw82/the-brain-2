# Roadmap v2.0 — From PROJECT_INTERVIEW

**Created:** 2026-04-21
**Source:** PROJECT_INTERVIEW.md (answered 2026-04-21)
**Status:** In Progress

---

## Vision

**Core value:** REL entity graph as the backbone for contextual memory — the system always knows "all things" and their relationships, enabling intelligent recommendations with provenance

**v2.0 Focus:** Multi-source task input → intelligent sorting → 3 end-to-end workflows

---

## Priorities from Interview

### Priority 1: Task Creation & Scheduling

**Goal:** Unified task input from multiple sources

| Source             | Current       | Needed                |
| ------------------ | ------------- | --------------------- |
| My Tasks UI        | ⚠️ Partial    | Full CRUD, scheduling |
| TASKS.md file      | ❌ Not synced | Bidirectional sync    |
| Synthesized inputs | ⚠️ Partial    | From chat/dump        |

**Plans needed:** 3-4

---

### Priority 2: Intelligent Sorting

**Goal:** Dump analysis → project suggestions → smart routing

| Feature               | Current           | Needed                      |
| --------------------- | ----------------- | --------------------------- |
| Chat logs             | ✅ Sessions saved | Intelligent analysis        |
| Notes                 | ⚠️ Staging        | Auto-categorize             |
| Dump analysis         | ❌ Missing        | Parse → suggest → route     |
| Multi-project routing | ❌ Missing        | Detect project from content |

**Plans needed:** 3-4

---

### Priority 3: 3 End-to-End Workflows

**Goal:** Working workflow pipeline

| Workflow         | Current    | Target      |
| ---------------- | ---------- | ----------- |
| Generic skeleton | ✅ Exists  | Working E2E |
| YouTube pipeline | ⚠️ Tested  | Reliable    |
| New workflows    | ❌ Missing | 3 working   |

**Plans needed:** 3

---

## Phase Breakdown

### Phase T1: Task System Overhaul

**Goal:** Unified task input from all sources

**Plans:**

- [ ] T1-01: TASKS.md ↔ REL sync (bidirectional)
- [ ] T1-02: Task scheduler (due dates, reminders)
- [ ] T1-03: Multi-source task aggregation
- [ ] T1-04: Task → workflow auto-link

**Success Criteria:**

1. Create task in UI → appears in TASKS.md
2. Edit TASKS.md → reflects in UI
3. Tasks have due dates +scheduling
4. Tasks auto-link to matching workflows

---

### Phase S1: Intelligent Sorting

**Goal:** Dump → insight → action routing

**Plans:**

- [ ] S1-01: Dump parser (chat logs → structured)
- [ ] S1-02: Project suggestion engine
- [ ] S1-03: Auto-categorize (staging → project)
- [ ] S1-04: Content → REL entity linking

**Success Criteria:**

1. Dump content → parsed with project suggestions
2. User confirms/selects project → moves to project
3. Notes auto-tagged with categories
4. Links created between related content

---

### Phase W1: Working Workflows

**Goal:** 3 reliable end-to-end workflows

**Plans:**

- [ ] W1-01: Fix/solidify YouTube pipeline E2E
- [ ] W1-02: Second workflow (TBD)
- [ ] W1-03: Third workflow (TBD)
- [ ] W1-04: Workflow → task handoff

**Success Criteria:**

1. YouTube pipeline runs start→finish without errors
2. Two additional workflows work E2E
3. Tasks create from workflow completions
4. All outputs saved + REL entities created

---

## Progress

| Phase                 | Plans | Status  |
| --------------------- | ----- | ------- |
| T1: Task System       | 0/4   | Pending |
| S1: Intelligent Sort  | 0/4   | Pending |
| W1: Working Workflows | 0/4   | Pending |

---

## Dependencies

- TASKS.md sync → needs REL task entity type defined
- Dump analysis → needs Phase S1 complete
- Workflow → task → needs T1 complete

---

## Open Questions

1. **Which 2 workflows for W1-02, W1-03?**
   - Options: Competition Hunter, B2B Outreach, Content Factory, or new?

2. **Task schema:** Use existing Task type or new?

3. **Dump parsing:** LLM-based or rule-based?

---

_Last updated: 2026-04-21_
