-- Non-destructive indexes supporting high-volume OPD Coordinator queries & auditing
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_encounter ON opd_assignment_history(encounter_id);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_performed_at ON opd_assignment_history(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_to_doctor ON opd_assignment_history(to_doctor_id);
CREATE INDEX IF NOT EXISTS idx_opd_assign_hist_to_dept ON opd_assignment_history(to_department_id);
CREATE INDEX IF NOT EXISTS idx_opd_audit_logs_created_at ON opd_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_opd_audit_logs_actor ON opd_audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_encounter_assignments_doctor ON encounter_assignments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_encounter_assignments_dept ON encounter_assignments(department_id);
