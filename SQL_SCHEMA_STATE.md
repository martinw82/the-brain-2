# SQL_SCHEMA_STATE.md
**Last Updated:** 2026-04-05 (Sprint 1 Complete)  
**Status:** WORK IN PROGRESS - Schema documentation in progress  
**Purpose:** Single source of truth for all database tables and relationships

---

## Overview

The Brain uses **TiDB Cloud** (MySQL-compatible distributed database) with the following characteristics:
- **JSON columns:** TiDB natively supports JSON, returned as JavaScript objects (not strings)
- **Foreign keys:** Enforced at application level, not database level (TiDB limitation)
- **Auto-increment:** Supported, but may have gaps in distributed setup
- **Transactions:** ACID compliant

**Known Tables:** 39+ (verified count needed)

---

## Core Entity Tables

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

### 4. `workflows`
**Purpose:** Workflow template definitions
```sql
CREATE TABLE workflows (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  category VARCHAR(50),
  steps JSON NOT NULL,  -- Array of step definitions
  inputs JSON,          -- Input schema
  outputs JSON,         -- Output schema
  is_system BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  version INT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_category (category),
  INDEX idx_system (is_system)
);
```

### 5. `workflow_instances`
**Purpose:** Running workflow executions
```sql
CREATE TABLE workflow_instances (
  id VARCHAR(36) PRIMARY KEY,
  workflow_template_id VARCHAR(36) NOT NULL,
  project_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(200),
  status ENUM('pending', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled') DEFAULT 'pending',
  current_step_index INT DEFAULT 0,
  template_steps JSON,  -- Snapshot of steps at creation
  step_results JSON,    -- Results per step
  inputs JSON,
  outputs JSON,
  cost_estimate DECIMAL(10,4),
  cost_actual DECIMAL(10,4),
  started_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_workflow_id (workflow_template_id),
  INDEX idx_project_id (project_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);
```

---

## Agent Tables

### 6. `agents`
**Purpose:** AI agent definitions
```sql
CREATE TABLE agents (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36),  -- NULL for system agents
  agent_id VARCHAR(100) UNIQUE NOT NULL,  -- e.g., 'system-youtube-research-v1'
  name VARCHAR(100) NOT NULL,
  description TEXT,
  capabilities JSON,    -- Array of capability strings
  provider VARCHAR(50),
  model VARCHAR(100),
  system_prompt TEXT,
  tools JSON,
  is_system BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  trust_tier INT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_agent_id (agent_id),
  INDEX idx_system (is_system)
);
```

### 7. `agent_executions`
**Purpose:** Agent execution history
```sql
CREATE TABLE agent_executions (
  id VARCHAR(36) PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL,
  task_id VARCHAR(36),
  project_id VARCHAR(36),
  user_id VARCHAR(36) NOT NULL,
  status ENUM('pending', 'running', 'completed', 'failed') DEFAULT 'pending',
  input_tokens INT,
  output_tokens INT,
  cost_usd DECIMAL(10,6),
  execution_time_ms INT,
  result_summary TEXT,
  error_message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  INDEX idx_agent_id (agent_id),
  INDEX idx_task_id (task_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);
```

---

## Worker Tables (Sprint 1 Implementation)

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

---

## File & Asset Tables

### 11. `files`
**Purpose:** File metadata and references
```sql
CREATE TABLE files (
  id VARCHAR(36) PRIMARY KEY,
  project_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  path VARCHAR(500),
  mime_type VARCHAR(100),
  size_bytes BIGINT,
  content_hash VARCHAR(64),
  storage_provider VARCHAR(50),  -- 'local', 's3', 'vercel-blob'
  storage_key VARCHAR(500),
  metadata JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_project_id (project_id),
  INDEX idx_user_id (user_id),
  INDEX idx_content_hash (content_hash)
);
```

---

## Usage & Cost Tables

### 12. `ai_usage`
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

### 13. `execution_log`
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

---

## Notification & Communication Tables

### 14. `notifications`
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

---

## REL Entity Graph Tables

### 15. `entities`
**Purpose:** Generic entity storage for REL graph
```sql
CREATE TABLE entities (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,  -- 'task', 'file', 'contact', 'supplier', etc.
  name VARCHAR(200),
  content TEXT,
  metadata JSON,
  uri VARCHAR(500),  -- brain://project/{id}/entity/{id}
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_entity_type (entity_type),
  INDEX idx_uri (uri)
);
```

### 16. `relationships`
**Purpose:** Relationships between entities
```sql
CREATE TABLE relationships (
  id VARCHAR(36) PRIMARY KEY,
  from_entity_id VARCHAR(36) NOT NULL,
  to_entity_id VARCHAR(36) NOT NULL,
  relationship_type VARCHAR(50) NOT NULL,  -- 'depends_on', 'contains', 'references'
  metadata JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_from_entity (from_entity_id),
  INDEX idx_to_entity (to_entity_id),
  INDEX idx_rel_type (relationship_type)
);
```

---

## Missing Tables (To Be Documented)

The following tables exist but need documentation:

| Table | Likely Purpose | Status |
|-------|---------------|--------|
| `workflow_steps` | Step definitions? | UNVERIFIED |
| `workflow_variables` | Workflow variable storage? | UNVERIFIED |
| `agent_stats` | Agent performance stats | UNVERIFIED |
| `competition_entries` | Competition data | UNVERIFIED |
| `suppliers` | Supplier contacts | UNVERIFIED |
| `quotes` | Supplier quotes | UNVERIFIED |
| `outreach_campaigns` | Outreach tracking | UNVERIFIED |
| `trust_gates` | Trust gate definitions | UNVERIFIED |
| `approvals` | Approval records | UNVERIFIED |
| `settings` | User settings | UNVERIFIED |
| `sessions` | Auth sessions | UNVERIFIED |
| `migrations` | Migration tracking | UNVERIFIED |
| ... | ... | ... |

**Total Tables:** 39+ (16 documented, 23+ pending)

---

## Key Design Decisions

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

---

## Foreign Key Relationships

```
users (1) ----< (*) projects
users (1) ----< (*) workflows
users (1) ----< (*) workflow_instances
users (1) ----< (*) tasks
users (1) ----< (*) worker_connections
users (1) ----< (*) job_queue

projects (1) ----< (*) tasks
projects (1) ----< (*) workflow_instances
projects (1) ----< (*) files

workflows (1) ----< (*) workflow_instances

workflow_instances (1) ----< (*) tasks (via workflow)

agents (1) ----< (*) agent_executions

worker_connections (1) ----< (*) job_queue (via assigned_to)
```

---

## Sprint 2 Schema Tasks

1. **Complete Documentation:** Document remaining 23+ tables
2. **Verify Enum Values:** Confirm all ENUM values are current
3. **Index Review:** Verify all indexes are necessary and used
4. **JSON Schema:** Document expected structures for JSON columns
5. **Migration History:** Ensure all migrations are recorded

---

## Related Files

- `migrations/010_add_worker_type.sql` - Latest migration
- `schema.sql` - Full schema dump (if available)
- `BRAIN_ARCHITECTURE_ANCHOR.md` - Architecture decisions
- `CURRENT_PAIN_LOG.md` - Schema-related pain points
