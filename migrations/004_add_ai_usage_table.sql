-- Migration: Add ai_usage table for tracking AI token usage
-- Created: 2026-04-02

CREATE TABLE IF NOT EXISTS ai_usage (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       VARCHAR(36)   NOT NULL,
  date          DATE          NOT NULL,
  provider      VARCHAR(50)   NOT NULL,
  model         VARCHAR(100)  NOT NULL,
  input_tokens  INT           DEFAULT 0,
  output_tokens INT           DEFAULT 0,
  cost_usd      DECIMAL(10,6) DEFAULT 0,
  created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_date_provider (user_id, date, provider)
);

-- Add index for faster queries
CREATE INDEX idx_ai_usage_user_date ON ai_usage(user_id, date);
