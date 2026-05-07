-- Migration: Rename L-level columns to match Refinery model
-- Old: l0_summary, l1_operational, l2_full
-- New: l1_summary, l2_insight, l0_raw

ALTER TABLE rel_entities 
    CHANGE COLUMN l0_summary l1_summary VARCHAR(500) DEFAULT NULL,
    CHANGE COLUMN l1_operational l2_insight TEXT DEFAULT NULL,
    CHANGE COLUMN l2_full l0_raw TEXT DEFAULT NULL;

-- Verify the change
-- SHOW COLUMNS FROM rel_entities LIKE 'l%';
