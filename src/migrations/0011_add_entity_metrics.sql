-- Migration: 0011_add_entity_metrics
-- Created: 2026-04-06
-- Purpose: Add entity_metrics table for performance feedback loop (Sprint 2)
-- Enables: "This video format yields high retention" queries via JOIN with rel_entities

CREATE TABLE IF NOT EXISTS entity_metrics (
  id           VARCHAR(36)      NOT NULL,
  entity_uri   VARCHAR(500)     NOT NULL,
  metric_name  VARCHAR(100)     NOT NULL,
  metric_value DECIMAL(10, 4)   DEFAULT NULL,
  source       VARCHAR(100)     DEFAULT NULL,   -- 'youtube_analytics', 'manual', 'ga4', etc.
  recorded_at  DATETIME         NOT NULL,
  metadata     JSON             DEFAULT NULL,
  created_by   VARCHAR(36)      DEFAULT NULL,
  PRIMARY KEY (id),
  INDEX idx_entity_uri  (entity_uri),
  INDEX idx_metric_name (metric_name),
  INDEX idx_recorded_at (recorded_at)
);