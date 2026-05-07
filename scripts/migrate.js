import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const config = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'the_brain',
  ssl: { rejectUnauthorized: true },
  multipleStatements: true,
  connectTimeout: 10000,
};

const migrations = [
  {
    version: 1,
    name: 'add_deleted_at_to_project_files',
    sql: 'ALTER TABLE project_files ADD COLUMN deleted_at DATETIME DEFAULT NULL AFTER content;',
  },
  {
    version: 2,
    name: 'create_schema_migrations_table',
    sql: `CREATE TABLE IF NOT EXISTS schema_migrations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          version INT NOT NULL UNIQUE,
          name VARCHAR(255) NOT NULL,
          applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );`,
  },
  {
    version: 3,
    name: 'create_life_areas_table',
    sql: `CREATE TABLE IF NOT EXISTS life_areas (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          name VARCHAR(255) NOT NULL,
          color VARCHAR(16) DEFAULT '#3b82f6',
          icon VARCHAR(8) DEFAULT '🌐',
          description TEXT,
          target_hours_weekly INT DEFAULT NULL,
          health_score INT DEFAULT 100,
          sort_order INT DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        );`,
  },
  {
    version: 4,
    name: 'create_goals_table',
    sql: `CREATE TABLE IF NOT EXISTS goals (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          name VARCHAR(255) NOT NULL,
          target_amount DECIMAL(15,2) DEFAULT 0,
          current_amount DECIMAL(15,2) DEFAULT 0,
          currency VARCHAR(3) DEFAULT 'GBP',
          deadline DATE,
          status ENUM('active', 'completed', 'cancelled') DEFAULT 'active',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        );`,
  },
  {
    version: 5,
    name: 'create_goal_contributions_table',
    sql: `CREATE TABLE IF NOT EXISTS goal_contributions (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          goal_id VARCHAR(36) NOT NULL,
          amount DECIMAL(15,2) NOT NULL,
          source VARCHAR(128),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE
        );`,
  },
  {
    version: 6,
    name: 'create_tags_tables',
    sql: `CREATE TABLE IF NOT EXISTS tags (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          name VARCHAR(128) NOT NULL,
          color VARCHAR(16) DEFAULT '#3b82f6',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_user_tag (user_id, name)
        );

        CREATE TABLE IF NOT EXISTS entity_tags (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          entity_type VARCHAR(32) NOT NULL,
          entity_id VARCHAR(36) NOT NULL,
          tag_id VARCHAR(36) NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_entity_tag (entity_type, entity_id, tag_id),
          FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS entity_links (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          source_type VARCHAR(32) NOT NULL,
          source_id VARCHAR(36) NOT NULL,
          target_type VARCHAR(32) NOT NULL,
          target_id VARCHAR(36) NOT NULL,
          link_type VARCHAR(64) DEFAULT 'related',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_link (source_type, source_id, target_type, target_id)
        );`,
  },
  {
    version: 7,
    name: 'create_templates_table',
    sql: `CREATE TABLE IF NOT EXISTS templates (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36),
          name VARCHAR(128) NOT NULL,
          icon VARCHAR(8) DEFAULT '📋',
          description TEXT,
          folders JSON NOT NULL,
          default_files JSON,
          is_system BOOLEAN DEFAULT FALSE,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        );`,
  },
  {
    version: 8,
    name: 'create_file_metadata_table',
    sql: `CREATE TABLE IF NOT EXISTS file_metadata (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          project_id VARCHAR(64) NOT NULL,
          file_path VARCHAR(512) NOT NULL,
          category VARCHAR(64),
          status VARCHAR(64),
          custom_fields JSON,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY unique_project_file (project_id, file_path)
        );`,
  },
  {
    version: 9,
    name: 'create_sync_tables',
    sql: `CREATE TABLE IF NOT EXISTS sync_state (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          project_id VARCHAR(64) NOT NULL,
          folder_handle JSON,
          last_sync_at DATETIME,
          sync_status ENUM('disconnected', 'connected', 'syncing', 'error') DEFAULT 'disconnected',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY unique_project_sync (project_id)
        );

        CREATE TABLE IF NOT EXISTS sync_file_state (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          sync_state_id VARCHAR(36) NOT NULL,
          file_path VARCHAR(512) NOT NULL,
          local_hash VARCHAR(64),
          remote_hash VARCHAR(64),
          last_synced_at DATETIME,
          FOREIGN KEY (sync_state_id) REFERENCES sync_state(id) ON DELETE CASCADE,
          UNIQUE KEY unique_sync_file (sync_state_id, file_path)
        );`,
  },
  {
    version: 10,
    name: 'create_daily_checkins_table',
    sql: `CREATE TABLE IF NOT EXISTS daily_checkins (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          checkin_date DATE NOT NULL,
          sleep_hours DECIMAL(3,1),
          energy_level INT,
          gut_health INT,
          training_done BOOLEAN DEFAULT FALSE,
          notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_user_date (user_id, checkin_date)
        );`,
  },
  {
    version: 11,
    name: 'create_training_logs_table',
    sql: `CREATE TABLE IF NOT EXISTS training_logs (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          training_date DATE NOT NULL,
          training_type VARCHAR(64),
          duration_minutes INT,
          intensity VARCHAR(32),
          notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_user_training (user_id, training_date, training_type)
        );`,
  },
  {
    version: 12,
    name: 'create_outreach_log_table',
    sql: `CREATE TABLE IF NOT EXISTS outreach_log (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          outreach_date DATE NOT NULL,
          contact_name VARCHAR(128),
          contact_platform VARCHAR(64),
          outreach_type VARCHAR(64),
          response_received BOOLEAN DEFAULT FALSE,
          notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );`,
  },
  {
    version: 13,
    name: 'create_weekly_reviews_table',
    sql: `CREATE TABLE IF NOT EXISTS weekly_reviews (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          week_start DATE NOT NULL,
          week_end DATE NOT NULL,
          summary TEXT,
          ai_analysis TEXT,
          focus_area VARCHAR(128),
          accomplishments TEXT,
          improvements TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY unique_user_week (user_id, week_start)
        );`,
  },
  {
    version: 14,
    name: 'create_notifications_table',
    sql: `CREATE TABLE IF NOT EXISTS notifications (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          type VARCHAR(64) NOT NULL,
          message TEXT NOT NULL,
          read BOOLEAN DEFAULT FALSE,
          action_url VARCHAR(512),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          expires_at DATETIME,
          INDEX idx_notifications_user_read (user_id, read),
          INDEX idx_notifications_created (created_at)
        );`,
  },
  {
    version: 15,
    name: 'create_project_integrations_table',
    sql: `CREATE TABLE IF NOT EXISTS project_integrations (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          project_id VARCHAR(64) NOT NULL,
          provider VARCHAR(32) NOT NULL,
          repo_owner VARCHAR(128),
          repo_name VARCHAR(128),
          branch VARCHAR(64) DEFAULT 'main',
          access_token TEXT,
          sync_enabled BOOLEAN DEFAULT FALSE,
          last_sync_at DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY unique_project_provider (project_id, provider)
        );`,
  },
  {
    version: 16,
    name: 'add_onboarding_completed_to_users',
    sql: `ALTER TABLE users ADD COLUMN onboarding_completed BOOLEAN DEFAULT FALSE;`,
  },
  {
    version: 17,
    name: 'create_ai_usage_table',
    sql: `CREATE TABLE IF NOT EXISTS ai_usage (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          usage_date DATE NOT NULL,
          input_tokens INT DEFAULT 0,
          output_tokens INT DEFAULT 0,
          estimated_cost_usd DECIMAL(10,6) DEFAULT 0,
          model VARCHAR(64),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ai_usage_user_date (user_id, usage_date)
        );`,
  },
  {
    version: 18,
    name: 'create_user_ai_settings_table',
    sql: `CREATE TABLE IF NOT EXISTS user_ai_settings (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL UNIQUE,
          provider VARCHAR(32) DEFAULT 'anthropic',
          model VARCHAR(64) DEFAULT 'claude-sonnet-4-20250514',
          api_key_encrypted TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );`,
  },
  {
    version: 19,
    name: 'create_tasks_table',
    sql: `CREATE TABLE IF NOT EXISTS tasks (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          project_id VARCHAR(64),
          user_id VARCHAR(36) NOT NULL,
          title VARCHAR(256) NOT NULL,
          description TEXT,
          context_uri VARCHAR(512),
          assignee_type ENUM('human', 'agent', 'integration') DEFAULT 'human',
          assignee_id VARCHAR(64),
          assignee_context JSON,
          status ENUM('pending', 'in_progress', 'blocked', 'review', 'complete', 'cancelled') DEFAULT 'pending',
          priority ENUM('critical', 'high', 'medium', 'low') DEFAULT 'medium',
          due_date DATE,
          parent_task_id VARCHAR(36),
          workflow_instance_id VARCHAR(36),
          workflow_step_id VARCHAR(64),
          assigned_by ENUM('ai', 'user', 'workflow') DEFAULT 'user',
          assignment_reason TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          started_at DATETIME,
          completed_at DATETIME,
          result_summary TEXT,
          output_uris JSON,
          INDEX idx_tasks_user_status (user_id, status),
          INDEX idx_tasks_assignee (assignee_type, assignee_id, status),
          INDEX idx_tasks_project (project_id),
          INDEX idx_tasks_due_date (due_date),
          INDEX idx_tasks_priority (priority)
        );`,
  },
  {
    version: 20,
    name: 'create_file_summaries_table',
    sql: `CREATE TABLE IF NOT EXISTS file_summaries (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          project_id VARCHAR(64) NOT NULL,
          file_path VARCHAR(512) NOT NULL,
          l0_abstract TEXT,
          l1_overview TEXT,
          content_hash VARCHAR(64),
          token_count INT,
          generated_at DATETIME,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          generated_by VARCHAR(64),
          UNIQUE KEY unique_project_file_summary (project_id, file_path)
        );`,
  },
  {
    version: 21,
    name: 'create_workflow_tables',
    sql: `CREATE TABLE IF NOT EXISTS workflow_templates (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(36) DEFAULT NULL,
          name VARCHAR(64) NOT NULL,
          description TEXT,
          icon VARCHAR(8) DEFAULT '📋',
          steps JSON NOT NULL,
          triggers JSON DEFAULT NULL,
          is_system BOOLEAN DEFAULT FALSE,
          is_active BOOLEAN DEFAULT TRUE,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          INDEX idx_workflow_templates_system (is_system),
          INDEX idx_workflow_templates_active (is_active)
        );

        CREATE TABLE IF NOT EXISTS workflow_instances (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          workflow_template_id VARCHAR(64) NOT NULL,
          project_id VARCHAR(64) DEFAULT NULL,
          user_id VARCHAR(36) NOT NULL,
          status ENUM('pending', 'running', 'paused', 'completed', 'failed', 'aborted', 'waiting_for_worker') DEFAULT 'pending',
          current_step_index INT DEFAULT 0,
          step_results JSON,
          execution_log TEXT,
          started_by ENUM('user', 'ai', 'trigger') DEFAULT 'user',
          started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          completed_at DATETIME DEFAULT NULL,
          estimated_completion DATETIME DEFAULT NULL,
          trust_tier INT DEFAULT 1,
          pending_gate TEXT DEFAULT NULL,
          FOREIGN KEY (workflow_template_id) REFERENCES workflow_templates(id) ON DELETE CASCADE,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          INDEX idx_workflow_instances_status (status),
          INDEX idx_workflow_instances_project (project_id),
          INDEX idx_workflow_instances_user (user_id)
        );`,
  },
  {
    version: 22,
    name: 'create_memories_table',
    sql: `CREATE TABLE IF NOT EXISTS memories (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          category ENUM('profile', 'preferences', 'entities', 'events', 'cases', 'patterns') NOT NULL,
          title VARCHAR(255) NOT NULL,
          content TEXT NOT NULL,
          source_type ENUM('workflow', 'task', 'project', 'session', 'checkin', 'manual') DEFAULT 'manual',
          source_id VARCHAR(36) DEFAULT NULL,
          confidence FLOAT DEFAULT 0.5,
          is_active BOOLEAN DEFAULT TRUE,
          last_accessed DATETIME DEFAULT NULL,
          accessed_count INT DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_memories_user_category (user_id, category),
          INDEX idx_memories_source (source_type, source_id)
        );`,
  },
  {
    version: 23,
    name: 'create_community_workflows_table',
    sql: `CREATE TABLE IF NOT EXISTS community_workflows (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          original_workflow_id VARCHAR(64),
          original_user_id VARCHAR(36),
          name VARCHAR(64) NOT NULL,
          description TEXT,
          icon VARCHAR(8) DEFAULT '📋',
          category VARCHAR(32) DEFAULT 'general',
          steps JSON NOT NULL,
          is_published BOOLEAN DEFAULT FALSE,
          stars INT DEFAULT 0,
          forks INT DEFAULT 0,
          usage_count INT DEFAULT 0,
          avg_rating FLOAT DEFAULT 0,
          rating_count INT DEFAULT 0,
          published_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_community_workflows_category (category),
          INDEX idx_community_workflows_stars (stars DESC),
          INDEX idx_community_workflows_usage (usage_count DESC)
        );`,
  },
  {
    version: 24,
    name: 'create_integrations_tables',
    sql: `CREATE TABLE IF NOT EXISTS user_integrations (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          provider ENUM('github', 'google', 'slack', 'discord', 'email') NOT NULL,
          access_token TEXT,
          refresh_token TEXT,
          token_expires_at DATETIME,
          metadata JSON DEFAULT NULL,
          is_active BOOLEAN DEFAULT TRUE,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          UNIQUE KEY unique_user_provider (user_id, provider),
          INDEX idx_integrations_user (user_id),
          INDEX idx_integrations_provider (provider)
        );

        CREATE TABLE IF NOT EXISTS integration_sync_log (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          user_id VARCHAR(36) NOT NULL,
          integration_id VARCHAR(36) NOT NULL,
          provider ENUM('github', 'google', 'slack', 'discord', 'email') NOT NULL,
          sync_type ENUM('full', 'incremental') DEFAULT 'incremental',
          direction ENUM('inbound', 'outbound', 'bidirectional') DEFAULT 'inbound',
          status ENUM('pending', 'running', 'completed', 'failed') DEFAULT 'pending',
          items_synced INT DEFAULT 0,
          errors JSON DEFAULT NULL,
          started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          completed_at DATETIME DEFAULT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (integration_id) REFERENCES user_integrations(id) ON DELETE CASCADE,
          INDEX idx_sync_log_user (user_id),
          INDEX idx_sync_log_status (status)
        );`,
  },
  {
    version: 25,
    name: 'create_worker_tables',
    sql: `CREATE TABLE IF NOT EXISTS worker_connections (
          id INT AUTO_INCREMENT PRIMARY KEY,
          worker_id VARCHAR(64) NOT NULL UNIQUE,
          user_id VARCHAR(36) NOT NULL,
          name VARCHAR(255) NOT NULL,
          capabilities JSON,
          status ENUM('online', 'offline', 'busy') DEFAULT 'offline',
          version VARCHAR(50),
          platform VARCHAR(50),
          current_job_id VARCHAR(64),
          last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_user_id (user_id),
          INDEX idx_status (status),
          INDEX idx_last_seen (last_seen)
        );

        CREATE TABLE IF NOT EXISTS job_queue (
          id INT AUTO_INCREMENT PRIMARY KEY,
          job_id VARCHAR(64) NOT NULL UNIQUE,
          user_id VARCHAR(36) NOT NULL,
          job_type VARCHAR(100) NOT NULL,
          payload JSON,
          status ENUM('pending', 'assigned', 'running', 'completed', 'failed', 'cancelled') DEFAULT 'pending',
          priority INT DEFAULT 0,
          worker_id VARCHAR(64),
          result JSON,
          error_message TEXT,
          progress_percent INT DEFAULT 0,
          progress_message VARCHAR(500),
          started_at TIMESTAMP NULL,
          completed_at TIMESTAMP NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_user_id (user_id),
          INDEX idx_status (status),
          INDEX idx_job_type (job_type),
          INDEX idx_worker_id (worker_id),
          INDEX idx_created_at (created_at)
        );`,
  },
  {
    version: 26,
    name: 'add_rel_entity_graph_tables',
    sql: `CREATE TABLE IF NOT EXISTS rel_entities (
          uri VARCHAR(255) PRIMARY KEY,
          type VARCHAR(50) NOT NULL,
          status VARCHAR(20) DEFAULT 'pending',
          checksum VARCHAR(64) DEFAULT NULL,
          metadata JSON,
          scope VARCHAR(20) DEFAULT NULL,
          memory_type VARCHAR(20) DEFAULT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_rel_type_status (type, status),
          INDEX idx_rel_scope (scope, memory_type)
        );

        CREATE TABLE IF NOT EXISTS rel_entity_links (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          source_uri VARCHAR(255) NOT NULL,
          target_uri VARCHAR(255) NOT NULL,
          relation_type VARCHAR(30) NOT NULL,
          confidence FLOAT DEFAULT 1.0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (source_uri) REFERENCES rel_entities(uri) ON DELETE CASCADE,
          FOREIGN KEY (target_uri) REFERENCES rel_entities(uri) ON DELETE CASCADE,
          UNIQUE KEY unique_rel_link (source_uri, target_uri, relation_type),
          INDEX idx_rel_source (source_uri, relation_type),
          INDEX idx_rel_target (target_uri, relation_type)
        );

        CREATE TABLE IF NOT EXISTS rel_entity_tags (
          uri VARCHAR(255) NOT NULL,
          tag VARCHAR(100) NOT NULL,
          inherited BOOLEAN DEFAULT FALSE,
          PRIMARY KEY (uri, tag),
          FOREIGN KEY (uri) REFERENCES rel_entities(uri) ON DELETE CASCADE
        );`,
  },
  {
    version: 27,
    name: 'add_worker_capabilities_table',
    sql: `CREATE TABLE IF NOT EXISTS worker_capabilities (
          worker_id VARCHAR(255) PRIMARY KEY,
          type VARCHAR(20) NOT NULL,
          capabilities JSON,
          status VARCHAR(20) DEFAULT 'offline',
          last_seen DATETIME DEFAULT NULL,
          INDEX idx_worker_status (status)
        );`,
  },
  {
    version: 28,
    name: 'add_execution_log_table',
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
          UNIQUE KEY unique_run (run_id),
          INDEX idx_exec_workflow (workflow_id),
          INDEX idx_exec_run (run_id)
        );`,
  },
  {
    version: 29,
    name: 'add_workflow_trust_tables',
    sql: `CREATE TABLE IF NOT EXISTS workflow_trust (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          workflow_id VARCHAR(255) NOT NULL,
          project_id VARCHAR(255) DEFAULT NULL,
          current_tier INT DEFAULT 1,
          run_count INT DEFAULT 0,
          approval_count INT DEFAULT 0,
          consecutive_approvals INT DEFAULT 0,
          last_regression_at DATETIME DEFAULT NULL,
          promoted_to_tier2_at DATETIME DEFAULT NULL,
          promoted_to_tier3_at DATETIME DEFAULT NULL,
          tier_locked BOOLEAN DEFAULT FALSE,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY unique_workflow_trust (workflow_id)
        );

        CREATE TABLE IF NOT EXISTS trust_events (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          workflow_id VARCHAR(255) NOT NULL,
          run_id VARCHAR(36) DEFAULT NULL,
          gate_name VARCHAR(255) DEFAULT NULL,
          decision VARCHAR(20) NOT NULL,
          notes TEXT DEFAULT NULL,
          decided_by VARCHAR(255) DEFAULT NULL,
          decided_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_trust_workflow (workflow_id)
        );`,
  },
  {
    version: 30,
    name: 'add_trust_columns_to_workflow_instances',
    sql: `ALTER TABLE workflow_instances
          ADD COLUMN IF NOT EXISTS trust_tier INT DEFAULT 1,
          ADD COLUMN IF NOT EXISTS pending_gate TEXT DEFAULT NULL;`,
  },
  {
    version: 31,
    name: 'add_ai_settings_columns_to_users',
    sql: `ALTER TABLE users ADD COLUMN ai_provider VARCHAR(32) DEFAULT NULL, ADD COLUMN ai_settings JSON DEFAULT NULL;`,
  },
  {
    version: 32,
    name: 'add_content_type_and_storage_ref_to_project_files',
    sql: `ALTER TABLE project_files ADD COLUMN content_type VARCHAR(100) DEFAULT 'text/markdown';
          ALTER TABLE project_files ADD COLUMN storage_ref JSON DEFAULT NULL;`,
  },
  {
    version: 33,
    name: 'add_inputs_to_workflow_instances',
    sql: `ALTER TABLE workflow_instances ADD COLUMN inputs JSON DEFAULT NULL;`,
  },
  {
    version: 34,
    name: 'update_workflow_instance_status_enum',
    sql: `ALTER TABLE workflow_instances 
          MODIFY COLUMN status ENUM('pending', 'running', 'paused', 'completed', 'failed', 'aborted', 'waiting_for_worker', 'awaiting_approval', 'revision_needed') DEFAULT 'pending';`,
  },
  {
    version: 35,
    name: 'add_entity_metrics_table',
    sql: `CREATE TABLE IF NOT EXISTS entity_metrics (
          id VARCHAR(36) NOT NULL,
          entity_uri VARCHAR(500) NOT NULL,
          metric_name VARCHAR(100) NOT NULL,
          metric_value DECIMAL(10, 4) DEFAULT NULL,
          source VARCHAR(100) DEFAULT NULL,
          recorded_at DATETIME NOT NULL,
          metadata JSON DEFAULT NULL,
          created_by VARCHAR(36) DEFAULT NULL,
          PRIMARY KEY (id),
          INDEX idx_entity_uri (entity_uri),
          INDEX idx_metric_name (metric_name),
          INDEX idx_recorded_at (recorded_at)
        );`,
  },
  {
    version: 36,
    name: 'add_last_activity_at_to_workflow_instances',
    sql: `ALTER TABLE workflow_instances ADD COLUMN last_activity_at DATETIME DEFAULT NULL;
          CREATE INDEX idx_workflow_instances_last_activity ON workflow_instances(last_activity_at);`,
  },
  {
    version: 37,
    name: 'add_rel_entity_summaries',
    sql: `ALTER TABLE rel_entities 
          ADD COLUMN l0_summary TEXT DEFAULT NULL,
          ADD COLUMN l1_operational TEXT DEFAULT NULL,
          ADD COLUMN l2_full TEXT DEFAULT NULL,
          ADD COLUMN status_detail VARCHAR(50) DEFAULT 'pending_synthesis';
          CREATE INDEX idx_rel_entities_status_detail ON rel_entities(status_detail);
          CREATE INDEX idx_rel_entities_created_summary ON rel_entities(created_at, l0_summary(100));`,
  },
  {
    version: 38,
    name: 'add_temporal_governance',
    sql: `ALTER TABLE rel_entity_links 
          ADD COLUMN valid_from DATETIME DEFAULT NULL,
          ADD COLUMN valid_until DATETIME DEFAULT NULL;
          CREATE INDEX idx_rel_links_temporal ON rel_entity_links(valid_from, valid_until);
          ALTER TABLE rel_entities 
          ADD COLUMN temporal_type VARCHAR(20) DEFAULT NULL,
          ADD COLUMN stale_since DATETIME DEFAULT NULL;
          CREATE INDEX idx_rel_entities_temporal ON rel_entities(temporal_type, stale_since);`,
  },
  {
    version: 39,
    name: 'add_entity_embeddings',
    sql: `CREATE TABLE IF NOT EXISTS rel_entity_embeddings (
          uri VARCHAR(255) PRIMARY KEY,
          embedding JSON,
          model VARCHAR(50) DEFAULT 'text-embedding-3-small',
          tokens INTEGER DEFAULT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (uri) REFERENCES rel_entities(uri) ON DELETE CASCADE
        );`,
  },
  {
    version: 41,
    name: 'add_project_id_to_ideas',
    sql: `ALTER TABLE ideas 
           ADD COLUMN project_id VARCHAR(64) NULL AFTER user_id,
           ADD INDEX idx_project_id (project_id);`,
  },
  {
    version: 42,
    name: 'add_content_to_ideas',
    sql: `ALTER TABLE ideas ADD COLUMN IF NOT EXISTS content TEXT AFTER title;`,
  },
  {
    version: 43,
    name: 'drop_entity_tags_table',
    sql: `DROP TABLE IF EXISTS entity_tags;`,
  },
  {
    version: 44,
    name: 'add_filed_at_to_staging',
    sql: `ALTER TABLE staging ADD COLUMN IF NOT EXISTS filed_at DATETIME NULL AFTER status;`,
  },
   {
     version: 45,
     name: 'backfill_filed_at_in_staging',
     sql: `UPDATE staging SET filed_at = updated_at WHERE status != 'in-review' AND filed_at IS NULL;`,
   },
   {
     version: 46,
     name: 'add_description_to_goals',
     sql: `ALTER TABLE goals ADD COLUMN IF NOT EXISTS description TEXT NULL;`,
   },
   {
     version: 47,
     name: 'add_parent_goal_id_to_goals',
      sql: `ALTER TABLE goals ADD COLUMN IF NOT EXISTS parent_goal_id VARCHAR(36) NULL;`,
    },
    {
      version: 48,
      name: 'add_version_to_workflow_templates',
      sql: `ALTER TABLE workflow_templates ADD COLUMN IF NOT EXISTS version INT DEFAULT 1`,
    },
    {
      version: 49,
      name: 'create_workflow_versions_table',
      sql: `CREATE TABLE IF NOT EXISTS workflow_versions (
        id VARCHAR(64) PRIMARY KEY,
        workflow_template_id VARCHAR(64) NOT NULL,
        version INT NOT NULL,
        name VARCHAR(255),
        description TEXT,
        icon VARCHAR(8),
        steps JSON,
        inputs JSON,
        edges JSON,
        change_summary TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (workflow_template_id) REFERENCES workflow_templates(id) ON DELETE CASCADE,
        INDEX idx_workflow_versions_template (workflow_template_id),
        INDEX idx_workflow_versions_version (version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    },
    {
      version: 50,
      name: 'add_user_id_to_file_summaries',
      sql: `ALTER TABLE file_summaries ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) DEFAULT NULL`,
    },
    {
      version: 51,
      name: 'add_ai_usage_cache_and_estimated_cost_columns',
      sql: `ALTER TABLE ai_usage
        ADD COLUMN IF NOT EXISTS cache_creation_input_tokens INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS cache_read_input_tokens INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS estimated_cost_usd DECIMAL(10,6) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS request_count INT DEFAULT 0`,
    },
    {
      version: 52,
      name: 'alter_rel_entities_l0_raw_to_mediumtext',
      sql: 'ALTER TABLE rel_entities MODIFY l0_raw MEDIUMTEXT',
    },
    {
      version: 53,
      name: 'add_workflow_edges_and_steps_tables_and_rel_content',
      sql: `CREATE TABLE IF NOT EXISTS workflow_steps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_instance_id VARCHAR(36) NOT NULL,
  step_index INT NOT NULL,
  step_id VARCHAR(64) NOT NULL,
  status ENUM('pending','running','completed','failed','timeout','paused') DEFAULT 'pending',
  output JSON DEFAULT NULL,
  error TEXT DEFAULT NULL,
  started_at DATETIME DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  retry_count INT DEFAULT 0,
  last_error TEXT DEFAULT NULL,
  retry_status ENUM('pending','running','retrying','failed') DEFAULT 'pending',
  retry_delay_ms INT DEFAULT 1000,
  max_retries INT DEFAULT 3,
  timeout_seconds INT DEFAULT 90,
  is_long_running BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (workflow_instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE,
  UNIQUE KEY unique_step (workflow_instance_id, step_index),
  INDEX idx_workflow_instance (workflow_instance_id),
  INDEX idx_status (status),
  INDEX idx_retry_status (retry_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflow_edges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_template_id VARCHAR(255) NOT NULL,
  from_step_index INT NOT NULL,
  to_step_index INT NOT NULL,
  condition JSON DEFAULT NULL,
  edge_type ENUM('sequential','conditional','parallel_branch','parallel_merge') DEFAULT 'sequential',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workflow_edges_template (workflow_template_id),
  INDEX idx_workflow_edges_from (workflow_template_id, from_step_index),
  INDEX idx_workflow_edges_to (workflow_template_id, to_step_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE rel_entities ADD COLUMN IF NOT EXISTS content TEXT AFTER l2_insight;`,
    },
    {
      version: 54,
      name: 'X1-33_rel_entities_schema_alignment',
      sql: `-- X1-33: Align rel_entities with production schema (22 columns)
-- This brings fresh installs to feature parity with live TiDB instance.

-- 1. Add missing core columns used across codebase
ALTER TABLE rel_entities
  ADD COLUMN IF NOT EXISTS name VARCHAR(255) DEFAULT NULL AFTER uri,
  ADD COLUMN IF NOT EXISTS domain VARCHAR(50) DEFAULT 'general' AFTER type,
  ADD COLUMN IF NOT EXISTS confidence DECIMAL(3,2) DEFAULT 0.00 AFTER domain,
  ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) DEFAULT NULL AFTER confidence,
  ADD COLUMN IF NOT EXISTS l0_raw MEDIUMTEXT DEFAULT NULL AFTER confidence,
  ADD COLUMN IF NOT EXISTS l1_summary VARCHAR(500) DEFAULT NULL AFTER l0_raw,
  ADD COLUMN IF NOT EXISTS l2_insight TEXT DEFAULT NULL AFTER l1_summary;

-- 2. Add legacy/planned columns present in production (for compatibility)
ALTER TABLE rel_entities
  ADD COLUMN IF NOT EXISTS temporal_type VARCHAR(20) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS stale_since DATETIME DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS parent_uri VARCHAR(255) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS external_id VARCHAR(255) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS external_platform VARCHAR(50) DEFAULT NULL;

-- 3. Add missing indexes for performance and user isolation
CREATE INDEX IF NOT EXISTS idx_rel_entities_user_id ON rel_entities(user_id);
CREATE INDEX IF NOT EXISTS idx_rel_entities_domain ON rel_entities(domain);
CREATE INDEX IF NOT EXISTS idx_rel_entities_created_at ON rel_entities(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rel_type_status_created ON rel_entities(type, status, created_at DESC);`,
    },
    {
      version: 55,
      name: 'X1-31_drop_workflow_steps_table',
      sql: `-- X1-31: workflow_steps table was dead code (no INSERTs, guarded UPDATEs removed).
-- Safe to drop. No persisted step state exists; retries handled in-memory.
DROP TABLE IF EXISTS workflow_steps;`,
    },
  ];

  async function runMigrations() {
  let connection;
  try {
    connection = await mysql.createConnection(config);
    console.log('Connected to database for migrations.');

    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          version INT NOT NULL UNIQUE,
          name VARCHAR(255) NOT NULL,
          applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );`);

    const [applied] = await connection.query(
      'SELECT version FROM schema_migrations'
    );
    const appliedVersions = new Set(applied.map((r) => r.version));

    for (const m of migrations) {
      if (!appliedVersions.has(m.version)) {
        console.log(`Applying migration v${m.version}: ${m.name}...`);
        try {
          await connection.query(m.sql);
          await connection.query(
            'INSERT INTO schema_migrations (version, name) VALUES (?, ?)',
            [m.version, m.name]
          );
          console.log('✅ Success');
        } catch (error) {
          // If error is about duplicate column, treat as success (column already exists)
          if (
            error.message &&
            error.message.includes('Duplicate column name')
          ) {
            console.log(
              `⚠️ Column already exists, marking migration v${m.version} as applied.`
            );
            await connection.query(
              'INSERT INTO schema_migrations (version, name) VALUES (?, ?)',
              [m.version, m.name]
            );
          } else {
            console.error(`❌ Migration v${m.version} failed:`, error.message);
            throw error;
          }
        }
      } else {
        console.log(`Migration v${m.version} already applied.`);
      }
    }
    console.log('All migrations complete.');
  } catch (e) {
    console.error('❌ Migration failed:', e.message);
  } finally {
    if (connection) await connection.end();
  }
}

runMigrations();
