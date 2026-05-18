// Handler for admin resources: export-all, import-all, agent-stats, wipe-user
// Extracted from api/data.js

export default async function handleAdmin(req, res, { db, userId, ok, err }) {
  const { resource } = req.query;

  // ── EXPORT ALL ────────────────────────────────────────────────
  if (resource === 'export-all') {
    if (req.method === 'GET') {
      // Export all user data
      const [projects] = await db.execute(
        'SELECT * FROM projects WHERE user_id = ?',
        [userId]
      );
      const [staging] = await db.execute(
        'SELECT * FROM staging WHERE user_id = ?',
        [userId]
      );
      const [ideas] = await db.execute(
        'SELECT * FROM ideas WHERE user_id = ?',
        [userId]
      );
      const [goals] = await db.execute(
        'SELECT * FROM goals WHERE user_id = ?',
        [userId]
      );
      const [areas] = await db.execute(
        'SELECT * FROM life_areas WHERE user_id = ?',
        [userId]
      );
      const [templates] = await db.execute(
        'SELECT * FROM templates WHERE user_id = ?',
        [userId]
      );
      const [tags] = await db.execute('SELECT * FROM tags WHERE user_id = ?', [
        userId,
      ]);

      const export_data = {
        exported_at: new Date().toISOString(),
        projects,
        staging,
        ideas,
        goals,
        areas,
        templates,
        tags,
      };

      return ok(res, { export: export_data });
    }
  }

  // ── IMPORT ALL ────────────────────────────────────────────────
  if (resource === 'import-all') {
    if (req.method === 'POST') {
      const { data } = req.body || {};
      if (!data) return err(res, 'data required');

      // Import user data
      let imported = { projects: 0, staging: 0, ideas: 0, goals: 0 };

      if (data.projects) {
        for (const p of data.projects) {
          await db.execute(
            'INSERT INTO projects (id, user_id, name, emoji, phase, status) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)',
            [p.id, userId, p.name, p.emoji, p.phase, p.status]
          );
          imported.projects++;
        }
      }

      return ok(res, { success: true, imported });
    }
  }

  // ── AGENT STATS (Phase 5.3) ───────────────────────────────────
  if (resource === 'agent-stats') {
    if (req.method === 'GET') {
      const { agent_id } = req.query;

      try {
        if (agent_id) {
          // Stats for specific agent
          const [runs] = await db.execute(
            'SELECT COUNT(*) as run_count, AVG(duration_ms) as avg_duration FROM execution_log WHERE workflow_id = ?',
            [agent_id]
          );
          return ok(res, { agent_id, stats: runs[0] });
        } else {
          // Stats for all agents
          const [rows] = await db.execute(
            `SELECT workflow_id, COUNT(*) as run_count, AVG(duration_ms) as avg_duration, AVG(quality_score) as avg_quality
             FROM execution_log GROUP BY workflow_id`
          );
          return ok(res, { stats: rows });
        }
      } catch (e) {
        // Table might not exist yet
        return ok(res, {
          stats: agent_id ? { run_count: 0, avg_duration: 0 } : [],
        });
      }
    }
  }

  // ── WIPE USER DATA ────────────────────────────────────────────
  if (resource === 'wipe-user') {
    if (req.method === 'POST') {
      const { confirm } = req.body || {};
      if (confirm !== 'DELETE_ALL_MY_DATA')
        return err(res, 'confirmation required');

      // Delete all user data across all tables
      // Order respects FK constraints — children before parents
      // Delete all user data across all tables
      // Order respects FK constraints — children before parents
      const deletions = [
        // ── REL / synthesis data ─────────────────────────────────────
        {
          sql: 'DELETE FROM rel_entity_tags WHERE uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM rel_entity_links WHERE source_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM rel_entity_links WHERE target_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM rel_relationships WHERE source_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM rel_relationships WHERE target_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM rel_entity_embeddings WHERE uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM synthesis_logs WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM synthesis_chunks WHERE chat_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM synthesis_audit WHERE chat_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        { sql: 'DELETE FROM rel_entities WHERE user_id = ?', params: [userId] },

        // ── Core data ─────────────────────────────────────────────────
        { sql: 'DELETE FROM staging WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM ideas WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM sessions WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM comments WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM life_areas WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM goals WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM tags WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM daily_checkins WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM training_logs WHERE user_id = ?',
          params: [userId],
        },
        { sql: 'DELETE FROM outreach_log WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM weekly_reviews WHERE user_id = ?',
          params: [userId],
        },
        { sql: 'DELETE FROM templates WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM sync_file_state WHERE user_id = ?',
          params: [userId],
        },
        { sql: 'DELETE FROM sync_state WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM tasks WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM memories WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM notifications WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM refresh_tokens WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM user_integrations WHERE user_id = ?',
          params: [userId],
        },
        { sql: 'DELETE FROM ai_usage WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM deduplication_log WHERE original_entity_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?) OR merged_into_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId, userId],
        },
        {
          sql: 'DELETE FROM workflow_trust WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM goal_contributions WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)',
          params: [userId],
        },

        // ── Project and file data ────────────────────────────────────
        {
          sql: 'DELETE FROM project_custom_folders WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM project_files WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM project_integrations WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM file_summaries WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)',
          params: [userId],
        },
        {
          sql: 'DELETE FROM file_metadata WHERE user_id = ?',
          params: [userId],
        },

        // ── Workflows and jobs ───────────────────────────────────────
        {
          sql: 'DELETE FROM workflow_instances WHERE user_id = ?',
          params: [userId],
        },
        {
          sql: 'DELETE FROM workflow_templates WHERE user_id = ?',
          params: [userId],
        },
        { sql: 'DELETE FROM job_queue WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM execution_log WHERE user_id = ?',
          params: [userId],
        },

        // ── Legacy entities (if present) ─────────────────────────────
        { sql: 'DELETE FROM entities WHERE user_id = ?', params: [userId] },
        { sql: 'DELETE FROM entity_links WHERE user_id = ?', params: [userId] },
        {
          sql: 'DELETE FROM entity_metrics WHERE entity_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId],
        },
        { sql: 'DELETE FROM entity_schema_hints', params: [] },
        {
          sql: 'DELETE FROM entity_contradictions WHERE entity_a_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?) OR entity_b_uri IN (SELECT uri FROM rel_entities WHERE user_id = ?)',
          params: [userId, userId],
        },

        // ── Workers ───────────────────────────────────────────────────
        {
          sql: 'DELETE FROM worker_connections WHERE user_id = ?',
          params: [userId],
        },

        // ── Projects (last — parent table with FKs) ──────────────────
        { sql: 'DELETE FROM projects WHERE user_id = ?', params: [userId] },
      ];

      let wiped = 0;
      for (const op of deletions) {
        try {
          await db.execute(op.sql, op.params);
          wiped++;
        } catch (e) {
          // Table might not exist yet — ignore
          if (
            !e.message.includes("doesn't exist") &&
            !e.message.includes('Unknown table')
          ) {
            console.warn('Wipe error (non-fatal):', e.message);
          }
        }
      }

      return ok(res, { success: true, wiped, operations: deletions.length });
    }
  }

  // ── SETUP DATABASE ───────────────────────────────────────────
  // One-time endpoint to create missing tables and add missing columns
  if (resource === 'setup-db') {
    if (req.method === 'POST') {
      const results = [];

      const tables = [
        {
          name: 'workflow_templates',
          sql: `CREATE TABLE IF NOT EXISTS workflow_templates (
            id VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(36) DEFAULT NULL,
            name VARCHAR(255) NOT NULL,
            description TEXT,
            category VARCHAR(64) DEFAULT 'custom',
            steps JSON NOT NULL,
            inputs JSON DEFAULT NULL,
            version INT DEFAULT 1,
            is_system BOOLEAN DEFAULT FALSE,
            triggers JSON DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )`,
        },
        {
          name: 'workflow_instances',
          sql: `CREATE TABLE IF NOT EXISTS workflow_instances (
            id VARCHAR(36) PRIMARY KEY,
            workflow_template_id VARCHAR(64) NOT NULL,
            project_id VARCHAR(64) DEFAULT NULL,
            user_id VARCHAR(36) NOT NULL,
            status ENUM('pending','running','paused','completed','failed','aborted','waiting_for_worker') DEFAULT 'pending',
            current_step_index INT DEFAULT 0,
            step_results JSON,
            execution_log TEXT,
            started_by ENUM('user','ai','trigger') DEFAULT 'user',
            started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            completed_at DATETIME DEFAULT NULL,
            estimated_completion DATETIME DEFAULT NULL,
            trust_tier INT DEFAULT 1,
            pending_gate TEXT DEFAULT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )`,
        },
        {
          name: 'tasks',
          sql: `CREATE TABLE IF NOT EXISTS tasks (
            id VARCHAR(36) PRIMARY KEY,
            project_id VARCHAR(64) DEFAULT NULL,
            user_id VARCHAR(36) NOT NULL,
            title VARCHAR(256) NOT NULL,
            description TEXT,
            context_uri VARCHAR(512) DEFAULT NULL,
            assignee_type ENUM('human','agent','integration') DEFAULT 'human',
            assignee_id VARCHAR(64) DEFAULT 'user',
            assignee_context JSON DEFAULT NULL,
            status ENUM('pending','in_progress','blocked','review','complete','cancelled') DEFAULT 'pending',
            priority ENUM('critical','high','medium','low') DEFAULT 'medium',
            due_date DATE DEFAULT NULL,
            parent_task_id VARCHAR(36) DEFAULT NULL,
            workflow_instance_id VARCHAR(36) DEFAULT NULL,
            workflow_step_id VARCHAR(64) DEFAULT NULL,
            assigned_by ENUM('ai','user','workflow') DEFAULT 'user',
            assignment_reason TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            started_at DATETIME DEFAULT NULL,
            completed_at DATETIME DEFAULT NULL,
            result_summary TEXT,
            output_uris JSON DEFAULT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )`,
        },
        {
          name: 'rel_entities',
          sql: `CREATE TABLE IF NOT EXISTS rel_entities (
            uri VARCHAR(255) PRIMARY KEY,
            type VARCHAR(50) NOT NULL,
            status VARCHAR(20) DEFAULT 'pending',
            checksum VARCHAR(64) DEFAULT NULL,
            metadata JSON DEFAULT NULL,
            scope VARCHAR(20) DEFAULT NULL,
            memory_type VARCHAR(20) DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          )`,
        },
        {
          name: 'rel_entity_links',
          sql: `CREATE TABLE IF NOT EXISTS rel_entity_links (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            source_uri VARCHAR(255) NOT NULL,
            target_uri VARCHAR(255) NOT NULL,
            relation_type VARCHAR(30) NOT NULL,
            confidence FLOAT DEFAULT 1.0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_link (source_uri, target_uri, relation_type)
          )`,
        },
        {
          name: 'rel_entity_tags',
          sql: `CREATE TABLE IF NOT EXISTS rel_entity_tags (
            uri VARCHAR(255) NOT NULL,
            tag VARCHAR(100) NOT NULL,
            inherited BOOLEAN DEFAULT FALSE,
            PRIMARY KEY (uri, tag)
          )`,
        },
        {
          name: 'worker_connections',
          sql: `CREATE TABLE IF NOT EXISTS worker_connections (
            id INT AUTO_INCREMENT PRIMARY KEY,
            worker_id VARCHAR(64) NOT NULL UNIQUE,
            user_id VARCHAR(36) NOT NULL,
            name VARCHAR(255) NOT NULL,
            capabilities JSON,
            status ENUM('online','offline','busy') DEFAULT 'offline',
            version VARCHAR(50),
            platform VARCHAR(50),
            current_job_id VARCHAR(64),
            last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )`,
        },
        {
          name: 'job_queue',
          sql: `CREATE TABLE IF NOT EXISTS job_queue (
            id INT AUTO_INCREMENT PRIMARY KEY,
            job_id VARCHAR(64) NOT NULL UNIQUE,
            user_id VARCHAR(36) NOT NULL,
            job_type VARCHAR(100) NOT NULL,
            payload JSON,
            status ENUM('pending','assigned','running','completed','failed','cancelled') DEFAULT 'pending',
            priority INT DEFAULT 0,
            worker_id VARCHAR(64),
            assigned_to VARCHAR(64),
            result JSON,
            error_message TEXT,
            progress_percent INT DEFAULT 0,
            progress_message VARCHAR(500),
            started_at TIMESTAMP NULL,
            completed_at TIMESTAMP NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          )`,
        },
        {
          name: 'notifications',
          sql: `CREATE TABLE IF NOT EXISTS notifications (
            id VARCHAR(36) PRIMARY KEY,
            user_id VARCHAR(36) NOT NULL,
            type VARCHAR(50) DEFAULT 'info',
            message TEXT,
            action_url VARCHAR(512) DEFAULT NULL,
            \`read\` BOOLEAN DEFAULT FALSE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_notifications_user (user_id, \`read\`)
          )`,
        },
        {
          name: 'file_metadata',
          sql: `CREATE TABLE IF NOT EXISTS file_metadata (
            id INT AUTO_INCREMENT PRIMARY KEY,
            file_id INT DEFAULT NULL,
            project_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(36) NOT NULL,
            file_path VARCHAR(512) NOT NULL,
            category VARCHAR(64) DEFAULT NULL,
            status VARCHAR(32) DEFAULT 'draft',
            metadata_json JSON DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY unique_file_metadata (project_id, file_path)
          )`,
        },
        {
          name: 'execution_log',
          sql: `CREATE TABLE IF NOT EXISTS execution_log (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            run_id VARCHAR(36) DEFAULT NULL,
            parent_run_id VARCHAR(36) DEFAULT NULL,
            workflow_id VARCHAR(255) DEFAULT NULL,
            worker_id VARCHAR(255) DEFAULT NULL,
            provider VARCHAR(100) DEFAULT NULL,
            cost_usd DECIMAL(10,6) DEFAULT NULL,
            tokens_used INT DEFAULT NULL,
            duration_ms INT DEFAULT NULL,
            quality_score FLOAT DEFAULT NULL,
            status VARCHAR(20) DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_run (run_id)
          )`,
        },
        // ── SYNTHESIS TABLES (for synthesisWorker.js pipeline) ─────
        {
          name: 'synthesis_logs',
          sql: `CREATE TABLE IF NOT EXISTS synthesis_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            chat_uri VARCHAR(255) NOT NULL,
            phase VARCHAR(50) NOT NULL,
            message TEXT,
            duration_ms INT DEFAULT NULL,
            metadata JSON DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_synthesis_logs_chat (chat_uri),
            INDEX idx_synthesis_logs_phase (phase)
          )`,
        },
        {
          name: 'synthesis_chunks',
          sql: `CREATE TABLE IF NOT EXISTS synthesis_chunks (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            chat_uri VARCHAR(255) NOT NULL,
            chunk_index INT NOT NULL,
            content TEXT NOT NULL,
            char_start INT NOT NULL,
            char_end INT NOT NULL,
            line_start INT NOT NULL,
            line_end INT NOT NULL,
            digest VARCHAR(64) NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_chat_index (chat_uri, chunk_index)
          )`,
        },
        {
          name: 'entity_contradictions',
          sql: `CREATE TABLE IF NOT EXISTS entity_contradictions (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            entity_a_uri VARCHAR(255) NOT NULL,
            entity_b_uri VARCHAR(255) NOT NULL,
            contradiction_type ENUM('direct','partial','assumption','temporal','perspective') DEFAULT NULL,
            severity ENUM('high','medium','low') DEFAULT 'medium',
            description TEXT DEFAULT NULL,
            resolution_status ENUM('pending','resolved','dismissed') DEFAULT 'pending',
            resolution_strategy VARCHAR(50) DEFAULT NULL,
            resolution_notes TEXT DEFAULT NULL,
            resolved_at DATETIME DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )`,
        },
        {
          name: 'workflow_dead_letter',
          sql: `CREATE TABLE IF NOT EXISTS workflow_dead_letter (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            workflow_instance_id VARCHAR(36) NOT NULL,
            step_id VARCHAR(64) DEFAULT NULL,
            error_message TEXT DEFAULT NULL,
            error_stack TEXT DEFAULT NULL,
            step_input JSON DEFAULT NULL,
            step_output JSON DEFAULT NULL,
            worker_token VARCHAR(512) DEFAULT NULL,
            status ENUM('pending_review', 'retrying', 'resolved', 'archived') DEFAULT 'pending_review',
            retry_count INT DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_dl_workflow (workflow_instance_id),
            INDEX idx_dl_status (status),
            INDEX idx_dl_created (created_at),
            FOREIGN KEY (workflow_instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE
          )`,
        },
        {
          name: 'deduplication_log',
          sql: `CREATE TABLE IF NOT EXISTS deduplication_log (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            original_entity_uri VARCHAR(255) NOT NULL,
            merged_into_uri VARCHAR(255) DEFAULT NULL,
            merge_level ENUM('exact','semantic','fuzzy','cross_document') NOT NULL,
            similarity_score DECIMAL(3,2) DEFAULT NULL,
            action ENUM('merged','kept_both','replaced','dismissed') NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )`,
        },
        {
          name: 'synthesis_audit',
          sql: `CREATE TABLE IF NOT EXISTS synthesis_audit (
            id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
            chat_uri VARCHAR(255) NOT NULL,
            run_id VARCHAR(36) NOT NULL,
            chunks_processed INT DEFAULT 0,
            entities_extracted INT DEFAULT 0,
            entities_merged INT DEFAULT 0,
            contradictions_detected INT DEFAULT 0,
            auto_approved INT DEFAULT 0,
            review_required INT DEFAULT 0,
            run_duration_ms INT DEFAULT NULL,
            error_message TEXT DEFAULT NULL,
            estimated_cost_usd DECIMAL(10,6) DEFAULT 0.000000,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_synthesis_audit_chat (chat_uri)
          )`,
        },
      ];

      // Create tables
      for (const table of tables) {
        try {
          await db.execute(table.sql);
          results.push({ table: table.name, status: 'created' });
        } catch (e) {
          results.push({
            table: table.name,
            status: 'error',
            error: e.message,
          });
        }
      }

      // Add missing columns to existing tables (ALTER TABLE IF NOT EXISTS equivalent)
      const alterStatements = [
        {
          table: 'workflow_templates',
          column: 'inputs',
          sql: 'ALTER TABLE workflow_templates ADD COLUMN inputs JSON DEFAULT NULL AFTER steps',
        },
        {
          table: 'workflow_templates',
          column: 'triggers',
          sql: 'ALTER TABLE workflow_templates ADD COLUMN triggers JSON DEFAULT NULL',
        },
        {
          table: 'tasks',
          column: 'output_uris',
          sql: 'ALTER TABLE tasks ADD COLUMN output_uris JSON DEFAULT NULL',
        },
        {
          table: 'tasks',
          column: 'workflow_instance_id',
          sql: 'ALTER TABLE tasks ADD COLUMN workflow_instance_id VARCHAR(36) DEFAULT NULL',
        },
        {
          table: 'tasks',
          column: 'workflow_step_id',
          sql: 'ALTER TABLE tasks ADD COLUMN workflow_step_id VARCHAR(64) DEFAULT NULL',
        },
        {
          table: 'workflow_instances',
          column: 'updated_at',
          sql: 'ALTER TABLE workflow_instances ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
        },
        {
          table: 'workflow_instances',
          column: 'last_activity_at',
          sql: 'ALTER TABLE workflow_instances ADD COLUMN last_activity_at DATETIME DEFAULT NULL AFTER updated_at',
        },
        {
          table: 'workflow_instances',
          column: 'pause_type',
          sql: 'ALTER TABLE workflow_instances ADD COLUMN pause_type VARCHAR(50) DEFAULT NULL AFTER last_activity_at',
        },
        {
          table: 'workflow_instances',
          column: 'pause_reason',
          sql: 'ALTER TABLE workflow_instances ADD COLUMN pause_reason TEXT DEFAULT NULL AFTER pause_type',
        },
      ];

      for (const alter of alterStatements) {
        try {
          await db.execute(alter.sql);
          results.push({
            table: alter.table,
            column: alter.column,
            status: 'column_added',
          });
        } catch (e) {
          // Column already exists = OK (1060 = Duplicate column name in MySQL/TiDB)
          if (e.code === 'ER_DUP_FIELDNAME' || e.errno === 1060) {
            results.push({
              table: alter.table,
              column: alter.column,
              status: 'already_exists',
            });
          } else {
            results.push({
              table: alter.table,
              column: alter.column,
              status: 'error',
              error: e.message,
            });
          }
        }
      }

      return ok(res, { success: true, results });
    }
  }

  return null; // Not handled
}
