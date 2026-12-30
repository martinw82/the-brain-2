-- ============================================================
-- THE BRAIN v6 — Database Schema
-- MySQL / TiDB compatible
-- Run this once against your TiDB Cloud / MySQL instance
-- ============================================================

CREATE DATABASE IF NOT EXISTS the_brain CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE the_brain;

SET foreign_key_checks = 0;

-- ── USERS ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  email         VARCHAR(255)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,
  name          VARCHAR(255),
  goal          TEXT,                          -- e.g. "£3000/mo → Thailand"
  monthly_target INT          DEFAULT 3000,
  currency      VARCHAR(8)   DEFAULT 'GBP',
  timezone      VARCHAR(64)  DEFAULT 'Europe/London',
  ai_provider   VARCHAR(32)   DEFAULT NULL,
  ai_settings   JSON          DEFAULT NULL,
  created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ── PROJECTS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
  id              VARCHAR(64)   PRIMARY KEY,   -- user-defined slug e.g. "startifi"
  user_id         VARCHAR(36)   NOT NULL,
  life_area_id    VARCHAR(36)   DEFAULT NULL,
  name            VARCHAR(255)  NOT NULL,
  emoji           VARCHAR(8)    DEFAULT '📁',
  phase           VARCHAR(32)   DEFAULT 'BOOTSTRAP',
  status          VARCHAR(32)   DEFAULT 'active',
  priority        INT           DEFAULT 99,
  revenue_ready   TINYINT(1)    DEFAULT 0,
  income_target   INT           DEFAULT 0,
  momentum        INT           DEFAULT 3,
  last_touched    VARCHAR(8),                  -- YYYY-MM
  description     TEXT,
  next_action     TEXT,
  blockers        JSON,                        -- array of strings
  tags            JSON,                        -- array of strings
  skills          JSON,                        -- array of strings
  integrations    JSON,                        -- key/value pairs
  active_file     VARCHAR(512)  DEFAULT 'PROJECT_OVERVIEW.md',
  health          INT           DEFAULT 100,
  project_template_id VARCHAR(36) DEFAULT NULL,
  framework_template_id VARCHAR(36) DEFAULT NULL,
  framework       VARCHAR(64)   DEFAULT NULL,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_projects (user_id, priority),
  INDEX idx_project_template (project_template_id),
  INDEX idx_framework (framework)
);

-- ── PROJECT CUSTOM FOLDERS ───────────────────────────────────
CREATE TABLE IF NOT EXISTS project_custom_folders (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  project_id  VARCHAR(64)   NOT NULL,
  user_id     VARCHAR(36)   NOT NULL,
  folder_id   VARCHAR(128)  NOT NULL,          -- e.g. "pitch-deck"
  label       VARCHAR(255)  NOT NULL,          -- e.g. "Pitch Deck"
  icon        VARCHAR(8)    DEFAULT '📁',
  description TEXT,
  sort_order  INT           DEFAULT 0,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE KEY unique_folder (project_id, folder_id),
  INDEX idx_project_folders (project_id)
);

-- ── PROJECT FILES ─────────────────────────────────────────────
-- MIGRATION NOTE (Phase 2.2):
-- Files currently stored as base64 in LONGTEXT (up to 4GB capacity).
-- To migrate to object storage (S3/R2/Azure):
-- 1. Add optional `file_url VARCHAR(2048)` column to project_files
-- 2. ImageViewer/BinaryViewer components accept BOTH base64 (data:) and URLs
-- 3. Gradual migration: new files upload to object storage, old files stay as base64
-- 4. UI detects source: content.startsWith('data:') → base64, else → URL
-- 5. At 100% migration completion, drop content column
-- This design allows zero-downtime migration across all file types.
CREATE TABLE IF NOT EXISTS project_files (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  project_id  VARCHAR(64)   NOT NULL,
  user_id     VARCHAR(36)   NOT NULL,
  path        VARCHAR(512)  NOT NULL,          -- e.g. "system/DEVLOG.md"
  content     LONGTEXT,
  content_type VARCHAR(100) DEFAULT 'text/markdown',  -- MIME type for the file
  storage_ref  JSON         DEFAULT NULL,            -- For R2/S3 references (large files)
  deleted_at  DATETIME      DEFAULT NULL,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE KEY unique_file (project_id, path),
  INDEX idx_project_files (project_id),
  INDEX idx_project_files_active (project_id, deleted_at),
  FULLTEXT INDEX ft_file_content (content)    -- enables full-text search
);

-- ── FILE METADATA (Roadmap 2.3) ───────────────────────────
-- Metadata for files: category, status, custom fields, tags
-- Flexible JSON column allows extensibility without schema changes
CREATE TABLE IF NOT EXISTS file_metadata (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  file_id     INT           NOT NULL,
  project_id  VARCHAR(64)   NOT NULL,
  user_id     VARCHAR(36)   NOT NULL,
  file_path   VARCHAR(512)  NOT NULL,
  category    VARCHAR(64)   DEFAULT NULL,     -- e.g., "design", "documentation", "research"
  status      VARCHAR(32)   DEFAULT 'draft',  -- draft/in-progress/review/final/archived
  metadata_json JSON        DEFAULT NULL,     -- {custom: {key: value}} for extensibility
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_file_metadata (project_id, file_path),
  INDEX idx_project_metadata (project_id, category, status),
  INDEX idx_file_status (project_id, status)
);

-- ── STAGING ──────────────────────────────────────────────────
-- MIGRATION NOTE (Phase 2.3):
-- Files can now be moved from staging/ to project folders.
-- folder_path tracks the final location (e.g., "design-assets/logo.png")
-- filed_at records when the item was moved from staging to folder.
CREATE TABLE IF NOT EXISTS staging (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  project_id  VARCHAR(64)   NOT NULL,
  name        VARCHAR(512)  NOT NULL,
  tag         VARCHAR(32)   DEFAULT 'IDEA_',
  status      VARCHAR(32)   DEFAULT 'in-review',
  notes       TEXT,
  folder_path VARCHAR(512)  DEFAULT NULL,     -- e.g., "design-assets/logo.png" (Phase 2.3)
  filed_at    DATETIME      DEFAULT NULL,     -- When moved from staging to folder (Phase 2.3)
  added       VARCHAR(8),                      -- YYYY-MM
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  INDEX idx_user_staging (user_id, status),
  INDEX idx_filing (project_id, folder_path, status)  -- Phase 2.3: for filtering filed items
);

-- ── IDEAS ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ideas (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  title       TEXT          NOT NULL,
  score       INT           DEFAULT 5,
  tags        JSON,
  added       VARCHAR(8),                      -- YYYY-MM
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_ideas (user_id)
);

-- ── SESSIONS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sessions (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  project_id  VARCHAR(64),
  duration_s  INT           DEFAULT 0,         -- seconds
  log         TEXT,
  started_at  DATETIME,
  ended_at    DATETIME,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_sessions (user_id, created_at)
);

-- ── COMMENTS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS comments (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  project_id  VARCHAR(64)   NOT NULL,
  file_path   VARCHAR(512)  NOT NULL,
  text        TEXT          NOT NULL,
  resolved    TINYINT(1)    DEFAULT 0,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_comments (project_id, file_path)
);

-- ── AUTH TOKENS (refresh token store) ───────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  token_hash  VARCHAR(255)  NOT NULL,
  expires_at  DATETIME      NOT NULL,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_token (token_hash)
);

-- ── MIGRATIONS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schema_migrations (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  version     INT           NOT NULL UNIQUE,
  name        VARCHAR(255)  NOT NULL,
  applied_at  DATETIME      DEFAULT CURRENT_TIMESTAMP
);

-- ── LIFE AREAS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS life_areas (
  id                  VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id             VARCHAR(36)   NOT NULL,
  name                VARCHAR(255)  NOT NULL,
  color               VARCHAR(16)   DEFAULT '#3b82f6',
  icon                VARCHAR(8)    DEFAULT '🌐',
  description         TEXT,
  target_hours_weekly INT           DEFAULT NULL,
  health_score        INT           DEFAULT 100,
  sort_order          INT           DEFAULT 0,
  created_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_areas (user_id, sort_order)
);

-- ── GOALS ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS goals (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  title           VARCHAR(255)  NOT NULL,
  target_amount   INT           NOT NULL,
  current_amount  INT           DEFAULT 0,
  currency        VARCHAR(8)    DEFAULT 'GBP',
  timeframe       VARCHAR(32)   DEFAULT 'monthly',
  category        VARCHAR(32)   DEFAULT 'income',
  description     TEXT          DEFAULT NULL,
  parent_goal_id  VARCHAR(36)   DEFAULT NULL,
  status          VARCHAR(32)   DEFAULT 'active',
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_goal_id) REFERENCES goals(id) ON DELETE CASCADE,
  INDEX idx_user_goals (user_id, status)
);

-- ── GOAL CONTRIBUTIONS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS goal_contributions (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  goal_id         VARCHAR(36)   NOT NULL,
  user_id         VARCHAR(36)   NOT NULL,
  project_id      VARCHAR(64)   DEFAULT NULL,
  source_label    VARCHAR(255),
  amount          INT           NOT NULL,
  date            VARCHAR(10),                     -- YYYY-MM-DD
  notes           TEXT,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_goal_contributions (goal_id, date)
);

-- ── TAGS ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tags (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id     VARCHAR(36)   NOT NULL,
  name        VARCHAR(128)  NOT NULL,
  color       VARCHAR(16)   DEFAULT '#3b82f6',
  category    VARCHAR(32)   DEFAULT 'custom', -- area/skill/status/custom
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_tag (user_id, name),
  INDEX idx_user_tags (user_id)
);

-- ── ENTITY TAGS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS entity_tags (
  id          VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  tag_id      VARCHAR(36)   NOT NULL,
  user_id     VARCHAR(36)   NOT NULL,
  entity_type VARCHAR(32)   NOT NULL, -- project/idea/staging/goal
  entity_id   VARCHAR(64)   NOT NULL,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE,
  UNIQUE KEY unique_entity_tag (tag_id, entity_type, entity_id),
  INDEX idx_entity_tags (user_id, entity_type, entity_id)
);

-- ── ENTITY LINKS ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS entity_links (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  source_type     VARCHAR(32)   NOT NULL,
  source_id       VARCHAR(64)   NOT NULL,
  target_type     VARCHAR(32)   NOT NULL,
  target_id       VARCHAR(64)   NOT NULL,
  relationship    VARCHAR(32)   DEFAULT 'related', -- parent/child/related/blocks/supports
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_link (user_id, source_type, source_id, target_type, target_id),
  INDEX idx_entity_links_source (user_id, source_type, source_id),
  INDEX idx_entity_links_target (user_id, target_type, target_id)
);

-- ── DAILY CHECKINS (Phase 2.5) ─────────────────────────────
-- Track daily user state for AI-driven task routing
CREATE TABLE IF NOT EXISTS daily_checkins (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  date            VARCHAR(10)   NOT NULL,          -- YYYY-MM-DD
  sleep_hours     INT           DEFAULT NULL,      -- 0-24
  energy_level    INT           DEFAULT NULL,      -- 0-10
  gut_symptoms    INT           DEFAULT NULL,      -- 0-10
  training_done   TINYINT(1)    DEFAULT 0,
  notes           TEXT,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_date (user_id, date),
  INDEX idx_user_date (user_id, date)
);

-- ── TRAINING LOGS (Phase 2.6) ─────────────────────────────
-- Track individual training sessions for weekly count + correlation with energy
CREATE TABLE IF NOT EXISTS training_logs (
  id                VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id           VARCHAR(36)   NOT NULL,
  date              VARCHAR(10)   NOT NULL,          -- YYYY-MM-DD
  duration_minutes  INT           NOT NULL,          -- session length in minutes
  type              VARCHAR(32)   NOT NULL DEFAULT 'solo',  -- solo/class/sparring/conditioning/other
  notes             TEXT,
  energy_after      INT           DEFAULT NULL,      -- 0-10
  created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_training_user_date (user_id, date)
);

-- ── OUTREACH LOG (Phase 2.7) ─────────────────────────────────
-- Track daily outreach actions for AI coach enforcement
CREATE TABLE IF NOT EXISTS outreach_log (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  date            VARCHAR(10)   NOT NULL,          -- YYYY-MM-DD
  type            VARCHAR(32)   NOT NULL DEFAULT 'message',  -- message/post/call/email/other
  target          VARCHAR(255)  DEFAULT NULL,      -- person/platform/channel
  project_id      VARCHAR(64)   DEFAULT NULL,
  notes           TEXT,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_outreach_user_date (user_id, date)
);

-- ── WEEKLY REVIEWS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS weekly_reviews (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  week_start      VARCHAR(10)   NOT NULL,             -- YYYY-MM-DD (Monday)
  data_json       TEXT,                               -- aggregated stats snapshot
  what_shipped    TEXT,
  what_blocked    TEXT,
  next_priority   TEXT,
  ai_analysis     TEXT,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_weekly_reviews_user_week (user_id, week_start)
);

-- ── TEMPLATES ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS templates (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   DEFAULT NULL, -- NULL means system-wide
  name            VARCHAR(255)  NOT NULL,
  description     TEXT,
  icon            VARCHAR(8)    DEFAULT '📄',
  category        VARCHAR(32)   DEFAULT 'custom',
  config          JSON          NOT NULL,
  is_system       TINYINT(1)    DEFAULT 0,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_templates (user_id, category)
);

-- ── SYNC STATE (Phase 2.4B / 3.4) ────────────────────────────
CREATE TABLE IF NOT EXISTS sync_state (
  id                VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  project_id        VARCHAR(36)   NOT NULL,
  user_id           VARCHAR(36)   NOT NULL,
  folder_handle_key VARCHAR(255),              -- IndexedDB key reference
  sync_status       VARCHAR(32)   DEFAULT 'idle', -- idle, syncing, error
  last_sync_at      DATETIME,
  created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_project_sync (project_id, user_id)
);

-- ── SYNC FILE STATE (Phase 2.4B) ─────────────────────────────
CREATE TABLE IF NOT EXISTS sync_file_state (
  id                  VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  project_id          VARCHAR(36)   NOT NULL,
  file_path           VARCHAR(512)  NOT NULL,
  desktop_content_hash VARCHAR(64),             -- SHA256 of desktop version
  cloud_content_hash   VARCHAR(64),             -- SHA256 of cloud version
  last_sync_at        DATETIME,
  created_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE KEY unique_sync_file (project_id, file_path)
);

-- ── TASKS (Phase 5.4) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tasks (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  project_id VARCHAR(64) DEFAULT NULL,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(256) NOT NULL,
  description TEXT,
  context_uri VARCHAR(512) DEFAULT NULL,         -- brain:// reference
  assignee_type ENUM('human', 'agent', 'integration') DEFAULT 'human',
  assignee_id VARCHAR(64) DEFAULT 'user',        -- agent ID, 'user', or integration ID
  assignee_context JSON DEFAULT NULL,            -- extra context for assignee
  status ENUM('pending', 'in_progress', 'blocked', 'review', 'complete', 'cancelled') DEFAULT 'pending',
  priority ENUM('critical', 'high', 'medium', 'low') DEFAULT 'medium',
  due_date DATE DEFAULT NULL,
  parent_task_id VARCHAR(36) DEFAULT NULL,       -- for subtasks
  workflow_instance_id VARCHAR(36) DEFAULT NULL, -- link to workflow execution
  workflow_step_id VARCHAR(64) DEFAULT NULL,     -- which step in template
  assigned_by ENUM('ai', 'user', 'workflow') DEFAULT 'user',
  assignment_reason TEXT,                        -- why this assignee was chosen
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  started_at DATETIME DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  result_summary TEXT,                           -- what was accomplished
  output_uris JSON DEFAULT NULL,                 -- brain:// references to outputs
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (parent_task_id) REFERENCES tasks(id) ON DELETE SET NULL,
  FOREIGN KEY (workflow_instance_id) REFERENCES workflow_instances(id) ON DELETE SET NULL,
  INDEX idx_tasks_user_status (user_id, status),
  INDEX idx_tasks_assignee (assignee_type, assignee_id, status),
  INDEX idx_tasks_project (project_id),
  INDEX idx_tasks_due_date (due_date),
  INDEX idx_tasks_priority (priority)
);

-- ============================================================
-- BRAIN OS v2.2 — REL Foundation Tables
-- Phase 0: Relational Entity Graph + Trust Ladder + Worker Registry
-- ============================================================

-- ── REL ENTITIES ────────────────────────────────────────────────
-- X1-33 aligned: matches production schema (22 columns)
CREATE TABLE IF NOT EXISTS rel_entities (
  uri             VARCHAR(255)  PRIMARY KEY,
  name            VARCHAR(255)  DEFAULT NULL,
  type            VARCHAR(50)   NOT NULL,
  domain          VARCHAR(50)   DEFAULT 'general',
  status          VARCHAR(20)   DEFAULT 'pending',
  status_detail   VARCHAR(50)   DEFAULT 'pending_synthesis',
  l0_raw          MEDIUMTEXT    DEFAULT NULL,
  l1_summary      VARCHAR(500)  DEFAULT NULL,
  l2_insight      TEXT          DEFAULT NULL,
  confidence      DECIMAL(3,2)  DEFAULT 0.00,
  user_id         VARCHAR(36)   DEFAULT NULL,
  content         TEXT          DEFAULT NULL,
  metadata        JSON          DEFAULT NULL,
  checksum        VARCHAR(64)   DEFAULT NULL,
  scope           VARCHAR(20)   DEFAULT NULL,
  memory_type     VARCHAR(20)   DEFAULT NULL,
  temporal_type   VARCHAR(20)   DEFAULT NULL,
  stale_since     DATETIME      DEFAULT NULL,
  parent_uri      VARCHAR(255)  DEFAULT NULL,
  external_id     VARCHAR(255)  DEFAULT NULL,
  external_platform VARCHAR(50)  DEFAULT NULL,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rel_type_status (type, status),
  INDEX idx_rel_scope (scope, memory_type),
  INDEX idx_rel_entities_user_id (user_id),
  INDEX idx_rel_entities_domain (domain),
  INDEX idx_rel_entities_created_at (created_at DESC),
  INDEX idx_rel_type_status_created (type, status, created_at DESC),
  INDEX idx_rel_entities_status_detail (status_detail),
  INDEX idx_rel_entities_temporal (temporal_type, stale_since)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── REL ENTITY LINKS ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rel_entity_links (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  source_uri    VARCHAR(255)  NOT NULL,
  target_uri    VARCHAR(255)  NOT NULL,
  relation_type VARCHAR(30)   NOT NULL,
  confidence    FLOAT         DEFAULT 1.0,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (source_uri) REFERENCES rel_entities(uri) ON DELETE CASCADE,
  FOREIGN KEY (target_uri) REFERENCES rel_entities(uri) ON DELETE CASCADE,
  UNIQUE KEY unique_rel_link (source_uri, target_uri, relation_type),
  INDEX idx_rel_source (source_uri, relation_type),
  INDEX idx_rel_target (target_uri, relation_type)
);

-- ── REL ENTITY TAGS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rel_entity_tags (
  uri           VARCHAR(255)  NOT NULL,
  tag           VARCHAR(100)  NOT NULL,
  inherited     BOOLEAN       DEFAULT FALSE,
  PRIMARY KEY (uri, tag),
  FOREIGN KEY (uri) REFERENCES rel_entities(uri) ON DELETE CASCADE
);

-- ── ENTITY SCHEMA HINTS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS entity_schema_hints (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  type          VARCHAR(50)   NOT NULL,
  domain        VARCHAR(50)   NOT NULL,
  expected_metadata JSON     DEFAULT NULL,
  description   TEXT          DEFAULT NULL,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_type_domain (type, domain)
);

INSERT IGNORE INTO entity_schema_hints (type, domain, expected_metadata, description) VALUES
  ('Person', 'lead', '["business_name","phone","address","website_url","niche","score"]', 'Scraped business before contact'),
  ('Person', 'client', '["business_name","phone","niche","deal_value","start_date"]', 'Converted lead'),
  ('Asset', 'website', '["url","template","built_for_person_id","price_quoted","status"]', 'Built website for outreach'),
  ('Campaign', 'outreach', '["niche","location","date_run","leads_scraped","leads_contacted"]', 'Outreach batch'),
  ('Revenue_Event', 'sale', '["amount_gbp","client_person_id","service","date","status"]', 'Money received'),
  ('Asset', 'video', '["topic","niche","script_url","video_url","platform","duration_seconds"]', 'Generated video'),
  ('Campaign', 'content', '["topic","niche","style","date_run","videos_produced"]', 'Content production batch'),
  ('Review', 'weekly', '["week_start","energy_rating","shipped","blocked","revenue_total","top_3_next"]', 'Weekly review output'),
  ('Workflow', 'workflow_def', '["json_path","version","steps_count","framework"]', 'Workflow definition'),
  ('WorkflowRun', 'execution', '["workflow_uri","started_at","status","steps_completed"]', 'Workflow execution instance'),
  ('Task', 'workflow_step', '["run_uri","step_id","worker","gate","status"]', 'Step in workflow execution'),
  ('Agent', 'worker', '["capabilities","host","status","last_seen"]', 'Worker/Agent'),
  ('Campaign', 'meta_ads', '["budget","objective","status","start_date"]', 'Meta ad campaign'),
  ('Metric', 'ad_performance', '["ctr","cpm","roas","spend_gbp"]', 'Ad performance data'),
  ('Revenue_Event', 'ad_spend', '["amount_gbp","campaign_id","date","platform"]', 'Ad spend (negative revenue)'),
  ('Revenue_Event', 'subscription', '["amount_gbp","client_id","service","billing_cycle"]', 'Recurring revenue');

-- ── SYNTHESIS & QUALITY ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS synthesis_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chat_uri VARCHAR(255) NOT NULL,
  phase VARCHAR(50) NOT NULL,
  message TEXT,
  duration_ms INT DEFAULT NULL,
  metadata JSON DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_synthesis_logs_chat (chat_uri),
  INDEX idx_synthesis_logs_phase (phase)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS synthesis_chunks (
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
  FOREIGN KEY (chat_uri) REFERENCES rel_entities(uri) ON DELETE CASCADE,
  UNIQUE KEY unique_chat_index (chat_uri, chunk_index)
);

CREATE TABLE IF NOT EXISTS entity_contradictions (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  entity_a_uri VARCHAR(255) NOT NULL,
  entity_b_uri VARCHAR(255) NOT NULL,
  contradiction_type ENUM('direct', 'partial', 'assumption', 'temporal', 'perspective') DEFAULT NULL,
  severity ENUM('high', 'medium', 'low') DEFAULT 'medium',
  description TEXT DEFAULT NULL,
  resolution_status ENUM('pending', 'resolved', 'dismissed') DEFAULT 'pending',
  resolution_strategy VARCHAR(50) DEFAULT NULL,
  resolution_notes TEXT DEFAULT NULL,
  resolved_at DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS deduplication_log (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  original_entity_uri VARCHAR(255) NOT NULL,
  merged_into_uri VARCHAR(255) DEFAULT NULL,
  merge_level ENUM('exact', 'semantic', 'fuzzy', 'cross_document') NOT NULL,
  similarity_score DECIMAL(3,2) DEFAULT NULL,
  action ENUM('merged', 'kept_both', 'replaced', 'dismissed') NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS synthesis_audit (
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
  llm_provider VARCHAR(50) DEFAULT NULL,
  llm_model VARCHAR(100) DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  estimated_cost_usd DECIMAL(10,4) DEFAULT '0.00',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ── WORKER CAPABILITIES ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS worker_capabilities (
  worker_id     VARCHAR(255)  PRIMARY KEY,
  type          VARCHAR(20)   NOT NULL,
  capabilities  JSON          DEFAULT NULL,
  status        VARCHAR(20)   DEFAULT 'offline',
  last_seen     DATETIME      DEFAULT NULL,
  INDEX idx_worker_status (status)
);

-- ── WORKER CONNECTIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS worker_connections (
  id              VARCHAR(64)   PRIMARY KEY,
  worker_id       VARCHAR(64)   NOT NULL UNIQUE,
  user_id         VARCHAR(36)   NOT NULL,
  name            VARCHAR(255),
  worker_type     ENUM('smart', 'dumb') DEFAULT 'dumb',
  capabilities    JSON          DEFAULT NULL,
  status          ENUM('online', 'offline', 'busy') DEFAULT 'offline',
  version         VARCHAR(50)   DEFAULT NULL,
  platform        VARCHAR(50)   DEFAULT NULL,
  connection_type VARCHAR(20)   DEFAULT 'sse',
  supported_protocols JSON     DEFAULT NULL,
  metadata        JSON          DEFAULT NULL,
  current_job_id  VARCHAR(64)   DEFAULT NULL,
  connected_at    TIMESTAMP     NULL,
  last_seen       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at      TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  INDEX idx_worker_type (worker_type),
  INDEX idx_last_seen (last_seen)
);

-- ── EXECUTION LOG ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS execution_log (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  run_id        VARCHAR(36)   DEFAULT NULL,
  parent_run_id VARCHAR(36)   DEFAULT NULL,
  workflow_id   VARCHAR(255)  DEFAULT NULL,
  worker_id     VARCHAR(255)  DEFAULT NULL,
  provider      VARCHAR(100)  DEFAULT NULL,
  cost_usd      DECIMAL(10,6) DEFAULT NULL,
  tokens_used   INT           DEFAULT NULL,
  duration_ms   INT           DEFAULT NULL,
  quality_score FLOAT         DEFAULT NULL,
  status        VARCHAR(20)   DEFAULT NULL,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_run (run_id),
  INDEX idx_exec_workflow (workflow_id)
);

-- ── AI USAGE TRACKING ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_usage (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       VARCHAR(36)   NOT NULL,
  date          DATE          NOT NULL,
  provider      VARCHAR(50)   NOT NULL,
  model         VARCHAR(100)  NOT NULL,
  input_tokens  INT           DEFAULT 0,
  output_tokens INT           DEFAULT 0,
  cost_usd      DECIMAL(10,6) DEFAULT 0,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_date_provider (user_id, date, provider)
);

-- ── WORKFLOW TRUST ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_trust (
  id                    VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  workflow_id           VARCHAR(255)  NOT NULL,
  project_id            VARCHAR(255)  DEFAULT NULL,
  current_tier          INT           DEFAULT 1,
  run_count             INT           DEFAULT 0,
  approval_count        INT           DEFAULT 0,
  consecutive_approvals INT           DEFAULT 0,
  last_regression_at    DATETIME      DEFAULT NULL,
  promoted_to_tier2_at  DATETIME      DEFAULT NULL,
  promoted_to_tier3_at  DATETIME      DEFAULT NULL,
  tier_locked           BOOLEAN       DEFAULT FALSE,
  created_at            DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_workflow_trust (workflow_id)
);

-- ── TRUST EVENTS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trust_events (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  workflow_id   VARCHAR(255)  NOT NULL,
  run_id        VARCHAR(36)   DEFAULT NULL,
  gate_name     VARCHAR(255)  DEFAULT NULL,
  decision      VARCHAR(20)   NOT NULL,
  notes         TEXT          DEFAULT NULL,
  decided_by    VARCHAR(255)  DEFAULT NULL,
  decided_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_trust_workflow (workflow_id)
);

-- ============================================================
-- WORKFLOW SYSTEM TABLES
-- ============================================================

-- ── WORKFLOW TEMPLATES ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_templates (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(36) DEFAULT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  icon VARCHAR(8) DEFAULT '🔄',
  category VARCHAR(64) DEFAULT 'custom',
  steps JSON NOT NULL,
  inputs JSON DEFAULT NULL,                      -- workflow input fields (topic, niche, etc.)
  triggers JSON DEFAULT NULL,                    -- trigger configuration
  version INT DEFAULT 1,
  is_system BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_workflow_templates_category (category),
  INDEX idx_workflow_templates_user (user_id)
);

-- ── WORKFLOW INSTANCES ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_instances (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  workflow_template_id VARCHAR(64) NOT NULL,
  project_id VARCHAR(64) DEFAULT NULL,
  user_id VARCHAR(36) NOT NULL,
  status ENUM('pending', 'running', 'paused', 'completed', 'failed', 'aborted', 'waiting_for_worker', 'awaiting_approval', 'revision_needed') DEFAULT 'pending',
  current_step_index INT DEFAULT 0,
  step_results JSON,
  execution_log TEXT,
  inputs JSON DEFAULT NULL,                      -- workflow inputs (topic, niche, etc.)
  started_by ENUM('user', 'ai', 'trigger') DEFAULT 'user',
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME DEFAULT NULL,
  estimated_completion DATETIME DEFAULT NULL,
  trust_tier INT DEFAULT 1,
  pending_gate TEXT DEFAULT NULL,
  resume_token VARCHAR(64) DEFAULT NULL COMMENT 'Brain-issued token for worker continuation (1.5-01)',
  worker_routing_log JSON DEFAULT NULL COMMENT 'Log of Brain vs Worker step routing for analysis',
  FOREIGN KEY (workflow_template_id) REFERENCES workflow_templates(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_workflow_instances_status (status),
  INDEX idx_workflow_instances_project (project_id),
  INDEX idx_workflow_instances_user (user_id),
  INDEX idx_workflow_instances_resume_token (resume_token)
);

-- ── WORKFLOW VERSIONS ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_versions (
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
);

-- ── WORKFLOW EDGES ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_edges (
  id                INT           NOT NULL AUTO_INCREMENT,
  workflow_template_id VARCHAR(255) NOT NULL,
  from_step_index   INT           NOT NULL,
  to_step_index     INT           NOT NULL,
  condition         JSON          DEFAULT NULL,
  edge_type         ENUM('sequential','conditional','parallel_branch','parallel_merge') DEFAULT 'sequential',
  created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_workflow_edges_template (workflow_template_id),
  INDEX idx_workflow_edges_from (workflow_template_id, from_step_index),
  INDEX idx_workflow_edges_to (workflow_template_id, to_step_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── COMMUNITY WORKFLOWS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS community_workflows (
  id                    VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  original_workflow_id  VARCHAR(64)   DEFAULT NULL,
  original_user_id      VARCHAR(36)   DEFAULT NULL,
  name                  VARCHAR(64)   NOT NULL,
  description           TEXT          DEFAULT NULL,
  icon                  VARCHAR(8)    DEFAULT '📋',
  category              VARCHAR(32)   DEFAULT 'general',
  steps                 JSON          NOT NULL,
  is_published          TINYINT(1)    DEFAULT 0,
  stars                 INT           DEFAULT 0,
  forks                 INT           DEFAULT 0,
  usage_count           INT           DEFAULT 0,
  avg_rating            FLOAT         DEFAULT 0,
  rating_count          INT           DEFAULT 0,
  published_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_community_workflows_category (category),
  INDEX idx_community_workflows_stars (stars),
  INDEX idx_community_workflows_usage (usage_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── ENTITY METRICS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS entity_metrics (
  id              VARCHAR(36)   NOT NULL,
  entity_uri      VARCHAR(500)  NOT NULL,
  metric_name     VARCHAR(100)  NOT NULL,
  metric_value    DECIMAL(10,4) DEFAULT NULL,
  source          VARCHAR(100)  DEFAULT NULL,
  recorded_at     DATETIME      NOT NULL,
  metadata        JSON          DEFAULT NULL,
  created_by      VARCHAR(36)   DEFAULT NULL,
  PRIMARY KEY (id),
  INDEX idx_entity_uri (entity_uri),
  INDEX idx_metric_name (metric_name),
  INDEX idx_recorded_at (recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── FILE SUMMARIES ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS file_summaries (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  project_id    VARCHAR(64)   NOT NULL,
  file_path     VARCHAR(512)  NOT NULL,
  l0_abstract   TEXT          DEFAULT NULL,
  l1_overview   TEXT          DEFAULT NULL,
  content_hash  VARCHAR(64)   DEFAULT NULL,
  token_count   INT           DEFAULT NULL,
  generated_at  DATETIME      DEFAULT NULL,
  updated_at    DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  generated_by  VARCHAR(64)   DEFAULT NULL,
  user_id       VARCHAR(36)   DEFAULT NULL,
  UNIQUE KEY unique_project_file_summary (project_id, file_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── INTEGRATION SYNC LOG ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS integration_sync_log (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  integration_id  VARCHAR(36)   NOT NULL,
  provider        ENUM('github','google','slack','discord','email') NOT NULL,
  sync_type       ENUM('full','incremental') DEFAULT 'incremental',
  direction       ENUM('inbound','outbound','bidirectional') DEFAULT 'inbound',
  status          ENUM('pending','running','completed','failed') DEFAULT 'pending',
  items_synced    INT           DEFAULT 0,
  errors          JSON          DEFAULT NULL,
  started_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  completed_at    DATETIME      DEFAULT NULL,
  INDEX idx_sync_log_user (user_id),
  INDEX idx_sync_log_status (status),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (integration_id) REFERENCES user_integrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── JOB QUEUE ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS job_queue (
  id                INT           NOT NULL AUTO_INCREMENT,
  job_id            VARCHAR(64)   NOT NULL,
  user_id           VARCHAR(36)   NOT NULL,
  job_type          VARCHAR(100)  NOT NULL,
  payload           JSON          DEFAULT NULL,
  status            ENUM('pending','assigned','running','completed','failed','cancelled') DEFAULT 'pending',
  priority          INT           DEFAULT 0,
  worker_id         VARCHAR(64)   DEFAULT NULL,
  assigned_to       VARCHAR(64)   DEFAULT NULL,
  workflow_id       VARCHAR(64)   DEFAULT NULL,   -- binds job to workflow_instances.id
  workflow_step_index INT         DEFAULT NULL,   -- which step the job executes
  task_id           VARCHAR(64)   DEFAULT NULL,
  project_id        VARCHAR(36)   DEFAULT NULL,
  result            JSON          DEFAULT NULL,
  error_message     TEXT          DEFAULT NULL,
  progress_percent  INT           DEFAULT 0,
  progress_message  VARCHAR(500)  DEFAULT NULL,
  started_at        TIMESTAMP     NULL DEFAULT NULL,
  completed_at      TIMESTAMP     NULL DEFAULT NULL,
  consumed_at       TIMESTAMP     NULL DEFAULT NULL, -- set by step executor after advancing
  created_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY job_id (job_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  INDEX idx_job_type (job_type),
  INDEX idx_worker_id (worker_id),
  INDEX idx_job_queue_workflow (workflow_id, workflow_step_index),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── MEMORIES ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS memories (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id         VARCHAR(36)   NOT NULL,
  category        ENUM('profile','preferences','entities','events','cases','patterns') NOT NULL,
  title           VARCHAR(255)  NOT NULL,
  content         TEXT          NOT NULL,
  source_type     ENUM('workflow','task','project','session','checkin','manual') DEFAULT 'manual',
  source_id       VARCHAR(36)   DEFAULT NULL,
  confidence      FLOAT         DEFAULT 0.5,
  is_active       TINYINT(1)    DEFAULT 1,
  last_accessed   DATETIME      DEFAULT NULL,
  accessed_count  INT           DEFAULT 0,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_memories_user_category (user_id, category),
  INDEX idx_memories_source (source_type, source_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── NOTIFICATIONS ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id       VARCHAR(36)   NOT NULL,
  type          VARCHAR(64)   NOT NULL,
  message       TEXT          NOT NULL,
  read          TINYINT(1)    DEFAULT 0,
  action_url    VARCHAR(512)  DEFAULT NULL,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  expires_at    DATETIME      DEFAULT NULL,
  INDEX idx_notifications_user_read (user_id, read),
  INDEX idx_notifications_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── PROJECT INTEGRATIONS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS project_integrations (
  id            VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  project_id    VARCHAR(64)   NOT NULL,
  provider      VARCHAR(32)   NOT NULL,
  repo_owner    VARCHAR(128)  DEFAULT NULL,
  repo_name     VARCHAR(128)  DEFAULT NULL,
  branch        VARCHAR(64)   DEFAULT 'main',
  access_token  TEXT          DEFAULT NULL,
  sync_enabled  TINYINT(1)    DEFAULT 0,
  last_sync_at  DATETIME      DEFAULT NULL,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_project_provider (project_id, provider)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── REL ENTITY EMBEDDINGS ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS rel_entity_embeddings (
  uri         VARCHAR(255)  PRIMARY KEY,
  embedding   JSON          DEFAULT NULL,
  model       VARCHAR(50)   DEFAULT 'text-embedding-3-small',
  tokens      INT           DEFAULT NULL,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uri) REFERENCES rel_entities(uri) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── USER AI SETTINGS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_ai_settings (
  id                  VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id             VARCHAR(36)   NOT NULL,
  provider            VARCHAR(32)   DEFAULT 'anthropic',
  model               VARCHAR(64)   DEFAULT 'claude-sonnet-4-20250514',
  api_key_encrypted   TEXT          DEFAULT NULL,
  created_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY user_id (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── USER INTEGRATIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_integrations (
  id                VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  user_id           VARCHAR(36)   NOT NULL,
  provider          ENUM('github','google','slack','discord','email') NOT NULL,
  access_token      TEXT          DEFAULT NULL,
  refresh_token     TEXT          DEFAULT NULL,
  token_expires_at  DATETIME      DEFAULT NULL,
  metadata          JSON          DEFAULT NULL,
  is_active         TINYINT(1)    DEFAULT 1,
  created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_provider (user_id, provider),
  INDEX idx_integrations_user (user_id),
  INDEX idx_integrations_provider (provider),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ── WORKFLOW INSTANCES MIGRATIONS ─────────────────────────────────────
-- Add missing columns for orphan detection, pause/resume, and worker routing
ALTER TABLE workflow_instances
  ADD COLUMN last_activity_at DATETIME DEFAULT NULL AFTER updated_at,
  ADD COLUMN pause_type VARCHAR(50) DEFAULT NULL AFTER last_activity_at,
  ADD COLUMN pause_reason TEXT DEFAULT NULL AFTER pause_type,
  ADD INDEX idx_workflow_instances_activity (last_activity_at);

-- ── WORKFLOW DEAD LETTER QUEUE ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workflow_dead_letter (
  id              VARCHAR(36)   PRIMARY KEY DEFAULT (UUID()),
  workflow_instance_id VARCHAR(36) NOT NULL,
  step_id         VARCHAR(64)   DEFAULT NULL,
  error_message   TEXT          DEFAULT NULL,
  error_stack     TEXT          DEFAULT NULL,
  step_input      JSON          DEFAULT NULL,
  step_output     JSON          DEFAULT NULL,
  worker_token    VARCHAR(512)  DEFAULT NULL,
  status          ENUM('pending_review', 'retrying', 'resolved', 'archived') DEFAULT 'pending_review',
  retry_count     INT           DEFAULT 0,
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dl_workflow (workflow_instance_id),
  INDEX idx_dl_status (status),
  INDEX idx_dl_created (created_at),
  FOREIGN KEY (workflow_instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

SET foreign_key_checks = 1;


-- ── AGENT OS: Sessions, Messages, Events ────────────────────────
CREATE TABLE IF NOT EXISTS agent_sessions (
  id                VARCHAR(36)   PRIMARY KEY,
  user_id           VARCHAR(36)   NOT NULL,
  agent_id          VARCHAR(100)  NOT NULL,
  agent_version     VARCHAR(50)   DEFAULT NULL,
  project_id        VARCHAR(64)   DEFAULT NULL,
  parent_session_id VARCHAR(36)   DEFAULT NULL,
  runtime           VARCHAR(32)   DEFAULT 'native',
  model             VARCHAR(100)  DEFAULT NULL,
  status            ENUM('created','active','completed','failed','interrupted','cancelled') DEFAULT 'created',
  synthesis_status  ENUM('none','pending','processing','complete','failed') DEFAULT 'none',
  synthesis_cursor  INT           DEFAULT 0,
  started_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  ended_at          DATETIME      DEFAULT NULL,
  token_usage       JSON          DEFAULT NULL,
  cost_usd          DECIMAL(10,4) DEFAULT 0.0000,
  metadata          JSON          DEFAULT NULL,
  created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_agent_sessions_user_id (user_id, created_at),
  INDEX idx_agent_sessions_agent_id (agent_id),
  INDEX idx_agent_sessions_project_id (project_id),
  INDEX idx_agent_sessions_parent (parent_session_id),
  INDEX idx_agent_sessions_status (status),
  INDEX idx_agent_sessions_synth (synthesis_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agent_messages (
  id          VARCHAR(36)   PRIMARY KEY,
  session_id  VARCHAR(36)   NOT NULL,
  seq         INT           NOT NULL,
  role        ENUM('system','user','assistant','tool','event') NOT NULL,
  content     MEDIUMTEXT    DEFAULT NULL,
  tool_calls  JSON          DEFAULT NULL,
  tool_results JSON         DEFAULT NULL,
  tokens      JSON          DEFAULT NULL,
  metadata    JSON          DEFAULT NULL,
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_session_seq (session_id, seq),
  INDEX idx_agent_messages_session (session_id, seq),
  CONSTRAINT fk_agent_messages_session FOREIGN KEY (session_id) REFERENCES agent_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agent_events (
  id        VARCHAR(36)   PRIMARY KEY,
  session_id VARCHAR(36) NOT NULL,
  kind      VARCHAR(50)  NOT NULL,
  severity  ENUM('info','warn','error') DEFAULT 'info',
  summary   VARCHAR(500) DEFAULT NULL,
  payload   JSON         DEFAULT NULL,
  rel_uri   VARCHAR(255) DEFAULT NULL,
  created_at DATETIME    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_agent_events_session (session_id, created_at),
  INDEX idx_agent_events_kind (kind),
  INDEX idx_agent_events_sev (severity),
  CONSTRAINT fk_agent_events_session FOREIGN KEY (session_id) REFERENCES agent_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
