-- Migration: Fix tasks table ID default for TiDB compatibility
-- Some versions of TiDB don't support UUID() as DEFAULT

-- Check current schema
DESCRIBE tasks;

-- Fix: Ensure id column has proper default
-- For TiDB, we may need to use a trigger or app-level UUID generation
-- But first let's try setting the default properly

ALTER TABLE tasks 
MODIFY COLUMN id VARCHAR(36) PRIMARY KEY DEFAULT (UUID());

-- If that doesn't work, alternative approach using trigger (TiDB compatible)
-- First check if trigger exists and drop it
DROP TRIGGER IF EXISTS tasks_before_insert;

-- Create trigger to auto-generate UUID if id is NULL
DELIMITER //
CREATE TRIGGER tasks_before_insert
BEFORE INSERT ON tasks
FOR EACH ROW
BEGIN
  IF NEW.id IS NULL OR NEW.id = '' THEN
    SET NEW.id = UUID();
  END IF;
END;//
DELIMITER ;

-- Verify
DESCRIBE tasks;
SHOW TRIGGERS LIKE 'tasks%';
