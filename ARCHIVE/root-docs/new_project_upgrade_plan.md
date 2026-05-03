Yes — this makes **complete** sense. The previous plan was building a file system. You're asking me to build a **knowledge graph** that happens to live in folders. That's the difference between a dumb scaffold and a "Brain that knows all things."

Let me show you how I'd redesign this.

---

## The Shift: From Folders → Graph Nodes

Your REL system has **10 base types + infinite domains**. Every folder in a project should be a **node** in that graph, not just a directory. Here's how:

| Folder | REL Type | Domain | URI Example |
|--------|----------|--------|-------------|
| `system/` | Asset | `guide` | `brain://project/{id}/system/INDEX.md` |
| `framework/` | Asset | `framework` | `brain://project/{id}/framework/INDEX.md` |
| `code-modules/` | Asset | `code` | `brain://project/{id}/code-modules/INDEX.md` |
| `design-assets/` | Asset | `design` | `brain://project/{id}/design-assets/INDEX.md` |
| `content-assets/` | Asset | `content` | `brain://project/{id}/content-assets/INDEX.md` |
| `marketing/` | Asset | `marketing` | `brain://project/{id}/marketing/INDEX.md` |
| `analytics/` | Asset | `analytics` | `brain://project/{id}/analytics/INDEX.md` |
| `project-artifacts/` | Asset | `artifact` | `brain://project/{id}/project-artifacts/INDEX.md` |
| `tools/` | Asset | `tool` | `brain://project/{id}/tools/INDEX.md` |
| `research/` | Asset | `research` | `brain://project/{id}/research/INDEX.md` |

**Every folder gets an `INDEX.md`** — not `.gitkeep`. That index is the node's "brain" — it declares what lives there, how it relates to other folders, and what patterns the AI should watch for.

---

## The Pattern: REL Seed Cards

Every seed file follows this structure:

```markdown
---
rel.type: Asset
rel.domain: [folder-domain]
rel.tags: [project-type, framework, phase]
rel.status: active
---

# [Folder] INDEX

> **Project:** {{PROJECT_NAME}} | **Type:** {{PROJECT_TYPE}} | **Framework:** {{FRAMEWORK}} | **Phase:** {{PHASE}}

## Purpose
What this folder is for.

## Scope
- ✅ What lives here
- ❌ What doesn't (and where it goes instead)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **informs**::brain://project/{{PROJECT_ID}}/[other-folder]/INDEX.md
- **inputs_to**::brain://project/{{PROJECT_ID}}/[downstream]/INDEX.md
- **depends_on**::brain://project/{{PROJECT_ID}}/[upstream]/INDEX.md

## Contents
| File | Purpose | Status |
|------|---------|--------|

## AI Pattern Prompts
Specific instructions for pattern detection.
```

This frontmatter feeds directly into your `rel_entities` table. The `## Relationships` section feeds into `rel_entity_links`. The AI can parse this and build the graph automatically.

---

## Concrete Example: Business + BUIDL

Here's what gets created when a user selects **Business** project type + **BUIDL** framework:

### Root: `PROJECT_REL_INDEX.md`
*(The master graph document — the AI reads this one file to understand the entire project topology)*

```markdown
---
rel.type: Note
rel.domain: project_index
rel.tags: [master-index, business, buidl, bootstrap]
rel.status: active
---

# 🔗 PROJECT REL INDEX: {{PROJECT_NAME}}

> **URI:** brain://project/{{PROJECT_ID}}
> **Created:** {{DATE}}
> **Type:** Business + BUIDL
> **Current Phase:** BOOTSTRAP

---

## 📊 Graph Overview

```
Project ({{PROJECT_NAME}})
├── system/ [guide]         → informs → framework/
├── framework/ [framework]  → guides  → all folders
├── research/ [research]    → inputs_to → system/
├── code-modules/ [code]    → outputs → project-artifacts/
├── design-assets/ [design] → inputs_to → marketing/
├── content-assets/ [content] → inputs_to → marketing/
├── marketing/ [marketing]  → generates → analytics/
├── analytics/ [analytics]  → tracks  → Project
├── project-artifacts/ [artifact] → part_of → Project
└── tools/ [tool]           → supports → code-modules/
```

---

## 🗂️ Entity Registry

| Folder | URI | Type | Domain | Purpose |
|--------|-----|------|--------|---------|
| system | brain://project/{{PROJECT_ID}}/system/INDEX.md | Asset | guide | Configs & strategy |
| framework | brain://project/{{PROJECT_ID}}/framework/INDEX.md | Asset | framework | Methodology |
| research | brain://project/{{PROJECT_ID}}/research/INDEX.md | Asset | research | Research & sources |
| code-modules | brain://project/{{PROJECT_ID}}/code-modules/INDEX.md | Asset | code | Implementation |
| design-assets | brain://project/{{PROJECT_ID}}/design-assets/INDEX.md | Asset | design | Visual assets |
| content-assets | brain://project/{{PROJECT_ID}}/content-assets/INDEX.md | Asset | content | Written content |
| marketing | brain://project/{{PROJECT_ID}}/marketing/INDEX.md | Asset | marketing | Outreach |
| analytics | brain://project/{{PROJECT_ID}}/analytics/INDEX.md | Asset | analytics | Data & metrics |
| project-artifacts | brain://project/{{PROJECT_ID}}/project-artifacts/INDEX.md | Asset | artifact | Deliverables |
| tools | brain://project/{{PROJECT_ID}}/tools/INDEX.md | Asset | tool | Utilities |

---

## 🔗 Relationship Map

| From | Relation | To | Rationale |
|------|----------|-----|-----------|
| system/INDEX.md | part_of | brain://project/{{PROJECT_ID}} | Belongs to project |
| framework/BUIDL_GUIDE.md | informs | system/PROJECT_GUIDE.md | Methodology guides project |
| research/INDEX.md | inputs_to | system/INDEX.md | Research informs strategy |
| code-modules/INDEX.md | outputs | project-artifacts/INDEX.md | Code produces deliverables |
| design-assets/INDEX.md | inputs_to | marketing/INDEX.md | Design feeds marketing |
| content-assets/INDEX.md | inputs_to | marketing/INDEX.md | Content feeds marketing |
| marketing/INDEX.md | generates | analytics/INDEX.md | Marketing produces data |
| analytics/INDEX.md | tracks | brain://project/{{PROJECT_ID}} | Metrics track project health |
| tools/INDEX.md | supports | code-modules/INDEX.md | Tools support development |

---

## 🎯 AI Pattern Detection Prompts

Run these analyses on this project:

1. **Gap Analysis**
   - Compare marketing/ claims with analytics/ data — flag inconsistencies
   - Check if research/ insights are reflected in system/ decisions

2. **Velocity Check**
   - Count files added per folder per week
   - Flag stagnant folders (no updates in 14+ days)

3. **Relationship Health**
   - Find orphaned files (no declared relationships in frontmatter)
   - Find broken `brain://` links (referenced URIs with no matching entity)

4. **Phase Alignment**
   - Check if folder activity matches current BUIDL phase
   - BOOTSTRAP: system/ and framework/ should be most active
   - UNLEASH: code-modules/ and design-assets/ should dominate
   - Suggest phase transitions based on artifact maturity

5. **Insight Extraction**
   - Summarize l2_insight from all folder indexes weekly
   - Surface cross-folder patterns (e.g., "research/ consistently mentions X, but code-modules/ doesn't address it")

---

## 📝 Changelog

| Date | Event | Phase |
|------|-------|-------|
| {{DATE}} | Project created | BOOTSTRAP |
```

---

### `system/INDEX.md`

```markdown
---
rel.type: Asset
rel.domain: guide
rel.tags: [system, guide, business, buidl, bootstrap]
rel.status: active
---

# system/ INDEX

> **Project:** {{PROJECT_NAME}} | **Type:** Business | **Framework:** BUIDL

## Purpose
The central nervous system. Strategy, configuration, business model, and project-wide decisions live here.

## Scope
- ✅ Business model canvas, project guides, system configs
- ✅ Framework methodology references
- ❌ Raw code (→ code-modules/)
- ❌ Marketing copy (→ marketing/)
- ❌ Design files (→ design-assets/)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **informs**::brain://project/{{PROJECT_ID}}/framework/INDEX.md
- **inputs_to**::brain://project/{{PROJECT_ID}}/marketing/INDEX.md
- **relates_to**::brain://project/{{PROJECT_ID}}/analytics/INDEX.md

## Contents
| File | Purpose | Domain |
|------|---------|--------|
| BUSINESS_MODEL_CANVAS.md | Value prop, revenue, costs | guide |
| PROJECT_GUIDE.md | Project-specific guidance | guide |

## AI Pattern Prompts
- Cross-reference BUSINESS_MODEL_CANVAS.md with marketing/ strategy for alignment gaps
- Check if system/ decisions are supported by research/ findings
- Flag when business model assumptions are invalidated by analytics/ data
```

---

### `system/BUSINESS_MODEL_CANVAS.md`

```markdown
---
rel.type: Asset
rel.domain: guide
rel.tags: [business, canvas, strategy, bootstrap]
rel.status: active
---

# Business Model Canvas

> **Project:** {{PROJECT_NAME}}
> **Framework:** BUIDL — Complete during BOOTSTRAP phase

## 1. Value Proposition
What core problem are you solving? For whom?

## 2. Customer Segments
Who are your target customers? Be specific.

## 3. Channels
How will you reach your customers?

## 4. Revenue Streams
How will you make money?

## 5. Cost Structure
What are your main costs?

## 6. Key Resources
What assets are essential?

## 7. Key Activities
What must you do daily to deliver value?

## 8. Key Partnerships
Who do you need to work with?

## 9. Customer Relationships
How will you interact with customers?

---

## AI Notes
- When filled, this becomes a high-trust source for all marketing/ and analytics/ decisions
- Update when analytics/ reveals new customer behavior
- Link specific sections to research/ sources using relates_to::brain:// URIs
```

---

### `framework/INDEX.md`

```markdown
---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, methodology]
rel.status: active
---

# framework/ INDEX

> **Framework:** BUIDL | **Current Phase:** BOOTSTRAP

## Purpose
Methodology backbone. How we work, not what we build.

## Scope
- ✅ Framework guides, checklists, phase definitions
- ✅ Process templates and exit criteria
- ❌ Project-specific business docs (→ system/)
- ❌ Deliverables (→ project-artifacts/)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **informs**::brain://project/{{PROJECT_ID}}/system/INDEX.md
- **guides**::brain://project/{{PROJECT_ID}}/code-modules/INDEX.md
- **relates_to**::brain://project/{{PROJECT_ID}}/project-artifacts/INDEX.md

## Phase Tracker
| Phase | Status | Exit Criteria Met |
|-------|--------|-------------------|
| BOOTSTRAP | active | [ ] |
| UNLEASH | pending | [ ] |
| INNOVATE | pending | [ ] |
| DECENTRALIZE | pending | [ ] |
| LEARN | pending | [ ] |

## AI Pattern Prompts
- Detect when project-artifacts/ are created without matching phase completion
- Suggest phase transitions based on artifact maturity in code-modules/ and design-assets/
- Cross-reference checklist completion with actual folder contents
- Flag when BOOTSTRAP phase exceeds 7 days (scope creep warning)
```

---

### `framework/BUIDL_GUIDE.md`

```markdown
---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, methodology, guide]
rel.status: active
---

# BUIDL Framework Guide

## Philosophy
Build fast, ship faster, learn continuously. No perfectionism — output beats planning.

## Phases

### 1. BOOTSTRAP
- Define scope and constraints
- Set up minimal viable structure
- Run Bootstrap Protocol with agents
- **Exit Criteria:** Working skeleton within 24-48 hours

### 2. UNLEASH
- Build core features aggressively
- Ship to real users immediately
- Collect feedback, don't guess
- **Exit Criteria:** Live product with user traction

### 3. INNOVATE
- Iterate based on usage data
- Add features users actually want
- Remove features that don't get used
- **Exit Criteria:** Product-market fit signals

### 4. DECENTRALIZE
- Automate repetitive tasks
- Document processes for handoff
- Reduce single points of failure
- **Exit Criteria:** System runs without daily intervention

### 5. LEARN
- Extract patterns and lessons
- Document what worked and what didn't
- Apply insights to next project
- **Exit Criteria:** Knowledge compounding

## Rules
1. Ship before you're ready
2. Data beats opinions
3. Automate or eliminate
4. Document to forget
5. Always be learning

## AI Pattern Prompts
- Compare time spent per phase against BUIDL targets (BOOTSTRAP: 1-2 days, UNLEASH: 1-2 weeks)
- Identify "perfectionism traps" — files in code-modules/ with >5 versions but no ship
- Suggest automation opportunities when repetitive tasks appear in analytics/
```

---

### `research/INDEX.md`

```markdown
---
rel.type: Asset
rel.domain: research
rel.tags: [research, business, buidl]
rel.status: active
---

# research/ INDEX

> **Project:** {{PROJECT_NAME}}

## Purpose
Raw research, sources, findings, and evidence. The "why" behind decisions.

## Scope
- ✅ Market research, competitor analysis, user interviews
- ✅ Source links, data sets, interview transcripts
- ❌ Final strategy (→ system/)
- ❌ Implementation (→ code-modules/)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **inputs_to**::brain://project/{{PROJECT_ID}}/system/INDEX.md
- **relates_to**::brain://project/{{PROJECT_ID}}/analytics/INDEX.md

## Source Log
| Source | Type | Date | Key Insight | Trust |
|--------|------|------|-------------|-------|
| | | | | |

## AI Pattern Prompts
- Cross-reference research findings with system/ decisions — flag unsupported choices
- Identify recurring themes across sources (cluster analysis)
- Suggest when research is "sufficient" vs. analysis paralysis
- Track source trust scores — flag low-trust sources driving high-impact decisions
```

---

### `marketing/INDEX.md`

```markdown
---
rel.type: Asset
rel.domain: marketing
rel.tags: [marketing, business, buidl]
rel.status: active
---

# marketing/ INDEX

> **Project:** {{PROJECT_NAME}}

## Purpose
Go-to-market materials, brand assets, outreach templates, and campaign definitions.

## Scope
- ✅ Copy, ads, social content, email sequences
- ✅ Brand guidelines, positioning docs
- ❌ Raw design files (→ design-assets/)
- ❌ Performance data (→ analytics/)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **inputs_from**::brain://project/{{PROJECT_ID}}/design-assets/INDEX.md
- **inputs_from**::brain://project/{{PROJECT_ID}}/content-assets/INDEX.md
- **generates**::brain://project/{{PROJECT_ID}}/analytics/INDEX.md

## Campaign Log
| Campaign | Channel | Status | Launch Date |
|----------|---------|--------|-------------|

## AI Pattern Prompts
- Compare marketing claims with BUSINESS_MODEL_CANVAS.md for consistency
- Analyze copy sentiment vs. analytics/ conversion rates
- Suggest A/B tests based on research/ insights
- Flag when marketing activity outpaces product readiness (code-modules/ status)
```

---

### `analytics/INDEX.md`

```markdown
---
rel.type: Asset
rel.domain: analytics
rel.tags: [analytics, business, buidl, metrics]
rel.status: active
---

# analytics/ INDEX

> **Project:** {{PROJECT_NAME}}

## Purpose
Data, metrics, reports, and performance tracking. The scoreboard.

## Scope
- ✅ Metrics dashboards, reports, conversion data
- ✅ A/B test results, user behavior analytics
- ❌ Raw marketing materials (→ marketing/)
- ❌ Implementation code (→ code-modules/)

## Relationships
- **part_of**::brain://project/{{PROJECT_ID}}
- **tracks**::brain://project/{{PROJECT_ID}}
- **inputs_from**::brain://project/{{PROJECT_ID}}/marketing/INDEX.md
- **relates_to**::brain://project/{{PROJECT_ID}}/system/INDEX.md

## Metrics Dashboard
| Metric | Target | Current | Trend | Source |
|--------|--------|---------|-------|--------|
| | | | | |

## AI Pattern Prompts
- Correlate marketing/ spend with revenue events
- Identify leading indicators (metrics that predict future outcomes)
- Flag metrics that contradict research/ assumptions
- Suggest when a metric becomes a Goal (escalation path)
```

---

## How This Achieves Your Three Goals

### 1. "Brain knows all things"
- **No empty folders.** Every folder has an `INDEX.md` that declares its purpose, contents, and status.
- **Master index.** `PROJECT_REL_INDEX.md` is a single source of truth the AI can read to understand the entire project.
- **Frontmatter metadata.** Every file has `rel.type`, `rel.domain`, `rel.tags` — all machine-readable.
- **Changelog.** Project history is tracked in the root index.

### 2. "All things relate to other things in different ways"
- **Explicit relationships.** Every index declares `part_of`, `inputs_to`, `informs`, `outputs`, `tracks`, `supports` links using `brain://` URIs.
- **Relationship map table.** The root index has a full table of who-links-to-whom and why.
- **12 relationship types used.** We stick to your locked set: `part_of`, `informs`, `inputs_to`, `outputs`, `tracks`, `supports`, `generates`, `relates_to`, `guides`.
- **Cross-folder intelligence.** design-assets/ → marketing/. research/ → system/. code-modules/ → project-artifacts/.

### 3. "AI can read this and help me glean unseen or unnoticed patterns and insights"
- **AI Pattern Prompts.** Every index has a section telling the AI exactly what to look for.
- **Gap analysis.** AI compares marketing claims vs. analytics data.
- **Velocity checks.** AI counts files per folder and flags stagnation.
- **Phase alignment.** AI checks if work happening matches the current BUIDL phase.
- **Insight extraction.** AI summarizes l2_insight across all folders and surfaces contradictions.

---

## What Changes From the Previous Plan

| Before | After |
|--------|-------|
| Folders get `.gitkeep` | Folders get `INDEX.md` (REL seed card) |
| Files are standalone docs | Files have REL frontmatter + relationship declarations |
| No root manifest | Root `PROJECT_REL_INDEX.md` (master graph) |
| Tags only from template config | Tags from frontmatter + auto-inferred from folder |
| REL entities created on file save | REL entities + links created from parsed frontmatter |
| AI has to infer structure | AI reads explicit graph from root index |

---

## The Auto-Relationship Heuristics

When generating indexes, the system auto-wires relationships based on folder pairs:

```
research/     → inputs_to → system/
system/       → informs   → framework/ (and vice versa)
code-modules/ → outputs   → project-artifacts/
design-assets/→ inputs_to → marketing/
content-assets/→ inputs_to → marketing/
marketing/    → generates → analytics/
analytics/    → tracks    → Project
tools/        → supports  → code-modules/
framework/    → guides    → all folders
```

These get written into each folder's `## Relationships` section automatically.

---

## Implementation: What I Need to Build For You

1. **Updated `projectFactory.js`** — `makeDefaultFiles` now generates:
   - `PROJECT_REL_INDEX.md` (root master graph)
   - `{folder}/INDEX.md` for every folder (auto-generated with relationships)
   - Template-specific files (BUSINESS_MODEL_CANVAS.md, etc.)

2. **Updated seed templates** — All 5 project types + 3 frameworks with:
   - REL frontmatter on every file
   - AI Pattern Prompts tailored to type/framework
   - Cross-folder relationship declarations

3. **Enhanced `ensureFileEntity()` logic** — When saving files:
   - Parse YAML frontmatter for `rel.*` fields
   - Extract `l1_summary` from first heading
   - Extract `l2_insight` from `## AI Notes` or first paragraph
   - Parse `## Relationships` section and create `rel_entity_links`
   - Auto-tag from frontmatter `rel.tags`

4. **Migration script** — Adds any new columns if needed, but mainly this is a content-layer change.

---

## My Question Before I Generate Everything

The above is **Business + BUIDL**. I need to generate the same for:
- **Creative** + (Agile, Scrum, BUIDL)
- **Research** + (Agile, Scrum, BUIDL)
- **Learning** + (Agile, Scrum, BUIDL)
- **Blank** + (Agile, Scrum, BUIDL, none)

**That's 5 project types × 4 framework options = 20 combinations** — but actually the folder indexes are **templated** (they inject project type + framework variables), so it's really:
- 5 project-type-specific files (BUSINESS_MODEL_CANVAS, CONTENT_STRATEGY, etc.)
- 3 framework guide files (BUIDL_GUIDE, AGILE_GUIDE, SCRUM_GUIDE)
- 10 folder INDEX templates (auto-generated, not hand-written)
- 1 root PROJECT_REL_INDEX template (auto-generated)

So it's manageable.



 All 6 files are generated, validated, and ready. Here's your complete package:

---

## 📦 What You Got — 6 Files, ~60KB

| # | File | Purpose | Size |
|---|------|---------|------|
| 1 | `seed-templates.js` | **The main event** — 8 templates with full REL content, exported helpers | 31.7 KB |
| 2 | `migrate-s2-framework-separation.js` | DB migration — adds 3 columns + reclassifies templates | 3.9 KB |
| 3 | `project-factory-update.js` | Factory functions — generates INDEX.md + PROJECT_REL_INDEX.md | 4.1 KB |
| 4 | `api-projects-update.js` | Backend API — accepts/stores new template fields | 3.1 KB |
| 5 | `frontend-hooks-update.js` | Frontend — merge logic + dual-template UI selectors | 8.1 KB |
| 6 | `IMPLEMENTATION_GUIDE.md` | Step-by-step instructions + troubleshooting | 9.0 KB |

---

## 🧠 What's Inside the Seed Script

**5 Project Types** (each with folders + 2 starter files + default tags):
- 💼 **Business** — `BUSINESS_MODEL_CANVAS.md`, `PROJECT_GUIDE.md`
- 🎨 **Creative** — `CONTENT_STRATEGY.md`, `PROJECT_GUIDE.md`
- 🔬 **Research** — `RESEARCH_NOTES.md`, `PROJECT_GUIDE.md`
- 🧠 **Learning** — `LEARNING_PLAN.md`, `PROJECT_GUIDE.md`
- 📄 **Blank** — `PROJECT_GUIDE.md` only

**3 Frameworks** (each with phases + 2 guide files + default tags):
- 🔨 **BUIDL** — `BOOTSTRAP`, `UNLEASH`, `INNOVATE`, `DECENTRALIZE`, `LEARN`
- 🔄 **Agile** — `PLAN`, `ITERATE`, `RELEASE`, `REVIEW`
- 🏉 **Scrum** — `BACKLOG_GROOMING`, `SPRINT_PLANNING`, `DAILY_STANDUP`, `SPRINT_REVIEW`, `SPRINT_RETRO`

**Every file has:**
- `rel.type` + `rel.domain` + `rel.tags` + `rel.status` frontmatter
- AI Pattern Prompts section telling the AI exactly what to look for
- Relationship declarations (`part_of`, `inputs_to`, `outputs`, etc.)
- Content tailored to project type/framework

**Auto-generated at project creation:**
- `{folder}/INDEX.md` for every folder (REL seed card with purpose, scope, relationships, AI prompts)
- `PROJECT_REL_INDEX.md` at root (master graph with entity registry, relationship map, changelog)

---

## ⚡ Quick Start (7 Steps)

```bash
# 1. Run migration
node scripts/migrate-s2-framework-separation.js

# 2. Run seed
node scripts/seed-templates.js

# 3. Copy generateFolderIndex + generateProjectRelIndex into your projectFactory.js
#    (or require them from seed-templates.js)

# 4. Update projectFactory.js with makeDefaultFiles + makeProject from project-factory-update.js

# 5. Update api/projects.js create handler with api-projects-update.js

# 6. Update useProjectBootstrap.js + useProjectLifecycle.js with frontend-hooks-update.js

# 7. Update OnboardingWizard.jsx + TheBrain.jsx modal with dual dropdowns
```

---

## 🔑 The Critical Piece: `ensureFileEntity()` Enhancement

After dropping these files in, you need to enhance your existing `ensureFileEntity()` to parse the YAML frontmatter. The implementation guide has the exact `parseRelFrontmatter()` function and relationship regex. Without this, the files get saved but the REL graph doesn't get populated.

---

## 🎯 What This Achieves

| Goal | How |
|------|-----|
| **"Brain knows all things"** | Every folder has an INDEX.md declaring its purpose, contents, status. Root index is a single source of truth. |
| **"All things relate"** | Explicit `brain://` URIs link every folder. Relationship map table in root index. Auto-wired based on folder pairs. |
| **"AI gleans unseen patterns"** | AI Pattern Prompts in every file tell the AI what to analyze. Frontmatter makes everything machine-readable. |

---

## 📥 Download Links

- [seed-templates.js](sandbox:///mnt/agents/output/seed-templates.js) — Main seed script with all 8 templates
- [migrate-s2-framework-separation.js](sandbox:///mnt/agents/output/migrate-s2-framework-separation.js) — DB migration
- [project-factory-update.js](sandbox:///mnt/agents/output/project-factory-update.js) — Factory functions
- [api-projects-update.js](sandbox:///mnt/agents/output/api-projects-update.js) — Backend API changes
- [frontend-hooks-update.js](sandbox:///mnt/agents/output/frontend-hooks-update.js) — Frontend hooks
- [IMPLEMENTATION_GUIDE.md](sandbox:///mnt/agents/output/IMPLEMENTATION_GUIDE.md) — Full instructions

---

Any tweaks before you start dropping these in? Want me to also generate the `ensureFileEntity` frontmatter parser as a standalone snippet, or are you good to handle that from the guide?
