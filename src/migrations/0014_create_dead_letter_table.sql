-- Migration: 0014_create_dead_letter_table.sql
-- Phase: 03-workflow-retry-timeout
-- Plan: 02 - Dead letter queue for permanently failed steps
-- Context decisions: D-04 (separate table), D-05 (full UI visibility), D-06 (all three recovery options), D-07 (schema per D-07)

-- Create dead letter table for permanently failed workflow steps
CREATE TABLE workflow_dead_letter (
  id INT PRIMARY KEY AUTO_INCREMENT,
  workflow_instance_id VARCHAR(255) NOT NULL,
  step_index INT NOT NULL,
  step_id VARCHAR(255) NOT NULL,
  step_data JSON COMMENT 'original step input (per D-07)',
  error_details TEXT COMMENT 'last error message (per D-07)',
  failure_timestamp DATETIME NOT NULL COMMENT 'per D-07',
  attempt_count INT NOT NULL COMMENT 'per D-07',
  status ENUM('awaiting_action', 'requeued', 'resolved') DEFAULT 'awaiting_action',
  retry_action VARCHAR(50) DEFAULT NULL COMMENT 'retry or resubmit (per D-07)',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_workflow_instance (workflow_instance_id),
  INDEX idx_status (status),
  INDEX idx_failure_timestamp (failure_timestamp)
);

-- Migration completed: 2026-04-07