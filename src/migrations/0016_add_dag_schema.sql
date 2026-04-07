-- Migration: 0016_add_dag_schema
-- Created: 2026-04-07
-- Purpose: Add DAG schema for workflow edges, execution path, and parallel execution support
-- Depends on: 0015_add_timeout_pause_columns

-- Create workflow_edges table for DAG edge storage (D-03: separate edge table)
CREATE TABLE IF NOT EXISTS workflow_edges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_template_id VARCHAR(255) NOT NULL,
  from_step_index INT NOT NULL,
  to_step_index INT NOT NULL,
  condition JSON DEFAULT NULL,
  edge_type ENUM('sequential', 'conditional', 'parallel_branch', 'parallel_merge') DEFAULT 'sequential',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workflow_edges_template (workflow_template_id)
);

-- Add execution_path and parallel_context columns to workflow_instances (D-05: execution visibility)
ALTER TABLE workflow_instances
  ADD COLUMN execution_path JSON DEFAULT NULL,
  ADD COLUMN parallel_context JSON DEFAULT NULL;

-- Index for efficient status queries
CREATE INDEX idx_workflow_instances_status ON workflow_instances(status);