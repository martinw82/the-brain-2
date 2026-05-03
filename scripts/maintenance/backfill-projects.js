import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function backfill() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'the_brain',
    ssl: { rejectUnauthorized: true }
  });

  // Find projects without rel_entities entry
  const [missing] = await db.execute(`
    SELECT p.id, p.name, p.description
    FROM projects p
    LEFT JOIN rel_entities re ON re.uri = CONCAT('brain://project/', p.id) AND re.type = 'Project'
    WHERE re.uri IS NULL
  `);
  console.log(`Found ${missing.length} projects without REL entity`);

  for (const p of missing) {
    const uri = `brain://project/${p.id}`;
    const l0_raw = p.description || '';
    const l1_summary = (p.description || '').substring(0, 180) || '';
    const metadata = JSON.stringify({
      from_backfill: true,
      backfilled_at: new Date().toISOString()
    });
    try {
      await db.execute(
        `INSERT INTO rel_entities (uri, name, type, status, l0_raw, l1_summary, metadata)
         VALUES (?, ?, 'Project', 'complete', ?, ?, ?)`,
        [uri, p.name, l0_raw, l1_summary, metadata]
      );
      console.log(`  ✓ Created rel entity for project ${p.name} (${p.id})`);
    } catch (e) {
      console.error(`  ✗ Failed for ${p.id}:`, e.message);
    }
  }

  await db.end();
}
backfill().catch(console.error);
