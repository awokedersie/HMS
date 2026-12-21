const pool = require('../config/database');
const socketService = require('./socketService');
const { notifyDoctorPatientAssigned, notifyPatientUser } = require('./notificationService');

const PRE_VITALS_STATUSES = [
  'REGISTERED',
  'WAITING_FOR_TRIAGE',
  'IN_TRIAGE',
  'WAITING_FOR_VITALS',
  'RECORDING_VITALS'
];

const CLOSED_ENCOUNTER_STATUSES = ['COMPLETED', 'DISCHARGED', 'CANCELLED'];
const ACTIVE_ASSIGNMENT_STATUSES = ['WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'];

async function recordTransition(client, encounterId, toStatus, changedBy, notes) {
  const cur = await client.query('SELECT status FROM patient_encounters WHERE id = $1', [encounterId]);
  const fromStatus = cur.rows[0]?.status || null;
  await client.query(
    'UPDATE patient_encounters SET status = $1, updated_at = NOW() WHERE id = $2',
    [toStatus, encounterId]
  );
  await client.query(
    `INSERT INTO workflow_status_history (entity_type, entity_id, from_status, to_status, changed_by, notes)
     VALUES ('encounter', $1, $2, $3, $4, $5)`,
    [encounterId, fromStatus, toStatus, changedBy, notes]
  );
}

/**
 * Transaction-safe OPD patient assignment & authorized reassignment service.
 * Enforces clinical handoff readiness, doctor active/available/leave/workload/department validation,
 * prevents race conditions via FOR UPDATE row locks, and records immutable assignment & audit logs.
 */
async function assignOrReassignEncounter({
  encounterId,
  departmentId,
  doctorId,
  userId,
  action = 'assign',
  reason = '',
  notes = '',
  priority = null,
  overrideDepartmentException = false,
  ipAddress = null,
  userAgent = null
}) {
  const cleanEncId = parseInt(encounterId, 10);
  const cleanDeptId = parseInt(departmentId, 10);
  const cleanDocId = parseInt(doctorId, 10);
  const isReassign = action === 'reassign';
  const cleanReason = (reason || '').trim();
  const cleanNotes = (notes || '').trim();

  if (!cleanEncId || !cleanDeptId || !cleanDocId) {
    return { status: 400, success: false, message: 'encounter_id, department_id, and doctor_id are required' };
  }

  if (isReassign && cleanReason.length < 3) {
    return { status: 400, success: false, message: 'A clear reassignment reason (at least 3 characters) is required' };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock encounter row to prevent concurrent double-assignment race conditions
    const encRes = await client.query(
      'SELECT * FROM patient_encounters WHERE id = $1 FOR UPDATE',
      [cleanEncId]
    );
    if (!encRes.rows.length) {
      await client.query('ROLLBACK');
      return { status: 404, success: false, message: 'Encounter not found' };
    }
    const encounter = encRes.rows[0];
    const currentStatus = String(encounter.status || '').trim().toUpperCase();

    if (CLOSED_ENCOUNTER_STATUSES.includes(currentStatus)) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: `Cannot ${isReassign ? 'reassign' : 'assign'} a closed encounter (${encounter.status})` };
    }

    if (!isReassign && PRE_VITALS_STATUSES.includes(currentStatus)) {
      await client.query('ROLLBACK');
      return {
        status: 400,
        success: false,
        message: 'Routine patients must complete nurse triage and vitals before OPD Coordinator assignment'
      };
    }

    // 2. Check existing active assignment
    const existingRes = await client.query(
      'SELECT * FROM encounter_assignments WHERE encounter_id = $1 FOR UPDATE',
      [cleanEncId]
    );
    const existing = existingRes.rows[0] || null;

    if (!isReassign && existing && ACTIVE_ASSIGNMENT_STATUSES.includes(currentStatus)) {
      await client.query('ROLLBACK');
      return {
        status: 409,
        success: false,
        message: 'Patient already has an active doctor assignment. Use authorized reassignment with a reason.'
      };
    }

    if (isReassign && !existing) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: 'Cannot reassign an encounter that has not been assigned yet' };
    }

    // 3. Validate department
    const deptRes = await client.query(
      `SELECT d.id, d.name, s.is_active AS setting_active,
              COALESCE(s.max_active_patients_per_doctor, 10) AS max_active_patients_per_doctor,
              COALESCE(s.queue_prefix, 'OPD') AS queue_prefix
       FROM departments d
       LEFT JOIN opd_settings s ON s.department_id = d.id
       WHERE d.id = $1`,
      [cleanDeptId]
    );
    if (!deptRes.rows.length) {
      await client.query('ROLLBACK');
      return { status: 404, success: false, message: 'Selected department not found' };
    }
    const department = deptRes.rows[0];
    if (department.setting_active === false) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: `Department "${department.name}" is currently inactive` };
    }

    // 4. Lock doctor row and check user active, availability, leave, department, and capacity
    const docRes = await client.query(
      `SELECT d.id, d.user_id, d.first_name, d.last_name, d.department_id, d.is_available, d.specialization,
              COALESCE(u.is_active, true) AS user_active,
              COALESCE((
                SELECT COUNT(*)::int FROM encounter_assignments ea2
                JOIN patient_encounters pe2 ON pe2.id = ea2.encounter_id
                WHERE ea2.doctor_id = d.id
                  AND ea2.encounter_id <> $2
                  AND UPPER(pe2.status) IN ('WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION')
              ), 0) AS active_workload,
              COALESCE((
                SELECT ds.max_active_patients FROM doctor_shifts ds
                WHERE (ds.doctor_id = d.id OR (ds.user_id IS NOT NULL AND ds.user_id = d.user_id))
                  AND ds.shift_date = CURRENT_DATE
                ORDER BY ds.id DESC LIMIT 1
              ), $3, 10) AS max_workload,
              EXISTS (
                SELECT 1 FROM doctor_shifts ds
                WHERE (ds.doctor_id = d.id OR (ds.user_id IS NOT NULL AND ds.user_id = d.user_id))
                  AND ds.shift_date = CURRENT_DATE
                  AND LOWER(COALESCE(ds.status, '')) IN ('on_leave', 'leave', 'approved_leave', 'cancelled', 'absent')
              ) AS is_on_leave
       FROM doctors d
       LEFT JOIN users u ON u.id = d.user_id
       WHERE d.id = $1
       FOR UPDATE OF d`,
      [cleanDocId, cleanEncId, department.max_active_patients_per_doctor]
    );

    if (!docRes.rows.length) {
      await client.query('ROLLBACK');
      return { status: 404, success: false, message: 'Selected doctor not found' };
    }
    const doctor = docRes.rows[0];

    if (doctor.user_active === false) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: `Dr. ${doctor.first_name} ${doctor.last_name}'s account is inactive` };
    }
    if (doctor.is_available === false) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: `Dr. ${doctor.first_name} ${doctor.last_name} is currently unavailable` };
    }
    if (doctor.is_on_leave) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: `Dr. ${doctor.first_name} ${doctor.last_name} is on approved leave today` };
    }
    if (Number(doctor.department_id) !== cleanDeptId) {
      if (!overrideDepartmentException) {
        await client.query('ROLLBACK');
        return {
          status: 400,
          success: false,
          message: `Dr. ${doctor.first_name} ${doctor.last_name} belongs to a different department. Enable authorized cross-department exception with a reason to proceed.`
        };
      }
      if (!cleanReason) {
        await client.query('ROLLBACK');
        return { status: 400, success: false, message: 'Reason is required for cross-department doctor assignment' };
      }
    }

    const activeLoad = parseInt(doctor.active_workload, 10) || 0;
    const maxLoad = parseInt(doctor.max_workload, 10) || 10;
    if (activeLoad >= maxLoad) {
      await client.query('ROLLBACK');
      return {
        status: 400,
        success: false,
        message: `Dr. ${doctor.first_name} ${doctor.last_name} has reached the maximum active workload (${activeLoad}/${maxLoad})`
      };
    }

    if (isReassign && existing && Number(existing.doctor_id) === cleanDocId && Number(existing.department_id) === cleanDeptId) {
      await client.query('ROLLBACK');
      return { status: 400, success: false, message: 'Encounter is already assigned to this department and doctor' };
    }

    // 5. Upsert active assignment
    const combinedNotes = [cleanReason, cleanNotes].filter(Boolean).join(' — ') || `Assigned to ${department.name} / Dr. ${doctor.first_name} ${doctor.last_name}`;
    await client.query(
      `INSERT INTO encounter_assignments (encounter_id, patient_id, department_id, doctor_id, assigned_by, notes, assigned_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (encounter_id) DO UPDATE SET
         department_id = EXCLUDED.department_id,
         doctor_id     = EXCLUDED.doctor_id,
         assigned_by   = EXCLUDED.assigned_by,
         notes         = EXCLUDED.notes,
         assigned_at   = NOW()`,
      [cleanEncId, encounter.patient_id, cleanDeptId, cleanDocId, userId, combinedNotes]
    );

    // Optional priority update if OPD Coordinator escalated routine/urgent (preserve emergency)
    if (priority && ['normal', 'routine', 'urgent'].includes(String(priority).toLowerCase())) {
      await client.query(
        `UPDATE triage_assessments
         SET priority = $1, updated_at = NOW()
         WHERE encounter_id = $2 AND LOWER(COALESCE(priority, 'normal')) NOT IN ('emergency', 'critical')`,
        [String(priority).toLowerCase(), cleanEncId]
      );
    }

    // 6. Immutable assignment history
    const fromDeptId = existing?.department_id || null;
    const fromDocId = existing?.doctor_id || null;
    const histAction = isReassign ? 'reassigned' : 'assigned';

    const histRes = await client.query(
      `INSERT INTO opd_assignment_history
         (encounter_id, patient_id, action, from_department_id, from_doctor_id, to_department_id, to_doctor_id, reason, performed_by, performed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       RETURNING *`,
      [cleanEncId, encounter.patient_id, histAction, fromDeptId, fromDocId, cleanDeptId, cleanDocId, cleanReason || cleanNotes || (isReassign ? 'Reassigned' : 'Initial OPD assignment'), userId]
    );

    // 7. Sync workflow status -> WAITING_FOR_CONSULTATION
    if (!isReassign && currentStatus !== 'WAITING_FOR_CONSULTATION') {
      await recordTransition(client, cleanEncId, 'DEPARTMENT_ASSIGNED', userId, `OPD Coordinator assigned department: ${department.name}`);
      await recordTransition(client, cleanEncId, 'DOCTOR_ASSIGNED', userId, `OPD Coordinator assigned doctor: Dr. ${doctor.first_name} ${doctor.last_name}`);
      await recordTransition(client, cleanEncId, 'WAITING_FOR_CONSULTATION', userId, cleanReason || 'Patient forwarded to doctor consultation queue');
    } else {
      await recordTransition(
        client,
        cleanEncId,
        'WAITING_FOR_CONSULTATION',
        userId,
        `Reassigned by OPD Coordinator to ${department.name} / Dr. ${doctor.first_name} ${doctor.last_name}${cleanReason ? `: ${cleanReason}` : ''}`
      );
    }

    // 8. Keep opd_queues token synchronized for doctor call queue monitoring
    const existingQueue = await client.query('SELECT id, queue_token FROM opd_queues WHERE encounter_id = $1 LIMIT 1', [cleanEncId]);
    let queueToken = existingQueue.rows[0]?.queue_token || null;
    const resolvedPriority = ['urgent', 'emergency'].includes(String(priority || '').toLowerCase())
      ? String(priority).toLowerCase()
      : 'normal';

    if (existingQueue.rows.length > 0) {
      await client.query(
        `UPDATE opd_queues
         SET department_id = $1, assigned_doctor_id = $2, priority = COALESCE($3, priority), status = 'waiting', updated_at = NOW()
         WHERE id = $4`,
        [cleanDeptId, cleanDocId, resolvedPriority, existingQueue.rows[0].id]
      );
    } else {
      const nextNumRes = await client.query(
        `SELECT COALESCE(MAX(token_number), 0) + 1 AS next_num FROM opd_queues WHERE queue_date = CURRENT_DATE`
      );
      const tokenNum = parseInt(nextNumRes.rows[0]?.next_num || 1, 10);
      queueToken = `${department.queue_prefix || 'OPD'}-${String(tokenNum).padStart(3, '0')}`;
      await client.query(
        `INSERT INTO opd_queues
           (queue_token, token_number, patient_id, encounter_id, department_id, assigned_doctor_id, queue_date, status, priority, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, 'waiting', $7, NOW(), NOW())`,
        [queueToken, tokenNum, encounter.patient_id, cleanEncId, cleanDeptId, cleanDocId, resolvedPriority]
      );
    }

    // 9. Immutable OPD Audit Log
    await client.query(
      `INSERT INTO opd_audit_logs
         (actor_user_id, action, entity_type, entity_id, old_values, new_values, reason, ip_address, user_agent, created_at)
       VALUES ($1, $2, 'opd_assignment', $3, $4, $5, $6, $7, $8, NOW())`,
      [
        userId,
        isReassign ? 'OPD_PATIENT_REASSIGNED' : 'OPD_PATIENT_ASSIGNED',
        cleanEncId,
        isReassign ? JSON.stringify({ department_id: fromDeptId, doctor_id: fromDocId }) : null,
        JSON.stringify({ department_id: cleanDeptId, doctor_id: cleanDocId, queue_token: queueToken, override_department_exception: !!overrideDepartmentException }),
        cleanReason || cleanNotes || null,
        ipAddress,
        userAgent
      ]
    );

    await client.query('COMMIT');

    await notifyDoctorPatientAssigned({
      doctorId: cleanDocId,
      doctorUserId: doctor.user_id || null,
      patientId: encounter.patient_id,
      encounterId: cleanEncId,
      encounterNumber: encounter.encounter_number || null,
      departmentName: department.name,
      queueToken,
      action: histAction
    });

    notifyPatientUser({
      patientId: encounter.patient_id,
      type: 'system',
      title: isReassign ? 'Doctor Reassigned' : 'Doctor Assigned',
      message: `Dr. ${doctor.first_name} ${doctor.last_name} (${department.name})${queueToken ? ` · Token ${queueToken}` : ''} is assigned for your consultation.`,
      metadata: { encounter_id: cleanEncId, doctor_id: cleanDocId, queue_token: queueToken }
    }).catch(() => {});

    try {
      socketService.broadcast('patient:assigned', {
        encounter_id: cleanEncId,
        patient_id: encounter.patient_id,
        department_id: cleanDeptId,
        department_name: department.name,
        doctor_id: cleanDocId,
        doctor_user_id: doctor.user_id || null,
        doctor_name: `Dr. ${doctor.first_name} ${doctor.last_name}`,
        action: histAction,
        queue_token: queueToken
      });
      socketService.broadcast('opd-queue-update', {
        type: isReassign ? 'patient_reassigned' : 'patient_assigned',
        encounter_id: cleanEncId,
        department_id: cleanDeptId,
        doctor_id: cleanDocId,
        queue_token: queueToken
      });
    } catch (_) {}

    return {
      status: 200,
      success: true,
      message: isReassign
        ? `Patient reassigned to Dr. ${doctor.first_name} ${doctor.last_name} (${department.name})`
        : `Patient assigned to Dr. ${doctor.first_name} ${doctor.last_name} (${department.name})`,
      data: {
        encounter_id: cleanEncId,
        department_id: cleanDeptId,
        department_name: department.name,
        doctor_id: cleanDocId,
        doctor_name: `Dr. ${doctor.first_name} ${doctor.last_name}`,
        status: 'WAITING_FOR_CONSULTATION',
        queue_token: queueToken,
        history_entry: histRes.rows[0]
      }
    };
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  assignOrReassignEncounter,
  PRE_VITALS_STATUSES,
  CLOSED_ENCOUNTER_STATUSES,
  ACTIVE_ASSIGNMENT_STATUSES
};
