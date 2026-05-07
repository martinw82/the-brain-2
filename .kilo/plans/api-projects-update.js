/**
 * ============================================================
 * API PROJECTS UPDATE (api/projects.js)
 * ============================================================
 * Apply to your POST /api/projects?action=create handler
 * ============================================================
 */

// In your create-project handler, destructure these from req.body:
const {
  id, name, emoji, phase, status, priority, pinned,
  description, nextAction, tags, targetHours, month,
  progress, areas, goals, files,
  // NEW:
  project_template_id,
  framework_template_id,
  framework,
} = req.body;

// INSERT into projects table — include new columns:
const insertSql = `
  INSERT INTO projects (
    id, name, emoji, phase, status, priority, pinned,
    description, next_action, tags, target_hours, month,
    progress, areas, goals, user_id,
    project_template_id, framework_template_id, framework,
    created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

await db.query(insertSql, [
  id, name, emoji, phase, status, priority, pinned,
  description, nextAction, JSON.stringify(tags || []), targetHours, month,
  progress, JSON.stringify(areas || []), JSON.stringify(goals || []), auth.userId,
  project_template_id || null,
  framework_template_id || null,
  framework || null,
  now, now,
]);

// REL entity metadata — include template lineage:
const relMetadata = JSON.stringify({
  phase,
  framework: framework || null,
  owner: auth.userId,
  from_ui: true,
  project_template: project_template_id || null,
  framework_template: framework_template_id || null,
});

await db.query(
  `INSERT INTO rel_entities (id, type, domain, name, uri, metadata, status, created_at)
   VALUES (?, 'Note', 'project', ?, ?, ?, 'active', ?)`,
  [generateUuid(), name, `brain://project/${id}`, relMetadata, now]
);

// REL tags for project entity:
const allTags = [...(tags || [])];
if (framework) allTags.push(framework.toLowerCase());
for (const tag of [...new Set(allTags)]) {
  await db.query(
    `INSERT INTO rel_entity_tags (id, entity_id, tag, created_at) VALUES (?, ?, ?, ?)`,
    [generateUuid(), relEntityId, tag, now]
  );
}

// Save files — ensureFileEntity handles per-file REL parsing:
if (files && typeof files === 'object') {
  for (const [path, content] of Object.entries(files)) {
    await projectsApi.saveFile(id, path, content);
  }
}
