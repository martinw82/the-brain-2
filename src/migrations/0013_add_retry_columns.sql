-- Migration: 0013_add_retry_columns.sql
-- Phase: 03-workflow-retry-timeout
-- Adds retry tracking columns to workflow_steps table for WF-02
-- Context decisions: D-01 (3 attempts), D-02 (1s, 2s, 4s backoff), D-03 (per-step override)

-- Add retry tracking columns to workflow_steps table
ALTER TABLE workflow_steps 
ADD COLUMN retry_count INT DEFAULT 0 COMMENT 'Number of retry attempts made',
ADD COLUMN last_error TEXT COMMENT 'Last error message from failed attempt',
ADD COLUMN retry_status ENUM('pending', 'running', 'retrying', 'failed') DEFAULT 'pending' COMMENT 'Current retry state',
ADD COLUMN retry_delay_ms INT DEFAULT 1000 COMMENT 'Delay in ms before retry (per-step override)',
ADD COLUMN max_retries INT DEFAULT 3 COMMENT 'Maximum retry attempts (per-step override)';

-- Add index for efficient lookups by workflow instance and step
CREATE INDEX idx_workflow_steps_retry_lookup 
ON workflow_steps (workflow_instance_id, step_index);

-- Add index for finding steps by retry status (for monitoring/diagnostics)
CREATE INDEX idx_workflow_steps_retry_status 
ON workflow_steps (retry_status);

-- Migration completed: 2026-04-07