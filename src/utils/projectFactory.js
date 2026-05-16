// ── MANIFEST + PROJECT FACTORY ────────────────────────────────
// Extracted from TheBrain.jsx

import { BUIDL_VERSION, STANDARD_FOLDERS } from './constants.js';

// Helper: current ISO timestamp
function now() {
  return new Date().toISOString();
}

// ─────────────────────────────────────────────────────────────
// REL INDEX GENERATORS (from seed-templates)
// ─────────────────────────────────────────────────────────────

/**
 * Generates a folder INDEX.md content string.
 */
function generateFolderIndex(
  folderId,
  projectName,
  projectId,
  projectType,
  framework,
  phase = 'planning',
  allFolders
) {
  const domainMap = {
    system: 'guide',
    framework: 'framework',
    'code-modules': 'code',
    'design-assets': 'design',
    'content-assets': 'content',
    marketing: 'marketing',
    analytics: 'analytics',
    'project-artifacts': 'artifact',
    tools: 'tool',
    research: 'research',
  };

  const purposeMap = {
    system:
      'Central nervous system. Strategy, configuration, and project-wide decisions.',
    framework: 'Methodology backbone. How we work, not what we build.',
    'code-modules':
      'Implementation. Code, scripts, technical work, integrations.',
    'design-assets': 'Visual assets. Mockups, logos, UI/UX, brand identity.',
    'content-assets':
      'Written and media content. Copy, scripts, documentation.',
    marketing: 'Go-to-market. Outreach, ads, social, email, positioning.',
    analytics: 'Data and metrics. Scoreboard, reports, conversion tracking.',
    'project-artifacts':
      'Deliverables and exports. Builds, releases, shipped work.',
    tools: 'Utilities and helpers. Scripts, configs, dev tools.',
    research: 'Raw research and evidence. Sources, interviews, findings.',
  };

  const scopeDo = {
    system: ['Business model, project guides, configs, decisions'],
    framework: [
      'Framework guides, checklists, phase definitions, process templates',
    ],
    'code-modules': ['Source code, scripts, APIs, technical implementations'],
    'design-assets': ['Mockups, logos, graphics, UI files, brand visuals'],
    'content-assets': ['Blog posts, video scripts, documentation, copy'],
    marketing: ['Ad copy, social content, email sequences, brand positioning'],
    analytics: ['Metrics dashboards, reports, A/B results, user data'],
    'project-artifacts': [
      'Shipped builds, releases, exports, final deliverables',
    ],
    tools: ['Dev tools, automation scripts, utility configs'],
    research: [
      'Market research, competitor analysis, user interviews, sources',
    ],
  };

  const scopeDont = {
    system: [
      'Raw code → code-modules/',
      'Marketing copy → marketing/',
      'Design files → design-assets/',
    ],
    framework: [
      'Project-specific docs → system/',
      'Deliverables → project-artifacts/',
    ],
    'code-modules': ['Strategy docs → system/', 'Marketing copy → marketing/'],
    'design-assets': ['Written copy → content-assets/', 'Code → code-modules/'],
    'content-assets': [
      'Design files → design-assets/',
      'Analytics → analytics/',
    ],
    marketing: [
      'Raw design files → design-assets/',
      'Performance data → analytics/',
    ],
    analytics: ['Raw materials → marketing/', 'Implementation → code-modules/'],
    'project-artifacts': [
      'Work-in-progress → code-modules/',
      'Strategy → system/',
    ],
    tools: ['Project docs → system/', 'Deliverables → project-artifacts/'],
    research: ['Final strategy → system/', 'Implementation → code-modules/'],
  };

  const rels = [];
  rels.push(`- **part_of**::brain://project/${projectId}`);

  if (folderId === 'research') {
    rels.push(`- **inputs_to**::brain://project/${projectId}/system/INDEX.md`);
  }
  if (folderId === 'system') {
    rels.push(`- **informs**::brain://project/${projectId}/framework/INDEX.md`);
    rels.push(
      `- **relates_to**::brain://project/${projectId}/analytics/INDEX.md`
    );
  }
  if (folderId === 'framework') {
    rels.push(`- **guides**::brain://project/${projectId}/system/INDEX.md`);
    rels.push(
      `- **relates_to**::brain://project/${projectId}/project-artifacts/INDEX.md`
    );
  }
  if (folderId === 'code-modules') {
    rels.push(
      `- **outputs**::brain://project/${projectId}/project-artifacts/INDEX.md`
    );
    rels.push(
      `- **supported_by**::brain://project/${projectId}/tools/INDEX.md`
    );
  }
  if (folderId === 'design-assets') {
    rels.push(
      `- **inputs_to**::brain://project/${projectId}/marketing/INDEX.md`
    );
  }
  if (folderId === 'content-assets') {
    rels.push(
      `- **inputs_to**::brain://project/${projectId}/marketing/INDEX.md`
    );
  }
  if (folderId === 'marketing') {
    rels.push(
      `- **generates**::brain://project/${projectId}/analytics/INDEX.md`
    );
  }
  if (folderId === 'analytics') {
    rels.push(`- **tracks**::brain://project/${projectId}`);
  }
  if (folderId === 'tools') {
    rels.push(
      `- **supports**::brain://project/${projectId}/code-modules/INDEX.md`
    );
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
function generateProjectRelIndex(
  projectName,
  projectId,
  projectType,
  framework,
  phase = 'planning',
  allFolders
) {
  const domainMap = {
    system: 'guide',
    framework: 'framework',
    'code-modules': 'code',
    'design-assets': 'design',
    'content-assets': 'content',
    marketing: 'marketing',
    analytics: 'analytics',
    'project-artifacts': 'artifact',
    tools: 'tool',
    research: 'research',
  };
  const folderRows = allFolders
    .map((f) => {
      return `| ${f} | brain://project/${projectId}/${f}/INDEX.md | Asset | ${domainMap[f] || 'general'} |`;
    })
    .join('\n');

  const relRows = [];
  if (allFolders.includes('research'))
    relRows.push(
      `| research/INDEX.md | inputs_to | system/INDEX.md | Research informs strategy |`
    );
  if (allFolders.includes('system'))
    relRows.push(
      `| system/INDEX.md | informs | framework/INDEX.md | Strategy informs methodology |`
    );
  if (allFolders.includes('framework'))
    relRows.push(
      `| framework/INDEX.md | guides | system/INDEX.md | Methodology guides project |`
    );
  if (
    allFolders.includes('code-modules') &&
    allFolders.includes('project-artifacts')
  ) {
    relRows.push(
      `| code-modules/INDEX.md | outputs | project-artifacts/INDEX.md | Code produces deliverables |`
    );
  }
  if (
    allFolders.includes('design-assets') &&
    allFolders.includes('marketing')
  ) {
    relRows.push(
      `| design-assets/INDEX.md | inputs_to | marketing/INDEX.md | Design feeds marketing |`
    );
  }
  if (
    allFolders.includes('content-assets') &&
    allFolders.includes('marketing')
  ) {
    relRows.push(
      `| content-assets/INDEX.md | inputs_to | marketing/INDEX.md | Content feeds marketing |`
    );
  }
  if (allFolders.includes('marketing') && allFolders.includes('analytics')) {
    relRows.push(
      `| marketing/INDEX.md | generates | analytics/INDEX.md | Marketing produces data |`
    );
  }
  if (allFolders.includes('analytics')) {
    relRows.push(
      `| analytics/INDEX.md | tracks | brain://project/${projectId} | Metrics track project health |`
    );
  }
  if (allFolders.includes('tools') && allFolders.includes('code-modules')) {
    relRows.push(
      `| tools/INDEX.md | supports | code-modules/INDEX.md | Tools support development |`
    );
  }

  return `---
rel.type: Note
rel.domain: project_index
rel.tags: [master-index, ${projectType.toLowerCase()}, ${framework ? framework.toLowerCase() : 'none'}, ${phase.toLowerCase()}]
rel.status: active
---

# 🔗 PROJECT REL INDEX: ${projectName}

> **URI:** brain://project/${projectId}
> **Created:** ${now().slice(0, 10)}
> **Type:** ${projectType} + ${framework || 'No Framework'}
> **Current Phase:** ${phase}

---

## 📊 Graph Overview

\`\`\`
Project (${projectName})
${allFolders.map((f) => `├── ${f}/ [${f.replace(/-/g, ' ')}] → see INDEX.md`).join('\n')}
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
| ${now().slice(0, 10)} | Project created | ${phase} |
`;
}

// ─────────────────────────────────────────────────────────────
// MANIFEST + HEALTH (unchanged)
// ─────────────────────────────────────────────────────────────

export const makeManifest = (p) => ({
  buidl_version: BUIDL_VERSION,
  id: p.id,
  name: p.name,
  emoji: p.emoji || '📁',
  phase: p.phase || 'BOOTSTRAP',
  status: p.status || 'active',
  priority: p.priority || 1,
  revenue_ready: p.revenueReady || false,
  income_target: p.incomeTarget || 0,
  momentum: p.momentum || 3,
  last_touched: p.lastTouched || new Date().toISOString().slice(0, 7),
  desc: p.desc || '',
  next_action: p.nextAction || '',
  blockers: p.blockers || [],
  tags: p.tags || [],
  skills: p.skills || ['dev', 'strategy'],
  custom_folders: (p.customFolders || []).map((f) => ({
    id: f.id,
    label: f.label,
    icon: f.icon || '📁',
    desc: f.desc || '',
  })),
  integrations: p.integrations || {},
  created: p.created || new Date().toISOString(),
  exported: new Date().toISOString(),
});

export const calcHealth = (p) => {
  const nowDate = new Date(),
    last = new Date((p.lastTouched || '2025-01') + '-01');
  const days = Math.floor((nowDate - last) / (1000 * 60 * 60 * 24));
  let s = 100;
  s -= Math.min(40, days * 0.5);
  s -= (p.blockers || []).length * 8;
  s -= (5 - (p.momentum || 3)) * 6;
  if (p.status === 'paused') s -= 15;
  if (p.status === 'stalled') s -= 20;
  return Math.max(0, Math.round(s));
};

// ─────────────────────────────────────────────────────────────
// FILE FACTORY
// ─────────────────────────────────────────────────────────────

export const makeDefaultFiles = (
  name,
  projectId,
  phase,
  templateConfig = null
) => {
  // Determine folders: use templateConfig.folders + any derived from file paths
  let folders = templateConfig?.folders || ['system'];
  if (templateConfig?.files) {
    const pathFolders = Object.keys(templateConfig.files)
      .map((path) => path.split('/')[0])
      .filter(Boolean);
    folders = [...new Set([...folders, ...pathFolders])];
  }
  const allFolders = [...new Set(folders)];
  const projectType = templateConfig?.projectType || 'Blank';
  const framework = templateConfig?.framework || null;

  const files = {};

  // Generate INDEX.md for all folders
  for (const folderId of allFolders) {
    files[`${folderId}/INDEX.md`] = generateFolderIndex(
      folderId,
      name,
      projectId,
      projectType,
      framework,
      phase,
      allFolders
    );
  }

  // Root project REL index
  files['PROJECT_REL_INDEX.md'] = generateProjectRelIndex(
    name,
    projectId,
    projectType,
    framework,
    phase,
    allFolders
  );

  // Merge template-specific files (project_type wins on collision)
  if (templateConfig?.files) {
    Object.assign(files, templateConfig.files);
  }

  return files;
};

export const makeProject = (
  id,
  name,
  emoji = '📁',
  phase = 'BOOTSTRAP',
  status = 'active',
  priority = 1,
  revenueReady = false,
  desc = '',
  nextAction = '',
  blockers = [],
  tags = [],
  momentum = 3,
  lastTouched = null,
  incomeTarget = 0,
  skills = [],
  customFolders = [],
  templateConfig = null
) => {
  // Build file set
  const baseFiles = makeDefaultFiles(name, id, phase, templateConfig);

  const files = {
    ...baseFiles,
    'manifest.json': JSON.stringify(
      makeManifest({
        id,
        name,
        emoji,
        phase,
        status,
        priority,
        revenueReady,
        incomeTarget,
        momentum,
        lastTouched,
        desc,
        nextAction,
        blockers,
        tags,
        skills,
        customFolders,
      }),
      null,
      2
    ),
  };

  // Add .gitkeep for any custom folders (user-added beyond template)
  if (customFolders && customFolders.length > 0) {
    customFolders.forEach((f) => {
      files[`${f.id}/.gitkeep`] = '';
    });
  }

  // Choose activeFile: prefer system/PROJECT_GUIDE.md if present
  let activeFile = 'PROJECT_OVERVIEW.md';
  if (files['system/PROJECT_GUIDE.md']) {
    activeFile = 'system/PROJECT_GUIDE.md';
  } else {
    const firstMd = Object.keys(files).find((p) => p.endsWith('.md'));
    if (firstMd) activeFile = firstMd;
  }

  const p = {
    id,
    name,
    emoji,
    phase,
    status,
    priority,
    revenueReady,
    desc,
    nextAction,
    blockers,
    tags,
    momentum,
    lastTouched,
    incomeTarget,
    skills: skills.length ? skills : ['dev', 'strategy'],
    customFolders,
    integrations: {},
    files,
    activeFile,
    created: new Date().toISOString(),
    health: 100, // temporary, will be overwritten below
  };
  p.health = calcHealth(p);

  // Add new template linkage fields
  p.project_template_id = templateConfig?.projectTemplateId || null;
  p.framework_template_id = templateConfig?.frameworkTemplateId || null;
  p.framework = templateConfig?.frameworkKey || null;

  return p;
};
