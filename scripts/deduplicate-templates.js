import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function deduplicate() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  console.log('Connected to database.');

  // Show total and distinct counts
  const [stats] = await connection.execute(
    `SELECT COUNT(*) as total, COUNT(DISTINCT name) as unique_names FROM templates`
  );
  console.log(
    `Templates total: ${stats[0].total}, unique names: ${stats[0].unique_names}`
  );

  // Find duplicate template names (by name only)
  const [duplicates] = await connection.execute(`
    SELECT name, COUNT(*) as cnt
    FROM templates
    GROUP BY name
    HAVING cnt > 1
  `);
  console.log(`Found ${duplicates.length} duplicate name groups`);

  let totalDeleted = 0;
  for (const dup of duplicates) {
    const name = dup.name;
    // Get all ids for this name ordered by most recent first (updated_at DESC, then created_at, then id)
    const [rows] = await connection.execute(
      `SELECT id FROM templates WHERE name = ? ORDER BY updated_at DESC, created_at DESC, id DESC`,
      [name]
    );
    if (rows.length === 0) continue;

    // Keep the first (most recent), delete the rest
    const toDelete = rows.slice(1).map((r) => r.id);
    if (toDelete.length > 0) {
      const placeholders = toDelete.map(() => '?').join(',');
      await connection.execute(
        `DELETE FROM templates WHERE id IN (${placeholders})`,
        toDelete
      );
      totalDeleted += toDelete.length;
      console.log(
        `Name: "${name}" - kept 1, deleted ${toDelete.length} duplicates`
      );
    }
  }

  await connection.end();
  console.log(`Deduplication complete. Total deleted: ${totalDeleted}`);
}

deduplicate().catch((err) => {
  console.error('Deduplication failed:', err);
  process.exit(1);
});
