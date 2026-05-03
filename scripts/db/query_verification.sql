-- ============================================================
-- Query 1: 5 most recent tasks for project 7741b175-9f38-42f8-b515-bdeb1a7f4023
-- ============================================================

SELECT 
  id,
  title,
  status,
  created_at
FROM tasks
WHERE project_id = '7741b175-9f38-42f8-b515-bdeb1a7f4023'
ORDER BY created_at DESC
LIMIT 5;

-- ============================================================
-- Query 2: Check rel_entities for those task IDs
-- ============================================================

SELECT 
  t.id as task_id,
  t.title as task_title,
  t.status as task_status,
  r.uri,
  r.type,
  r.status as rel_status,
  r.metadata
FROM tasks t
LEFT JOIN rel_entities r ON r.uri = CONCAT('task:', t.id)
WHERE t.project_id = '7741b175-9f38-42f8-b515-bdeb1a7f4023'
ORDER BY t.created_at DESC
LIMIT 5;

-- ============================================================
-- Query 3: Total counts comparison
-- ============================================================

SELECT 
  (SELECT COUNT(*) FROM tasks) as total_tasks,
  (SELECT COUNT(*) FROM rel_entities WHERE type = 'Task') as total_task_rel_entities,
  (SELECT COUNT(*) FROM rel_entities WHERE type = 'Task' AND uri LIKE 'task:%') as total_task_rel_entities_colon_format,
  (SELECT COUNT(*) FROM tasks t 
   LEFT JOIN rel_entities r ON r.uri = CONCAT('task:', t.id) 
   WHERE r.id IS NULL) as tasks_without_rel_entity;

-- ============================================================
-- Query 4: Detailed analysis - which tasks are missing rel_entities?
-- ============================================================

SELECT 
  t.id,
  t.title,
  t.status,
  t.created_at
FROM tasks t
LEFT JOIN rel_entities r ON r.uri = CONCAT('task:', t.id)
WHERE r.id IS NULL
ORDER BY t.created_at DESC
LIMIT 20;
