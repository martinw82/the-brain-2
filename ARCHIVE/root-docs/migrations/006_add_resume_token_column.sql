-- Migration: Add resume_token column to workflow_instances for 1.5-01
-- Purpose: Store Brain-issued resume tokens for worker continuation authorization

ALTER TABLE workflow_instances 
ADD COLUMN IF NOT EXISTS resume_token VARCHAR(64) DEFAULT NULL 
COMMENT 'Brain-issued token proving authorization for worker to continue after pause';

-- Index for quick lookup of instances by resume token
CREATE INDEX IF NOT EXISTS idx_workflow_instances_resume_token 
ON workflow_instances(resume_token);
