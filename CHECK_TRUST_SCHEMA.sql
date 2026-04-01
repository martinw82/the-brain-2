-- Check trust_events table structure
DESCRIBE trust_events;

-- Check workflow_trust table structure  
DESCRIBE workflow_trust;

-- Check if there are any trust events
SELECT COUNT(*) as event_count FROM trust_events;

-- Check if workflows are registered in trust table
SELECT COUNT(*) as workflow_count FROM workflow_trust;

-- Check for any workflow instances awaiting approval
SELECT id, status, workflow_template_id, pending_gate 
FROM workflow_instances 
WHERE status = 'awaiting_approval';
