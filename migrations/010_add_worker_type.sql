-- Migration 010: Add worker_type column for Smart vs Dumb worker distinction
-- Created: 2026-04-05
-- 
-- Smart workers: Universal capability by default, only opt-out of specific ones
-- Dumb workers: Must explicitly list ALL capabilities they support

-- Add worker_type column to worker_connections
ALTER TABLE worker_connections 
ADD COLUMN worker_type ENUM('smart', 'dumb') DEFAULT 'dumb';

-- For existing workers, default to 'dumb' (backward compatible)
UPDATE worker_connections 
SET worker_type = 'dumb' 
WHERE worker_type IS NULL;

-- Add index for worker_type queries
CREATE INDEX idx_worker_type ON worker_connections(worker_type);

-- Verify migration
SELECT 
  worker_id, 
  name, 
  worker_type, 
  status,
  COUNT(*) as total_workers
FROM worker_connections 
GROUP BY worker_type;
