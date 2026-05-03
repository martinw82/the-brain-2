-- S2-02 Parse Error Diagnostic Queries
-- Run these in your MySQL/TiDB client to collect failure patterns

-- 1. Get latest parse_error chats with full metadata
SELECT 
  uri,
  name,
  created_at,
  status_detail,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.parse_error')) AS parse_error,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')) AS llm_raw,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')) AS provider,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model')) AS model,
  JSON_EXTRACT(metadata, '$.chunk_count') AS chunk_count,
  LENGTH(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw'))) AS llm_raw_length
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail = 'parse_error'
ORDER BY created_at DESC 
LIMIT 20;

-- 2. Count parse_error by AI provider (to spot problematic models)
SELECT 
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')) AS provider,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model')) AS model,
  COUNT(*) AS failure_count,
  MIN(created_at) AS first_seen,
  MAX(created_at) AS last_seen
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail = 'parse_error'
GROUP BY JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')), JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model'))
ORDER BY failure_count DESC;

-- 3. Check if failures correlate with chunk count (might be truncation)
SELECT 
  JSON_EXTRACT(metadata, '$.chunk_count') AS chunks,
  COUNT(*) AS failures,
  AVG(LENGTH(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')))) AS avg_llm_length
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail = 'parse_error'
GROUP BY JSON_EXTRACT(metadata, '$.chunk_count')
ORDER BY chunks;

-- 4. Find chats that succeeded (for comparison) — check llm_raw structure
SELECT 
  uri,
  name,
  created_at,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')) AS provider,
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model')) AS model,
  LENGTH(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw'))) AS llm_raw_length,
  -- Peek at first 100 chars of llm_raw
  SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')), 1, 100) AS llm_snippet
FROM rel_entities 
WHERE type = 'Chat' 
  AND status = 'complete'
  AND metadata IS NOT NULL
ORDER BY created_at DESC 
LIMIT 10;

-- 5. Find chats that succeeded with parse_error field absent (baseline)
SELECT 
  uri,
  name,
  created_at,
  LENGTH(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw'))) AS llm_length,
  SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')), 1, 100) AS snippet
FROM rel_entities 
WHERE type = 'Chat' 
  AND status_detail != 'parse_error'
  AND metadata IS NOT NULL
  AND JSON_EXTRACT(metadata, '$.llm_raw') IS NOT NULL
ORDER BY created_at DESC 
LIMIT 10;

-- 6. Synthesis audit trail for a specific chat (replace ? with chat URI)
SELECT 
  phase,
  outcome,
  message,
  duration_ms,
  created_at
FROM synthesis_audit 
WHERE chat_uri = ?
ORDER BY created_at ASC;

-- 7. Synthesis logs for a specific chat (replace ? with chat URI)
SELECT 
  phase,
  message,
  duration_ms,
  created_at
FROM synthesis_logs 
WHERE chat_uri = ?
ORDER BY created_at ASC;

-- 8. Helper: Pattern classification — markdown fences detection
SELECT 
  uri,
  CASE 
    WHEN llm_raw LIKE '%```%' THEN 'FENCED'
    WHEN llm_raw NOT LIKE '\[%' THEN 'HAS_PREAMBLE'
    WHEN llm_raw REGEXP '\\[.*\\]' = 0 THEN 'NOT_ARRAY'
    ELSE 'OTHER'
  END AS pattern,
  llm_raw
FROM (
  SELECT 
    uri,
    JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')) AS llm_raw
  FROM rel_entities 
  WHERE type = 'Chat' 
    AND status_detail = 'parse_error'
) AS failures
LIMIT 20;

-- 9. Reset a failed chat for retry (use with caution — test only)
-- UPDATE rel_entities 
-- SET status = 'pending_synthesis', 
--     status_detail = 'captured',
--     metadata = JSON_REMOVE(metadata, '$.parse_error')
-- WHERE uri = 'chat:...';

-- Notes:
-- - Copy llm_raw values from query #1 into a local file for manual pattern analysis
-- - Preprocessing should strip fences, remove preamble before '[', and trim trailing text after ']'
-- - If many truncated responses, consider reducing CHUNK_SIZE in synthesisWorker.js
