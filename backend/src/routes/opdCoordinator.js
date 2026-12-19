const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { handleAsync } = require('../utils/response');
const { assignOrReassignEncounter } = require('../services/opdAssignmentService');

const ALLOWED_ROLES = ['opd_coordinator', 'super_admin', 'admin', 'hospital_manager'];
router.use(authenticate, authorize(...ALLOWED_ROLES));

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const lines = rows.map((row) => headers.map((h) => escapeCsvCell(row[h.key])).join(','));
  return '\uFEFF' + [headerLine, ...lines].join('\r\n');
}

function deriveWorkflowStage(statusRaw) {
  const st = String(statusRaw || '').trim().toUpperCase();
  switch (st) {
    case 'REGISTERED':
    case 'WAITING_FOR_TRIAGE':
      return 'Waiting Triage';
    case 'IN_TRIAGE':
      return 'In Triage';
    case 'WAITING_FOR_VITALS':
    case 'RECORDING_VITALS':
      return 'Waiting Vitals';
    case 'TRIAGE_COMPLETED':
    case 'VITALS_COMPLETED':
    case 'WAITING_FOR_OPD_COORDINATOR':
      return 'Ready for OPD Assignment';
    case 'DEPARTMENT_ASSIGNED':
    case 'DOCTOR_ASSIGNED':
    case 'WAITING_FOR_DOCTOR':
    case 'WAITING_FOR_CONSULTATION':
      return 'Waiting Consultation';
    case 'IN_CONSULTATION':
      return 'In Consultation';
    case 'PENDING_INVESTIGATION':
      return 'Pending Lab / Radiology';
    case 'FOLLOW_UP_REQUIRED':
      return 'Follow-up Required';
    case 'BILLING_GENERATED':
    case 'PAYMENT_PENDING':
      return 'Billing / Cashier';
    case 'PAID':
    case 'COMPLETED':
    case 'DISCHARGED':
      return 'Completed';
    case 'REFERRED':
      return 'Referred';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return st.replace(/_/g, ' ') || 'Registered';
  }
}

// ── 1. GET /api/opd-coordinator/dashboard ─────────────────────────────────────
router.get('/dashboard', handleAsync(async (req, res) => {
  const [
    metricsRes,
    docStatsRes,
    liveWaitingRes,
    liveAssignedRes,
    delayedRes,
    emergencyAlertsRes,
    deptPerfRes,
    recentAssignRes,
    recentAuditRes
  ] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE DATE(pe.created_at) = CURRENT_DATE)::int AS total_patients_today,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('REGISTERED', 'WAITING_FOR_TRIAGE'))::int AS waiting_triage,
        COUNT(*) FILTER (WHERE UPPER(pe.status) = 'IN_TRIAGE')::int AS in_triage,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_VITALS', 'RECORDING_VITALS'))::int AS waiting_vitals,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('VITALS_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR', 'TRIAGE_COMPLETED'))::int AS vitals_completed,
        COUNT(*) FILTER (
          WHERE UPPER(pe.status) IN ('WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED')
            AND COALESCE(LOWER(ta.priority), 'normal') NOT IN ('emergency', 'critical')
        )::int AS waiting_assignment,
        COUNT(*) FILTER (
          WHERE ea.doctor_id IS NOT NULL
            AND UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
        )::int AS assigned_to_doctors,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED'))::int AS waiting_consultation,
        COUNT(*) FILTER (WHERE UPPER(pe.status) = 'IN_CONSULTATION')::int AS in_consultation,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') AND DATE(pe.updated_at) = CURRENT_DATE)::int AS completed_consultations_today,
        COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_consultations_total,
        COUNT(*) FILTER (WHERE UPPER(pe.status) = 'FOLLOW_UP_REQUIRED')::int AS follow_up_required,
        COUNT(*) FILTER (
          WHERE COALESCE(LOWER(ta.priority), 'normal') IN ('emergency', 'critical')
            AND UPPER(pe.status) NOT IN ('COMPLETED', 'DISCHARGED', 'CANCELLED')
        )::int AS active_emergency_encounters
      FROM patient_encounters pe
      LEFT JOIN LATERAL (
        SELECT priority FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
    `),
    pool.query(`
      SELECT
        d.id,
        d.first_name,
        d.last_name,
        d.specialization,
        d.department_id,
        dep.name AS department_name,
        d.is_available,
        COALESCE(u.is_active, true) AS user_active,
        COALESCE((
          SELECT COUNT(*)::int FROM encounter_assignments ea
          JOIN patient_encounters pe ON pe.id = ea.encounter_id
          WHERE ea.doctor_id = d.id
            AND UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
        ), 0) AS active_workload,
        COALESCE((
          SELECT COUNT(*)::int FROM encounter_assignments ea
          JOIN patient_encounters pe ON pe.id = ea.encounter_id
          WHERE ea.doctor_id = d.id AND UPPER(pe.status) = 'IN_CONSULTATION'
        ), 0) AS in_consultation_count,
        COALESCE((
          SELECT ds.max_active_patients FROM doctor_shifts ds
          WHERE (ds.doctor_id = d.id OR (ds.user_id IS NOT NULL AND ds.user_id = d.user_id))
            AND ds.shift_date = CURRENT_DATE
          ORDER BY ds.id DESC LIMIT 1
        ), os.max_active_patients_per_doctor, 10) AS max_active_patients,
        EXISTS (
          SELECT 1 FROM doctor_shifts ds
          WHERE (ds.doctor_id = d.id OR (ds.user_id IS NOT NULL AND ds.user_id = d.user_id))
            AND ds.shift_date = CURRENT_DATE
            AND LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled', 'absent')
        ) AS is_on_leave
      FROM doctors d
      LEFT JOIN users u ON u.id = d.user_id
      LEFT JOIN departments dep ON dep.id = d.department_id
      LEFT JOIN opd_settings os ON os.department_id = d.department_id
      ORDER BY dep.name ASC NULLS LAST, d.first_name ASC
    `),
    pool.query(`
      SELECT pe.id, pe.encounter_number, pe.status, pe.created_at, pe.updated_at,
             p.id AS patient_id, p.first_name, p.last_name, p.gender, p.phone,
             COALESCE(ta.priority, 'normal') AS priority, ta.chief_complaint,
             d.name AS department_name,
             ROUND(EXTRACT(EPOCH FROM (NOW() - pe.updated_at)) / 60.0)::int AS wait_minutes
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT priority, chief_complaint FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      WHERE UPPER(pe.status) IN ('WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED', 'WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR')
      ORDER BY
        CASE LOWER(COALESCE(ta.priority, 'normal')) WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
        pe.updated_at ASC
      LIMIT 12
    `),
    pool.query(`
      SELECT pe.id, pe.encounter_number, pe.status, ea.assigned_at,
             p.first_name, p.last_name,
             d.name AS department_name,
             TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
             ROUND(EXTRACT(EPOCH FROM (NOW() - ea.assigned_at)) / 60.0)::int AS wait_minutes
      FROM encounter_assignments ea
      JOIN patient_encounters pe ON pe.id = ea.encounter_id
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors doc ON doc.id = ea.doctor_id
      WHERE UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
      ORDER BY ea.assigned_at DESC
      LIMIT 12
    `),
    pool.query(`
      SELECT pe.id, pe.encounter_number, pe.status, pe.updated_at,
             p.first_name, p.last_name,
             COALESCE(ta.priority, 'normal') AS priority,
             d.name AS department_name,
             TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
             COALESCE(os.routine_wait_target_minutes, 30) AS target_wait_minutes,
             ROUND(EXTRACT(EPOCH FROM (NOW() - pe.updated_at)) / 60.0)::int AS wait_minutes
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT priority FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors doc ON doc.id = ea.doctor_id
      LEFT JOIN opd_settings os ON os.department_id = ea.department_id
      WHERE UPPER(pe.status) IN ('WAITING_FOR_TRIAGE', 'IN_TRIAGE', 'WAITING_FOR_VITALS', 'WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION')
        AND EXTRACT(EPOCH FROM (NOW() - pe.updated_at)) / 60.0 > COALESCE(os.routine_wait_target_minutes, 30)
      ORDER BY wait_minutes DESC
      LIMIT 10
    `),
    pool.query(`
      SELECT ea.id, ea.encounter_id, ea.patient_id, ea.priority, ea.reason, ea.status, ea.escalation_level, ea.created_at,
             pe.encounter_number, pe.status AS encounter_status,
             p.first_name, p.last_name,
             d.name AS department_name
      FROM emergency_alerts ea
      JOIN patient_encounters pe ON pe.id = ea.encounter_id
      JOIN patients p ON p.id = ea.patient_id
      LEFT JOIN departments d ON d.id = ea.department_id
      WHERE ea.status IN ('active', 'escalated', 'in_assessment')
      ORDER BY ea.escalation_level DESC, ea.created_at ASC
      LIMIT 10
    `),
    pool.query(`
      SELECT
        dep.id,
        dep.name,
        COALESCE(os.is_active, true) AS is_active,
        COUNT(DISTINCT doc.id) FILTER (WHERE doc.is_available = true AND COALESCE(u.is_active, true) = true)::int AS available_doctors,
        COUNT(DISTINCT pe.id) FILTER (WHERE DATE(pe.created_at) = CURRENT_DATE)::int AS patient_volume_today,
        COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED'))::int AS waiting_patients,
        COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) = 'IN_CONSULTATION')::int AS active_consultations,
        COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') AND DATE(pe.updated_at) = CURRENT_DATE)::int AS completed_today,
        COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (pe.updated_at - pe.created_at)) / 60.0) FILTER (WHERE DATE(pe.created_at) = CURRENT_DATE)), 0)::int AS avg_wait_minutes
      FROM departments dep
      LEFT JOIN opd_settings os ON os.department_id = dep.id
      LEFT JOIN doctors doc ON doc.department_id = dep.id
      LEFT JOIN users u ON u.id = doc.user_id
      LEFT JOIN encounter_assignments ea ON ea.department_id = dep.id
      LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id
      GROUP BY dep.id, dep.name, os.is_active
      ORDER BY patient_volume_today DESC, waiting_patients DESC, dep.name ASC
    `),
    pool.query(`
      SELECT oah.id, oah.encounter_id, oah.action, oah.reason, oah.performed_at,
             pe.encounter_number,
             p.first_name || ' ' || p.last_name AS patient_name,
             fd.name AS from_department_name,
             td.name AS to_department_name,
             TRIM(CONCAT(fdoc.first_name, ' ', fdoc.last_name)) AS from_doctor_name,
             TRIM(CONCAT(tdoc.first_name, ' ', tdoc.last_name)) AS to_doctor_name,
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS performed_by_name
      FROM opd_assignment_history oah
      LEFT JOIN patient_encounters pe ON pe.id = oah.encounter_id
      LEFT JOIN patients p ON p.id = oah.patient_id
      LEFT JOIN departments fd ON fd.id = oah.from_department_id
      LEFT JOIN departments td ON td.id = oah.to_department_id
      LEFT JOIN doctors fdoc ON fdoc.id = oah.from_doctor_id
      LEFT JOIN doctors tdoc ON tdoc.id = oah.to_doctor_id
      LEFT JOIN users u ON u.id = oah.performed_by
      ORDER BY oah.performed_at DESC
      LIMIT 10
    `),
    pool.query(`
      SELECT oal.id, oal.action, oal.entity_type, oal.entity_id, oal.reason, oal.created_at,
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS actor_name
      FROM opd_audit_logs oal
      LEFT JOIN users u ON u.id = oal.actor_user_id
      ORDER BY oal.created_at DESC
      LIMIT 10
    `)
  ]);

  const docs = docStatsRes?.rows || [];
  let availableDoctors = 0;
  let busyDoctors = 0;
  let onLeaveDoctors = 0;
  let unavailableDoctors = 0;

  const doctorCards = docs.map((d) => {
    const load = parseInt(d.active_workload, 10) || 0;
    const maxLoad = parseInt(d.max_active_patients, 10) || 10;
    const inConsult = parseInt(d.in_consultation_count, 10) || 0;
    let status = 'available';
    if (!d.user_active || !d.is_available) {
      status = 'unavailable';
      unavailableDoctors += 1;
    } else if (d.is_on_leave) {
      status = 'on_leave';
      onLeaveDoctors += 1;
    } else if (load >= maxLoad || inConsult > 0 || load > 0) {
      status = load > 0 ? 'busy' : 'available';
      if (load >= maxLoad || inConsult > 0) {
        busyDoctors += 1;
      } else {
        availableDoctors += 1;
      }
    } else {
      availableDoctors += 1;
    }
    return {
      ...d,
      active_workload: load,
      max_active_patients: maxLoad,
      availability_status: status
    };
  });

  const m = metricsRes?.rows?.[0] || {};
  const emergencyRows = emergencyAlertsRes?.rows || [];
  const emergencyCount = Math.max(
    emergencyRows.length,
    parseInt(m.active_emergency_encounters || 0, 10)
  );

  res.json({
    success: true,
    data: {
      summary: {
        totalPatientsToday: parseInt(m.total_patients_today || 0, 10),
        waitingTriage: parseInt(m.waiting_triage || 0, 10),
        inTriage: parseInt(m.in_triage || 0, 10),
        waitingVitals: parseInt(m.waiting_vitals || 0, 10),
        vitalsCompleted: parseInt(m.vitals_completed || 0, 10),
        waitingAssignment: parseInt(m.waiting_assignment || 0, 10),
        assignedToDoctors: parseInt(m.assigned_to_doctors || 0, 10),
        waitingConsultation: parseInt(m.waiting_consultation || 0, 10),
        inConsultation: parseInt(m.in_consultation || 0, 10),
        completedConsultations: parseInt(m.completed_consultations_today || 0, 10),
        completedConsultationsTotal: parseInt(m.completed_consultations_total || 0, 10),
        followUpRequired: parseInt(m.follow_up_required || 0, 10),
        emergencyPatients: emergencyCount,
        availableDoctors,
        busyDoctors,
        onLeaveDoctors,
        unavailableDoctors
      },
      liveQueueOverview: {
        waitingPatients: liveWaitingRes?.rows || [],
        assignedPatients: liveAssignedRes?.rows || [],
        delayedPatients: delayedRes?.rows || [],
        emergencyAlerts: emergencyRows
      },
      doctorAvailabilitySummary: {
        available: availableDoctors,
        busy: busyDoctors,
        onLeave: onLeaveDoctors,
        unavailable: unavailableDoctors,
        doctors: doctorCards
      },
      departmentPerformance: deptPerfRes?.rows || [],
      recentActivity: {
        assignments: recentAssignRes?.rows || [],
        auditEvents: recentAuditRes?.rows || []
      }
    }
  });
}));

// ── 2. GET /api/opd-coordinator/smart-queue ───────────────────────────────────
router.get('/smart-queue', handleAsync(async (req, res) => {
  const {
    search = '',
    startDate = '',
    endDate = '',
    departmentId = '',
    doctorId = '',
    priority = '',
    status = '',
    sort = 'arrival_desc',
    page = 1,
    limit = 15
  } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * pageSize;

  const conditions = ['1=1'];
  const params = [];
  let idx = 1;

  if (search.trim()) {
    conditions.push(`(
      p.first_name ILIKE $${idx} OR
      p.last_name ILIKE $${idx} OR
      CONCAT(p.first_name, ' ', p.last_name) ILIKE $${idx} OR
      CAST(p.id AS TEXT) = $${idx + 1} OR
      pe.encounter_number ILIKE $${idx}
    )`);
    params.push(`%${search.trim()}%`, search.trim());
    idx += 2;
  }

  if (startDate) {
    conditions.push(`DATE(pe.created_at) >= $${idx++}::date`);
    params.push(startDate);
  }
  if (endDate) {
    conditions.push(`DATE(pe.created_at) <= $${idx++}::date`);
    params.push(endDate);
  }
  if (departmentId) {
    conditions.push(`ea.department_id = $${idx++}`);
    params.push(parseInt(departmentId, 10));
  }
  if (doctorId) {
    conditions.push(`ea.doctor_id = $${idx++}`);
    params.push(parseInt(doctorId, 10));
  }
  if (priority) {
    conditions.push(`LOWER(COALESCE(ta.priority, 'normal')) = LOWER($${idx++})`);
    params.push(priority);
  }
  if (status) {
    conditions.push(`UPPER(pe.status) = UPPER($${idx++})`);
    params.push(status);
  }

  const orderMap = {
    arrival_asc: 'pe.created_at ASC',
    arrival_desc: 'pe.created_at DESC',
    wait_desc: 'waiting_duration_minutes DESC, pe.created_at ASC',
    wait_asc: 'waiting_duration_minutes ASC, pe.created_at DESC'
  };
  const orderBy = orderMap[sort] || orderMap.arrival_desc;
  const whereSql = conditions.join(' AND ');

  const baseFrom = `
    FROM patient_encounters pe
    JOIN patients p ON p.id = pe.patient_id
    LEFT JOIN LATERAL (
      SELECT priority, chief_complaint, assessed_at
      FROM triage_assessments WHERE encounter_id = pe.id
      ORDER BY assessed_at DESC NULLS LAST LIMIT 1
    ) ta ON true
    LEFT JOIN LATERAL (
      SELECT recorded_at FROM vitals WHERE encounter_id = pe.id
      ORDER BY recorded_at DESC NULLS LAST LIMIT 1
    ) vit ON true
    LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
    LEFT JOIN departments d ON d.id = ea.department_id
    LEFT JOIN doctors doc ON doc.id = ea.doctor_id
    LEFT JOIN doctor_consultations dc ON dc.encounter_id = pe.id
    LEFT JOIN opd_queues q ON q.encounter_id = pe.id
    LEFT JOIN LATERAL (
      SELECT id, appointment_date FROM appointments a
      WHERE a.patient_id = pe.patient_id
        AND DATE(a.appointment_date) = DATE(pe.created_at)
        AND a.status IN ('scheduled', 'confirmed', 'checked_in', 'completed')
      ORDER BY a.appointment_date DESC LIMIT 1
    ) appt ON true
  `;

  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT COUNT(DISTINCT pe.id)::int AS total ${baseFrom} WHERE ${whereSql}`, params),
    pool.query(`
      SELECT DISTINCT ON (pe.id)
        pe.id,
        pe.encounter_number,
        pe.patient_id,
        p.first_name,
        p.last_name,
        p.gender,
        p.date_of_birth,
        p.phone,
        pe.encounter_type,
        pe.intake_pathway,
        pe.status,
        pe.created_at AS arrival_time,
        pe.updated_at,
        CASE WHEN appt.id IS NOT NULL THEN 'appointment' ELSE 'walk_in' END AS visit_source,
        COALESCE(ta.priority, 'normal') AS triage_priority,
        CASE WHEN ta.assessed_at IS NOT NULL THEN 'Completed'
             WHEN UPPER(pe.status) = 'IN_TRIAGE' THEN 'In Progress'
             ELSE 'Pending' END AS triage_status,
        CASE WHEN vit.recorded_at IS NOT NULL THEN 'Completed'
             WHEN UPPER(pe.status) = 'RECORDING_VITALS' THEN 'In Progress'
             ELSE 'Pending' END AS vitals_status,
        ea.department_id AS assigned_department_id,
        d.name AS assigned_department_name,
        ea.doctor_id AS assigned_doctor_id,
        CASE WHEN doc.id IS NOT NULL THEN TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) ELSE NULL END AS assigned_doctor_name,
        COALESCE(dc.status, CASE WHEN UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') THEN 'completed' WHEN UPPER(pe.status) = 'IN_CONSULTATION' THEN 'in_progress' ELSE 'pending' END) AS consultation_status,
        q.queue_token,
        q.status AS call_status,
        ROUND(EXTRACT(EPOCH FROM (
          CASE WHEN UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED', 'CANCELLED') THEN pe.updated_at ELSE NOW() END - pe.created_at
        )) / 60.0)::int AS waiting_duration_minutes
      ${baseFrom}
      WHERE ${whereSql}
      ORDER BY pe.id DESC
    `, params)
  ]);

  // Apply chosen sort cleanly after DISTINCT ON
  const sorted = [...rowsRes.rows].sort((a, b) => {
    if (sort === 'arrival_asc') return new Date(a.arrival_time).getTime() - new Date(b.arrival_time).getTime();
    if (sort === 'wait_desc') return (b.waiting_duration_minutes || 0) - (a.waiting_duration_minutes || 0);
    if (sort === 'wait_asc') return (a.waiting_duration_minutes || 0) - (b.waiting_duration_minutes || 0);
    return new Date(b.arrival_time).getTime() - new Date(a.arrival_time).getTime();
  });

  const paged = sorted.slice(offset, offset + pageSize).map((r) => ({
    ...r,
    current_workflow_stage: deriveWorkflowStage(r.status),
    status_code: String(r.status || '').trim().toUpperCase()
  }));

  const total = parseInt(countRes.rows[0]?.total || 0, 10);
  res.json({
    success: true,
    data: {
      encounters: paged,
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize))
      }
    }
  });
}));

// ── 3. GET /api/opd-coordinator/smart-queue/:encounterId/journey ──────────────
router.get('/smart-queue/:encounterId/journey', handleAsync(async (req, res) => {
  const encId = parseInt(req.params.encounterId, 10);
  const [encRes, statusHistRes, assignHistRes] = await Promise.all([
    pool.query(`
      SELECT pe.*, p.first_name, p.last_name, p.gender, p.date_of_birth, p.phone, p.blood_type, p.allergies,
             ta.priority AS triage_priority, ta.chief_complaint, ta.preliminary_observations, ta.assessed_at,
             vit.temperature, vit.blood_pressure_systolic, vit.blood_pressure_diastolic,
             vit.heart_rate, vit.respiratory_rate, vit.oxygen_saturation, vit.weight, vit.height, vit.bmi, vit.pain_score, vit.recorded_at AS vitals_recorded_at,
             d.name AS assigned_department_name,
             TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS assigned_doctor_name
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1) ta ON true
      LEFT JOIN LATERAL (SELECT * FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC NULLS LAST LIMIT 1) vit ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors doc ON doc.id = ea.doctor_id
      WHERE pe.id = $1
    `, [encId]),
    pool.query(`
      SELECT wsh.*, COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS changed_by_name, u.role AS changed_by_role
      FROM workflow_status_history wsh
      LEFT JOIN users u ON u.id = wsh.changed_by
      WHERE wsh.entity_type = 'encounter' AND wsh.entity_id = $1
      ORDER BY wsh.created_at ASC
    `, [encId]),
    pool.query(`
      SELECT oah.*,
             fd.name AS from_department_name, td.name AS to_department_name,
             TRIM(CONCAT(fdoc.first_name, ' ', fdoc.last_name)) AS from_doctor_name,
             TRIM(CONCAT(tdoc.first_name, ' ', tdoc.last_name)) AS to_doctor_name,
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS performed_by_name
      FROM opd_assignment_history oah
      LEFT JOIN departments fd ON fd.id = oah.from_department_id
      LEFT JOIN departments td ON td.id = oah.to_department_id
      LEFT JOIN doctors fdoc ON fdoc.id = oah.from_doctor_id
      LEFT JOIN doctors tdoc ON tdoc.id = oah.to_doctor_id
      LEFT JOIN users u ON u.id = oah.performed_by
      WHERE oah.encounter_id = $1
      ORDER BY oah.performed_at DESC
    `, [encId])
  ]);

  if (!encRes.rows.length) {
    return res.status(404).json({ success: false, message: 'Encounter not found' });
  }

  res.json({
    success: true,
    data: {
      encounter: {
        ...encRes.rows[0],
        current_workflow_stage: deriveWorkflowStage(encRes.rows[0].status)
      },
      workflowHistory: statusHistRes.rows,
      assignmentHistory: assignHistRes.rows
    }
  });
}));

// ── 4. GET /api/opd-coordinator/vitals-completed-queue ────────────────────────
router.get('/vitals-completed-queue', handleAsync(async (req, res) => {
  const { search = '', priority = '', page = 1, limit = 15 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * pageSize;

  const params = [];
  let idx = 1;
  let filterSql = `
    UPPER(pe.status) IN ('WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED')
    AND COALESCE(LOWER(ta.priority), 'normal') NOT IN ('emergency', 'critical')
    AND NOT EXISTS (
      SELECT 1 FROM emergency_alerts ema
      WHERE ema.encounter_id = pe.id AND ema.status IN ('active', 'escalated', 'in_assessment')
    )
  `;

  if (search.trim()) {
    filterSql += ` AND (
      p.first_name ILIKE $${idx} OR p.last_name ILIKE $${idx} OR
      CONCAT(p.first_name, ' ', p.last_name) ILIKE $${idx} OR
      pe.encounter_number ILIKE $${idx} OR CAST(p.id AS TEXT) = $${idx + 1}
    )`;
    params.push(`%${search.trim()}%`, search.trim());
    idx += 2;
  }
  if (priority) {
    filterSql += ` AND LOWER(COALESCE(ta.priority, 'normal')) = LOWER($${idx++})`;
    params.push(priority);
  }

  const fromSql = `
    FROM patient_encounters pe
    JOIN patients p ON p.id = pe.patient_id
    LEFT JOIN LATERAL (
      SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
    ) ta ON true
    LEFT JOIN LATERAL (
      SELECT v.*, TRIM(CONCAT(n.first_name, ' ', n.last_name)) AS nurse_name
      FROM vitals v LEFT JOIN nurses n ON n.id = v.nurse_id
      WHERE v.encounter_id = pe.id ORDER BY v.recorded_at DESC NULLS LAST LIMIT 1
    ) vit ON true
    LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
  `;

  const [countRes, listRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total ${fromSql} WHERE ${filterSql}`, params),
    pool.query(`
      SELECT
        pe.id, pe.encounter_number, pe.patient_id, pe.encounter_type, pe.status, pe.created_at, pe.updated_at,
        p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.blood_type, p.allergies,
        COALESCE(ta.priority, 'normal') AS triage_priority,
        ta.chief_complaint,
        ta.preliminary_observations AS triage_notes,
        ta.assessed_at,
        COALESCE(vit.blood_pressure_systolic, ta.blood_pressure_systolic) AS blood_pressure_systolic,
        COALESCE(vit.blood_pressure_diastolic, ta.blood_pressure_diastolic) AS blood_pressure_diastolic,
        COALESCE(vit.temperature, ta.temperature) AS temperature,
        COALESCE(vit.heart_rate, ta.heart_rate) AS heart_rate,
        COALESCE(vit.respiratory_rate, ta.respiratory_rate) AS respiratory_rate,
        COALESCE(vit.oxygen_saturation, ta.oxygen_saturation) AS oxygen_saturation,
        COALESCE(vit.weight, ta.weight) AS weight,
        COALESCE(vit.height, ta.height) AS height,
        COALESCE(vit.bmi, ta.bmi) AS bmi,
        COALESCE(vit.pain_score, ta.pain_score) AS pain_score,
        COALESCE(vit.abnormal_flags, ta.abnormal_flags) AS abnormal_flags,
        vit.blood_glucose,
        vit.notes AS vitals_notes,
        vit.nurse_name AS vitals_recorded_by,
        COALESCE(vit.recorded_at, ta.updated_at, pe.updated_at) AS vitals_completed_at,
        (vit.id IS NOT NULL) AS has_vitals_record,
        (ta.id IS NOT NULL) AS has_triage_record,
        ea.department_id AS current_department_id,
        ea.doctor_id AS current_doctor_id,
        ROUND(EXTRACT(EPOCH FROM (NOW() - COALESCE(vit.recorded_at, pe.updated_at))) / 60.0)::int AS wait_minutes
      ${fromSql}
      WHERE ${filterSql}
      ORDER BY
        CASE LOWER(COALESCE(ta.priority, 'normal')) WHEN 'urgent' THEN 1 ELSE 2 END,
        COALESCE(vit.recorded_at, pe.updated_at) ASC
      LIMIT $${idx++} OFFSET $${idx++}
    `, [...params, pageSize, offset])
  ]);

  const total = parseInt(countRes.rows[0]?.total || 0, 10);
  res.json({
    success: true,
    data: {
      encounters: listRes.rows,
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize))
      }
    }
  });
}));

// ── 5. GET /api/opd-coordinator/patient/:patientId/previous-visits ────────────
// Strictly read-only authorized visit summary (metadata only, zero clinical editing)
router.get('/patient/:patientId/previous-visits', handleAsync(async (req, res) => {
  const patientId = parseInt(req.params.patientId, 10);
  const result = await pool.query(`
    SELECT pe.id, pe.encounter_number, pe.encounter_type, pe.status, pe.created_at, pe.updated_at,
           COALESCE(ta.priority, 'normal') AS triage_priority,
           d.name AS department_name,
           TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name
    FROM patient_encounters pe
    LEFT JOIN LATERAL (SELECT priority FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1) ta ON true
    LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
    LEFT JOIN departments d ON d.id = ea.department_id
    LEFT JOIN doctors doc ON doc.id = ea.doctor_id
    WHERE pe.patient_id = $1
    ORDER BY pe.created_at DESC
    LIMIT 20
  `, [patientId]);

  res.json({ success: true, data: { visits: result.rows } });
}));

// ── 6. GET /api/opd-coordinator/assignment-options ────────────────────────────
router.get('/assignment-options', handleAsync(async (req, res) => {
  const selectedDeptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;
  const encounterId = req.query.encounterId ? parseInt(req.query.encounterId, 10) : null;

  const [deptsRes, docsRes] = await Promise.all([
    pool.query(`
      SELECT d.id, d.name, d.description,
             COALESCE(os.is_active, true) AS is_active,
             COALESCE(os.max_daily_patients, 100) AS max_daily_patients,
             COALESCE(os.max_active_patients_per_doctor, 10) AS max_active_patients_per_doctor,
             COALESCE(os.routine_wait_target_minutes, 30) AS routine_wait_target_minutes,
             COUNT(DISTINCT doc.id) FILTER (WHERE doc.is_available = true AND COALESCE(u.is_active, true) = true)::int AS available_doctors,
             COUNT(DISTINCT ea.encounter_id) FILTER (WHERE DATE(ea.assigned_at) = CURRENT_DATE)::int AS assigned_today
      FROM departments d
      LEFT JOIN opd_settings os ON os.department_id = d.id
      LEFT JOIN doctors doc ON doc.department_id = d.id
      LEFT JOIN users u ON u.id = doc.user_id
      LEFT JOIN encounter_assignments ea ON ea.department_id = d.id
      GROUP BY d.id, d.name, d.description, os.is_active, os.max_daily_patients, os.max_active_patients_per_doctor, os.routine_wait_target_minutes
      ORDER BY d.name ASC
    `),
    pool.query(`
      SELECT
        doc.id, doc.user_id, doc.first_name, doc.last_name, doc.specialization, doc.department_id,
        dep.name AS department_name, doc.is_available,
        COALESCE(u.is_active, true) AS user_active,
        COALESCE((
          SELECT COUNT(*)::int FROM encounter_assignments ea2
          JOIN patient_encounters pe2 ON pe2.id = ea2.encounter_id
          WHERE ea2.doctor_id = doc.id
            AND ($1::int IS NULL OR ea2.encounter_id <> $1)
            AND UPPER(pe2.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
        ), 0) AS active_workload,
        COALESCE((
          SELECT COUNT(*)::int FROM encounter_assignments ea3
          JOIN patient_encounters pe3 ON pe3.id = ea3.encounter_id
          WHERE ea3.doctor_id = doc.id AND UPPER(pe3.status) IN ('COMPLETED', 'DISCHARGED') AND DATE(pe3.updated_at) = CURRENT_DATE
        ), 0) AS completed_today,
        COALESCE(ds.max_active_patients, os.max_active_patients_per_doctor, 10) AS max_active_patients,
        ds.shift_type, ds.start_time, ds.end_time, ds.status AS shift_status, ds.is_on_duty,
        LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled', 'absent') AS is_on_leave
      FROM doctors doc
      LEFT JOIN users u ON u.id = doc.user_id
      LEFT JOIN departments dep ON dep.id = doc.department_id
      LEFT JOIN opd_settings os ON os.department_id = doc.department_id
      LEFT JOIN LATERAL (
        SELECT shift_type, start_time, end_time, status, is_on_duty, max_active_patients
        FROM doctor_shifts
        WHERE (doctor_id = doc.id OR (doc.user_id IS NOT NULL AND user_id = doc.user_id))
          AND shift_date = CURRENT_DATE
        ORDER BY id DESC LIMIT 1
      ) ds ON true
      ORDER BY active_workload ASC, doc.first_name ASC
    `, [encounterId])
  ]);

  const doctors = docsRes.rows.map((d) => {
    const active = parseInt(d.active_workload, 10) || 0;
    const maxCap = parseInt(d.max_active_patients, 10) || 10;
    let ineligibilityReason = null;
    if (!d.user_active) ineligibilityReason = 'Doctor account inactive';
    else if (!d.is_available) ineligibilityReason = 'Doctor marked unavailable';
    else if (d.is_on_leave) ineligibilityReason = 'Doctor on approved leave';
    else if (active >= maxCap) ineligibilityReason = `Workload limit reached (${active}/${maxCap})`;
    else if (selectedDeptId && Number(d.department_id) !== selectedDeptId) ineligibilityReason = 'Outside selected department';

    return {
      ...d,
      active_workload: active,
      max_active_patients: maxCap,
      is_eligible: ineligibilityReason === null,
      ineligibility_reason: ineligibilityReason
    };
  });

  res.json({
    success: true,
    data: {
      departments: deptsRes.rows,
      doctors: selectedDeptId
        ? doctors.filter((d) => Number(d.department_id) === selectedDeptId)
        : doctors,
      allDoctors: doctors
    }
  });
}));

// ── 7. POST /api/opd-coordinator/assign & /reassign ───────────────────────────
router.post('/assign', handleAsync(async (req, res) => {
  const result = await assignOrReassignEncounter({
    encounterId: req.body.encounter_id,
    departmentId: req.body.department_id,
    doctorId: req.body.doctor_id,
    userId: req.user.id,
    action: 'assign',
    reason: req.body.reason,
    notes: req.body.notes,
    priority: req.body.priority,
    overrideDepartmentException: !!req.body.override_department_exception,
    ipAddress: req.ip,
    userAgent: req.get('user-agent')
  });
  return res.status(result.status).json({
    success: result.success,
    message: result.message,
    ...(result.data ? { data: result.data } : {})
  });
}));

router.post('/reassign', handleAsync(async (req, res) => {
  const result = await assignOrReassignEncounter({
    encounterId: req.body.encounter_id,
    departmentId: req.body.department_id,
    doctorId: req.body.doctor_id,
    userId: req.user.id,
    action: 'reassign',
    reason: req.body.reason,
    notes: req.body.notes,
    priority: req.body.priority,
    overrideDepartmentException: !!req.body.override_department_exception,
    ipAddress: req.ip,
    userAgent: req.get('user-agent')
  });
  return res.status(result.status).json({
    success: result.success,
    message: result.message,
    ...(result.data ? { data: result.data } : {})
  });
}));

// ── 8. GET /api/opd-coordinator/doctor-queues ─────────────────────────────────
router.get('/doctor-queues', handleAsync(async (req, res) => {
  const { departmentId = '', search = '' } = req.query;

  const docsRes = await pool.query(`
    SELECT
      doc.id, doc.first_name, doc.last_name, doc.specialization, doc.department_id,
      dep.name AS department_name, doc.is_available,
      COALESCE(u.is_active, true) AS user_active,
      COALESCE(ds.max_active_patients, os.max_active_patients_per_doctor, 10) AS max_active_patients,
      ds.shift_type, ds.start_time, ds.end_time, ds.status AS shift_status, ds.is_on_duty,
      LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled', 'absent') AS is_on_leave,
      COALESCE(os.routine_wait_target_minutes, 30) AS wait_target_minutes
    FROM doctors doc
    LEFT JOIN users u ON u.id = doc.user_id
    LEFT JOIN departments dep ON dep.id = doc.department_id
    LEFT JOIN opd_settings os ON os.department_id = doc.department_id
    LEFT JOIN LATERAL (
      SELECT shift_type, start_time, end_time, status, is_on_duty, max_active_patients
      FROM doctor_shifts
      WHERE (doctor_id = doc.id OR (doc.user_id IS NOT NULL AND user_id = doc.user_id))
        AND shift_date = CURRENT_DATE
      ORDER BY id DESC LIMIT 1
    ) ds ON true
    WHERE ($1::int IS NULL OR doc.department_id = $1)
    ORDER BY dep.name ASC NULLS LAST, doc.first_name ASC
  `, [departmentId ? parseInt(departmentId, 10) : null]);

  const encRes = await pool.query(`
    SELECT
      ea.doctor_id, ea.department_id, ea.assigned_at,
      pe.id AS encounter_id, pe.encounter_number, pe.status, pe.updated_at,
      p.id AS patient_id, p.first_name, p.last_name, p.gender,
      COALESCE(ta.priority, 'normal') AS priority,
      ta.chief_complaint,
      q.queue_token, q.status AS call_status, q.consultation_room, q.called_at,
      ROUND(EXTRACT(EPOCH FROM (NOW() - COALESCE(ea.assigned_at, pe.updated_at))) / 60.0)::int AS wait_minutes
    FROM encounter_assignments ea
    JOIN patient_encounters pe ON pe.id = ea.encounter_id
    JOIN patients p ON p.id = pe.patient_id
    LEFT JOIN LATERAL (SELECT priority, chief_complaint FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1) ta ON true
    LEFT JOIN opd_queues q ON q.encounter_id = pe.id
    WHERE ea.doctor_id IS NOT NULL
      AND (
        UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
        OR (UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') AND DATE(pe.updated_at) = CURRENT_DATE)
      )
    ORDER BY
      CASE LOWER(COALESCE(ta.priority, 'normal')) WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
      ea.assigned_at ASC
  `);

  const byDoctor = new Map();
  for (const row of encRes.rows) {
    if (!byDoctor.has(row.doctor_id)) byDoctor.set(row.doctor_id, []);
    byDoctor.get(row.doctor_id).push(row);
  }

  const term = search.trim().toLowerCase();
  const doctorQueues = docsRes.rows
    .map((doc) => {
      const allRows = byDoctor.get(doc.id) || [];
      const waiting = allRows.filter((r) => ['DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION'].includes(String(r.status).toUpperCase()));
      const inConsult = allRows.filter((r) => String(r.status).toUpperCase() === 'IN_CONSULTATION');
      const completed = allRows.filter((r) => ['COMPLETED', 'DISCHARGED'].includes(String(r.status).toUpperCase()));
      const activeAssigned = waiting.length + inConsult.length;
      const maxLoad = parseInt(doc.max_active_patients, 10) || 10;
      const delayed = waiting.filter((r) => (r.wait_minutes || 0) > (doc.wait_target_minutes || 30)).length;

      return {
        ...doc,
        max_active_patients: maxLoad,
        assigned_patients: activeAssigned,
        waiting_patients: waiting.length,
        in_consultation_patients: inConsult.length,
        completed_consultations: completed.length,
        delayed_patients: delayed,
        overloaded: activeAssigned >= maxLoad,
        unavailable: !doc.user_active || !doc.is_available || doc.is_on_leave,
        workload_percent: maxLoad > 0 ? Math.min(100, Math.round((activeAssigned / maxLoad) * 100)) : 0,
        active_queue: [...inConsult, ...waiting],
        recently_completed: completed.slice(0, 5)
      };
    })
    .filter((d) => {
      if (!term) return true;
      return `${d.first_name} ${d.last_name} ${d.department_name || ''} ${d.specialization || ''}`.toLowerCase().includes(term);
    });

  res.json({ success: true, data: { doctorQueues } });
}));

// ── 9. GET /api/opd-coordinator/department-overview ───────────────────────────
router.get('/department-overview', handleAsync(async (req, res) => {
  const { departmentId = '' } = req.query;

  const deptsRes = await pool.query(`
    SELECT
      dep.id, dep.name, dep.description,
      TRIM(CONCAT(hd.first_name, ' ', hd.last_name)) AS head_doctor_name,
      COALESCE(os.is_active, true) AS is_active,
      COALESCE(os.routine_wait_target_minutes, 30) AS wait_target_minutes,
      COALESCE(os.max_daily_patients, 100) AS max_daily_patients,
      COALESCE(os.max_active_patients_per_doctor, 10) AS max_active_patients_per_doctor,
      COUNT(DISTINCT doc.id)::int AS total_doctors,
      COUNT(DISTINCT doc.id) FILTER (WHERE doc.is_available = true AND COALESCE(u.is_active, true) = true)::int AS available_doctors,
      COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'))::int AS total_assigned_patients,
      COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION'))::int AS waiting_patients,
      COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) = 'IN_CONSULTATION')::int AS active_consultations,
      COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') AND DATE(pe.updated_at) = CURRENT_DATE)::int AS completed_consultations,
      COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (NOW() - COALESCE(ea.assigned_at, pe.updated_at))) / 60.0) FILTER (
        WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION')
      )), 0)::int AS average_waiting_minutes
    FROM departments dep
    LEFT JOIN doctors hd ON hd.id = dep.head_doctor_id
    LEFT JOIN opd_settings os ON os.department_id = dep.id
    LEFT JOIN doctors doc ON doc.department_id = dep.id
    LEFT JOIN users u ON u.id = doc.user_id
    LEFT JOIN encounter_assignments ea ON ea.department_id = dep.id
    LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id
    GROUP BY dep.id, dep.name, dep.description, hd.first_name, hd.last_name,
             os.is_active, os.routine_wait_target_minutes, os.max_daily_patients, os.max_active_patients_per_doctor
    ORDER BY waiting_patients DESC, dep.name ASC
  `);

  const departments = deptsRes.rows.map((d) => {
    const cap = Math.max(1, (d.available_doctors || 1) * (d.max_active_patients_per_doctor || 10));
    const workloadPct = Math.min(100, Math.round(((d.total_assigned_patients || 0) / cap) * 100));
    return {
      ...d,
      workload_percent: workloadPct,
      excessive_wait_alert: (d.average_waiting_minutes || 0) > (d.wait_target_minutes || 30) && d.waiting_patients > 0,
      insufficient_doctors_alert: d.available_doctors === 0 && (d.waiting_patients > 0 || d.is_active)
    };
  });

  let detail = null;
  if (departmentId) {
    const dId = parseInt(departmentId, 10);
    const [deptDoctors, deptQueue] = await Promise.all([
      pool.query(`
        SELECT doc.id, doc.first_name, doc.last_name, doc.specialization, doc.is_available,
               COALESCE(u.is_active, true) AS user_active,
               COUNT(ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'))::int AS active_workload
        FROM doctors doc
        LEFT JOIN users u ON u.id = doc.user_id
        LEFT JOIN encounter_assignments ea ON ea.doctor_id = doc.id
        LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id
        WHERE doc.department_id = $1
        GROUP BY doc.id, doc.first_name, doc.last_name, doc.specialization, doc.is_available, u.is_active
        ORDER BY doc.first_name ASC
      `, [dId]),
      pool.query(`
        SELECT pe.id, pe.encounter_number, pe.status, ea.assigned_at,
               p.first_name, p.last_name,
               COALESCE(ta.priority, 'normal') AS priority,
               TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
               ROUND(EXTRACT(EPOCH FROM (NOW() - COALESCE(ea.assigned_at, pe.updated_at))) / 60.0)::int AS wait_minutes
        FROM encounter_assignments ea
        JOIN patient_encounters pe ON pe.id = ea.encounter_id
        JOIN patients p ON p.id = pe.patient_id
        LEFT JOIN LATERAL (SELECT priority FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1) ta ON true
        LEFT JOIN doctors doc ON doc.id = ea.doctor_id
        WHERE ea.department_id = $1
          AND UPPER(pe.status) IN ('DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
        ORDER BY ea.assigned_at ASC
      `, [dId])
    ]);
    detail = { doctors: deptDoctors.rows, queue: deptQueue.rows };
  }

  res.json({ success: true, data: { departments, detail } });
}));

// ── 10. GET & PATCH /api/opd-coordinator/doctor-availability ──────────────────
router.get('/doctor-availability', handleAsync(async (req, res) => {
  const { departmentId = '', search = '', status = '' } = req.query;

  const result = await pool.query(`
    SELECT
      doc.id, doc.user_id, doc.first_name, doc.last_name, doc.specialization, doc.department_id,
      dep.name AS department_name, doc.is_available,
      COALESCE(u.is_active, true) AS user_active,
      COALESCE(os.working_hours_start::text, '08:00:00') AS default_start,
      COALESCE(os.working_hours_end::text, '17:00:00') AS default_end,
      COALESCE(ds.max_active_patients, os.max_active_patients_per_doctor, 10) AS max_workload,
      ds.shift_date, ds.shift_type, ds.start_time, ds.end_time, ds.status AS shift_status, ds.is_on_duty,
      LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled', 'absent') AS approved_leave,
      COALESCE((
        SELECT string_agg(DISTINCT TO_CHAR(s2.shift_date, 'Dy'), ', ')
        FROM doctor_shifts s2
        WHERE (s2.doctor_id = doc.id OR (doc.user_id IS NOT NULL AND s2.user_id = doc.user_id))
          AND s2.shift_date BETWEEN DATE_TRUNC('week', CURRENT_DATE)::date AND (DATE_TRUNC('week', CURRENT_DATE)::date + 6)
          AND LOWER(COALESCE(s2.status, '')) NOT IN ('on_leave', 'leave', 'cancelled')
      ), 'Mon - Fri') AS working_days,
      COALESCE((
        SELECT COUNT(*)::int FROM encounter_assignments ea
        JOIN patient_encounters pe ON pe.id = ea.encounter_id
        WHERE ea.doctor_id = doc.id
          AND UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
      ), 0) AS current_workload
    FROM doctors doc
    LEFT JOIN users u ON u.id = doc.user_id
    LEFT JOIN departments dep ON dep.id = doc.department_id
    LEFT JOIN opd_settings os ON os.department_id = doc.department_id
    LEFT JOIN LATERAL (
      SELECT shift_date, shift_type, start_time, end_time, status, is_on_duty, max_active_patients
      FROM doctor_shifts
      WHERE (doctor_id = doc.id OR (doc.user_id IS NOT NULL AND user_id = doc.user_id))
        AND shift_date = CURRENT_DATE
      ORDER BY id DESC LIMIT 1
    ) ds ON true
    WHERE ($1::int IS NULL OR doc.department_id = $1)
    ORDER BY dep.name ASC NULLS LAST, doc.first_name ASC
  `, [departmentId ? parseInt(departmentId, 10) : null]);

  const term = search.trim().toLowerCase();
  const doctors = result.rows
    .map((d) => {
      let availabilityLabel = 'Available';
      if (!d.user_active) availabilityLabel = 'Inactive Account';
      else if (d.approved_leave) availabilityLabel = 'On Leave';
      else if (!d.is_available) availabilityLabel = 'Unavailable';
      else if (d.current_workload >= d.max_workload) availabilityLabel = 'At Capacity';
      else if (d.current_workload > 0) availabilityLabel = 'Busy';

      return {
        ...d,
        working_hours: d.start_time && d.end_time ? `${String(d.start_time).slice(0, 5)} - ${String(d.end_time).slice(0, 5)}` : `${String(d.default_start).slice(0, 5)} - ${String(d.default_end).slice(0, 5)}`,
        availability_label: availabilityLabel
      };
    })
    .filter((d) => {
      if (term && !`${d.first_name} ${d.last_name} ${d.specialization} ${d.department_name || ''}`.toLowerCase().includes(term)) {
        return false;
      }
      if (status && d.availability_label.toLowerCase() !== status.toLowerCase()) {
        return false;
      }
      return true;
    });

  res.json({ success: true, data: { doctors } });
}));

router.patch('/doctor-availability/:doctorId', handleAsync(async (req, res) => {
  const forbiddenKeys = ['qualification', 'license_number', 'password', 'password_hash', 'role', 'email', 'first_name', 'last_name', 'experience_years', 'consultation_fee', 'is_active'];
  const attemptedForbidden = forbiddenKeys.filter((k) => req.body[k] !== undefined);
  if (attemptedForbidden.length > 0) {
    return res.status(403).json({
      success: false,
      message: `OPD Coordinator is not authorized to modify protected doctor credentials or profile fields (${attemptedForbidden.join(', ')})`
    });
  }

  if (typeof req.body.is_available !== 'boolean') {
    return res.status(400).json({ success: false, message: 'is_available boolean is required' });
  }

  const docId = parseInt(req.params.doctorId, 10);
  const existing = await pool.query('SELECT id, first_name, last_name, is_available FROM doctors WHERE id = $1', [docId]);
  if (!existing.rows.length) {
    return res.status(404).json({ success: false, message: 'Doctor not found' });
  }

  const updated = await pool.query(
    'UPDATE doctors SET is_available = $1, updated_at = NOW() WHERE id = $2 RETURNING id, first_name, last_name, is_available',
    [req.body.is_available, docId]
  );

  await pool.query(
    `INSERT INTO opd_audit_logs (actor_user_id, action, entity_type, entity_id, old_values, new_values, reason, ip_address, user_agent, created_at)
     VALUES ($1, 'DOCTOR_OPERATIONAL_AVAILABILITY_UPDATED', 'doctor', $2, $3, $4, $5, $6, $7, NOW())`,
    [
      req.user.id,
      docId,
      JSON.stringify({ is_available: existing.rows[0].is_available }),
      JSON.stringify({ is_available: req.body.is_available }),
      req.body.reason || 'Operational availability toggled by OPD Coordinator',
      req.ip,
      req.get('user-agent')
    ]
  );

  res.json({
    success: true,
    message: `Dr. ${updated.rows[0].first_name} ${updated.rows[0].last_name} marked as ${req.body.is_available ? 'Available' : 'Unavailable'}`,
    data: { doctor: updated.rows[0] }
  });
}));

// ── 11. GET /api/opd-coordinator/staff-roster ─────────────────────────────────
router.get('/staff-roster', handleAsync(async (req, res) => {
  const { view = 'daily', date = '', departmentId = '' } = req.query;
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const deptFilter = departmentId ? parseInt(departmentId, 10) : null;

  const dateCond = view === 'weekly'
    ? `ds.shift_date BETWEEN DATE_TRUNC('week', $1::date)::date AND (DATE_TRUNC('week', $1::date)::date + 6)`
    : `ds.shift_date = $1::date`;

  const [shiftsRes, deptCoverageRes] = await Promise.all([
    pool.query(`
      SELECT
        ds.id, ds.doctor_id, ds.user_id, ds.department_id,
        dep.name AS department_name,
        ds.shift_date, ds.shift_type, ds.start_time, ds.end_time,
        ds.status, ds.is_on_duty, ds.notes,
        COALESCE(
          NULLIF(TRIM(ds.staff_name), ''),
          TRIM(CONCAT(doc.first_name, ' ', doc.last_name)),
          TRIM(CONCAT(n.first_name, ' ', n.last_name)),
          TRIM(CONCAT(u.first_name, ' ', u.last_name)),
          u.email
        ) AS staff_name,
        COALESCE(ds.staff_role, u.role, CASE WHEN ds.doctor_id IS NOT NULL THEN 'doctor' ELSE 'staff' END) AS staff_role,
        COALESCE(doc.is_available, n.is_available, u.is_active, true) AS is_available,
        LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled') AS approved_leave
      FROM doctor_shifts ds
      LEFT JOIN doctors doc ON doc.id = ds.doctor_id
      LEFT JOIN users u ON u.id = COALESCE(ds.user_id, doc.user_id)
      LEFT JOIN nurses n ON n.user_id = u.id
      LEFT JOIN departments dep ON dep.id = COALESCE(ds.department_id, doc.department_id, n.department_id)
      WHERE ${dateCond}
        AND ($2::int IS NULL OR COALESCE(ds.department_id, doc.department_id, n.department_id) = $2)
      ORDER BY ds.shift_date ASC, dep.name ASC NULLS LAST, ds.start_time ASC
    `, [targetDate, deptFilter]),
    pool.query(`
      SELECT
        dep.id AS department_id,
        dep.name AS department_name,
        COUNT(DISTINCT doc.id)::int AS total_doctors,
        COUNT(DISTINCT doc.id) FILTER (WHERE doc.is_available = true)::int AS available_doctors,
        COUNT(DISTINCT n.id)::int AS total_nurses,
        COUNT(DISTINCT ds.id) FILTER (WHERE ds.shift_date = $1::date AND LOWER(COALESCE(ds.status, 'scheduled')) NOT IN ('on_leave', 'leave', 'cancelled'))::int AS scheduled_shifts_today
      FROM departments dep
      LEFT JOIN doctors doc ON doc.department_id = dep.id
      LEFT JOIN nurses n ON n.department_id = dep.id
      LEFT JOIN doctor_shifts ds ON COALESCE(ds.department_id, doc.department_id) = dep.id AND ds.shift_date = $1::date
      WHERE ($2::int IS NULL OR dep.id = $2)
      GROUP BY dep.id, dep.name
      ORDER BY dep.name ASC
    `, [targetDate, deptFilter])
  ]);

  // Compute shift conflicts (same staff with overlapping or multiple active shifts on same day)
  const conflictMap = new Map();
  for (const row of shiftsRes.rows) {
    const key = `${row.staff_name}::${String(row.shift_date).slice(0, 10)}`;
    if (!conflictMap.has(key)) conflictMap.set(key, []);
    conflictMap.get(key).push(row);
  }
  const conflictAlerts = [];
  for (const [, list] of conflictMap.entries()) {
    if (list.length > 1) {
      conflictAlerts.push({
        staff_name: list[0].staff_name,
        shift_date: list[0].shift_date,
        shift_count: list.length,
        message: `${list[0].staff_name} has ${list.length} scheduled shifts on ${String(list[0].shift_date).slice(0, 10)}`
      });
    }
  }

  const shortageAlerts = deptCoverageRes.rows
    .filter((d) => d.available_doctors === 0 || (d.scheduled_shifts_today === 0 && d.total_doctors > 0))
    .map((d) => ({
      department_id: d.department_id,
      department_name: d.department_name,
      available_doctors: d.available_doctors,
      scheduled_shifts_today: d.scheduled_shifts_today,
      severity: d.available_doctors === 0 ? 'high' : 'medium',
      message: d.available_doctors === 0
        ? `${d.department_name}: No available doctors currently marked active`
        : `${d.department_name}: ${d.available_doctors} doctor(s) available, 0 explicit shifts logged for ${targetDate}`
    }));

  res.json({
    success: true,
    data: {
      date: targetDate,
      view,
      roster: shiftsRes.rows,
      departmentCoverage: deptCoverageRes.rows,
      conflictAlerts,
      shortageAlerts
    }
  });
}));

// ── 12. GET /api/opd-coordinator/analytics ────────────────────────────────────
router.get('/analytics', handleAsync(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const start = req.query.startDate || new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const end = req.query.endDate || today;
  const deptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;

  const [flowRes, trendRes, stageRes, waitRes, deptAnalyticsRes, docWorkloadRes] = await Promise.all([
    pool.query(`
      WITH scoped AS (
        SELECT pe.*, ea.department_id,
          EXISTS (
            SELECT 1 FROM patient_encounters pe_prev
            WHERE pe_prev.patient_id = pe.patient_id AND pe_prev.created_at < pe.created_at
          ) AS is_returning,
          EXISTS (
            SELECT 1 FROM appointments a
            WHERE a.patient_id = pe.patient_id
              AND DATE(a.appointment_date) = DATE(pe.created_at)
              AND a.status IN ('scheduled', 'confirmed', 'checked_in', 'completed')
          ) AS has_appointment
        FROM patient_encounters pe
        LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
        WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
          AND ($3::int IS NULL OR ea.department_id = $3)
      )
      SELECT
        COUNT(*)::int AS total_patients,
        COUNT(*) FILTER (WHERE DATE(created_at) = CURRENT_DATE)::int AS total_daily_patients,
        COUNT(*) FILTER (WHERE NOT is_returning)::int AS new_patients,
        COUNT(*) FILTER (WHERE is_returning)::int AS returning_patients,
        COUNT(*) FILTER (WHERE has_appointment)::int AS appointment_patients,
        COUNT(*) FILTER (WHERE NOT has_appointment)::int AS walk_in_patients,
        COUNT(*) FILTER (WHERE UPPER(status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_encounters
      FROM scoped
    `, [start, end, deptId]),
    pool.query(`
      SELECT TO_CHAR(DATE(pe.created_at), 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed
      FROM patient_encounters pe
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ea.department_id = $3)
      GROUP BY DATE(pe.created_at)
      ORDER BY DATE(pe.created_at) ASC
    `, [start, end, deptId]),
    pool.query(`
      SELECT UPPER(pe.status) AS stage, COUNT(*)::int AS count
      FROM patient_encounters pe
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ea.department_id = $3)
      GROUP BY UPPER(pe.status)
      ORDER BY count DESC
    `, [start, end, deptId]),
    pool.query(`
      SELECT
        ROUND(AVG(EXTRACT(EPOCH FROM (ta.assessed_at - pe.created_at)) / 60.0) FILTER (WHERE ta.assessed_at >= pe.created_at))::int AS reception_to_triage_min,
        ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(ta.updated_at, ta.assessed_at) - ta.assessed_at)) / 60.0) FILTER (WHERE ta.updated_at >= ta.assessed_at))::int AS triage_processing_min,
        ROUND(AVG(EXTRACT(EPOCH FROM (vit.recorded_at - ta.assessed_at)) / 60.0) FILTER (WHERE vit.recorded_at >= ta.assessed_at))::int AS vitals_completion_min,
        ROUND(AVG(EXTRACT(EPOCH FROM (ea.assigned_at - COALESCE(vit.recorded_at, ta.assessed_at))) / 60.0) FILTER (WHERE ea.assigned_at >= COALESCE(vit.recorded_at, ta.assessed_at)))::int AS vitals_to_assignment_min,
        ROUND(AVG(EXTRACT(EPOCH FROM (dc.started_at - ea.assigned_at)) / 60.0) FILTER (WHERE dc.started_at >= ea.assigned_at))::int AS assignment_to_consultation_min,
        ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(dc.completed_at, pe.updated_at) - pe.created_at)) / 60.0) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED') AND pe.updated_at >= pe.created_at))::int AS total_opd_journey_min
      FROM patient_encounters pe
      LEFT JOIN LATERAL (SELECT assessed_at, updated_at FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at ASC LIMIT 1) ta ON true
      LEFT JOIN LATERAL (SELECT recorded_at FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1) vit ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN doctor_consultations dc ON dc.encounter_id = pe.id
      WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ea.department_id = $3)
    `, [start, end, deptId]),
    pool.query(`
      SELECT
        dep.id, dep.name,
        COUNT(DISTINCT pe.id)::int AS patient_volume,
        COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'))::int AS active_workload,
        COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_consultations,
        COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(dc.started_at, pe.updated_at) - pe.created_at)) / 60.0) FILTER (WHERE pe.updated_at >= pe.created_at)), 0)::int AS avg_wait_minutes
      FROM departments dep
      LEFT JOIN encounter_assignments ea ON ea.department_id = dep.id
      LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id AND DATE(pe.created_at) BETWEEN $1::date AND $2::date
      LEFT JOIN doctor_consultations dc ON dc.encounter_id = pe.id
      WHERE ($3::int IS NULL OR dep.id = $3)
      GROUP BY dep.id, dep.name
      ORDER BY patient_volume DESC, dep.name ASC
    `, [start, end, deptId]),
    pool.query(`
      SELECT
        doc.id,
        TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
        dep.name AS department_name,
        COUNT(DISTINCT ea.encounter_id)::int AS assigned_patients,
        COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION'))::int AS waiting_patients,
        COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_consultations,
        COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'))::int AS current_workload,
        COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(dc.started_at, pe.updated_at) - ea.assigned_at)) / 60.0) FILTER (WHERE pe.updated_at >= ea.assigned_at)), 0)::int AS avg_wait_minutes
      FROM doctors doc
      LEFT JOIN departments dep ON dep.id = doc.department_id
      LEFT JOIN encounter_assignments ea ON ea.doctor_id = doc.id
      LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id AND DATE(pe.created_at) BETWEEN $1::date AND $2::date
      LEFT JOIN doctor_consultations dc ON dc.encounter_id = pe.id
      WHERE ($3::int IS NULL OR doc.department_id = $3)
      GROUP BY doc.id, doc.first_name, doc.last_name, dep.name
      ORDER BY assigned_patients DESC, current_workload DESC
    `, [start, end, deptId])
  ]);

  const w = waitRes.rows[0] || {};
  res.json({
    success: true,
    data: {
      dateRange: { start, end },
      patientFlow: {
        ...flowRes.rows[0],
        stageBreakdown: stageRes.rows.map((s) => ({
          ...s,
          stageLabel: deriveWorkflowStage(s.stage)
        })),
        dailyTrend: trendRes.rows
      },
      waitingTimeAnalytics: {
        receptionToTriageMin: w.reception_to_triage_min ?? 0,
        triageProcessingMin: w.triage_processing_min ?? 0,
        vitalsCompletionMin: w.vitals_completion_min ?? 0,
        vitalsToAssignmentMin: w.vitals_to_assignment_min ?? 0,
        assignmentToConsultationMin: w.assignment_to_consultation_min ?? 0,
        totalOpdJourneyMin: w.total_opd_journey_min ?? 0,
        definitions: {
          receptionToTriageMin: 'Average minutes from encounter registration to initial nurse triage timestamp',
          triageProcessingMin: 'Average minutes between triage start/assessment and triage completion',
          vitalsCompletionMin: 'Average minutes from triage completion to nurse vitals completion',
          vitalsToAssignmentMin: 'Average minutes from vitals completion to OPD Coordinator doctor assignment',
          assignmentToConsultationMin: 'Average minutes from OPD assignment to doctor consultation start',
          totalOpdJourneyMin: 'Average total minutes from registration to completed/discharged consultation'
        }
      },
      departmentAnalytics: deptAnalyticsRes.rows,
      doctorWorkloadAnalytics: docWorkloadRes.rows
    }
  });
}));

// ── Helper for real OPD Reports ───────────────────────────────────────────────
async function buildOpdReport({ reportType = 'daily', startDate, endDate, departmentId, doctorId, status }) {
  const today = new Date().toISOString().slice(0, 10);
  const start = startDate || (reportType === 'monthly'
    ? new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10)
    : reportType === 'weekly'
      ? new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
      : today);
  const end = endDate || today;
  const deptId = departmentId ? parseInt(departmentId, 10) : null;
  const docId = doctorId ? parseInt(doctorId, 10) : null;

  if (reportType === 'department') {
    const res = await pool.query(`
      SELECT dep.id, dep.name AS department_name,
             COUNT(DISTINCT doc.id) FILTER (WHERE doc.is_available = true)::int AS available_doctors,
             COUNT(DISTINCT pe.id)::int AS total_encounters,
             COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION'))::int AS waiting_patients,
             COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) = 'IN_CONSULTATION')::int AS active_consultations,
             COUNT(DISTINCT pe.id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_consultations,
             COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (pe.updated_at - pe.created_at)) / 60.0)), 0)::int AS avg_duration_minutes
      FROM departments dep
      LEFT JOIN doctors doc ON doc.department_id = dep.id
      LEFT JOIN encounter_assignments ea ON ea.department_id = dep.id
      LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id AND DATE(pe.created_at) BETWEEN $1::date AND $2::date
      WHERE ($3::int IS NULL OR dep.id = $3)
      GROUP BY dep.id, dep.name
      ORDER BY total_encounters DESC, dep.name ASC
    `, [start, end, deptId]);
    return {
      title: 'Department Performance Report',
      columns: [
        { key: 'department_name', label: 'Department' },
        { key: 'available_doctors', label: 'Available Doctors' },
        { key: 'total_encounters', label: 'Total Patients' },
        { key: 'waiting_patients', label: 'Waiting' },
        { key: 'active_consultations', label: 'In Consultation' },
        { key: 'completed_consultations', label: 'Completed' },
        { key: 'avg_duration_minutes', label: 'Avg Duration (min)' }
      ],
      rows: res.rows
    };
  }

  if (reportType === 'doctor_workload') {
    const res = await pool.query(`
      SELECT TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
             doc.specialization,
             dep.name AS department_name,
             COUNT(DISTINCT ea.encounter_id)::int AS total_assigned,
             COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION'))::int AS waiting_patients,
             COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) = 'IN_CONSULTATION')::int AS in_consultation,
             COUNT(DISTINCT ea.encounter_id) FILTER (WHERE UPPER(pe.status) IN ('COMPLETED', 'DISCHARGED'))::int AS completed_consultations,
             COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (pe.updated_at - ea.assigned_at)) / 60.0)), 0)::int AS avg_wait_minutes
      FROM doctors doc
      LEFT JOIN departments dep ON dep.id = doc.department_id
      LEFT JOIN encounter_assignments ea ON ea.doctor_id = doc.id
      LEFT JOIN patient_encounters pe ON pe.id = ea.encounter_id AND DATE(pe.created_at) BETWEEN $1::date AND $2::date
      WHERE ($3::int IS NULL OR doc.department_id = $3)
        AND ($4::int IS NULL OR doc.id = $4)
      GROUP BY doc.id, doc.first_name, doc.last_name, doc.specialization, dep.name
      ORDER BY total_assigned DESC, doctor_name ASC
    `, [start, end, deptId, docId]);
    return {
      title: 'Doctor Workload Report',
      columns: [
        { key: 'doctor_name', label: 'Doctor' },
        { key: 'specialization', label: 'Specialization' },
        { key: 'department_name', label: 'Department' },
        { key: 'total_assigned', label: 'Total Assigned' },
        { key: 'waiting_patients', label: 'Waiting' },
        { key: 'in_consultation', label: 'In Consultation' },
        { key: 'completed_consultations', label: 'Completed' },
        { key: 'avg_wait_minutes', label: 'Avg Wait (min)' }
      ],
      rows: res.rows
    };
  }

  if (reportType === 'waiting_time') {
    const res = await pool.query(`
      SELECT pe.encounter_number,
             CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
             COALESCE(ta.priority, 'normal') AS priority,
             d.name AS department_name,
             TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
             pe.status,
             COALESCE(ROUND(EXTRACT(EPOCH FROM (ta.assessed_at - pe.created_at)) / 60.0)::int, 0) AS to_triage_min,
             COALESCE(ROUND(EXTRACT(EPOCH FROM (vit.recorded_at - ta.assessed_at)) / 60.0)::int, 0) AS to_vitals_min,
             COALESCE(ROUND(EXTRACT(EPOCH FROM (ea.assigned_at - vit.recorded_at)) / 60.0)::int, 0) AS to_assign_min,
             ROUND(EXTRACT(EPOCH FROM (pe.updated_at - pe.created_at)) / 60.0)::int AS total_duration_min
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (SELECT priority, assessed_at FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at ASC LIMIT 1) ta ON true
      LEFT JOIN LATERAL (SELECT recorded_at FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1) vit ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors doc ON doc.id = ea.doctor_id
      WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ea.department_id = $3)
        AND ($4::int IS NULL OR ea.doctor_id = $4)
        AND ($5::text IS NULL OR UPPER(pe.status) = UPPER($5))
      ORDER BY pe.created_at DESC
      LIMIT 200
    `, [start, end, deptId, docId, status || null]);
    return {
      title: 'Patient Waiting-Time Report',
      columns: [
        { key: 'encounter_number', label: 'Encounter #' },
        { key: 'patient_name', label: 'Patient' },
        { key: 'priority', label: 'Priority' },
        { key: 'department_name', label: 'Department' },
        { key: 'doctor_name', label: 'Doctor' },
        { key: 'to_triage_min', label: 'Reg->Triage (m)' },
        { key: 'to_vitals_min', label: 'Triage->Vitals (m)' },
        { key: 'to_assign_min', label: 'Vitals->Assign (m)' },
        { key: 'total_duration_min', label: 'Total (m)' }
      ],
      rows: res.rows
    };
  }

  if (reportType === 'assignment') {
    const res = await pool.query(`
      SELECT pe.encounter_number,
             CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
             oah.action,
             fd.name AS from_department,
             td.name AS to_department,
             TRIM(CONCAT(fdoc.first_name, ' ', fdoc.last_name)) AS from_doctor,
             TRIM(CONCAT(tdoc.first_name, ' ', tdoc.last_name)) AS to_doctor,
             oah.reason,
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS performed_by,
             TO_CHAR(oah.performed_at, 'YYYY-MM-DD HH24:MI') AS performed_at
      FROM opd_assignment_history oah
      LEFT JOIN patient_encounters pe ON pe.id = oah.encounter_id
      LEFT JOIN patients p ON p.id = oah.patient_id
      LEFT JOIN departments fd ON fd.id = oah.from_department_id
      LEFT JOIN departments td ON td.id = oah.to_department_id
      LEFT JOIN doctors fdoc ON fdoc.id = oah.from_doctor_id
      LEFT JOIN doctors tdoc ON tdoc.id = oah.to_doctor_id
      LEFT JOIN users u ON u.id = oah.performed_by
      WHERE DATE(oah.performed_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR oah.to_department_id = $3)
        AND ($4::int IS NULL OR oah.to_doctor_id = $4)
      ORDER BY oah.performed_at DESC
      LIMIT 200
    `, [start, end, deptId, docId]);
    return {
      title: 'Patient Assignment Report',
      columns: [
        { key: 'performed_at', label: 'Timestamp' },
        { key: 'encounter_number', label: 'Encounter #' },
        { key: 'patient_name', label: 'Patient' },
        { key: 'action', label: 'Action' },
        { key: 'from_department', label: 'From Dept' },
        { key: 'to_department', label: 'To Dept' },
        { key: 'to_doctor', label: 'Assigned Doctor' },
        { key: 'reason', label: 'Reason' },
        { key: 'performed_by', label: 'Assigned By' }
      ],
      rows: res.rows
    };
  }

  if (reportType === 'emergency') {
    const res = await pool.query(`
      SELECT pe.encounter_number,
             CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
             ea.priority, ea.reason, ea.status, ea.escalation_level,
             d.name AS department_name,
             TO_CHAR(ea.created_at, 'YYYY-MM-DD HH24:MI') AS alerted_at,
             TO_CHAR(ea.resolved_at, 'YYYY-MM-DD HH24:MI') AS resolved_at
      FROM emergency_alerts ea
      JOIN patient_encounters pe ON pe.id = ea.encounter_id
      JOIN patients p ON p.id = ea.patient_id
      LEFT JOIN departments d ON d.id = ea.department_id
      WHERE DATE(ea.created_at) BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ea.department_id = $3)
      ORDER BY ea.created_at DESC
    `, [start, end, deptId]);
    return {
      title: 'Emergency Activity Report',
      columns: [
        { key: 'alerted_at', label: 'Alerted At' },
        { key: 'encounter_number', label: 'Encounter #' },
        { key: 'patient_name', label: 'Patient' },
        { key: 'priority', label: 'Priority' },
        { key: 'department_name', label: 'Department' },
        { key: 'status', label: 'Alert Status' },
        { key: 'escalation_level', label: 'Escalation' },
        { key: 'reason', label: 'Clinical Reason' }
      ],
      rows: res.rows
    };
  }

  if (reportType === 'staff_coverage') {
    const res = await pool.query(`
      SELECT TO_CHAR(ds.shift_date, 'YYYY-MM-DD') AS shift_date,
             COALESCE(NULLIF(TRIM(ds.staff_name), ''), TRIM(CONCAT(doc.first_name, ' ', doc.last_name)), u.email) AS staff_name,
             COALESCE(ds.staff_role, u.role, 'doctor') AS role,
             dep.name AS department_name,
             ds.shift_type, ds.start_time, ds.end_time, ds.status, ds.is_on_duty
      FROM doctor_shifts ds
      LEFT JOIN doctors doc ON doc.id = ds.doctor_id
      LEFT JOIN users u ON u.id = COALESCE(ds.user_id, doc.user_id)
      LEFT JOIN departments dep ON dep.id = COALESCE(ds.department_id, doc.department_id)
      WHERE ds.shift_date BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR COALESCE(ds.department_id, doc.department_id) = $3)
        AND ($4::int IS NULL OR ds.doctor_id = $4)
      ORDER BY ds.shift_date DESC, dep.name ASC NULLS LAST
    `, [start, end, deptId, docId]);
    return {
      title: 'Staff Coverage Report',
      columns: [
        { key: 'shift_date', label: 'Date' },
        { key: 'staff_name', label: 'Staff Member' },
        { key: 'role', label: 'Role' },
        { key: 'department_name', label: 'Department' },
        { key: 'shift_type', label: 'Shift' },
        { key: 'start_time', label: 'Start' },
        { key: 'end_time', label: 'End' },
        { key: 'status', label: 'Status' }
      ],
      rows: res.rows
    };
  }

  // daily | weekly | monthly OPD activity report
  const res = await pool.query(`
    SELECT pe.encounter_number,
           TO_CHAR(pe.created_at, 'YYYY-MM-DD HH24:MI') AS arrival_time,
           CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
           pe.encounter_type,
           COALESCE(ta.priority, 'normal') AS priority,
           d.name AS department_name,
           TRIM(CONCAT(doc.first_name, ' ', doc.last_name)) AS doctor_name,
           pe.status
    FROM patient_encounters pe
    JOIN patients p ON p.id = pe.patient_id
    LEFT JOIN LATERAL (SELECT priority FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1) ta ON true
    LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
    LEFT JOIN departments d ON d.id = ea.department_id
    LEFT JOIN doctors doc ON doc.id = ea.doctor_id
    WHERE DATE(pe.created_at) BETWEEN $1::date AND $2::date
      AND ($3::int IS NULL OR ea.department_id = $3)
      AND ($4::int IS NULL OR ea.doctor_id = $4)
      AND ($5::text IS NULL OR UPPER(pe.status) = UPPER($5))
    ORDER BY pe.created_at DESC
    LIMIT 300
  `, [start, end, deptId, docId, status || null]);

  const titleMap = {
    daily: 'Daily OPD Activity Report',
    weekly: 'Weekly OPD Report',
    monthly: 'Monthly OPD Report'
  };
  return {
    title: titleMap[reportType] || 'OPD Activity Report',
    columns: [
      { key: 'arrival_time', label: 'Arrival' },
      { key: 'encounter_number', label: 'Encounter #' },
      { key: 'patient_name', label: 'Patient' },
      { key: 'encounter_type', label: 'Type' },
      { key: 'priority', label: 'Priority' },
      { key: 'department_name', label: 'Department' },
      { key: 'doctor_name', label: 'Doctor' },
      { key: 'status', label: 'Status' }
    ],
    rows: res.rows
  };
}

router.get('/reports', handleAsync(async (req, res) => {
  const report = await buildOpdReport(req.query);
  res.json({
    success: true,
    data: {
      reportType: req.query.reportType || 'daily',
      ...report,
      totalRows: report.rows.length
    }
  });
}));

router.get('/reports/export', handleAsync(async (req, res) => {
  const report = await buildOpdReport(req.query);
  const csv = toCsv(report.columns, report.rows);
  const filename = `akeh-${(req.query.reportType || 'opd-report').replace(/[^a-z0-9_-]/gi, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}));

// ── 13. GET /api/opd-coordinator/assignment-audit (Immutable) ─────────────────
router.get('/assignment-audit', handleAsync(async (req, res) => {
  const {
    search = '',
    startDate = '',
    endDate = '',
    doctorId = '',
    departmentId = '',
    actionType = '',
    page = 1,
    limit = 15
  } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * pageSize;

  const conditions = ['1=1'];
  const params = [];
  let idx = 1;

  if (search.trim()) {
    conditions.push(`(
      p.first_name ILIKE $${idx} OR p.last_name ILIKE $${idx} OR
      CONCAT(p.first_name, ' ', p.last_name) ILIKE $${idx} OR
      pe.encounter_number ILIKE $${idx} OR
      CAST(oah.patient_id AS TEXT) = $${idx + 1} OR
      COALESCE(oah.reason, '') ILIKE $${idx}
    )`);
    params.push(`%${search.trim()}%`, search.trim());
    idx += 2;
  }
  if (startDate) {
    conditions.push(`DATE(oah.performed_at) >= $${idx++}::date`);
    params.push(startDate);
  }
  if (endDate) {
    conditions.push(`DATE(oah.performed_at) <= $${idx++}::date`);
    params.push(endDate);
  }
  if (doctorId) {
    conditions.push(`(oah.to_doctor_id = $${idx} OR oah.from_doctor_id = $${idx})`);
    params.push(parseInt(doctorId, 10));
    idx += 1;
  }
  if (departmentId) {
    conditions.push(`(oah.to_department_id = $${idx} OR oah.from_department_id = $${idx})`);
    params.push(parseInt(departmentId, 10));
    idx += 1;
  }
  if (actionType) {
    conditions.push(`LOWER(oah.action) = LOWER($${idx++})`);
    params.push(actionType);
  }

  const whereSql = conditions.join(' AND ');
  const fromSql = `
    FROM opd_assignment_history oah
    LEFT JOIN patients p ON p.id = oah.patient_id
    LEFT JOIN patient_encounters pe ON pe.id = oah.encounter_id
    LEFT JOIN departments fd ON fd.id = oah.from_department_id
    LEFT JOIN departments td ON td.id = oah.to_department_id
    LEFT JOIN doctors fdoc ON fdoc.id = oah.from_doctor_id
    LEFT JOIN doctors tdoc ON tdoc.id = oah.to_doctor_id
    LEFT JOIN users u ON u.id = oah.performed_by
  `;

  const [countRes, rowsRes, secLogsRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total ${fromSql} WHERE ${whereSql}`, params),
    pool.query(`
      SELECT
        oah.id, oah.encounter_id, oah.patient_id, oah.action, oah.reason, oah.performed_at,
        pe.encounter_number,
        CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
        fd.name AS from_department_name,
        td.name AS to_department_name,
        CASE WHEN fdoc.id IS NOT NULL THEN TRIM(CONCAT(fdoc.first_name, ' ', fdoc.last_name)) ELSE NULL END AS from_doctor_name,
        CASE WHEN tdoc.id IS NOT NULL THEN TRIM(CONCAT(tdoc.first_name, ' ', tdoc.last_name)) ELSE NULL END AS to_doctor_name,
        COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS assigned_by_name,
        u.role AS assigned_by_role
      ${fromSql}
      WHERE ${whereSql}
      ORDER BY oah.performed_at DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `, [...params, pageSize, offset]),
    pool.query(`
      SELECT oal.id, oal.action, oal.entity_type, oal.entity_id, oal.old_values, oal.new_values, oal.reason, oal.ip_address, oal.created_at,
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS actor_name
      FROM opd_audit_logs oal
      LEFT JOIN users u ON u.id = oal.actor_user_id
      ORDER BY oal.created_at DESC
      LIMIT 25
    `)
  ]);

  const total = parseInt(countRes.rows[0]?.total || 0, 10);
  res.json({
    success: true,
    data: {
      records: rowsRes.rows,
      securityAuditEvents: secLogsRes.rows,
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize))
      }
    }
  });
}));

router.get('/assignment-audit/export', handleAsync(async (req, res) => {
  const rowsRes = await pool.query(`
    SELECT
      TO_CHAR(oah.performed_at, 'YYYY-MM-DD HH24:MI:SS') AS performed_at,
      pe.encounter_number,
      oah.patient_id,
      CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
      oah.action,
      fd.name AS from_department_name,
      td.name AS to_department_name,
      TRIM(CONCAT(fdoc.first_name, ' ', fdoc.last_name)) AS from_doctor_name,
      TRIM(CONCAT(tdoc.first_name, ' ', tdoc.last_name)) AS to_doctor_name,
      oah.reason,
      COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) AS assigned_by_name
    FROM opd_assignment_history oah
    LEFT JOIN patients p ON p.id = oah.patient_id
    LEFT JOIN patient_encounters pe ON pe.id = oah.encounter_id
    LEFT JOIN departments fd ON fd.id = oah.from_department_id
    LEFT JOIN departments td ON td.id = oah.to_department_id
    LEFT JOIN doctors fdoc ON fdoc.id = oah.from_doctor_id
    LEFT JOIN doctors tdoc ON tdoc.id = oah.to_doctor_id
    LEFT JOIN users u ON u.id = oah.performed_by
    ORDER BY oah.performed_at DESC
    LIMIT 1000
  `);
  const csv = toCsv([
    { key: 'performed_at', label: 'Timestamp' },
    { key: 'encounter_number', label: 'Encounter #' },
    { key: 'patient_id', label: 'Patient ID' },
    { key: 'patient_name', label: 'Patient Name' },
    { key: 'action', label: 'Action' },
    { key: 'from_department_name', label: 'Previous Department' },
    { key: 'to_department_name', label: 'New Department' },
    { key: 'from_doctor_name', label: 'Previous Doctor' },
    { key: 'to_doctor_name', label: 'New Doctor' },
    { key: 'reason', label: 'Reason' },
    { key: 'assigned_by_name', label: 'Assigned By' }
  ], rowsRes.rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="akeh-opd-assignment-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
}));

// Explicit immutable guard — prevent editing/deleting assignment audit history
router.all(['/assignment-audit/:id', '/assignment-audit'], (req, res, next) => {
  if (req.method !== 'GET') {
    return res.status(403).json({
      success: false,
      message: 'Assignment audit logs are immutable and cannot be modified or deleted'
    });
  }
  return next();
});

module.exports = router;
