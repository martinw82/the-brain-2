-- Register OpenClaw Worker for The Brain
-- Run this in your TiDB console

-- ═══════════════════════════════════════════════════════════════════
-- STEP 1: Find Your User ID
-- ═══════════════════════════════════════════════════════════════════

-- Option A: If you know your email
-- SELECT id, email, name FROM users WHERE email = 'your-email@example.com';

-- Option B: List all users (pick yours)
SELECT id, email, name, created_at 
FROM users 
ORDER BY created_at DESC 
LIMIT 5;

-- Copy your user_id from above, then run STEP 2

-- ═══════════════════════════════════════════════════════════════════
-- STEP 2: Insert Worker (Replace 'YOUR-USER-ID-HERE')
-- ═══════════════════════════════════════════════════════════════════

-- NOTE: Replace 'YOUR-USER-ID-HERE' with your actual user ID from Step 1

INSERT INTO worker_connections (
  id,
  worker_id,
  user_id,
  name,
  capabilities,
  status,
  connection_type,
  supported_protocols,
  http_url,
  last_seen,
  connected_at
) VALUES (
  CONCAT('wc-', CAST(UNIX_TIMESTAMP() AS CHAR)),
  'openclaw-001',
  'YOUR-USER-ID-HERE',  -- <-- REPLACE THIS
  'OpenClaw Worker 001',
  '{
    "content.storyboard": {"available": true, "description": "Generate Remotion storyboard JSON"},
    "asset.plan": {"available": true, "description": "Source and download assets"},
    "video.render": {"available": true, "description": "Remotion video rendering"},
    "shell.execute": {"available": true, "description": "General shell commands"}
  }',
  'online',
  'http',
  '["http"]',
  'http://YOUR-OPENCLAW-IP:3000',  -- <-- REPLACE with your OpenClaw machine IP
  NOW(),
  NOW()
)
ON DUPLICATE KEY UPDATE
  status = 'online',
  http_url = VALUES(http_url),
  last_seen = NOW();

-- ═══════════════════════════════════════════════════════════════════
-- STEP 3: Verify Worker Registered
-- ═══════════════════════════════════════════════════════════════════

SELECT 
  worker_id,
  name,
  status,
  http_url,
  capabilities,
  last_seen
FROM worker_connections 
WHERE worker_id = 'openclaw-001';

-- ═══════════════════════════════════════════════════════════════════
-- BONUS: Add Second Worker (Optional)
-- ═══════════════════════════════════════════════════════════════════

-- If you have a second OpenClaw machine, uncomment and run:

/*
INSERT INTO worker_connections (
  id,
  worker_id,
  user_id,
  name,
  capabilities,
  status,
  connection_type,
  supported_protocols,
  http_url,
  last_seen,
  connected_at
) VALUES (
  CONCAT('wc-', CAST(UNIX_TIMESTAMP() AS CHAR)),
  'openclaw-002',
  'YOUR-USER-ID-HERE',
  'OpenClaw Worker 002',
  '{
    "content.storyboard": {"available": true},
    "asset.plan": {"available": true},
    "video.render": {"available": true},
    "shell.execute": {"available": true}
  }',
  'online',
  'http',
  '["http"]',
  'http://YOUR-SECOND-IP:3001',
  NOW(),
  NOW()
)
ON DUPLICATE KEY UPDATE
  status = 'online',
  http_url = VALUES(http_url),
  last_seen = NOW();
*/
