-- Migration 025: Align schema with runtime columns and canonical workflow constraints
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS first_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS last_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact VARCHAR(100);

ALTER TABLE medicines
  ADD COLUMN IF NOT EXISTS is_controlled BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_prescription_required BOOLEAN DEFAULT true;

ALTER TABLE prescriptions
  ADD COLUMN IF NOT EXISTS quantity INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS quantity_dispensed INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status VARCHAR(40) DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS medication_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invoice_item_id INTEGER,
  ADD COLUMN IF NOT EXISTS dispensed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dispensed_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS dispensed_date TIMESTAMP,
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE batch_dispensations
  ADD COLUMN IF NOT EXISTS patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS medication_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS quantity_prescribed INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS quantity_dispensed INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invoice_item_id INTEGER;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
  role IN (
    'super_admin',
    'admin',
    'receptionist',
    'doctor',
    'nurse',
    'lab_technician',
    'pharmacist',
    'cashier',
    'hospital_manager',
    'opd_coordinator',
    'finance_officer',
    'patient'
  )
);

ALTER TABLE vitals
  ADD COLUMN IF NOT EXISTS pain_score INTEGER,
  ADD COLUMN IF NOT EXISTS bmi NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS abnormal_flags TEXT,
  ADD COLUMN IF NOT EXISTS blood_glucose NUMERIC(6, 2);

ALTER TABLE triage_assessments
  ADD COLUMN IF NOT EXISTS pain_score INTEGER,
  ADD COLUMN IF NOT EXISTS bmi NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS abnormal_flags TEXT;

ALTER TABLE patient_encounters DROP CONSTRAINT IF EXISTS patient_encounters_status_check;

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS channel VARCHAR(20) NOT NULL DEFAULT 'in_app',
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP;
