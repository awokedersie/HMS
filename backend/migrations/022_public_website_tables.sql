-- ============================================================================
-- Migration 022: Public Website Tables (Appointment Requests & Contact Inquiries)
-- Alem Ketema Enat General Hospital (AKEH)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public_appointment_requests (
  id SERIAL PRIMARY KEY,
  booking_reference VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(150),
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
  appointment_date DATE NOT NULL,
  preferred_time VARCHAR(32) NOT NULL DEFAULT '09:00 AM',
  reason TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending_confirmation'
    CHECK (status IN ('pending_confirmation', 'confirmed', 'scheduled', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pub_appt_date_status
  ON public_appointment_requests(appointment_date, status);

CREATE TABLE IF NOT EXISTS public_contact_messages (
  id SERIAL PRIMARY KEY,
  ticket_number VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(40),
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'unread'
    CHECK (status IN ('unread', 'in_review', 'responded', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pub_contact_created
  ON public_contact_messages(created_at DESC);
