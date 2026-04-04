-- Migration: Add execution_location support and resume_token for 1.5-01
-- Run this if these columns don't exist in your TiDB

-- Add resume_token column for Brain authority on pause/resume
ALTER TABLE workflow_instances 
ADD COLUMN IF NOT EXISTS resume_token VARCHAR(64) DEFAULT NULL 
COMMENT 'Brain-issued token proving authorization for worker to continue after pause (1.5-01)';

-- Index for quick lookup
CREATE INDEX IF NOT EXISTS idx_workflow_instances_resume_token 
ON workflow_instances(resume_token);

-- Add worker_routing_log to track Brain/Worker step distribution
ALTER TABLE workflow_instances 
ADD COLUMN IF NOT EXISTS worker_routing_log JSON DEFAULT NULL 
COMMENT 'Log of which steps went to Brain vs Worker for analysis';

-- Verify the changes
SELECT 
  COLUMN_NAME, 
  DATA_TYPE, 
  COLUMN_COMMENT 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_NAME = 'workflow_instances' 
  AND COLUMN_NAME IN ('resume_token', 'worker_routing_log');
