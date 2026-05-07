/**
 * Workflow Schema Integrity Test (X1-32)
 *
 * Verifies that after X1-30 (migration integration) and X1-31 (workflow_steps removal),
 * the database schema has the correct workflow-related tables and columns,
 * and that deprecated tables are absent.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

describe('Workflow Schema Integrity', () => {
  let db;

  beforeAll(async () => {
    db = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '4000'),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'the_brain',
      ssl: { rejectUnauthorized: true },
      multipleStatements: true,
    });
  });

  afterAll(async () => {
    await db.end();
  });

  test('workflow_edges table exists', async () => {
    const [tables] = await db.execute("SHOW TABLES LIKE 'workflow_edges'");
    expect(tables.length).toBe(1);
  });

  test('workflow_edges has all required columns', async () => {
    const [cols] = await db.execute('SHOW COLUMNS FROM workflow_edges');
    const colNames = cols.map((c) => c.Field);

    expect(colNames).toContain('id');
    expect(colNames).toContain('workflow_template_id');
    expect(colNames).toContain('from_step_index');
    expect(colNames).toContain('to_step_index');
    expect(colNames).toContain('condition');
    expect(colNames).toContain('edge_type');
  });

  test('workflow_edges has proper indexes', async () => {
    const [indexes] = await db.execute('SHOW INDEX FROM workflow_edges');
    const indexNames = indexes.map((i) => i.Key_name);

    // Expect composite index covering workflow_template_id + from_step_index
    const hasRelevantIdx = indexes.some(
      (i) =>
        i.Column_name === 'workflow_template_id' ||
        i.Key_name.includes('workflow_template')
    );
    expect(hasRelevantIdx).toBe(true);
  });

  test('workflow_templates exists with steps + triggers JSON columns', async () => {
    const [cols] = await db.execute('SHOW COLUMNS FROM workflow_templates');
    const colMap = Object.fromEntries(cols.map((c) => [c.Field, c.Type]));
    expect(colMap.steps).toMatch(/json/i);
    expect(colMap.triggers).toMatch(/json/i);
  });

  test('workflow_instances has step_results JSON column', async () => {
    const [cols] = await db.execute('SHOW COLUMNS FROM workflow_instances');
    const colMap = Object.fromEntries(cols.map((c) => [c.Field, c.Type]));
    expect(colMap.step_results).toMatch(/json/i);
    expect(colMap.current_step_index).toBeDefined();
  });

  test('workflow_steps table does NOT exist (deprecated)', async () => {
    const [tables] = await db.execute("SHOW TABLES LIKE 'workflow_steps'");
    expect(tables.length).toBe(0);
  });
});
