-- Migration: 0015_add_timeout_pause_columns
-- Created: 2026-04-07
-- Purpose: Add timeout and pause tracking columns for WF-04 (long-running step timeout)
-- Depends on: 0012_add_last_activity_at, 0013_add_retry_columns

-- For workflow_steps table: timeout configuration per step
ALTER TABLE workflow_steps
  ADD COLUMN timeout_seconds INT DEFAULT 90,
  ADD COLUMN is_long_running BOOLEAN DEFAULT FALSE;

-- For workflow_instances table: pause type for two-tier pause system (D-10)
ALTER TABLE workflow_instances
  ADD COLUMN pause_type ENUM('user', 'worker') DEFAULT NULL,
  ADD COLUMN pause_reason TEXT DEFAULT NULL,
  ADD COLUMN timeout_at DATETIME DEFAULT NULL;

-- Indexes for efficient queries
CREATE INDEX idx_workflow_steps_timeout ON workflow_steps(timeout_seconds);
CREATE INDEX idx_workflow_instances_pause_type ON workflow_instances(pause_type);
CREATE INDEX idx_workflow_instances_timeout_at ON workflow_instances(timeout_at);
