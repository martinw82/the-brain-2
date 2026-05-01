-- Get all tasks with required columns
SELECT id, title, project_id, assignee_id, assignee_type, status
FROM tasks
ORDER BY created_at DESC;

-- Get the summary counts
SELECT
  COUNT(*) as total_tasks,
  COUNT(CASE WHEN project_id = '7741b175-9f38-42f8-b515-bdeb1a7f4023' THEN 1 END) as count_target_project,
  COUNT(CASE WHEN project_id IS NULL OR project_id != '7741b175-9f38-42f8-b515-bdeb1a7f4023' THEN 1 END) as count_other_projects
FROM tasks;
