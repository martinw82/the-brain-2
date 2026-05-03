// create-brain-project.js — Create "Brain Management System" project via ProjectFactory
// Run: node create-brain-project.js

import mysql from 'mysql2/promise';
import { randomUUID } from 'crypto';
import dotenv from 'dotenv';
import {
  makeDefaultFiles,
} from './src/utils/projectFactory.js';

dotenv.config();

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET not set');
  process.exit(1);
}

const USER_ID = '6dbda56a-0fa5-4e4f-a31e-48db3048a23d'; // morepiemedia@googlemail.com
const PROJECT_NAME = 'Brain Management System';
const PROJECT_EMOJI = '🧠';
const PROJECT_PHASE = 'BOOTSTRAP';
const PROJECT_TEMPLATE_ID = 'tmpl-learning';
const FRAMEWORK_TEMPLATE_ID = 'tmpl-buidl';
const FRAMEWORK = 'buidl';

// Step 1: Get template configs from DB
async function getTemplates(db) {
  const [projectTemplates] = await db.execute(
    'SELECT id, name, config FROM templates WHERE id = ? AND is_system = 1',
    [PROJECT_TEMPLATE_ID]
  );
  const [frameworkTemplates] = await db.execute(
    'SELECT id, name, config FROM templates WHERE id = ? AND is_system = 1',
    [FRAMEWORK_TEMPLATE_ID]
  );
  if (!projectTemplates.length) throw new Error('Project template not found');
  if (!frameworkTemplates.length) throw new Error('Framework template not found');
  const getConfig = (row) => {
    const cfg = row.config;
    return typeof cfg === 'string' ? JSON.parse(cfg) : cfg;
  };
  return {
    projectConfig: getConfig(projectTemplates[0]),
    frameworkConfig: getConfig(frameworkTemplates[0]),
    projectName: projectTemplates[0].name,
    frameworkName: frameworkTemplates[0].name,
  };
}

// Step 2: Prepare merged config for factory
function buildTemplateConfig(projectConfig, frameworkConfig, projName) {
  const folders = [...new Set([
    ...(projectConfig.folders || []),
    ...(frameworkConfig.folders || []),
    ...Object.keys(projectConfig.files || {}).map(p => p.split('/')[0]),
    ...Object.keys(frameworkConfig.files || {}).map(p => p.split('/')[0]),
  ])];

  const files = {
    ...frameworkConfig.files,
    ...projectConfig.files, // project wins on collision
  };

  // Determine project type from PROJECT_TEMPLATE_ID or fallback
  const idToType = {
    'tmpl-learning': 'Learning',
    'tmpl-business': 'Business',
    'tmpl-creative': 'Creative',
    'tmpl-research': 'Research',
    'tmpl-blank': 'Blank',
  };
  const projectType = idToType[PROJECT_TEMPLATE_ID] || 'Learning';

  return {
    projectTemplateId: PROJECT_TEMPLATE_ID,
    frameworkTemplateId: FRAMEWORK_TEMPLATE_ID,
    framework: FRAMEWORK,
    projectType,
    folders,
    files,
    phases: frameworkConfig.phases || ['BOOTSTRAP','UNLEASH','INNOVATE','DECENTRALIZE','LEARN'],
  };
}

// Step 3: Insert project + files
async function createProject() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: true },
  });

  try {
    console.log('🔍 Fetching template configs...');
    const { projectConfig, frameworkConfig, projectName: tmplName } = await getTemplates(db);
    console.log('✅ Templates found:', tmplName, '+', frameworkConfig.name || 'BUIDL');

    // Build merged config
    const templateConfig = buildTemplateConfig(projectConfig, frameworkConfig);
    console.log('📁 Folders:', templateConfig.folders.join(', '));
    console.log('📄 Files from templates:', Object.keys(templateConfig.files).length);

    // Generate project id and timestamps
    const projectId = randomUUID();
    const createdAt = new Date().toISOString();
    const lastTouched = createdAt.slice(0, 7); // YYYY-MM

    // Build files using factory
    const baseFiles = makeDefaultFiles(
      PROJECT_NAME,
      projectId,
      PROJECT_PHASE,
      templateConfig
    );
    console.log('🗂️  Generated files:', Object.keys(baseFiles).length, '(includes INDEX.md for each folder + PROJECT_REL_INDEX.md)');

    // Insert project record
    console.log('💾 Inserting project record...');
    await db.execute(`
      INSERT INTO projects (
        id, user_id, name, emoji, phase, status, priority, revenue_ready,
        income_target, momentum, last_touched, description, next_action,
        blockers, tags, skills, created_at, updated_at,
        project_template_id, framework_template_id, framework
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      projectId,
      USER_ID,
      PROJECT_NAME,
      PROJECT_EMOJI,
      PROJECT_PHASE,
      'active',
      1,
      false,
      0,
      3,
      lastTouched,
      'Project for managing the Brain system itself — docs, architecture, tickets, operations.',
      'Create initial documentation files',
      '[]',
      JSON.stringify(['brain-ops', 'meta', 'self-management']),
      JSON.stringify(['documentation', 'architecture', 'devops']),
      createdAt,
      createdAt,
      PROJECT_TEMPLATE_ID,
      FRAMEWORK_TEMPLATE_ID,
      FRAMEWORK,
    ]);

    console.log('✅ Project record inserted: ', projectId);

    // Insert files
    console.log('📝 Inserting project files...');
    for (const [path, content] of Object.entries(baseFiles)) {
      await db.execute(`
        INSERT INTO project_files (project_id, user_id, path, content, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [projectId, USER_ID, path, content, createdAt, createdAt]);
    }
    console.log('✅ Files inserted:', Object.keys(baseFiles).length);

    // Insert REL entities (one per file)
    console.log('🔗 Creating REL entities...');
    const relEntityIds = {};
    for (const [path, content] of Object.entries(baseFiles)) {
      const type = path.endsWith('INDEX.md') ? 'Index' : 'Asset';
      const domain = path.includes('/') ? path.split('/')[0] : 'root';
      const name = path.split('/').pop().replace('.md', '');
      const uri = `brain://project/${projectId}/${path}`;
      const tags = [type.toLowerCase(), domain, 'project-file'];

      await db.execute(`
        INSERT INTO rel_entities (uri, name, type, status, domain, l0_raw, l1_summary, metadata, created_at, updated_at)
        VALUES (?, ?, ?, 'complete', ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary)
      `, [
        uri,
        name,
        type,
        domain,
        content,
        content.substring(0, 180),
        JSON.stringify({ tags, source: 'project_factory', path }),
        createdAt,
        createdAt,
      ]);
      relEntityIds[path] = uri;
    }
    console.log('✅ REL entities created:', Object.keys(relEntityIds).length);

    // TODO: create rel_entity_links relationships (auto-wired by factory in generateFolderIndex etc.)
    // That happens when ensureFileEntity is called; for now just note to sync

    await db.end();

    console.log('\n🎉 Project "Brain Management System" created successfully!');
    console.log(`   ID: ${projectId}`);
    console.log(`   Files: ${Object.keys(baseFiles).length}`);
    console.log(`   Folders: ${templateConfig.folders.join(', ')}`);
    console.log('\nNext: add framework checklists, system docs, TASKS.md, then brain capture this conversation.');
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

createProject();
