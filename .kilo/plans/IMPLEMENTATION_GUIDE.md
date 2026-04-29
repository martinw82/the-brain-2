# S2 Framework Separation — Implementation Guide

## What You Got

6 files that completely implement the decoupled project template + framework system with full REL integration:

| File | Purpose |
|------|---------|
| `seed-templates.js` | Inserts/updates all 8 system templates into your DB |
| `migrate-s2-framework-separation.js` | Adds DB columns, reclassifies existing templates |
| `project-factory-update.js` | Updated `makeDefaultFiles` + `makeProject` with REL index generation |
| `api-projects-update.js` | Backend changes to accept/store new template fields |
| `frontend-hooks-update.js` | Frontend merge logic + UI selectors for dual-template pick |
| `IMPLEMENTATION_GUIDE.md` | This file — step-by-step instructions |

---

## Implementation Order

### Step 1: Run Migration
```bash
node scripts/migrate-s2-framework-separation.js
```
Adds 3 columns to `projects`:
- `project_template_id` (VARCHAR 36)
- `framework_template_id` (VARCHAR 36)
- `framework` (VARCHAR 64)

### Step 2: Copy Helper Functions
The seed script exports `generateFolderIndex` and `generateProjectRelIndex`. Either:
- `require()` them from `seed-templates.js` in your factory, OR
- Copy them directly into `projectFactory.js`

### Step 3: Update projectFactory.js
Replace your existing `makeDefaultFiles` and `makeProject` with the versions in `project-factory-update.js`.

**What changes:**
- Every folder gets an `INDEX.md` (REL seed card) instead of `.gitkeep`
- Root gets `PROJECT_REL_INDEX.md` (master graph document)
- Template-specific files (BUSINESS_MODEL_CANVAS, BUIDL_GUIDE, etc.) merged in
- Files passed to API and saved individually (triggering `ensureFileEntity`)

### Step 4: Update Backend API
Apply `api-projects-update.js` to your `api/projects.js` create handler.

**What changes:**
- Accepts `project_template_id`, `framework_template_id`, `framework` from POST body
- Stores them in `projects` table
- Injects them into REL entity metadata
- Ensures project-level tags in `rel_entity_tags`

### Step 5: Update Frontend Hooks
Apply `frontend-hooks-update.js` to:
- `useProjectBootstrap.js` (onboarding flow)
- `useProjectLifecycle.js` (main modal create flow)

**What changes:**
- Fetches both project_type and framework templates
- Merges: folders (union), files (project_type wins), phases (framework wins), tags (concat)
- Determines `frameworkKey` from framework template name
- Passes everything to `makeProject` and API

### Step 6: Update UI Components
Apply JSX snippets from `frontend-hooks-update.js` to:
- `OnboardingWizard.jsx` — add second dropdown for Framework
- `TheBrain.jsx` New Project modal — filter templates by category, add framework select

### Step 7: Run Seed Script
```bash
node scripts/seed-templates.js
```

Inserts/upserts all 8 templates with full configs and file contents.

---

## How REL Integration Works

### Every File Is a Graph Node
When `projectsApi.saveFile()` runs, your existing `ensureFileEntity()` fires. Every file now has YAML frontmatter:

```yaml
---
rel.type: Asset
rel.domain: guide
rel.tags: [business, canvas, strategy]
rel.status: active
---
```

**You need to enhance `ensureFileEntity()` to parse this frontmatter.**

```js
function parseRelFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const lines = match[1].split('\n');
  const meta = {};
  for (const line of lines) {
    const [key, ...rest] = line.split(':');
    if (key && rest.length) {
      const val = rest.join(':').trim();
      try { meta[key.trim()] = JSON.parse(val); }
      catch { meta[key.trim()] = val; }
    }
  }
  return meta;
}
```

Then in `ensureFileEntity()`:
1. Parse frontmatter → get `rel.type`, `rel.domain`, `rel.tags`
2. Use `rel.type` for `rel_entities.type` (fallback to 'Asset')
3. Use `rel.domain` for `rel_entities.domain`
4. Add `rel.tags` to `rel_entity_tags`
5. Parse `## Relationships` section for `rel_entity_links`

### Relationship Parsing
Every `INDEX.md` has a `## Relationships` section:

```markdown
## Relationships
- **part_of**::brain://project/my-proj-123
- **inputs_to**::brain://project/my-proj-123/system/INDEX.md
```

Parse with regex:
```js
const relRegex = /- \*\*([a-z_]+)\*\*::(brain:\/\/.*)/g;
let m;
while ((m = relRegex.exec(content)) !== null) {
  const relation = m[1];
  const targetUri = m[2];
  // Create rel_entity_links row
}
```

### The Master Graph
`PROJECT_REL_INDEX.md` at the project root contains:
- Full entity registry (every folder → URI)
- Relationship map table (who links to whom)
- AI pattern detection prompts
- Changelog

**The AI reads this one file to understand the entire project topology.**

---

## Folder / File Matrix

### Business
| Folder | Files |
|--------|-------|
| `system/` | INDEX.md, PROJECT_GUIDE.md, BUSINESS_MODEL_CANVAS.md |
| `project-artifacts/` | INDEX.md |
| `marketing/` | INDEX.md |
| `analytics/` | INDEX.md |
| `design-assets/` | INDEX.md |
| *(root)* | PROJECT_REL_INDEX.md |

### Creative
| Folder | Files |
|--------|-------|
| `system/` | INDEX.md, PROJECT_GUIDE.md, CONTENT_STRATEGY.md |
| `content-assets/` | INDEX.md |
| `design-assets/` | INDEX.md |
| `marketing/` | INDEX.md |
| `project-artifacts/` | INDEX.md |

### Research
| Folder | Files |
|--------|-------|
| `system/` | INDEX.md, PROJECT_GUIDE.md, RESEARCH_NOTES.md |
| `research/` | INDEX.md |
| `analytics/` | INDEX.md |
| `content-assets/` | INDEX.md |
| `project-artifacts/` | INDEX.md |

### Learning
| Folder | Files |
|--------|-------|
| `system/` | INDEX.md, PROJECT_GUIDE.md, LEARNING_PLAN.md |
| `code-modules/` | INDEX.md |
| `content-assets/` | INDEX.md |
| `tools/` | INDEX.md |
| `research/` | INDEX.md |

### Blank
| Folder | Files |
|--------|-------|
| `system/` | INDEX.md, PROJECT_GUIDE.md |

### BUIDL (adds to any project type)
| Folder | Files |
|--------|-------|
| `framework/` | INDEX.md, BUIDL_GUIDE.md, BOOTSTRAP_CHECKLIST.md |

### Agile (adds to any project type)
| Folder | Files |
|--------|-------|
| `framework/` | INDEX.md, AGILE_GUIDE.md, SPRINT_TEMPLATE.md |

### Scrum (adds to any project type)
| Folder | Files |
|--------|-------|
| `framework/` | INDEX.md, SCRUM_GUIDE.md, SCRUM_BOARD.md |

---

## Merge Rules

| Aspect | Rule |
|--------|------|
| **Folders** | Union of both configs. Every folder gets INDEX.md |
| **Files** | Framework files first, project_type overrides on collision |
| **Phases** | Framework phases win if framework selected. Else project_type. Else fallback |
| **Tags** | Concatenated, deduplicated. Applied to project REL entity |
| **Framework key** | Slugified framework template name (buidl, agile, scrum) |

---

## Fallback Phases

When no framework and no project phases:
```
PLANNING_RESEARCH → IN_PROGRESS → REVIEW → DONE
```

---

## Verification Checklist

- [ ] Migration ran successfully (3 new columns exist)
- [ ] Seed script ran (8 templates in DB)
- [ ] Onboarding shows 2 dropdowns (Project Type + Framework)
- [ ] TheBrain modal shows filtered lists
- [ ] Phase dropdown updates dynamically
- [ ] Creating Business + BUIDL creates 6 folders + 5 files + root index
- [ ] Every folder has INDEX.md with REL frontmatter
- [ ] Root has PROJECT_REL_INDEX.md with graph overview
- [ ] `ensureFileEntity` parses frontmatter and creates REL entities
- [ ] `ensureFileEntity` parses Relationships section and creates links
- [ ] Project REL entity has metadata with project_template, framework_template, framework
- [ ] Old projects still load (NULL new columns = harmless)
- [ ] No console errors during creation

---

## What the AI Can Now Do

1. **Gap Analysis** — Compare marketing/ claims with analytics/ data
2. **Velocity Check** — Count files per folder per week, flag stagnation
3. **Relationship Health** — Find orphaned files, broken brain:// links
4. **Phase Alignment** — Check if work matches current framework phase
5. **Insight Extraction** — Summarize l2_insight across folders, surface contradictions
6. **Cross-Project Learning** — Compare BUSINESS_MODEL_CANVAS.md across projects

---

## Troubleshooting

**Q: `generateFolderIndex` is not found**
A: Either require it from seed-templates.js or copy the function directly into projectFactory.js

**Q: Frontmatter not parsing**
A: Ensure `ensureFileEntity` uses regex `/^---\n([\s\S]*?)\n---/` to grab YAML block

**Q: Framework dropdown empty**
A: Run seed script. Check `templates.category = 'framework'` in DB.

**Q: Old projects break**
A: They won't — new columns are nullable. Frontend handles `null` framework gracefully.

---

## Next Steps (Post-Implementation)

1. **Enhance `ensureFileEntity`** to parse frontmatter + relationships (the magic)
2. **Build AI agent** that reads `PROJECT_REL_INDEX.md` for project context
3. **Add Kanban/Scrumban** later when UI has board elements
4. **Add more project types** by inserting new template rows

---

*Generated for the-brain-2 | S2 Framework Separation*
