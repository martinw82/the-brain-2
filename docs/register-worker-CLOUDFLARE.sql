-- Register OpenClaw Worker (Cloudflare Setup)
-- Run this in your TiDB console after migration 008 is applied

-- ═══════════════════════════════════════════════════════════════════
-- STEP 0: Add http_url column (if not exists)
-- ═══════════════════════════════════════════════════════════════════

-- Run this first if you get "Unknown column 'http_url'" error:
-- ALTER TABLE worker_connections ADD COLUMN IF NOT EXISTS http_url VARCHAR(255);
-- ALTER TABLE worker_connections ADD COLUMN IF NOT EXISTS supported_protocols JSON;
-- ALTER TABLE worker_connections ADD COLUMN IF NOT EXISTS connection_type VARCHAR(20) DEFAULT 'http';

-- ═══════════════════════════════════════════════════════════════════
-- STEP 1: Get Your User ID
-- ═══════════════════════════════════════════════════════════════════

-- Option A: List recent users
SELECT id, email, name FROM users ORDER BY created_at DESC LIMIT 5;

-- Copy your user_id, then run STEP 2

-- ═══════════════════════════════════════════════════════════════════
-- STEP 2: Register Worker (Update the 3 placeholders below)
-- ═══════════════════════════════════════════════════════════════════

-- NOTE: Update these 3 values:
--   1. 'YOUR-USER-ID-HERE' -> Your actual user ID from Step 1
--   2. 'fly-worker' -> Your worker name (change if different)
--   3. 'https://your-worker.yourdomain.com' -> Your Cloudflare subdomain

INSERT INTO worker_connections (
  worker_id,
  user_id,
  name,
  capabilities,
  status,
  connection_type,
  supported_protocols,
  http_url,
  last_seen
) VALUES (
  'fly-worker',                                    -- Worker ID
  'YOUR-USER-ID-HERE',                             -- <-- REPLACE: Your user ID
  'Fly.io Worker',                                 -- Display name
  '{
    "content.storyboard": {"available": true, "description": "Generate Remotion storyboard JSON"},
    "asset.plan": {"available": true, "description": "Source and download assets"},
    "video.render": {"available": true, "description": "Remotion video rendering"},
    "shell.execute": {"available": true, "description": "General shell commands"}
  }',
  'online',                                        -- Status
  'http',                                          -- Connection type
  '["http"]',                                      -- Supported protocols
  'https://your-worker.yourdomain.com',            -- <-- REPLACE: Your Cloudflare subdomain
  NOW()                                            -- Last seen
)
ON DUPLICATE KEY UPDATE
  status = 'online',
  http_url = VALUES(http_url),
  capabilities = VALUES(capabilities),
  last_seen = NOW();

-- ═══════════════════════════════════════════════════════════════════
-- STEP 3: Verify Worker Registered
-- ═══════════════════════════════════════════════════════════════════

SELECT 
  worker_id,
  name,
  status,
  http_url,
  connection_type,
  last_seen
FROM worker_connections 
WHERE worker_id = 'fly-worker';

-- Should show:
-- +------------+---------------+--------+-------------------------------+---------------+---------------------+
-- | worker_id  | name          | status | http_url                      | connection_type | last_seen          |
-- +------------+---------------+--------+-------------------------------+---------------+---------------------+
-- | fly-worker | Fly.io Worker | online | https://your-worker.domain... | http          | 2026-04-04 xx:xx:xx |
-- +------------+---------------+--------+-------------------------------+---------------+---------------------+
