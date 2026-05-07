/**
 * ============================================================
 * FRONTEND HOOKS UPDATE
 * ============================================================
 * Apply to useProjectBootstrap.js and useProjectLifecycle.js
 * ============================================================
 */

// ── useProjectBootstrap.js — handleOnboardingCreateProject ──

async function handleOnboardingCreateProject(data) {
  const { name, projectTemplateId, frameworkTemplateId, areaId, goalId } = data;

  const projectTemplate = templates.find(t => t.id === projectTemplateId);
  const frameworkTemplate = frameworkTemplateId ? templates.find(t => t.id === frameworkTemplateId) : null;

  // Merge configs
  const mergedFolders = [
    ...(projectTemplate?.config?.folders || []),
    ...(frameworkTemplate?.config?.folders || []),
  ];
  const allFolders = [...new Set(mergedFolders)];

  const mergedFiles = {
    ...(frameworkTemplate?.config?.files || {}),
    ...(projectTemplate?.config?.files || {}), // project_type wins on collision
  };

  const mergedPhases = frameworkTemplate?.config?.phases?.length
    ? frameworkTemplate.config.phases
    : projectTemplate?.config?.phases?.length
      ? projectTemplate.config.phases
      : ['PLANNING_RESEARCH', 'IN_PROGRESS', 'REVIEW', 'DONE'];

  const mergedTags = [
    ...(frameworkTemplate?.config?.default_tags || []),
    ...(projectTemplate?.config?.default_tags || []),
  ];

  const frameworkKey = frameworkTemplate
    ? frameworkTemplate.name.toLowerCase().replace(/\s+/g, '-')
    : null;

  const phase = mergedPhases[0] || 'PLANNING_RESEARCH';

  const templateConfig = {
    folders: allFolders,
    files: mergedFiles,
    phases: mergedPhases,
    default_tags: [...new Set(mergedTags)],
    projectType: projectTemplate?.name || 'Blank',
    framework: frameworkTemplate?.name || null,
    frameworkKey,
    projectTemplateId: projectTemplateId || null,
    frameworkTemplateId: frameworkTemplateId || null,
  };

  const proj = makeProject(
    generateId(), name, emoji || '📁', phase, 'active', 1, false,
    desc || '', 'Run Bootstrap Protocol → define scope with agents',
    [], [...new Set(mergedTags)], 3,
    new Date().toISOString().slice(0, 7), 0,
    areaId ? [areaId] : [], goalId ? [goalId] : [],
    templateConfig
  );

  const payload = {
    ...proj,
    project_template_id: projectTemplateId || null,
    framework_template_id: frameworkTemplateId || null,
    framework: frameworkKey,
  };

  await projectsApi.create(payload);

  for (const [path, content] of Object.entries(proj.files)) {
    await projectsApi.saveFile(proj.id, path, content);
  }

  return proj;
}

// ── useProjectLifecycle.js — createProject (main modal) ──

async function createProject(formData) {
  const { name, projectTemplateId, frameworkTemplateId, areaId } = formData;

  const projectTemplate = templates.find(t => t.id === projectTemplateId);
  const frameworkTemplate = frameworkTemplateId ? templates.find(t => t.id === frameworkTemplateId) : null;

  const mergedFolders = [
    ...(projectTemplate?.config?.folders || []),
    ...(frameworkTemplate?.config?.folders || []),
  ];
  const allFolders = [...new Set(mergedFolders)];

  const mergedFiles = {
    ...(frameworkTemplate?.config?.files || {}),
    ...(projectTemplate?.config?.files || {}),
  };

  const mergedPhases = frameworkTemplate?.config?.phases?.length
    ? frameworkTemplate.config.phases
    : projectTemplate?.config?.phases?.length
      ? projectTemplate.config.phases
      : ['PLANNING_RESEARCH', 'IN_PROGRESS', 'REVIEW', 'DONE'];

  const mergedTags = [
    ...(frameworkTemplate?.config?.default_tags || []),
    ...(projectTemplate?.config?.default_tags || []),
  ];

  const frameworkKey = frameworkTemplate
    ? frameworkTemplate.name.toLowerCase().replace(/\s+/g, '-')
    : null;

  const phase = mergedPhases[0] || 'PLANNING_RESEARCH';

  const templateConfig = {
    folders: allFolders,
    files: mergedFiles,
    phases: mergedPhases,
    default_tags: [...new Set(mergedTags)],
    projectType: projectTemplate?.name || 'Blank',
    framework: frameworkTemplate?.name || null,
    frameworkKey,
    projectTemplateId: projectTemplateId || null,
    frameworkTemplateId: frameworkTemplateId || null,
  };

  const proj = makeProject(
    generateId(), name, emoji, phase, 'active', 1, false,
    description, nextAction, [], [...new Set(mergedTags)],
    3, new Date().toISOString().slice(0, 7), 0,
    areaId ? [areaId] : [], [],
    templateConfig
  );

  const payload = {
    ...proj,
    project_template_id: projectTemplateId || null,
    framework_template_id: frameworkTemplateId || null,
    framework: frameworkKey,
  };

  await projectsApi.create(payload);

  for (const [path, content] of Object.entries(proj.files)) {
    await projectsApi.saveFile(proj.id, path, content);
  }

  return proj;
}

// ── TheBrain.jsx — Template Selectors ──

const projectTypeTemplates = templates.filter(t => t.category === 'project_type');
const frameworkTemplates = templates.filter(t => t.category === 'framework');

// Project Template dropdown
<select
  value={newProjForm.projectTemplateId}
  onChange={e => setNewProjForm({ ...newProjForm, projectTemplateId: e.target.value })}
>
  <option value="">Select Project Type...</option>
  {projectTypeTemplates.map(t => (
    <option key={t.id} value={t.id}>{t.icon} {t.name}</option>
  ))}
</select>

// Framework dropdown
<select
  value={newProjForm.frameworkTemplateId}
  onChange={e => setNewProjForm({ ...newProjForm, frameworkTemplateId: e.target.value })}
>
  <option value="">None / Custom</option>
  {frameworkTemplates.map(t => (
    <option key={t.id} value={t.id}>{t.icon} {t.name}</option>
  ))}
</select>

// Phase dropdown (dynamic)
const phaseOptions = (() => {
  const fw = frameworkTemplates.find(t => t.id === newProjForm.frameworkTemplateId);
  const pt = projectTypeTemplates.find(t => t.id === newProjForm.projectTemplateId);
  if (fw?.config?.phases?.length) return fw.config.phases;
  if (pt?.config?.phases?.length) return pt.config.phases;
  return ['PLANNING_RESEARCH', 'IN_PROGRESS', 'REVIEW', 'DONE'];
})();

<select value={newProjForm.phase} onChange={...}>
  {phaseOptions.map(p => <option key={p} value={p}>{p}</option>)}
</select>
