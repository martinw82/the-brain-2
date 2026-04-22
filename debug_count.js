// Quick debug test
const { getPendingCount } = require('./src/synthesisWorker.js');

const mysql = require('mysql2/promise');

async function test() {
  const db = await mysql.createConnection({
    host: '127.0.0.1',
    port: 4000,
    user: 'root',
    password: '',
    database: 'the_brain'
  });
  
  const count = await getPendingCount(db);
  console.log('Count from getPendingCount:', count);
  
  // Also try direct query
  const [rows] = await db.execute(
    'SELECT COUNT(*) as count FROM rel_entities WHERE status_detail = ?',
    ['pending_synthesis']
  );
  console.log('Direct query result:', rows[0].count);
  
  await db.end();
}

test().catch(console.error);