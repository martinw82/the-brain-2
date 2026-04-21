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

**REL Types Used:** `Task` (domain: action_item, workflow_step)

**Plans:**

- [ ] T1-01: TASKS.md ↔ REL sync (bidirectional via `Task` type)
- [ ] T1-02: Task scheduler (due dates from metadata.due_date)
- [ ] T1-03: Multi-source task aggregation (UI + file + synthesis)
- [ ] T1-04: Task → workflow auto-link (domain matching)

**Success Criteria:**

1. Create task in UI → `rel_entities` with type=Task → appears in TASKS.md
2. Edit TASKS.md → syncs to REL Task entities
3. Tasks have due dates from metadata.due_date
4. Tasks auto-link to workflows via domain

---

### Phase S1: Intelligent Sorting

**Goal:** Dump → insight → action routing

**REL Types Used:** `Note` (domain: chat_dump, idea, insight), `Campaign`, `Task`

**Plans:**

- [ ] S1-01: Hybrid dump parser (chunk → LLM extraction via Note type, domain: chat_dump)
- [ ] S1-02: Project suggestion engine (query existing Projects → suggest)
- [ ] S1-03: Auto-categorize (staging → Note with domain mapping)
- [ ] S1-04: Content → REL entity linking (create links to suggested project)

**Success Criteria:**

1. Large dump → chunked → LLM extracts → Note entities created
2. Query rel_entities type=Project → suggest matches
3. Notes get domain tags automatically
4. Links created: Note → Project, Note → Note

---

### Phase W1: Working Workflows

**Goal:** 3 reliable end-to-end workflows

**REL Types Used:** `Campaign` (domain: content, competition), `Asset`, `Task`, `Metric`

**Existing Code:**

- `public/agents/youtube/` - YouTube workflow
- `public/agents/pipelines/competition-research.md` - Competition Hunter

**Plans:**

- [ ] W1-01: Fix/solidify YouTube pipeline E2E (domain: content)
- [ ] W1-02: Content Factory — wire existing agents to workflow
- [ ] W1-03: Competition Hunter (prize giveaway) — wire existing agents
- [ ] W1-04: Workflow → Task → Metric handoff (output → REL)

**Success Criteria:**

1. YouTube runs start→finish → creates Asset entities
2. Content Factory outputs → Asset + related Note
3. Competition outputs → Campaign + Task entities + Metric
4. All outputs + REL links created

---

## Progress

| Phase                 | Plans | Status         |
| --------------------- | ----- | -------------- |
| T1: Task System       | 4/4   | 🔨 In Progress |
| S1: Intelligent Sort  | 0/4   | Pending        |
| W1: Working Workflows | 0/4   | Pending        |

---

## Dependencies

- TASKS.md sync → needs REL task entity type defined
- Dump analysis → needs Phase S1 complete
- Workflow → task → needs T1 complete

---

## REL Types Reference

Per REL_INDEX.md v2.1 (10 types):

| This Phase | Uses Type | Domain Values                      |
| ---------- | --------- | ---------------------------------- |
| T1         | Task      | action_item, workflow_step         |
| S1         | Note      | chat_dump, idea, insight, decision |
| W1         | Campaign  | content, competition               |
| W1         | Asset     | video, script, ad_creative         |
| W1         | Metric    | workflow, ad_performance           |

---

_Last updated: 2026-04-21_
