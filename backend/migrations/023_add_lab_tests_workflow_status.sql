-- Ensure lab_tests includes workflow_status matching schema.sql
ALTER TABLE lab_tests
  ADD COLUMN IF NOT EXISTS workflow_status VARCHAR(40) NOT NULL DEFAULT 'ordered';

UPDATE lab_tests
SET workflow_status = CASE status
  WHEN 'pending' THEN 'ordered'
  WHEN 'in_progress' THEN 'in_progress'
  WHEN 'completed' THEN 'ready'
  WHEN 'cancelled' THEN 'cancelled'
  ELSE 'ordered'
END
WHERE workflow_status = 'ordered' AND status != 'pending';
