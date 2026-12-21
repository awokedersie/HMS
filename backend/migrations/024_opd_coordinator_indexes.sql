-- Ensure OPD coordinator history & audit tables exist before creating indexes
CREATE TABLE IF NOT EXISTS opd_assignment_history (
    id SERIAL PRIMARY KEY,
    encounter_id INTEGER REFERENCES patient_encounters(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    action VARCHAR(30) NOT NULL DEFAULT 'assigned',
    from_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    from_doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
    to_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    to_doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
    reason TEXT,
    performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    performed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS opd_audit_logs (
    id SERIAL PRIMARY KEY,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id INTEGER,
    old_values JSONB,
    new_values JSONB,
    reason TEXT,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Non-destructive indexes supporting high-volume OPD Coordinator queries & auditing
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_encounter ON opd_assignment_history(encounter_id);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_performed_at ON opd_assignment_history(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_to_doctor ON opd_assignment_history(to_doctor_id);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_to_dept ON opd_assignment_history(to_department_id);
CREATE INDEX IF NOT EXISTS idx_opd_audit_logs_created_at ON opd_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_opd_audit_logs_actor ON opd_audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_encounter_assignments_doctor ON encounter_assignments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_encounter_assignments_dept ON encounter_assignments(department_id);
