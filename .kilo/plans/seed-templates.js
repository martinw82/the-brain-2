/**
 * ============================================================
 * THE-BRAIN-2  —  SEED TEMPLATES SCRIPT
 * ============================================================
 * Run: node scripts/seed-templates.js
 * 
 * Seeds 8 system templates into the `templates` table:
 *   5 project_type  (Business, Creative, Research, Learning, Blank)
 *   3 framework     (BUIDL, Agile, Scrum)
 * 
 * Every file includes REL frontmatter + AI pattern prompts.
 * Every folder gets an INDEX.md auto-generated at project creation.
 * 
 * Dependencies: your existing DB connection (db.js or similar)
 * ============================================================
 */

const { db } = require('../src/lib/db'); // <-- adjust path to your db module

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

function now() {
  return new Date().toISOString();
}

/**
 * Generates a folder INDEX.md content string.
 * Called by projectFactory.js / makeDefaultFiles at creation time.
 * 
 * @param {string} folderId    — e.g. "system", "marketing"
 * @param {string} projectName
 * @param {string} projectId
 * @param {string} projectType — e.g. "Business"
 * @param {string} framework   — e.g. "BUIDL" or null
 * @param {string} phase       — current phase
 * @param {string[]} allFolders— union of all folders in project
 */
function generateFolderIndex(folderId, projectName, projectId, projectType, framework, phase, allFolders) {
  const domainMap = {
    system:        'guide',
    framework:     'framework',
    'code-modules':'code',
    'design-assets':'design',
    'content-assets':'content',
    marketing:     'marketing',
    analytics:     'analytics',
    'project-artifacts':'artifact',
    tools:         'tool',
    research:      'research',
  };

  const purposeMap = {
    system:        'Central nervous system. Strategy, configuration, and project-wide decisions.',
    framework:     'Methodology backbone. How we work, not what we build.',
    'code-modules':'Implementation. Code, scripts, technical work, integrations.',
    'design-assets':'Visual assets. Mockups, logos, UI/UX, brand identity.',
    'content-assets':'Written and media content. Copy, scripts, documentation.',
    marketing:     'Go-to-market. Outreach, ads, social, email, positioning.',
    analytics:     'Data and metrics. Scoreboard, reports, conversion tracking.',
    'project-artifacts':'Deliverables and exports. Builds, releases, shipped work.',
    tools:         'Utilities and helpers. Scripts, configs, dev tools.',
    research:      'Raw research and evidence. Sources, interviews, findings.',
  };

  const scopeDo = {
    system:        ['Business model, project guides, configs, decisions'],
    framework:     ['Framework guides, checklists, phase definitions, process templates'],
    'code-modules':['Source code, scripts, APIs, technical implementations'],
    'design-assets':['Mockups, logos, graphics, UI files, brand visuals'],
    'content-assets':['Blog posts, video scripts, documentation, copy'],
    marketing:     ['Ad copy, social content, email sequences, brand positioning'],
    analytics:     ['Metrics dashboards, reports, A/B results, user data'],
    'project-artifacts':['Shipped builds, releases, exports, final deliverables'],
    tools:         ['Dev tools, automation scripts, utility configs'],
    research:      ['Market research, competitor analysis, user interviews, sources'],
  };

  const scopeDont = {
    system:        ['Raw code → code-modules/', 'Marketing copy → marketing/', 'Design files → design-assets/'],
    framework:     ['Project-specific docs → system/', 'Deliverables → project-artifacts/'],
    'code-modules':['Strategy docs → system/', 'Marketing copy → marketing/'],
    'design-assets':['Written copy → content-assets/', 'Code → code-modules/'],
    'content-assets':['Design files → design-assets/', 'Analytics → analytics/'],
    marketing:     ['Raw design files → design-assets/', 'Performance data → analytics/'],
    analytics:     ['Raw materials → marketing/', 'Implementation → code-modules/'],
    'project-artifacts':['Work-in-progress → code-modules/', 'Strategy → system/'],
    tools:         ['Project docs → system/', 'Deliverables → project-artifacts/'],
    research:      ['Final strategy → system/', 'Implementation → code-modules/'],
  };

  // Auto-wire relationships based on folder pairs
  const rels = [];
  rels.push(`- **part_of**::brain://project/${projectId}`);

  if (folderId === 'research') {
    rels.push(`- **inputs_to**::brain://project/${projectId}/system/INDEX.md`);
  }
  if (folderId === 'system') {
    rels.push(`- **informs**::brain://project/${projectId}/framework/INDEX.md`);
    rels.push(`- **relates_to**::brain://project/${projectId}/analytics/INDEX.md`);
  }
  if (folderId === 'framework') {
    rels.push(`- **guides**::brain://project/${projectId}/system/INDEX.md`);
    rels.push(`- **relates_to**::brain://project/${projectId}/project-artifacts/INDEX.md`);
  }
  if (folderId === 'code-modules') {
    rels.push(`- **outputs**::brain://project/${projectId}/project-artifacts/INDEX.md`);
    rels.push(`- **supported_by**::brain://project/${projectId}/tools/INDEX.md`);
  }
  if (folderId === 'design-assets') {
    rels.push(`- **inputs_to**::brain://project/${projectId}/marketing/INDEX.md`);
  }
  if (folderId === 'content-assets') {
    rels.push(`- **inputs_to**::brain://project/${projectId}/marketing/INDEX.md`);
  }
  if (folderId === 'marketing') {
    rels.push(`- **generates**::brain://project/${projectId}/analytics/INDEX.md`);
  }
  if (folderId === 'analytics') {
    rels.push(`- **tracks**::brain://project/${projectId}`);
  }
  if (folderId === 'tools') {
    rels.push(`- **supports**::brain://project/${projectId}/code-modules/INDEX.md`);
  }

  const domain = domainMap[folderId] || 'general';
  const purpose = purposeMap[folderId] || 'Project folder';
  const dos = scopeDo[folderId] || [];
  const donts = scopeDont[folderId] || [];

  return `---
rel.type: Asset
rel.domain: ${domain}
rel.tags: [${folderId}, ${projectType.toLowerCase()}, ${framework ? framework.toLowerCase() : 'none'}, ${phase.toLowerCase()}]
rel.status: active
---

# ${folderId}/ INDEX

> **Project:** ${projectName} | **Type:** ${projectType} | **Framework:** ${framework || 'None'} | **Phase:** ${phase}

## Purpose
${purpose}

## Scope
- ✅ ${dos.join('\n- ✅ ')}
- ❌ ${donts.join('\n- ❌ ')}

## Relationships
${rels.join('\n')}

## Contents
| File | Purpose | Status |
|------|---------|--------|

## AI Pattern Prompts
- Detect orphaned files in this folder (no frontmatter or broken brain:// links)
- Compare activity here against current phase "${phase}" — flag misalignment
- Summarize l2_insight from files added since last review
- Cross-reference with sibling folders for gaps or contradictions
`;
}

/**
 * Generates the root PROJECT_REL_INDEX.md
 */
function generateProjectRelIndex(projectName, projectId, projectType, framework, phase, allFolders) {
  const folderRows = allFolders.map(f => {
    const domainMap = {
      system:'guide', framework:'framework', 'code-modules':'code', 'design-assets':'design',
      'content-assets':'content', marketing:'marketing', analytics:'analytics',
      'project-artifacts':'artifact', tools:'tool', research:'research',
    };
    return `| ${f} | brain://project/${projectId}/${f}/INDEX.md | Asset | ${domainMap[f] || 'general'} |`;
  }).join('\n');

  const relRows = [];
  if (allFolders.includes('research')) relRows.push(`| research/INDEX.md | inputs_to | system/INDEX.md | Research informs strategy |`);
  if (allFolders.includes('system')) relRows.push(`| system/INDEX.md | informs | framework/INDEX.md | Strategy informs methodology |`);
  if (allFolders.includes('framework')) relRows.push(`| framework/INDEX.md | guides | system/INDEX.md | Methodology guides project |`);
  if (allFolders.includes('code-modules') && allFolders.includes('project-artifacts')) {
    relRows.push(`| code-modules/INDEX.md | outputs | project-artifacts/INDEX.md | Code produces deliverables |`);
  }
  if (allFolders.includes('design-assets') && allFolders.includes('marketing')) {
    relRows.push(`| design-assets/INDEX.md | inputs_to | marketing/INDEX.md | Design feeds marketing |`);
  }
  if (allFolders.includes('content-assets') && allFolders.includes('marketing')) {
    relRows.push(`| content-assets/INDEX.md | inputs_to | marketing/INDEX.md | Content feeds marketing |`);
  }
  if (allFolders.includes('marketing') && allFolders.includes('analytics')) {
    relRows.push(`| marketing/INDEX.md | generates | analytics/INDEX.md | Marketing produces data |`);
  }
  if (allFolders.includes('analytics')) {
    relRows.push(`| analytics/INDEX.md | tracks | brain://project/${projectId} | Metrics track project health |`);
  }
  if (allFolders.includes('tools') && allFolders.includes('code-modules')) {
    relRows.push(`| tools/INDEX.md | supports | code-modules/INDEX.md | Tools support development |`);
  }

  return `---
rel.type: Note
rel.domain: project_index
rel.tags: [master-index, ${projectType.toLowerCase()}, ${framework ? framework.toLowerCase() : 'none'}, ${phase.toLowerCase()}]
rel.status: active
---

# 🔗 PROJECT REL INDEX: ${projectName}

> **URI:** brain://project/${projectId}
> **Created:** ${now().slice(0,10)}
> **Type:** ${projectType} + ${framework || 'No Framework'}
> **Current Phase:** ${phase}

---

## 📊 Graph Overview

\`\`\`
Project (${projectName})
${allFolders.map(f => `├── ${f}/ [${f.replace(/-/g,' ')}] → see INDEX.md`).join('\n')}
\`\`\`

---

## 🗂️ Entity Registry

| Folder | URI | Type | Domain |
|--------|-----|------|--------|
${folderRows}

---

## 🔗 Relationship Map

| From | Relation | To | Rationale |
|------|----------|-----|-----------|
${relRows.join('\n')}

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
   - Find broken brain:// links (referenced URIs with no matching entity)

4. **Phase Alignment**
   - Check if folder activity matches current ${framework || 'project'} phase
   - Suggest phase transitions based on artifact maturity

5. **Insight Extraction**
   - Summarize l2_insight from all folder indexes weekly
   - Surface cross-folder patterns (e.g., "research/ mentions X, but code-modules/ ignores it")

---

## 📝 Changelog

| Date | Event | Phase |
|------|-------|-------|
| ${now().slice(0,10)} | Project created | ${phase} |
`;
}

// ─────────────────────────────────────────────────────────────
// TEMPLATE DATA
// ─────────────────────────────────────────────────────────────

const TEMPLATES = [
  // ═══════════════════════════════════════════════════════════
  // PROJECT TYPES
  // ═══════════════════════════════════════════════════════════

  {
    id: 'tmpl-business',
    name: 'Business',
    category: 'project_type',
    icon: '💼',
    is_system: 1,
    user_id: null,
    description: 'Business and startup projects with revenue, market, and growth focus.',
    config: {
      folders: ['system', 'project-artifacts', 'marketing', 'analytics', 'design-assets'],
      files: {
        'system/PROJECT_GUIDE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, business, project-overview]
rel.status: active
---

# Project Guide

> **Project Type:** Business
> **Focus:** Revenue, market validation, growth

## Getting Started
1. Review \\`BUSINESS_MODEL_CANVAS.md\\`
2. Define your first milestone
3. Run Bootstrap Protocol with agents

## Key Outputs
- Business model definition
- Go-to-market plan
- Revenue validation

## AI Pattern Prompts
- Cross-reference BUSINESS_MODEL_CANVAS.md with marketing/ strategy for alignment
- Check if system/ decisions are supported by research/ findings
- Flag when business model assumptions are invalidated by analytics/ data
`,
        'system/BUSINESS_MODEL_CANVAS.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [business, canvas, strategy, bootstrap]
rel.status: active
---

# Business Model Canvas

> **Project Type:** Business
> **Framework Phase:** Complete during BOOTSTRAP / PLAN / SPRINT_PLANNING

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
`,
      },
      phases: [],
      default_tags: ['business', 'startup', 'revenue'],
    },
  },

  {
    id: 'tmpl-creative',
    name: 'Creative',
    category: 'project_type',
    icon: '🎨',
    is_system: 1,
    user_id: null,
    description: 'Content, design, and creative projects focused on output velocity and audience resonance.',
    config: {
      folders: ['system', 'content-assets', 'design-assets', 'marketing', 'project-artifacts'],
      files: {
        'system/PROJECT_GUIDE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, creative, project-overview]
rel.status: active
---

# Project Guide

> **Project Type:** Creative
> **Focus:** Output velocity, audience resonance, brand building

## Getting Started
1. Define your content pillars in \\`CONTENT_STRATEGY.md\\`
2. Create your first 5 pieces
3. Set up analytics tracking

## Key Outputs
- Content library
- Audience growth metrics
- Brand recognition

## AI Pattern Prompts
- Analyze content-assets/ sentiment vs. analytics/ engagement rates
- Suggest content pillars based on research/ audience insights
- Flag when creative output drops below weekly targets
`,
        'system/CONTENT_STRATEGY.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [creative, content, strategy, planning]
rel.status: active
---

# Content Strategy

> **Project Type:** Creative

## Brand Voice
Define your tone, style, and personality.

## Content Pillars
What 3-5 themes will you consistently cover?

## Formats
- Short-form (social)
- Long-form (blog, video)
- Visual (graphics, memes)

## Publishing Rhythm
How often will you publish? On which platforms?

## Goals
What does success look like in 30/60/90 days?

---

## AI Notes
- Review monthly against analytics/ engagement data
- Cross-reference with research/ for trending topics
- When a pillar underperforms for 3 cycles, flag for replacement
`,
      },
      phases: [],
      default_tags: ['creative', 'content', 'brand'],
    },
  },

  {
    id: 'tmpl-research',
    name: 'Research',
    category: 'project_type',
    icon: '🔬',
    is_system: 1,
    user_id: null,
    description: 'Studies, writing, and investigation projects prioritizing rigour and documentation.',
    config: {
      folders: ['system', 'research', 'analytics', 'content-assets', 'project-artifacts'],
      files: {
        'system/PROJECT_GUIDE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, research, project-overview]
rel.status: active
---

# Project Guide

> **Project Type:** Research
> **Focus:** Rigour, documentation, reproducibility

## Getting Started
1. Frame your hypothesis
2. Build your source library
3. Start collecting data

## Key Outputs
- Research report
- Data analysis
- Actionable insights

## AI Pattern Prompts
- Cross-reference research findings with system/ decisions — flag unsupported choices
- Identify recurring themes across sources (cluster analysis)
- Suggest when research is "sufficient" vs. analysis paralysis
`,
        'system/RESEARCH_NOTES.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [research, notes, methodology]
rel.status: active
---

# Research Notes

> **Project Type:** Research

## Hypothesis
What are you trying to prove or discover?

## Methodology
How will you gather and analyse data?

## Sources
- Primary sources:
- Secondary sources:
- Tools:

## Key Findings
*Update as you discover.*

## Conclusions
*Summarise when complete.*

## Next Steps
What research remains?

---

## AI Notes
- Keep this living document updated throughout the project
- Link sources to specific findings using relates_to::brain:// URIs
- Track source trust scores — flag low-trust sources driving high-impact decisions
`,
      },
      phases: [],
      default_tags: ['research', 'analysis', 'insights'],
    },
  },

  {
    id: 'tmpl-learning',
    name: 'Learning',
    category: 'project_type',
    icon: '🧠',
    is_system: 1,
    user_id: null,
    description: 'Skill-building and deliberate practice projects with measurable progress.',
    config: {
      folders: ['system', 'code-modules', 'content-assets', 'tools', 'research'],
      files: {
        'system/PROJECT_GUIDE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, learning, project-overview]
rel.status: active
---

# Project Guide

> **Project Type:** Learning
> **Focus:** Deliberate practice, measurable progress, mastery

## Getting Started
1. Define your target skill
2. Gather 3 high-quality resources
3. Build a practice schedule

## Key Outputs
- Portfolio pieces
- Skill certification
- Teaching material (learn by teaching)

## AI Pattern Prompts
- Track practice hours vs. milestone completion in code-modules/
- Suggest resources based on research/ gaps
- Flag when learning plan hasn't been reviewed in 7+ days
`,
        'system/LEARNING_PLAN.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [learning, plan, milestones]
rel.status: active
---

# Learning Plan

> **Project Type:** Learning

## Skill Target
What exactly are you learning? Be specific.

## Current Level
Beginner / Intermediate / Advanced

## Resources
- Courses:
- Books:
- Projects:
- Mentors:

## Practice Plan
How many hours per week? What exercises?

## Milestones
- [ ] Week 1:
- [ ] Week 2:
- [ ] Week 4:
- [ ] Week 8:

## Proof of Work
What will you build to demonstrate mastery?

---

## AI Notes
- Review weekly. Adjust based on progress.
- When a milestone slips 2+ weeks, flag for scope reduction
- Link completed projects in code-modules/ to milestones here
`,
      },
      phases: [],
      default_tags: ['learning', 'skill-building', 'practice'],
    },
  },

  {
    id: 'tmpl-blank',
    name: 'Blank',
    category: 'project_type',
    icon: '📄',
    is_system: 1,
    user_id: null,
    description: 'Minimal scaffold. Start from scratch and define your own structure.',
    config: {
      folders: ['system'],
      files: {
        'system/PROJECT_GUIDE.md': `---
rel.type: Asset
rel.domain: guide
rel.tags: [guide, blank, custom]
rel.status: active
---

# Project Guide

> **Project Type:** Blank
> **Focus:** Custom structure, total flexibility

## Getting Started
1. Define your goal
2. Create folders as needed
3. Run Bootstrap Protocol

## AI Pattern Prompts
- Suggest folder structure based on project name and early files
- Detect when files are scattered without organization
- Recommend templates from other projects that match emerging patterns
`,
      },
      phases: [],
      default_tags: ['blank', 'custom'],
    },
  },

  // ═══════════════════════════════════════════════════════════
  // FRAMEWORKS
  // ═══════════════════════════════════════════════════════════

  {
    id: 'tmpl-buidl',
    name: 'BUIDL',
    category: 'framework',
    icon: '🔨',
    is_system: 1,
    user_id: null,
    description: 'Build fast, ship faster, learn continuously. Output beats planning.',
    config: {
      folders: ['system', 'code-modules', 'design-assets', 'project-artifacts', 'analytics'],
      phases: ['BOOTSTRAP', 'UNLEASH', 'INNOVATE', 'DECENTRALIZE', 'LEARN'],
      files: {
        'framework/BUIDL_GUIDE.md': `---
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
- Flag when BOOTSTRAP phase exceeds 7 days (scope creep warning)
`,
        'framework/BOOTSTRAP_CHECKLIST.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, buidl, checklist, bootstrap]
rel.status: active
---

# BOOTSTRAP Checklist

> **Framework:** BUIDL | **Phase:** BOOTSTRAP

- [ ] Project scope defined (1 sentence)
- [ ] Tech stack chosen
- [ ] Repo initialised
- [ ] CI/CD pipeline ready
- [ ] First user story written
- [ ] Agent team briefed
- [ ] 24-48 hour delivery target set

## AI Pattern Prompts
- Check if all items are complete before allowing phase transition to UNLEASH
- Flag when checklist sits incomplete for >3 days
- Cross-reference with code-modules/ to verify repo actually exists
`,
      },
      default_tags: ['buidl', 'ship-fast', 'iterate'],
    },
  },

  {
    id: 'tmpl-agile',
    name: 'Agile',
    category: 'framework',
    icon: '🔄',
    is_system: 1,
    user_id: null,
    description: 'Deliver value continuously through short cycles. Adapt to change.',
    config: {
      folders: ['system', 'code-modules', 'analytics', 'project-artifacts'],
      phases: ['PLAN', 'ITERATE', 'RELEASE', 'REVIEW'],
      files: {
        'framework/AGILE_GUIDE.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, agile, methodology, guide]
rel.status: active
---

# Agile Framework Guide

## Philosophy
Deliver value continuously through short cycles. Adapt to change over following a plan.

## Phases

### 1. PLAN
- Define sprint goals
- Break work into stories
- Estimate effort
- Prioritise backlog
- **Exit Criteria:** Clear, achievable sprint plan

### 2. ITERATE
- Daily progress checks
- Build features incrementally
- Test as you go
- **Exit Criteria:** Working software at all times

### 3. RELEASE
- Deploy to staging/production
- Verify functionality
- Monitor metrics
- **Exit Criteria:** Value delivered to users

### 4. REVIEW
- Demo to stakeholders
- Gather feedback
- Update backlog
- Retrospect on process
- **Exit Criteria:** Insights for next cycle

## Ceremonies
- Sprint Planning (start of PLAN)
- Daily Standup (during ITERATE)
- Sprint Review (end of RELEASE)
- Retrospective (during REVIEW)

## AI Pattern Prompts
- Detect when RELEASE phase has no deployed artifact in project-artifacts/
- Compare ITERATE velocity (files/commits per day) against PLAN estimates
- Flag when REVIEW lacks stakeholder feedback documentation
- Suggest backlog items from analytics/ insights
`,
        'framework/SPRINT_TEMPLATE.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, agile, sprint, template]
rel.status: active
---

# Sprint Template

> **Framework:** Agile

## Sprint Goal
*One sentence describing what this sprint achieves.*

## Stories
| ID | Story | Points | Status |
|----|-------|--------|--------|
| 1 | | | |
| 2 | | | |
| 3 | | | |

## Definition of Done
- [ ] Code reviewed
- [ ] Tests passing
- [ ] Deployed to staging
- [ ] Documentation updated

## Retro Notes
*What went well? What to improve?*

## AI Pattern Prompts
- Compare story completion rate with previous sprints in analytics/
- Flag stories without acceptance criteria
- Suggest scope reduction when velocity drops >30%
`,
      },
      default_tags: ['agile', 'sprint', 'iterate'],
    },
  },

  {
    id: 'tmpl-scrum',
    name: 'Scrum',
    category: 'framework',
    icon: '🏉',
    is_system: 1,
    user_id: null,
    description: 'Structured accountability through defined roles and time-boxed events.',
    config: {
      folders: ['system', 'code-modules', 'analytics', 'project-artifacts'],
      phases: ['BACKLOG_GROOMING', 'SPRINT_PLANNING', 'DAILY_STANDUP', 'SPRINT_REVIEW', 'SPRINT_RETRO'],
      files: {
        'framework/SCRUM_GUIDE.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, scrum, methodology, guide]
rel.status: active
---

# Scrum Framework Guide

## Philosophy
Structured accountability through defined roles and time-boxed events. Ship predictably.

## Phases

### 1. BACKLOG_GROOMING
- Refine user stories
- Clarify acceptance criteria
- Estimate complexity
- Re-prioritise
- **Exit Criteria:** Clean, ready backlog

### 2. SPRINT_PLANNING
- Select stories for sprint
- Define sprint goal
- Break stories into tasks
- Commit as a team
- **Exit Criteria:** Sprint backlog + goal

### 3. DAILY_STANDUP
- What did I do yesterday?
- What will I do today?
- What's blocking me?
- **Exit Criteria:** Sync and unblock

### 4. SPRINT_REVIEW
- Demo completed work
- Gather stakeholder feedback
- Update product backlog
- **Exit Criteria:** Validated increment

### 5. SPRINT_RETRO
- What went well?
- What could improve?
- Action items for next sprint
- **Exit Criteria:** Team improvement

## Roles
- Product Owner (prioritises)
- Scrum Master (facilitates)
- Dev Team (delivers)

## AI Pattern Prompts
- Detect when SPRINT_PLANNING selects more points than historical velocity
- Flag blockers from DAILY_STANDUP that remain unresolved >24 hours
- Check if SPRINT_REVIEW feedback is captured in system/ decisions
- Compare retro action items across sprints for recurring issues
`,
        'framework/SCRUM_BOARD.md': `---
rel.type: Asset
rel.domain: framework
rel.tags: [framework, scrum, board, template]
rel.status: active
---

# Scrum Board

> **Framework:** Scrum

## Product Backlog
*All known work, prioritised.*

## Sprint Backlog
*Committed work for current sprint.*

## In Progress
*Actively being worked on.*

## Done
*Meets Definition of Done.*

## Blocked
*Impediments flagged.*

## Velocity Tracker
| Sprint | Points | Completed |
|--------|--------|-----------|
| 1 | | |
| 2 | | |

## AI Pattern Prompts
- Calculate velocity trend from completed sprints
- Flag when "Blocked" items exceed 20% of sprint backlog
- Suggest backlog refinement when product backlog >50 items
- Correlate velocity with team energy/morale from research/ or notes
`,
      },
      default_tags: ['scrum', 'sprint', 'accountability'],
    },
  },
];

// ─────────────────────────────────────────────────────────────
// SEED FUNCTION
// ─────────────────────────────────────────────────────────────

async function seedTemplates() {
  console.log('🌱 Seeding templates...');

  for (const tmpl of TEMPLATES) {
    const existing = await db.query(
      'SELECT id FROM templates WHERE id = ?',
      [tmpl.id]
    );

    if (existing.length > 0) {
      await db.query(
        \\`UPDATE templates SET
          name = ?, category = ?, icon = ?, is_system = ?, user_id = ?,
          description = ?, config = ?, updated_at = ?
        WHERE id = ?\\`,
        [
          tmpl.name, tmpl.category, tmpl.icon, tmpl.is_system, tmpl.user_id,
          tmpl.description, JSON.stringify(tmpl.config), now(), tmpl.id,
        ]
      );
      console.log(\\`  ♻️  Updated: ${tmpl.name} (${tmpl.category})\\`);
    } else {
      await db.query(
        \\`INSERT INTO templates
          (id, name, category, icon, is_system, user_id, description, config, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\\`,
        [
          tmpl.id, tmpl.name, tmpl.category, tmpl.icon, tmpl.is_system, tmpl.user_id,
          tmpl.description, JSON.stringify(tmpl.config), now(), now(),
        ]
      );
      console.log(\\`  ✅ Inserted: ${tmpl.name} (${tmpl.category})\\`);
    }
  }

  console.log('\n🎉 Seed complete.');
  console.log('\n📋 Template Summary:');
  console.log('   Project Types: Business, Creative, Research, Learning, Blank');
  console.log('   Frameworks:    BUIDL, Agile, Scrum');
  console.log('\n📝 Next steps:');
  console.log('   1. Run migration to add project_template_id, framework_template_id, framework columns');
  console.log('   2. Update projectFactory.js to use generateFolderIndex() and generateProjectRelIndex()');
  console.log('   3. Update frontend hooks to merge configs and pass template IDs to API');
  process.exit(0);
}

seedTemplates().catch(err => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});

// ─────────────────────────────────────────────────────────────
// EXPORTS (for use in projectFactory.js)
// ─────────────────────────────────────────────────────────────
module.exports = {
  generateFolderIndex,
  generateProjectRelIndex,
  TEMPLATES,
};
