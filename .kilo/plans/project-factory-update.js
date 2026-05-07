/**
 * ============================================================
 * PROJECT FACTORY UPDATE
 * ============================================================
 * Drop this into your existing src/utils/projectFactory.js
 * ============================================================
 */

const { generateFolderIndex, generateProjectRelIndex } = require('../../scripts/seed-templates');
// ^ adjust path, or copy functions directly

function makeDefaultFiles(name, id, projectType, framework, phase, templateConfig = null) {
  const files = {};
  const folders = templateConfig?.folders || ['system'];
  const allFolders = [...new Set(folders)];

  // 1. Generate folder INDEX.md for every folder
  for (const folderId of allFolders) {
    files[`${folderId}/INDEX.md`] = generateFolderIndex(
      folderId, name, id, projectType, framework, phase, allFolders
    );
  }

  // 2. Generate root PROJECT_REL_INDEX.md
  files['PROJECT_REL_INDEX.md'] = generateProjectRelIndex(
    name, id, projectType, framework, phase, allFolders
  );

  // 3. Merge template-specific files (project_type wins on collision)
  if (templateConfig?.files) {
    Object.assign(files, templateConfig.files);
  }

  return files;
}

function makeProject(
  id, name, emoji, phase, status, priority, pinned,
  description, nextAction, tags, defaultTags, targetHours,
  month, progress, areas, goals, templateConfig = null
) {
  const projectType = templateConfig?.projectType || 'Blank';
  const framework = templateConfig?.framework || null;

  const files = makeDefaultFiles(name, id, projectType, framework, phase, templateConfig);

  return {
    id, name, emoji, phase, status, priority, pinned,
    description, nextAction,
    tags: [...(tags || []), ...(defaultTags || [])],
    targetHours, month, progress, areas, goals, files,
    project_template_id: templateConfig?.projectTemplateId || null,
    framework_template_id: templateConfig?.frameworkTemplateId || null,
    framework: templateConfig?.frameworkKey || null,
  };
}

module.exports = { makeDefaultFiles, makeProject };
