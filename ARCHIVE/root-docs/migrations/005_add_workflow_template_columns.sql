-- Migration: Add inputs and triggers columns to workflow_templates
-- Created: 2026-04-02
-- Issue: Workflow selection was skipping input form because inputs column was missing

-- Add inputs column for storing workflow input field definitions
ALTER TABLE workflow_templates 
ADD COLUMN IF NOT EXISTS inputs JSON DEFAULT NULL 
COMMENT 'workflow input fields (topic, niche, etc.)';

-- Add triggers column for storing workflow trigger configuration
ALTER TABLE workflow_templates 
ADD COLUMN IF NOT EXISTS triggers JSON DEFAULT NULL 
COMMENT 'trigger configuration';

-- Re-seed system workflows to populate the new columns
-- This will be done automatically on next app load via seedSystemWorkflows()
