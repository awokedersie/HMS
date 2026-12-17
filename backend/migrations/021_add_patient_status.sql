-- Migration: Add status column to patients table
-- Description: Add patient status (active/inactive) for archival without deletion
-- Date: 2024-01-15

-- Add status column to patients table
ALTER TABLE patients 
ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active' 
CHECK (status IN ('active', 'inactive'));

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);

-- Update existing patients to active status
UPDATE patients 
SET status = 'active' 
WHERE status IS NULL;

-- Add comment for documentation
COMMENT ON COLUMN patients.status IS 'Patient status: active (can create encounters) or inactive (archived)';
