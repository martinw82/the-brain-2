-- Migration: 0012_add_last_activity_at
-- Created: 2026-04-06
-- Purpose: Add last_activity_at column to workflow_instances for orphan detection and cold-start resumption
-- Enables: Query workflows by last activity time to detect stalled executions

ALTER TABLE workflow_instances 
  ADD COLUMN last_activity_at DATETIME DEFAULT NULL;

CREATE INDEX idx_workflow_instances_last_activity 
  ON workflow_instances(last_activity_at);