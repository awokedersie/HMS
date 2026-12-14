-- ============================================================================
-- Migration 021: QR Audit Log Action Constraint & Patient QR Identity Backfill
-- Alem Ketema Enat General Hospital Management System (AKEH-HMS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Allow all lifecycle actions logged by patientQrService.js
ALTER TABLE patient_qr_audit_logs
  DROP CONSTRAINT IF EXISTS patient_qr_audit_logs_action_check;

ALTER TABLE patient_qr_audit_logs
  ADD CONSTRAINT patient_qr_audit_logs_action_check
  CHECK (action IN (
    'issued',
    'retrieved',
    'regenerated',
    'scan_succeeded',
    'scan_rejected',
    'revoked',
    'replacement_issued',
    'verified',
    'mismatch_reported'
  ));

-- 2. Normalize NULL outcomes for historical scan/audit records
UPDATE patient_qr_audit_logs
SET outcome = CASE
  WHEN action IN ('scan_succeeded', 'issued', 'retrieved', 'regenerated', 'replacement_issued', 'revoked', 'verified') THEN 'success'
  WHEN action IN ('scan_rejected', 'mismatch_reported') THEN 'rejected'
  ELSE 'info'
END
WHERE outcome IS NULL;

-- 3. Backfill missing active QR identities for any existing patients
-- Only inserts if patient has no identity row at all (never overrides intentionally revoked identities)
WITH missing_patients AS (
  SELECT p.id AS patient_id
  FROM patients p
  WHERE NOT EXISTS (
    SELECT 1 FROM patient_qr_identities i WHERE i.patient_id = p.id
  )
),
generated_tokens AS (
  SELECT
    patient_id,
    translate(replace(replace(encode(gen_random_bytes(32), 'base64'), '+', '-'), '/', '_'), '=', '') AS raw_token
  FROM missing_patients
)
INSERT INTO patient_qr_identities (
  patient_id, token, token_hash, token_version, status, is_active, created_at, updated_at
)
SELECT
  patient_id,
  raw_token,
  encode(digest(raw_token, 'sha256'), 'hex'),
  'v1',
  'active',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM generated_tokens;
