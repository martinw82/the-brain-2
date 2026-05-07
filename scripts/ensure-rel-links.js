/**
 * REL Relationship Builder — One-time or periodic script
 *
 * Scans all project files, parses YAML frontmatter and ## Relationships sections,
 * and populates rel_entity_links with missing edges.
 *
 * Usage: node scripts/ensure-rel-links.js [projectId]
 *   If no projectId provided, scans ALL projects.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: true },
};

// Parse frontmatter + relationships from markdown content
function parseRelRelations(content) {
  const result = {
    uri: null,
    type: null,
    domain: null,
    tags: [],
    relationships: [],
  };

  // Frontmatter block
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatterMatch) return null;

  const fm = frontmatterMatch[1];
  const typeMatch = fm.match(/^rel\.type:\s*(.+)$/m);
  const domainMatch = fm.match(/^rel\.domain:\s*(.+)$/m);
  const tagsMatch = fm.match(/^rel\.tags:\s*\[(.*?)\]/m);

  result.type = typeMatch ? typeMatch[1].trim() : null;
  result.domain = domainMatch ? domainMatch[1].trim() : null;
  result.tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim()).filter(Boolean) : [];

  // Extract Relationships section
  const lines = content.split('\n');
  const relSection = [];
  let inRelSection = false;
  for (const line of lines) {
    if (/^##\s+Relationships?\b/i.test(line) || /^##\s+Rel\b/i.test(line)) {
      inRelSection = true;
      continue;
    }
    if (inRelSection && /^##\s+/.test(line)) break;
    if (inRelSection) relSection.push(line);
  }

  if (relSection.length === 0) return result;

  const relText = relSection.join('\n');
  const relRegex = /(?:\*\*)?([a-z_]+)(?:\*\*)?::\s*(brain:\/\/[^\s)]+)/g;
  let match;
  while ((match = relRegex.exec(relText)) !== null) {
    result.relationships.push({
      relationType: match[1],
      targetUri: match[2],
    });
  }

  return result;
}

async function run(projectId = null) {
  const db = await mysql.createConnection(DB_CONFIG);

  try {
    // Determine which projects to scan
    let projects;
    if (projectId) {
      [projects] = await db.execute('SELECT id as project_id, name FROM projects WHERE id = ?', [projectId]);
    } else {
      [projects] = await db.execute('SELECT id as project_id, name FROM projects');
    }

    if (projects.length === 0) {
      console.log('No projects found.');
      return;
    }

    console.log(`🔍 Scanning ${projects.length} project(s) for relationship links...`);

    let totalCreated = 0;

    for (const proj of projects) {
      console.log(`\n📂 Project: ${proj.name} (${proj.project_id})`);

      // Get all files that have REL entities
      const [files] = await db.execute(`
        SELECT pf.path, re.uri
        FROM project_files pf
        JOIN rel_entities re ON re.uri = CONCAT('brain://project/', ?, '/', pf.path)
        WHERE pf.project_id = ?
        AND pf.deleted_at IS NULL
        AND re.uri IS NOT NULL
      `, [proj.project_id, proj.project_id]);

      console.log(`   📄 ${files.length} files with REL entities`);

      for (const file of files) {
        // Fetch raw content
        const [contentRows] = await db.execute(`
          SELECT content FROM project_files WHERE project_id = ? AND path = ?
        `, [proj.project_id, file.path]);

        if (!contentRows.length) continue;
        const content = contentRows[0].content;

        const parsed = parseRelRelations(content);
        if (!parsed || parsed.relationships.length === 0) continue;

        for (const rel of parsed.relationships) {
          const sourceUri = file.uri;
          const targetUri = rel.targetUri;

          // Skip if link already exists
          const [existing] = await db.execute(`
            SELECT id FROM rel_entity_links
            WHERE source_uri = ? AND target_uri = ? AND relation_type = ?
          `, [sourceUri, targetUri, rel.relationType]);

          if (existing.length > 0) continue;

          // Create link
          await db.execute(`
            INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, created_at)
            VALUES (?, ?, ?, NOW())
          `, [
            sourceUri,
            targetUri,
            rel.relationType,
          ]);

          totalCreated++;
          console.log(`   ✅ ${sourceUri} --[${rel.relationType}]→ ${targetUri}`);
        }
      }
    }

    console.log(`\n🎉 Finished. Created ${totalCreated} relationship(s).`);
    await db.end();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    await db.end();
    process.exit(1);
  }
}

const projectIdArg = process.argv[2];
run(projectIdArg);
