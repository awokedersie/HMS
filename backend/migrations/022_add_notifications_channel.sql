-- Ensure notifications table includes channel and delivered_at columns matching schema.sql
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS channel VARCHAR(20) NOT NULL DEFAULT 'in_app',
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP;
