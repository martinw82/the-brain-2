import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const {
  DB_HOST,
  DB_PORT,
  DB_USER,
  DB_PASSWORD,
  DB_NAME,
  DB_SSL
} = process.env;

async function runQueries() {
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: parseInt(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    ssl: DB_SSL === 'true' ? { rejectUnauthorized: true } : false
  });

  console.log('✅ Connected to TiDB database\n');

  // Query 1: 5 most recent tasks for project
  console.log('═'.repeat(80));
  console.log('QUERY 1: 5 most recent tasks for project 7741b175-9f38-42f8-b515-bdeb1a7f4023');
  console.log('═'.repeat(80));
  const [recentTasks] = await connection.execute(`
    SELECT id, title, status, created_at
    FROM tasks
    WHERE project_id = ?
    ORDER BY created_at DESC
    LIMIT 5
  `, ['7741b175-9f38-42f8-b515-bdeb1a7f4023']);
  console.table(recentTasks);

  // Query 2: Check rel_entities for those task IDs
  console.log('\n' + '═'.repeat(80));
  console.log('QUERY 2: Check rel_entities for those task IDs (with LEFT JOIN)');
  console.log('═'.repeat(80));
  const [relCheck] = await connection.execute(`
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
    WHERE t.project_id = ?
    ORDER BY t.created_at DESC
    LIMIT 5
  `, ['7741b175-9f38-42f8-b515-bdeb1a7f4023']);
  console.table(relCheck);

  // Query 3: Total counts
  console.log('\n' + '═'.repeat(80));
  console.log('QUERY 3: Total counts comparison');
  console.log('═'.repeat(80));
  const [counts] = await connection.execute(`
    SELECT 
      (SELECT COUNT(*) FROM tasks) as total_tasks,
      (SELECT COUNT(*) FROM rel_entities WHERE type = 'Task') as total_task_rel_entities,
      (SELECT COUNT(*) FROM rel_entities WHERE type = 'Task' AND uri LIKE 'task:%') as total_task_rel_entities_colon_format,
      (SELECT COUNT(*) FROM tasks t 
       LEFT JOIN rel_entities r ON r.uri = CONCAT('task:', t.id) 
       WHERE r.uri IS NULL) as tasks_without_rel_entity
  `);
  console.table(counts);

  // Query 4: Tasks missing rel_entities
  console.log('\n' + '═'.repeat(80));
  console.log('QUERY 4: Tasks missing rel_entities (up to 20)');
  console.log('═'.repeat(80));
  const [missing] = await connection.execute(`
    SELECT t.id, t.title, t.status, t.created_at, t.project_id
    FROM tasks t
    LEFT JOIN rel_entities r ON r.uri = CONCAT('task:', t.id)
    WHERE r.uri IS NULL
    ORDER BY t.created_at DESC
    LIMIT 20
  `);
  console.table(missing);

  await connection.end();
  console.log('\n✅ Database connection closed');
}

runQueries().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
