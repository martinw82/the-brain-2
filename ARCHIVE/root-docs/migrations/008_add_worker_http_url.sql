-- Migration: Add http_url column to worker_connections for HTTP-based workers
-- Required for OpenClaw workers that don't use SSE

-- Add http_url column (stores the worker's HTTP endpoint)
ALTER TABLE worker_connections 
ADD COLUMN IF NOT EXISTS http_url VARCHAR(255) DEFAULT NULL 
COMMENT 'HTTP endpoint URL for worker (e.g., http://worker.example.com:3000)';

-- Add supported_protocols column for capability advertisement
ALTER TABLE worker_connections 
ADD COLUMN IF NOT EXISTS supported_protocols JSON DEFAULT NULL 
COMMENT 'Protocols worker supports: ["sse", "http", "websocket"]'
AFTER capabilities;

-- Add connection_type column
ALTER TABLE worker_connections 
ADD COLUMN IF NOT EXISTS connection_type VARCHAR(20) DEFAULT 'sse' 
COMMENT 'How worker connects: sse, http, or websocket'
AFTER supported_protocols;

-- Verify changes
DESCRIBE worker_connections;
