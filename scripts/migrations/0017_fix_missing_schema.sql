-- Migration fix: Add workflow_steps, ensure workflow_edges, add content column
-- Run: mysql -h $DB_HOST -P $DB_PORT -u $DB_USER -p$DB_NAME < this_file.sql

-- 1. Create workflow_steps (missing critical table)
CREATE TABLE IF NOT EXISTS workflow_steps (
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

-- 2. Create workflow_edges (missing; DAG support)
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

-- 3. Add content column to rel_entities (for Note entities)
ALTER TABLE rel_entities ADD COLUMN IF NOT EXISTS content TEXT AFTER l2_insight;
