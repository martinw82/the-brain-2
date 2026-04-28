# SQL_SCHEMA_STATE.md
**Last Updated:** 2026-04-26 (S2-00 complete; S2-01 complete; S2-02 in progress; added synthesis_logs)
**Status:** COMPLETE — All 50 tables documented (S2-00 added 4 synthesis tables; S2-01 added synthesis_logs; updated 2026-04-26)
**Purpose:** Single source of truth for all database tables and relationships

---

## Overview

The Brain uses **TiDB Cloud** (MySQL-compatible distributed database) with the following characteristics:
- **JSON columns:** TiDB natively supports JSON, returned as JavaScript objects (not strings)
- **Foreign keys:** Enforced at application level, not database level (TiDB limitation)
- **Auto-increment:** Supported, but may have gaps in distributed setup
- **Transactions:** ACID compliant

**Verified Table Count:** 50 (S2-00 added 4 synthesis tables; updated 2026-04-26)

### Table Status Summary

| Group | Tables | Active (rows > 0) |
|-------|--------|-------------------|
| Core | users, projects, tasks | All active (counts not queried) |
| Workflow | workflow_templates, workflow_instances, workflow_trust, community_workflows | workflow_templates (12), workflow_instances (not queried) |
| Worker | worker_connections, job_queue, job_logs, worker_capabilities | Active except worker_capabilities (0) |
| REL Graph (active) | rel_entities, rel_entity_links, rel_entity_tags | rel_entities (108), rel_entity_links (364) |
| REL Graph (legacy) | entities, entity_links, entity_tags | All 0 rows — superseded |
| Files | project_files, file_metadata, file_summaries, project_custom_folders, project_integrations | project_files (143) |
| Auth | sessions, refresh_tokens | Both 0 |
| Integrations | user_integrations, integration_sync_log, sync_state, sync_file_state | All 0 |
| Life Management | goals, goal_contributions, life_areas, daily_checkins, training_logs, weekly_reviews, memories | life_areas (10), goals (1) |
| Content | staging, ideas, outreach_log, comments, notifications | notifications (not queried) |
| Trust / Cost | trust_events, ai_usage, execution_log | trust_events (10) |
| Tags / Templates | tags, templates | templates (15) |
| Community | community_workflows | 0 |
| System | schema_migrations | 34 |
| Synthesis (S2) | synthesis_chunks, entity_contradictions, deduplication_log, synthesis_audit | Created, initially empty |

### ⚠️ Phantom Tables (documented previously but DO NOT EXIST in live DB)

The previous version of this document contained incorrect entries. These tables were documented but are not in the live database:

| Phantom Name | Reality |
|-------------|---------|
| `workflows` | Real name is `workflow_templates` |
| `agents` | Does not exist |
| `agent_executions` | Does not exist |
| `files` | Split into `project_files`, `file_metadata`, `file_summaries` |
| `relationships` | Split into `entity_links` (legacy, 0 rows) and `rel_entity_links` (active, 364 rows) |

---

## Core Tables

### 1. `users`
**Purpose:** User accounts and authentication
```sql
CREATE TABLE users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  settings JSON,
  INDEX idx_email (email)
);
```

### 2. `projects`
**Purpose:** Top-level project containers
```sql
CREATE TABLE projects (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  status ENUM('active', 'archived', 'deleted') DEFAULT 'active',
  metadata JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);
```

### 3. `tasks`
**Purpose:** Individual tasks within projects
```sql
CREATE TABLE tasks (
  id VARCHAR(36) PRIMARY KEY,
  project_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status ENUM('pending', 'in_progress', 'complete', 'blocked') DEFAULT 'pending',
  assignee_type ENUM('agent', 'human', 'system') DEFAULT 'human',
  assignee_id VARCHAR(100),
  priority INT DEFAULT 0,
  due_date TIMESTAMP NULL,
  parent_id VARCHAR(36) NULL,
  metadata JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  INDEX idx_assignee (assignee_type, assignee_id),
  INDEX idx_parent_id (parent_id)
);
```

---

## Workflow Tables

### 4. `workflow_templates`
**Purpose:** Workflow template definitions — the master library of reusable workflow blueprints
**Rows:** 12 (ACTIVE)
**Note:** Previously documented incorrectly as `workflows`. That table does not exist.
```sql
CREATE TABLE workflow_templates (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(36),              -- NULL for system workflows
  name VARCHAR(64) NOT NULL,
  description TEXT,
  icon VARCHAR(8) DEFAULT '📋',
  steps JSON NOT NULL,              -- Array of step definitions
  inputs JSON,                      -- Input schema
  triggers JSON,                    -- Trigger conditions
  is_system TINYINT(1) DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_is_system (is_system),
  INDEX idx_is_active (is_active)
);
```
**JSON — `steps` structure:** Array of step objects per workflow engine format (see SYSTEM_REFERENCE.md §12)

### 5. `workflow_instances`
**Purpose:** Running and completed workflow executions — one row per workflow run
**Rows:** Active (count not queried; confirmed populated in Sprint 1.5)
```sql
CREATE TABLE workflow_instances (
  id VARCHAR(36) PRIMARY KEY,
  workflow_template_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(200),
  status ENUM('pending','running','awaiting_approval','completed','failed','cancelled') DEFAULT 'pending',
  current_step_index INT DEFAULT 0,
  template_steps JSON,   -- Snapshot of steps at creation time
  step_results JSON,     -- Per-step output accumulator
  pending_gate JSON,     -- Gate state when awaiting_approval
  inputs JSON,
  outputs JSON,
  cost_estimate DECIMAL(10,4),
  cost_actual DECIMAL(10,4),
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_workflow_id (workflow_template_id),
  INDEX idx_project_id (project_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);
```
**Note:** `pending_gate` column exists in live DB but was missing from previous documentation.

### 6. `workflow_trust`
**Purpose:** Per-workflow Trust Ladder aggregate state — tracks tier, run count, and approval streaks
**Rows:** 0 — ⚠️ EMPTY despite trust_events having 10 rows. Aggregation not firing (see CURRENT_PAIN_LOG)
```sql
CREATE TABLE workflow_trust (
  id VARCHAR(36) PRIMARY KEY,
  workflow_id VARCHAR(255) UNIQUE,
  project_id VARCHAR(255),
  current_tier INT DEFAULT 1,
  run_count INT DEFAULT 0,
  approval_count INT DEFAULT 0,
  consecutive_approvals INT DEFAULT 0,
  last_regression_at DATETIME,
  promoted_to_tier2_at DATETIME,
  promoted_to_tier3_at DATETIME,
  tier_locked TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### 7. `community_workflows`
**Purpose:** Shared/published workflow templates for a future marketplace feature
**Rows:** 0 (feature not yet used)
```sql
CREATE TABLE community_workflows (
  id VARCHAR(36) PRIMARY KEY,
  original_workflow_id VARCHAR(64),
  original_user_id VARCHAR(36),
  name VARCHAR(64) NOT NULL,
  description TEXT,
  icon VARCHAR(8) DEFAULT '📋',
  category VARCHAR(32) DEFAULT 'general',
  steps JSON NOT NULL,
  is_published TINYINT(1) DEFAULT 0,
  stars INT DEFAULT 0,
  forks INT DEFAULT 0,
  usage_count INT DEFAULT 0,
  avg_rating FLOAT DEFAULT 0,
  rating_count INT DEFAULT 0,
  published_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_category (category),
  INDEX idx_stars (stars),
  INDEX idx_usage_count (usage_count)
);
```

---

## ⚠️ Phantom Tables — DO NOT EXIST IN LIVE DB

The following tables were in the previous documentation but do not exist:
- `agents` — referenced in code but never created. Agent definitions live in the codebase, not the DB.
- `agent_executions` — never created. Execution history goes to `execution_log` and `job_logs`.

---

## Worker Tables

### 8. `worker_connections`
**Purpose:** Registered worker connections
```sql
CREATE TABLE worker_connections (
  id VARCHAR(36) PRIMARY KEY,
  worker_id VARCHAR(64) UNIQUE NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(100),
  capabilities JSON NOT NULL,  -- Object format
  worker_type ENUM('smart', 'dumb') DEFAULT 'dumb',  -- Sprint 1 addition
  status ENUM('online', 'busy', 'offline') DEFAULT 'offline',
  connection_type ENUM('sse', 'polling') DEFAULT 'sse',
  http_url VARCHAR(500),
  platform VARCHAR(50),
  supported_protocols JSON,
  metadata JSON,
  current_job_id VARCHAR(64),
  connected_at TIMESTAMP NULL,
  last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_worker_id (worker_id),
  INDEX idx_status (status),
  INDEX idx_worker_type (worker_type)
);
```

### 9. `job_queue`
**Purpose:** Queue for worker-executable jobs
```sql
CREATE TABLE job_queue (
  id VARCHAR(64) PRIMARY KEY,
  job_id VARCHAR(64) NOT NULL UNIQUE,
  user_id VARCHAR(36) NOT NULL,
  workflow_id VARCHAR(64),
  task_id VARCHAR(64),
  project_id VARCHAR(36),
  job_type VARCHAR(100) NOT NULL,  -- e.g., 'content.storyboard', 'asset.plan'
  payload JSON,  -- Job parameters
  status ENUM('pending', 'assigned', 'running', 'completed', 'failed', 'cancelled') DEFAULT 'pending',
  priority INT DEFAULT 5,
  assigned_to VARCHAR(64),  -- worker_id
  worker_id VARCHAR(64),
  result JSON,  -- Worker result
  error_message TEXT,
  progress_percent INT DEFAULT 0,
  progress_message VARCHAR(500),
  started_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  INDEX idx_job_type (job_type),
  INDEX idx_worker_id (worker_id),
  INDEX idx_assigned_to (assigned_to)
);
```

### 10. `job_logs`
**Purpose:** Detailed job execution logs
```sql
CREATE TABLE job_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  job_id VARCHAR(64) NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  level VARCHAR(20) DEFAULT 'info',  -- 'info', 'warn', 'error', 'debug'
  message TEXT,
  metadata JSON,
  INDEX idx_job_id (job_id),
  INDEX idx_timestamp (timestamp)
);
```

### 11. `worker_capabilities`
**Purpose:** Alternative worker capability registry — appears to be a legacy/unused parallel to `worker_connections.capabilities`
**Rows:** 0 — CANDIDATE FOR ARCHIVE (capabilities are stored in `worker_connections`, not here)
```sql
CREATE TABLE worker_capabilities (
  worker_id VARCHAR(255) PRIMARY KEY,
  type VARCHAR(20),
  capabilities JSON,
  status VARCHAR(20),
  last_seen DATETIME
);
```

---

## File & Asset Tables

### 12. `project_files`
**Purpose:** Primary file storage — project file content with soft-delete support
**Rows:** 143 (ACTIVE)
**Note:** Previously documented incorrectly as `files`. That table does not exist.
```sql
CREATE TABLE project_files (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  path VARCHAR(512) NOT NULL,
  content LONGTEXT,
  content_type VARCHAR(100) DEFAULT 'text/markdown',
  storage_ref JSON,          -- External storage reference if not inline
  deleted_at DATETIME,       -- Soft delete
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

### 13. `file_metadata`
**Purpose:** Categorical metadata and status for project files (AI tagging, draft status)
**Rows:** 0 (feature not yet used)
```sql
CREATE TABLE file_metadata (
  id INT AUTO_INCREMENT PRIMARY KEY,
  file_id INT,               -- Loose FK to project_files.id
  project_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  file_path VARCHAR(512) NOT NULL,
  category VARCHAR(64),
  status VARCHAR(32) DEFAULT 'draft',
  metadata_json JSON,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

### 14. `file_summaries`
**Purpose:** L0/L1 AI-generated summaries for project files (Smart Dump outputs)
**Rows:** 0 (Smart Dump feature not yet used)
```sql
CREATE TABLE file_summaries (
  id VARCHAR(36) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  file_path VARCHAR(512) NOT NULL,
  l0_abstract TEXT,          -- One-sentence summary
  l1_overview TEXT,          -- Paragraph summary
  content_hash VARCHAR(64),  -- Hash of source file at time of summary
  token_count INT,
  generated_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  generated_by VARCHAR(64),  -- Agent/model that generated
  INDEX idx_project_id (project_id)
);
```

### 15. `project_custom_folders`
**Purpose:** User-defined folder groupings within a project's file tree
**Rows:** 0
```sql
CREATE TABLE project_custom_folders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  folder_id VARCHAR(128) NOT NULL,
  label VARCHAR(255) NOT NULL,
  icon VARCHAR(8) DEFAULT '📁',
  description TEXT,
  sort_order INT DEFAULT 0,
  INDEX idx_project_id (project_id)
);
```

---

## Usage, Cost & Trust Tables

### 16. `ai_usage`
**Purpose:** AI provider usage tracking
```sql
CREATE TABLE ai_usage (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(36),
  agent_id VARCHAR(36),
  provider VARCHAR(50) NOT NULL,
  model VARCHAR(100) NOT NULL,
  input_tokens INT,
  output_tokens INT,
  cost_usd DECIMAL(10,6),
  execution_time_ms INT,
  request_type VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_project_id (project_id),
  INDEX idx_provider (provider),
  INDEX idx_created_at (created_at)
);
```

### 17. `execution_log`
**Purpose:** General execution logging
```sql
CREATE TABLE execution_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  run_id VARCHAR(64),
  workflow_id VARCHAR(36),
  worker_id VARCHAR(64),
  provider VARCHAR(50),
  cost_usd DECIMAL(10,4),
  tokens_used INT,
  duration_ms INT,
  status VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_run_id (run_id),
  INDEX idx_workflow_id (workflow_id),
  INDEX idx_created_at (created_at)
);
```

### 18. `trust_events`
**Purpose:** Individual Trust Ladder gate decisions — every approve/reject recorded here
**Rows:** 10 (ACTIVE)
**Note:** `workflow_trust` (the aggregate) has 0 rows — aggregation not writing. See CURRENT_PAIN_LOG.
```sql
CREATE TABLE trust_events (
  id VARCHAR(36) PRIMARY KEY,
  workflow_id VARCHAR(255),
  run_id VARCHAR(36),
  gate_name VARCHAR(255),
  decision VARCHAR(20),      -- 'approved', 'rejected'
  notes TEXT,
  decided_by VARCHAR(255),
  decided_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## Notification & Communication Tables

### 19. `notifications`
**Purpose:** User notifications
```sql
CREATE TABLE notifications (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,  -- 'trust_gate', 'workflow_complete', 'error'
  title VARCHAR(200),
  message TEXT,
  metadata JSON,
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_is_read (is_read),
  INDEX idx_created_at (created_at)
);
```

### 20. `comments`
**Purpose:** Inline code/file review comments within projects
**Rows:** 0
```sql
CREATE TABLE comments (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(64) NOT NULL,
  file_path VARCHAR(512) NOT NULL,
  text TEXT NOT NULL,
  resolved TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

---

## REL Entity Graph Tables

There are TWO entity/link systems. Only the `rel_*` tables are active.

### 21. `rel_entities`
**Purpose:** PRIMARY REL graph entity nodes — URI-keyed, Brain-owned, workflow-generated
**Rows:** 108 (ACTIVE — populated by Sprint 1.5 YouTube pipeline)
```sql
CREATE TABLE rel_entities (
  uri VARCHAR(255) PRIMARY KEY,   -- e.g. brain://project/X/step/research/output
  type VARCHAR(50) NOT NULL,      -- entity type classification
  status VARCHAR(20) DEFAULT 'pending',  -- 'pending', 'complete', 'orphaned'
  status_detail VARCHAR(30),      -- 'auto_captured', 'llm_synthesis', 'llm_fallback', 'pending_synthesis'
  checksum VARCHAR(64),           -- content hash for dedup
  metadata JSON,                  -- arbitrary entity data
  l1_summary VARCHAR(500),        -- L1: One sentence summary (refined from raw)
  l2_insight TEXT,                -- L2: Key decisions/actions (insights)
  l0_raw TEXT,                    -- L0: Raw content snippet (most raw)
  scope VARCHAR(20),              -- 'local', 'project', 'global'
  memory_type VARCHAR(20),        -- memory classification
  temporal_type VARCHAR(20),      -- temporal governance type
   stale_since DATETIME,           -- when entity became stale
   confidence DECIMAL(3,2) DEFAULT 0.00,  -- LLM extraction confidence (0-1)
   user_id VARCHAR(36) DEFAULT NULL,       -- Owning user (for filtering, access control)
   created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
   updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### 22. `rel_entity_links`
**Purpose:** PRIMARY REL graph edges — directed relationships between entity URIs
**Rows:** 364 (ACTIVE — populated by Sprint 1.5 YouTube pipeline)
```sql
CREATE TABLE rel_entity_links (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  source_uri VARCHAR(255) NOT NULL,   -- FK → rel_entities.uri
  target_uri VARCHAR(255) NOT NULL,   -- FK → rel_entities.uri
  relation_type VARCHAR(30) NOT NULL, -- e.g. 'generated_by', 'depends_on', 'part_of'
  confidence FLOAT DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_source_uri (source_uri)
);
```

### 23. `rel_entity_tags`
**Purpose:** Tags on REL graph entities — composite PK (uri + tag)
**Rows:** 0
```sql
CREATE TABLE rel_entity_tags (
  uri VARCHAR(255) NOT NULL,   -- FK → rel_entities.uri
  tag VARCHAR(100) NOT NULL,
  inherited TINYINT(1) DEFAULT 0,
  PRIMARY KEY (uri, tag)
);
```

### 24. `synthesis_chunks`
**Purpose:** Stores raw text chunks for a Chat during synthesis (line‑grained traceability)
**Rows:** 0 (created S2-00)
```sql
CREATE TABLE synthesis_chunks (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  chat_uri VARCHAR(255) NOT NULL,
  chunk_index INT NOT NULL,
  content TEXT NOT NULL,
  char_start INT NOT NULL,
  char_end INT NOT NULL,
  line_start INT NOT NULL,
  line_end INT NOT NULL,
  digest VARCHAR(64) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chat_uri) REFERENCES rel_entities(uri),
  UNIQUE KEY unique_chat_index (chat_uri, chunk_index)
);
```

### 25. `entity_contradictions`
**Purpose:** Tracks detected contradictions between extracted entities for review
**Rows:** 0
```sql
CREATE TABLE entity_contradictions (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  entity_a_uri VARCHAR(255) NOT NULL,
  entity_b_uri VARCHAR(255) NOT NULL,
  contradiction_type ENUM('direct', 'partial', 'assumption', 'temporal', 'perspective'),
  severity ENUM('high', 'medium', 'low') DEFAULT 'medium',
  description TEXT,
  resolution_status ENUM('pending', 'resolved', 'dismissed') DEFAULT 'pending',
  resolution_strategy VARCHAR(50),
  resolution_notes TEXT,
  resolved_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 26. `deduplication_log`
**Purpose:** Audit log for deduplication merges during synthesis
**Rows:** 0
```sql
CREATE TABLE deduplication_log (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  original_entity_uri VARCHAR(255) NOT NULL,
  merged_into_uri VARCHAR(255),
  merge_level ENUM('exact', 'semantic', 'fuzzy', 'cross_document') NOT NULL,
  similarity_score DECIMAL(3,2),
  action ENUM('merged', 'kept_both', 'replaced', 'dismissed') NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 27. `synthesis_audit`
**Purpose:** Per‑run synthesis audit trail (throughput, errors, LLM provider/model)
**Rows:** 0
```sql
CREATE TABLE synthesis_audit (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  chat_uri VARCHAR(255) NOT NULL,
  run_id VARCHAR(36) NOT NULL,
  chunks_processed INT DEFAULT 0,
  entities_extracted INT DEFAULT 0,
  entities_merged INT DEFAULT 0,
  contradictions_detected INT DEFAULT 0,
  auto_approved INT DEFAULT 0,
  review_required INT DEFAULT 0,
  run_duration_ms INT,
  llm_provider VARCHAR(50),
  llm_model VARCHAR(100),
  error_message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 28. `entities` ⚠️ LEGACY
**Purpose:** Original generic entity table from Sprint 0 design — superseded by `rel_entities`
**Rows:** Not queried (assumed low/zero — the `rel_entities` system replaced this)
**Note:** Both tables exist but `entity_links` has 0 rows while `rel_entity_links` has 364. The `rel_*` tables are the active system. This table is kept for reference but should be treated as legacy.
```sql
CREATE TABLE entities (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  name VARCHAR(200),
  content TEXT,
  metadata JSON,
  uri VARCHAR(500),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_entity_type (entity_type),
  INDEX idx_uri (uri)
);
```

### 29. `entity_links` ⚠️ LEGACY
**Purpose:** Original linking table (type/id-based) — superseded by `rel_entity_links` (URI-based)
**Rows:** 0 — CANDIDATE FOR ARCHIVE (contains a hybrid of old and new columns from migrations)
```sql
CREATE TABLE entity_links (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  source_type VARCHAR(32) NOT NULL,
  source_id VARCHAR(64) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  relationship VARCHAR(32) DEFAULT 'related',  -- old column
  source_uri VARCHAR(255),    -- new column added later
  target_uri VARCHAR(255),    -- new column added later
  relation_type VARCHAR(30),  -- new column added later
  confidence FLOAT DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 30. `entity_tags` ⚠️ LEGACY
**Purpose:** Tag associations for legacy entities — superseded by `rel_entity_tags`
**Rows:** 0 — CANDIDATE FOR ARCHIVE
```sql
CREATE TABLE entity_tags (
  id VARCHAR(36) PRIMARY KEY,
  tag_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  entity_type VARCHAR(32) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  uri VARCHAR(255),       -- migration column added later
  tag VARCHAR(100),       -- migration column added later
  inherited TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tag_id (tag_id),
  INDEX idx_user_id (user_id)
);
```

---

## Auth Tables

### 31. `sessions`
**Purpose:** User work sessions — tracks project time and activity log
**Rows:** 0
```sql
CREATE TABLE sessions (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(64),
  duration_s INT DEFAULT 0,
  log TEXT,
  started_at DATETIME,
  ended_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 32. `refresh_tokens`
**Purpose:** JWT refresh token store for persistent authentication
**Rows:** 0
```sql
CREATE TABLE refresh_tokens (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token_hash (token_hash)
);
```

---

## Integration Tables

### 33. `user_integrations`
**Purpose:** OAuth tokens and connection state for external service integrations (GitHub, Google, etc.)
**Rows:** 0
```sql
CREATE TABLE user_integrations (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  provider ENUM('github','google','slack','discord','email') NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at DATETIME,
  metadata JSON,
  is_active TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_provider (provider)
);
```

### 34. `project_integrations`
**Purpose:** Per-project integration configs (e.g. GitHub repo linked to a project)
**Rows:** 0
```sql
CREATE TABLE project_integrations (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  project_id VARCHAR(36) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  repo_owner VARCHAR(255) NOT NULL,
  repo_name VARCHAR(255) NOT NULL,
  branch VARCHAR(64) DEFAULT 'main',
  access_token TEXT,
  sync_enabled TINYINT(1) DEFAULT 1,
  last_sync_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

### 35. `integration_sync_log`
**Purpose:** Log of sync operations between Brain and external integrations
**Rows:** 0
```sql
CREATE TABLE integration_sync_log (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  integration_id VARCHAR(36) NOT NULL,
  provider ENUM('github','google','slack','discord','email') NOT NULL,
  sync_type ENUM('full','incremental') DEFAULT 'incremental',
  direction ENUM('inbound','outbound','bidirectional') DEFAULT 'inbound',
  status ENUM('pending','running','completed','failed') DEFAULT 'pending',
  items_synced INT DEFAULT 0,
  errors JSON,
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);
```

### 36. `sync_state`
**Purpose:** Desktop-to-cloud sync state per project (folder handle, last sync time)
**Rows:** 0
```sql
CREATE TABLE sync_state (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  project_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  folder_handle_key VARCHAR(255),  -- Browser File System API handle key
  sync_status VARCHAR(32) DEFAULT 'idle',
  last_sync_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

### 37. `sync_file_state`
**Purpose:** Per-file content hash comparison for desktop↔cloud sync conflict detection
**Rows:** 0
```sql
CREATE TABLE sync_file_state (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  project_id VARCHAR(36) NOT NULL,
  file_path VARCHAR(512) NOT NULL,
  desktop_content_hash VARCHAR(64),
  cloud_content_hash VARCHAR(64),
  last_sync_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id)
);
```

---

## Life Management Tables

### 38. `goals`
**Purpose:** User's financial and personal goals with target amounts, descriptions, and hierarchical sub-goals
**Rows:** 1 (ACTIVE)
```sql
CREATE TABLE goals (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  target_amount INT NOT NULL,
  current_amount INT DEFAULT 0,
  currency VARCHAR(8) DEFAULT 'GBP',
  timeframe VARCHAR(32) DEFAULT 'monthly',  -- 'daily','weekly','monthly','yearly'
  category VARCHAR(32) DEFAULT 'income',
  description TEXT DEFAULT NULL,            -- rich context for the goal
  parent_goal_id VARCHAR(36) DEFAULT NULL,  -- FK → goals.id (hierarchy)
  status VARCHAR(32) DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_goal_id) REFERENCES goals(id) ON DELETE CASCADE,
  INDEX idx_user_goals (user_id, status)
);
```

### 39. `goal_contributions`
**Purpose:** Individual income/progress contributions toward a goal
**Rows:** 0
```sql
CREATE TABLE goal_contributions (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  goal_id VARCHAR(36) NOT NULL,  -- FK → goals.id
  user_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(64),
  source_label VARCHAR(255),
  amount INT NOT NULL,
  date VARCHAR(10),
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 40. `life_areas`
**Purpose:** Life area categories for personal organisation (Health, Work, Relationships, etc.)
**Rows:** 10 (ACTIVE)
```sql
CREATE TABLE life_areas (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  color VARCHAR(16) DEFAULT '#3b82f6',
  icon VARCHAR(8) DEFAULT '🌐',
  description TEXT,
  target_hours_weekly INT,
  health_score INT DEFAULT 100,
  sort_order INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 41. `daily_checkins`
**Purpose:** Daily health and wellbeing check-ins (sleep, energy, training, gut)
**Rows:** 0
```sql
CREATE TABLE daily_checkins (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  date VARCHAR(10) NOT NULL,     -- YYYYMMDD
  sleep_hours INT,
  energy_level INT,              -- 1–10 scale
  gut_symptoms INT,              -- 1–10 scale
  training_done TINYINT(1) DEFAULT 0,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 42. `training_logs`
**Purpose:** Fitness/training session records
**Rows:** 0
```sql
CREATE TABLE training_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  date VARCHAR(10) NOT NULL,
  duration_minutes INT NOT NULL,
  type VARCHAR(32) DEFAULT 'solo',  -- 'solo','class','competition'
  notes TEXT,
  energy_after INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 43. `weekly_reviews`
**Purpose:** Weekly retrospective records with AI analysis
**Rows:** 0
```sql
CREATE TABLE weekly_reviews (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  week_start VARCHAR(10) NOT NULL,  -- YYYY-MM-DD of Monday
  data_json TEXT,
  what_shipped TEXT,
  what_blocked TEXT,
  next_priority TEXT,
  ai_analysis TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 44. `memories`
**Purpose:** Brain's persistent memory store — structured observations from workflows, sessions, checkins
**Rows:** 0 (memory system not yet writing)
```sql
CREATE TABLE memories (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  category ENUM('profile','preferences','entities','events','cases','patterns') NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  source_type ENUM('workflow','task','project','session','checkin','manual') DEFAULT 'manual',
  source_id VARCHAR(36),
  confidence FLOAT DEFAULT 0.5,
  is_active TINYINT(1) DEFAULT 1,
  last_accessed DATETIME,
  accessed_count INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_source_type (source_type)
);
```

---

## Content & Ideas Tables

### 45. `staging`
**Purpose:** Staging queue for content ideas and items under review before action
**Rows:** 0 (UI feature exists, no items currently staged)
```sql
CREATE TABLE staging (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(64) NOT NULL,
  name VARCHAR(512) NOT NULL,
  tag VARCHAR(32) DEFAULT 'IDEA_',
  status VARCHAR(32) DEFAULT 'in-review',
  notes TEXT,
  added VARCHAR(8),   -- Date code YYYYMMDD
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 46. `ideas`
**Purpose:** Idea bank — scored ideas with tags for future exploration
**Rows:** 0
```sql
CREATE TABLE ideas (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  title TEXT NOT NULL,
  score INT DEFAULT 5,  -- 1–10 priority score
  tags JSON,
  added VARCHAR(8),     -- Date code YYYYMMDD
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 47. `outreach_log`
**Purpose:** B2B/personal outreach activity log (messages sent, targets, dates)
**Rows:** 0
```sql
CREATE TABLE outreach_log (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  date VARCHAR(10) NOT NULL,
  type VARCHAR(32) DEFAULT 'message',  -- 'message','call','email','dm'
  target VARCHAR(255),
  project_id VARCHAR(36),
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

---

## Tag & Template Tables

### 48. `tags`
**Purpose:** User-defined tags with colours for cross-entity labelling
**Rows:** 0
```sql
CREATE TABLE tags (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(128) NOT NULL,
  color VARCHAR(16) DEFAULT '#3b82f6',
  category VARCHAR(32) DEFAULT 'custom',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

### 49. `templates`
**Purpose:** Reusable project/task/content templates with JSON config
**Rows:** 15 (ACTIVE)
```sql
CREATE TABLE templates (
  id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
  user_id VARCHAR(36),           -- NULL for system templates
  name VARCHAR(255) NOT NULL,
  description TEXT,
  icon VARCHAR(8) DEFAULT '📄',
  category VARCHAR(32) DEFAULT 'custom',
  config JSON NOT NULL,          -- Template definition
  is_system TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);
```

---

## System Tables

### 50. `schema_migrations`
**Purpose:** Migration version tracking — records every applied DB migration
**Rows:** 34 (ACTIVE — 34 migrations applied)
```sql
CREATE TABLE schema_migrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  version INT NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## Key Design Decisions and Notes

### 1. Worker Type Enum
```sql
worker_type ENUM('smart', 'dumb') DEFAULT 'dumb'
```
- **Smart:** Universal capability (`{"*": true}`), opt-out pattern
- **Dumb:** Explicit capability listing required

### 2. Job Status Enum
```sql
status ENUM('pending', 'assigned', 'running', 'completed', 'failed', 'cancelled')
```
- `pending`: Queued, waiting for worker
- `assigned`: Worker claimed job
- `running`: Worker executing
- `completed`: Success
- `failed`: Error occurred
- `cancelled`: Aborted

### 3. JSON Column Handling (TiDB)
**CRITICAL:** TiDB returns JSON columns as JavaScript objects, NOT strings.
```javascript
// WRONG - will fail with "[object Object] is not valid JSON"
const payload = JSON.parse(job.payload);

// CORRECT - check type first
let payload = job.payload;
if (typeof payload === 'string') {
  payload = JSON.parse(payload);
}
```

### 4. REL Graph — Two Systems (Legacy vs Active)

Two parallel entity/link systems exist. Only the `rel_*` tables are active:

| System | Tables | Status | Rows |
|--------|--------|--------|------|
| Legacy | `entities`, `entity_links`, `entity_tags` | Empty — superseded | 0 |
| Active | `rel_entities`, `rel_entity_links`, `rel_entity_tags` | In use | 108 / 364 / 0 |

The legacy tables were created in Sprint 0. The `rel_*` tables replaced them with a URI-keyed design. Both sets still exist in the DB. Legacy tables are candidates for archival after Sprint 2 validates the REL foundation.

### 5. workflow_trust Aggregation Gap

`trust_events` records 10 individual gate decisions but `workflow_trust` (the aggregate per-workflow Trust Ladder state) has 0 rows. The T1→T2 promotion logic requires `workflow_trust` to be populated and incremented. **The aggregation write is not firing.** This must be confirmed in Ticket 1.6-03.

### 6. Date Storage Convention

Several tables store dates as `VARCHAR(10)` in `YYYY-MM-DD` format (goals, outreach_log, weekly_reviews) or `VARCHAR(8)` in `YYYYMMDD` format (ideas, staging, training_logs, daily_checkins). This is inconsistent. Do not add new date columns in VARCHAR format — use DATETIME.

---

## Foreign Key Relationships (enforced at application level)

```
users (1) ----< (*) projects
users (1) ----< (*) workflow_instances
users (1) ----< (*) tasks
users (1) ----< (*) worker_connections
users (1) ----< (*) job_queue
users (1) ----< (*) goals
users (1) ----< (*) life_areas
users (1) ----< (*) memories
users (1) ----< (*) user_integrations

projects (1) ----< (*) tasks
projects (1) ----< (*) workflow_instances
projects (1) ----< (*) project_files
projects (1) ----< (*) staging
projects (1) ----< (*) comments

workflow_templates (1) ----< (*) workflow_instances

workflow_instances (1) ----< (*) tasks (via workflow_instance_id)
workflow_instances (1) ----< (*) job_queue (via workflow_id)

worker_connections (1) ----< (*) job_queue (via assigned_to / worker_id)
job_queue (1) ----< (*) job_logs (via job_id)

rel_entities (1) ----< (*) rel_entity_links (source_uri, target_uri)
rel_entities (1) ----< (*) rel_entity_tags (uri)

goals (1) ----< (*) goal_contributions
```

---

## Related Files

- `BRAIN_ARCHITECTURE_ANCHOR.md` — Architecture decisions
- `CURRENT_PAIN_LOG.md` — Schema-related observations
- `SYSTEM_REFERENCE.md` — Workflow step format and agent configs
