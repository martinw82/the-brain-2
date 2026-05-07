import 'dotenv/config';
import mysql from 'mysql2/promise';

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '4000'),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'the_brain',
  ssl: { rejectUnauthorized: true },
});

const [migrations] = await db.query('SELECT version, name FROM schema_migrations ORDER BY version DESC LIMIT 10');
console.log('=== Last 10 Migrations ===');
for (const m of migrations) {
  console.log(`v${m.version} ${m.name}`);
}

const [cols] = await db.query('SHOW COLUMNS FROM rel_entities');
console.log(`\n=== rel_entities columns (${cols.length}) ===`);
console.log(cols.map(c => c.Field).join(', '));

const [missing] = await db.query("SHOW TABLES LIKE 'workflow_steps'");
console.log(`\nworkflow_steps exists? ${missing.length > 0 ? 'YES — PROBLEM' : 'NO — correct'}`);

await db.end();
