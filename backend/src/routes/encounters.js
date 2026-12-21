/**
 * Encounters route — manages complete patient encounter lifecycle
 * Following the official Alem Ketema Enat Hospital OPD Workflow:
 * RECEPTION → TRIAGE → VITALS → OPD COORDINATOR → DEPARTMENT ASSIGNMENT → DOCTOR ASSIGNMENT → DOCTOR CONSULTATION
 *
 * Canonical Status Lifecycle:
 *   1. REGISTERED
 *   2. WAITING_FOR_TRIAGE
 *   3. IN_TRIAGE
 *   4. WAITING_FOR_VITALS
 *   5. RECORDING_VITALS
 *   6. VITALS_COMPLETED
 *   7. WAITING_FOR_OPD_COORDINATOR
 *   8. DEPARTMENT_ASSIGNED
 *   9. DOCTOR_ASSIGNED
 *  10. WAITING_FOR_CONSULTATION
 *  11. IN_CONSULTATION
 *  12. PENDING_INVESTIGATION
 *  13. REFERRED
 *  14. FOLLOW_UP_REQUIRED
 *  15. COMPLETED
 *  16. DISCHARGED
 */
const express = require('express');
const router  = express.Router();
const pool    = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const billing = require('../services/billingService');
const socketService = require('../services/socketService');
const {
  notifyDoctorPatientAssigned,
  notifyRoles,
  notifyPatientUser,
  resolvePatientSummary
} = require('../services/notificationService');
const patientAssignment = require('../services/patientAssignmentService');
const { writeAuditLog } = require('../utils/auditLogger');
const {
  claimIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey
} = require('../utils/idempotency');

function toNullableNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableInt(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = parseInt(String(value), 10);
  return Number.isFinite(num) ? num : null;
}

function computeSafeBmi(weightVal, heightVal) {
  const w = toNullableNumber(weightVal);
  const h = toNullableNumber(heightVal);
  if (w === null || h === null || w <= 0 || h <= 0) return null;
  // Support accidental meters input (e.g. 1.72m -> 172cm) without overflowing NUMERIC(5,2)
  const heightCm = h < 3 ? h * 100 : h;
  const bmi = +(w / Math.pow(heightCm / 100, 2)).toFixed(2);
  if (!Number.isFinite(bmi) || bmi <= 0 || bmi > 999.99) return null;
  return bmi;
}

// ─── Status Validation & Graph Definition ───────────────────────────
const CANONICAL_STATUSES = [
  'REGISTERED',
  'WAITING_FOR_TRIAGE',
  'IN_TRIAGE',
  'WAITING_FOR_VITALS',
  'RECORDING_VITALS',
  'VITALS_COMPLETED',
  'WAITING_FOR_OPD_COORDINATOR',
  'DEPARTMENT_ASSIGNED',
  'DOCTOR_ASSIGNED',
  'WAITING_FOR_CONSULTATION',
  'IN_CONSULTATION',
  'PENDING_INVESTIGATION',
  'REFERRED',
  'FOLLOW_UP_REQUIRED',
  'COMPLETED',
  'DISCHARGED'
];

const ALLOWED_TRANSITIONS = {
  'REGISTERED': ['WAITING_FOR_TRIAGE', 'IN_TRIAGE'],
  'WAITING_FOR_TRIAGE': ['IN_TRIAGE', 'WAITING_FOR_VITALS', 'WAITING_FOR_CONSULTATION', 'TRIAGE_COMPLETED'],
  'IN_TRIAGE': ['WAITING_FOR_VITALS', 'WAITING_FOR_CONSULTATION', 'TRIAGE_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR'],
  'WAITING_FOR_VITALS': ['RECORDING_VITALS', 'VITALS_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR'],
  'RECORDING_VITALS': ['VITALS_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR'],
  'VITALS_COMPLETED': ['WAITING_FOR_OPD_COORDINATOR', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_CONSULTATION'],
  'WAITING_FOR_OPD_COORDINATOR': ['DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_CONSULTATION'],
  'DEPARTMENT_ASSIGNED': ['DOCTOR_ASSIGNED', 'WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR'],
  'DOCTOR_ASSIGNED': ['WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'IN_CONSULTATION'],
  'WAITING_FOR_CONSULTATION': ['IN_CONSULTATION', 'COMPLETED', 'DISCHARGED'],
  'WAITING_FOR_DOCTOR': ['IN_CONSULTATION', 'COMPLETED', 'DISCHARGED'], // legacy alias
  'IN_CONSULTATION': ['COMPLETED', 'PENDING_INVESTIGATION', 'REFERRED', 'FOLLOW_UP_REQUIRED', 'DISCHARGED', 'BILLING_GENERATED', 'SERVICES_ORDERED'],
  'PENDING_INVESTIGATION': ['IN_CONSULTATION', 'COMPLETED', 'REFERRED', 'FOLLOW_UP_REQUIRED', 'DISCHARGED'],
  'REFERRED': ['COMPLETED', 'DISCHARGED', 'BILLING_GENERATED', 'PAID'],
  'FOLLOW_UP_REQUIRED': ['COMPLETED', 'DISCHARGED', 'BILLING_GENERATED', 'PAID'],
  'COMPLETED': ['DISCHARGED', 'BILLING_GENERATED', 'PAID'],
  'DISCHARGED': ['PAID', 'COMPLETED'],
  'BILLING_GENERATED': ['PAID', 'COMPLETED'],
  'PAYMENT_PENDING': ['PAID', 'COMPLETED'],
  'PAID': ['COMPLETED', 'DISCHARGED']
};

function normalizeStatus(status) {
  if (!status) return null;
  const upper = String(status).trim().toUpperCase();
  if (upper === 'WAITING_FOR_DOCTOR') return 'WAITING_FOR_CONSULTATION';
  return upper;
}

function isValidTransition(fromStatus, toStatus) {
  if (!fromStatus) return true;
  const normFrom = normalizeStatus(fromStatus);
  const normTo = normalizeStatus(toStatus);
  if (normFrom === normTo) return true;
  const allowed = ALLOWED_TRANSITIONS[normFrom];
  if (!allowed) return true; // Legacy fallback
  return allowed.includes(normTo) || (normTo === 'WAITING_FOR_CONSULTATION' && allowed.includes('WAITING_FOR_DOCTOR'));
}

// ─── Helper: update encounter status + log history ──────────
async function transitionStatus(client, encounterId, toStatus, userId, notes = null) {
  const cur = await client.query('SELECT status FROM patient_encounters WHERE id = $1', [encounterId]);
  const fromStatus = cur.rows[0]?.status;
  
  if (fromStatus && !isValidTransition(fromStatus, toStatus)) {
    console.warn(`[Workflow Warning] Unusual transition for encounter ${encounterId}: from ${fromStatus} to ${toStatus}`);
  }

  await client.query(
    `UPDATE patient_encounters SET status = $1, updated_at = NOW() WHERE id = $2`,
    [toStatus, encounterId]
  );
  await client.query(
    `INSERT INTO workflow_status_history (entity_type, entity_id, from_status, to_status, changed_by, notes)
     VALUES ('encounter', $1, $2, $3, $4, $5)`,
    [encounterId, fromStatus, toStatus, userId, notes]
  );

  try {
    socketService.broadcast('encounter:status_changed', {
      encounter_id: encounterId,
      from_status: fromStatus,
      to_status: toStatus,
      changed_by: userId,
      notes,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    // Non-fatal socket broadcast failure
  }
}

// ══════════════════════════════════════════════════════════════
// 1. RECEPTIONIST: CREATE ENCOUNTER (REGISTERED)
//    Includes row-level patient lock (FOR UPDATE) + active-visit
//    duplicate guard + idempotency protection for concurrent check-in.
// ══════════════════════════════════════════════════════════════
router.post('/', authenticate, authorize('receptionist', 'admin', 'super_admin'), async (req, res) => {
  const { patient_id, encounter_type = 'outpatient', idempotency_key } = req.body;
  if (!patient_id) return res.status(400).json({ success: false, message: 'patient_id is required' });

  const effectiveIdemKey = req.get('X-Idempotency-Key') || idempotency_key || null;
  const idem = claimIdempotencyKey('encounter_checkin', req.user?.id, effectiveIdemKey);
  if (idem.conflict) {
    if (idem.reason === 'in_progress') {
      return res.status(409).json({
        success: false,
        code: 'SUBMISSION_IN_PROGRESS',
        message: 'Check-in is already being processed for this visit. Please wait.'
      });
    }
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_SUBMISSION',
      message: 'Duplicate check-in blocked: this visit was already created.',
      data: idem.data || undefined
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the patient row so concurrent receptionists cannot create duplicate visits simultaneously
    const pat = await client.query(
      'SELECT id, first_name, last_name FROM patients WHERE id = $1 FOR UPDATE',
      [patient_id]
    );
    if (!pat.rows.length) {
      await client.query('ROLLBACK');
      releaseIdempotencyKey(idem.compositeKey);
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    // Prevent concurrent or double check-in when an active uncompleted visit exists
    const activeCheck = await client.query(
      `SELECT id, encounter_number, encounter_type, status, created_at
       FROM patient_encounters
       WHERE patient_id = $1
         AND UPPER(COALESCE(status, '')) NOT IN (
           'COMPLETED', 'DISCHARGED', 'CANCELLED', 'PAID', 'NO_SHOW', 'REFERRED'
         )
       ORDER BY created_at DESC
       LIMIT 1`,
      [patient_id]
    );

    if (activeCheck?.rows?.length) {
      const existingEnc = activeCheck.rows[0];
      await client.query('ROLLBACK');
      releaseIdempotencyKey(idem.compositeKey);
      const patientName = `${pat.rows[0].first_name || ''} ${pat.rows[0].last_name || ''}`.trim();
      const encLabel = existingEnc.encounter_number || `#${existingEnc.id}`;
      const statusLabel = String(existingEnc.status || 'active').replace(/_/g, ' ');
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_ACTIVE_ENCOUNTER',
        message: `Concurrent or duplicate check-in blocked: ${patientName || 'Patient'} already has an active visit (${encLabel} — ${statusLabel}).`,
        data: { existingEncounter: existingEnc }
      });
    }

    // Create encounter in REGISTERED state
    const enc = await client.query(
      `INSERT INTO patient_encounters (patient_id, encounter_type, status, created_by)
       VALUES ($1, $2, 'REGISTERED', $3) RETURNING *`,
      [patient_id, encounter_type, req.user.id]
    );
    const encounter = enc.rows[0];

    // Set encounter number
    if (!encounter.encounter_number) {
      await client.query(
        `UPDATE patient_encounters SET encounter_number = $1 WHERE id = $2`,
        [`ENC-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${String(encounter.id).padStart(4,'0')}`, encounter.id]
      );
      encounter.encounter_number = `ENC-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${String(encounter.id).padStart(4,'0')}`;
    }

    await client.query(
      `INSERT INTO workflow_status_history (entity_type, entity_id, from_status, to_status, changed_by, notes)
       VALUES ('encounter', $1, NULL, 'REGISTERED', $2, 'Encounter created by receptionist')`,
      [encounter.id, req.user.id]
    );

    // Automatic invoice creation
    let autoInvoice = null;
    try {
      autoInvoice = await billing.getOrCreateInvoice(client, {
        encounterId: encounter.id,
        patientId: encounter.patient_id,
        doctorId: null
      });
    } catch (invErr) {
      console.warn('Encounter automatic invoice creation deferred:', invErr.message);
    }

    await client.query('COMMIT');
    completeIdempotencyKey(idem.compositeKey, { encounter, invoice: autoInvoice });

    await writeAuditLog({
      req,
      res,
      action: 'ENCOUNTER_CHECK_IN',
      entityType: 'encounter',
      entityId: encounter.id,
      newValues: {
        patient_id: encounter.patient_id,
        patient_name: `${pat.rows[0].first_name || ''} ${pat.rows[0].last_name || ''}`.trim(),
        encounter_number: encounter.encounter_number,
        encounter_type: encounter.encounter_type,
        status: encounter.status || 'REGISTERED'
      }
    });

    const patientName = `${pat.rows[0].first_name || ''} ${pat.rows[0].last_name || ''}`.trim() || `Patient #${encounter.patient_id}`;
    const encLabel = encounter.encounter_number || `#${encounter.id}`;
    if (autoInvoice) {
      notifyRoles({
        roles: ['cashier'],
        patientId: encounter.patient_id,
        type: 'payment',
        title: 'New Visit Pending Billing',
        message: `${patientName} (${encLabel}) checked in — invoice ready at Cashier.`,
        metadata: { encounter_id: encounter.id, invoice_id: autoInvoice.id },
        excludeUserId: req.user.id
      }).catch(() => {});
    }
    notifyPatientUser({
      patientId: encounter.patient_id,
      type: 'system',
      title: 'Hospital Visit Registered',
      message: `Your visit (${encLabel}) has been checked in at Reception.`,
      metadata: { encounter_id: encounter.id }
    }).catch(() => {});

    res.status(201).json({ success: true, data: { encounter, invoice: autoInvoice } });
  } catch (err) {
    await client.query('ROLLBACK');
    releaseIdempotencyKey(idem.compositeKey);
    console.error('Create encounter error:', err);
    res.status(500).json({ success: false, message: 'Unable to create encounter' });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 2. RECEPTIONIST: SEND TO TRIAGE (WAITING_FOR_TRIAGE)
// ══════════════════════════════════════════════════════════════
router.post('/:id/send-to-triage', authenticate, authorize('receptionist', 'admin', 'super_admin'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!enc.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Encounter not found' });
    }
    
    const row = enc.rows[0];
    const curStatus = (row.status || '').toUpperCase();
    if (curStatus === 'WAITING_FOR_TRIAGE' || curStatus === 'IN_TRIAGE') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        code: 'ALREADY_IN_TRIAGE',
        message: `Duplicate handoff prevented: visit ${row.encounter_number || '#' + row.id} has already been sent to triage.`
      });
    }
    if (curStatus !== 'REGISTERED') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: `Cannot send to triage from status: ${row.status}` });
    }

    await transitionStatus(client, req.params.id, 'WAITING_FOR_TRIAGE', req.user.id, 'Sent to triage by receptionist');
    await client.query('COMMIT');

    await writeAuditLog({
      req,
      res,
      action: 'TRIAGE_HANDOFF',
      entityType: 'encounter',
      entityId: row.id,
      oldValues: { status: row.status },
      newValues: {
        status: 'WAITING_FOR_TRIAGE',
        encounter_number: row.encounter_number,
        patient_id: row.patient_id
      }
    });

    resolvePatientSummary(row.patient_id).then((pat) => {
      const encLabel = row.encounter_number || `#${row.id}`;
      notifyRoles({
        roles: ['nurse'],
        patientId: row.patient_id,
        type: 'system',
        title: 'New Patient Sent to Triage',
        message: `${pat.name} (${encLabel}) was sent from Reception and is waiting for Triage & Vitals.`,
        metadata: { encounter_id: row.id, encounter_number: row.encounter_number, stage: 'triage' },
        excludeUserId: req.user.id
      }).catch(() => {});
    }).catch(() => {});

    res.json({ success: true, message: 'Patient sent to triage queue' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 2b. CANCEL ENCOUNTER (Visit Cancellation with Audit Trail)
// ══════════════════════════════════════════════════════════════
router.post(
  '/:id/cancel',
  authenticate,
  authorize('receptionist', 'opd_coordinator', 'nurse', 'doctor', 'admin', 'super_admin', 'hospital_manager'),
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!enc.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Encounter not found' });
      }

      const row = enc.rows[0];
      const curStatus = (row.status || '').toUpperCase();
      const encLabel = row.encounter_number || `#${row.id}`;

      if (curStatus === 'CANCELLED') {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          code: 'ALREADY_CANCELLED',
          message: `Visit ${encLabel} is already cancelled.`
        });
      }

      if (['COMPLETED', 'DISCHARGED', 'PAID'].includes(curStatus)) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Cannot cancel visit ${encLabel} because it is already ${String(row.status).toLowerCase()}.`
        });
      }

      if (req.user.role === 'receptionist' && !['REGISTERED', 'WAITING_FOR_TRIAGE'].includes(curStatus)) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          success: false,
          message: 'Receptionists can only cancel visits before clinical triage begins (Registered or Waiting for Triage).'
        });
      }

      const reason = String(req.body?.reason || '').trim().slice(0, 500) || 'Cancelled at reception desk';
      await transitionStatus(client, req.params.id, 'cancelled', req.user.id, `Visit cancelled: ${reason}`);

      await client.query(
        `UPDATE opd_queues
         SET status = 'cancelled', updated_at = NOW()
         WHERE encounter_id = $1 AND status IN ('waiting', 'next', 'called')`,
        [req.params.id]
      );

      await client.query('COMMIT');

      await writeAuditLog({
        req,
        res,
        action: 'ENCOUNTER_CANCELLED',
        entityType: 'encounter',
        entityId: row.id,
        oldValues: { status: row.status },
        newValues: {
          status: 'cancelled',
          reason,
          encounter_number: row.encounter_number,
          patient_id: row.patient_id
        }
      });

      resolvePatientSummary(row.patient_id).then((pat) => {
        notifyRoles({
          roles: ['nurse', 'opd_coordinator'],
          patientId: row.patient_id,
          type: 'system',
          title: 'Patient Visit Cancelled',
          message: `${pat.name} (${encLabel}) was cancelled: ${reason}`,
          metadata: { encounter_id: row.id, reason },
          excludeUserId: req.user.id
        }).catch(() => {});
      }).catch(() => {});

      res.json({
        success: true,
        message: `Visit ${encLabel} cancelled successfully.`,
        data: { encounter_id: row.id, status: 'cancelled', reason }
      });
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Cancel encounter error:', err);
      res.status(500).json({ success: false, message: 'Unable to cancel visit' });
    } finally { client.release(); }
  }
);

// ══════════════════════════════════════════════════════════════
// 3. TRIAGE NURSE: TRIAGE QUEUE
// ══════════════════════════════════════════════════════════════
router.get('/triage-queue', authenticate,
  authorize('nurse', 'doctor', 'admin', 'super_admin', 'receptionist', 'hospital_manager'), async (req, res) => {
  try {
    const { status } = req.query;
    let statusFilter = "UPPER(pe.status) IN ('WAITING_FOR_TRIAGE', 'IN_TRIAGE')";
    const params = [];

    if (status === 'waiting') {
      statusFilter = "UPPER(pe.status) = 'WAITING_FOR_TRIAGE'";
    } else if (status === 'in_triage') {
      statusFilter = "UPPER(pe.status) = 'IN_TRIAGE'";
    } else if (status === 'completed') {
      statusFilter = "UPPER(pe.status) IN ('WAITING_FOR_VITALS', 'RECORDING_VITALS', 'VITALS_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR', 'TRIAGE_COMPLETED', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'IN_CONSULTATION')";
    } else if (status === 'all') {
      statusFilter = "UPPER(pe.status) IN ('WAITING_FOR_TRIAGE', 'IN_TRIAGE', 'WAITING_FOR_VITALS', 'RECORDING_VITALS', 'VITALS_COMPLETED', 'WAITING_FOR_OPD_COORDINATOR', 'TRIAGE_COMPLETED', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'IN_CONSULTATION')";
    }

    const result = await pool.query(`
      SELECT pe.*, p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.blood_type, p.allergies,
             ta.temperature, ta.blood_pressure_systolic, ta.blood_pressure_diastolic,
             ta.heart_rate, ta.respiratory_rate, ta.oxygen_saturation, ta.weight, ta.height,
             ta.priority, ta.chief_complaint, ta.preliminary_observations, ta.assessed_at,
             ta.pain_score, ta.bmi, ta.abnormal_flags,
             d.name AS department_name,
             doc.first_name || ' ' || doc.last_name AS doctor_name
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors doc ON doc.id = ea.doctor_id
      WHERE ${statusFilter}
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal')
          WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3
        END,
        DATE(pe.created_at) DESC,
        pe.created_at ASC
    `, params);

    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// START TRIAGE (Nurse begins active triage assessment → IN_TRIAGE)
router.post('/:id/start-triage', authenticate, authorize('nurse', 'admin', 'super_admin', 'doctor', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Encounter not found' });
    
    const curStatus = (enc.rows[0].status || '').toUpperCase();
    const validStartStatuses = ['REGISTERED', 'WAITING_FOR_TRIAGE', 'IN_TRIAGE'];
    if (!validStartStatuses.includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot start triage from status: ${enc.rows[0].status}` });
    }

    await transitionStatus(client, req.params.id, 'IN_TRIAGE', req.user.id, 'Nurse started active triage assessment');
    await client.query('COMMIT');
    res.json({ success: true, message: 'Triage assessment started' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 4. COMPLETE TRIAGE ASSESSMENT
// Strict Rule:
// - Routine/Urgent: Send to Vitals queue (WAITING_FOR_VITALS). Triage nurse CANNOT assign doctors.
// - Emergency: Bypass routine queue directly to emergency care / consultation.
// ══════════════════════════════════════════════════════════════
router.post('/:id/triage', authenticate, authorize('nurse', 'admin', 'super_admin', 'receptionist', 'doctor', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Encounter not found' });
    
    const curStatus = (enc.rows[0].status || '').toUpperCase();
    const allowedTriageStatuses = ['REGISTERED', 'WAITING_FOR_TRIAGE', 'IN_TRIAGE', 'TRIAGE_COMPLETED', 'WAITING_FOR_VITALS'];
    if (!allowedTriageStatuses.includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot triage from status: ${enc.rows[0].status}` });
    }

    const {
      temperature, blood_pressure_systolic, blood_pressure_diastolic,
      heart_rate, respiratory_rate, oxygen_saturation, weight, height,
      pain_score, chief_complaint, preliminary_observations, priority = 'normal',
      department_id, doctor_id
    } = req.body;

    if (!chief_complaint) return res.status(400).json({ success: false, message: 'chief_complaint is required' });

    const isEmergency = ['emergency', 'critical', 'resuscitation'].includes(String(priority).toLowerCase());
    const normalizedPriority = isEmergency
      ? 'emergency'
      : (String(priority).toLowerCase() === 'urgent' ? 'urgent' : 'normal');

    // Strict Rule Enforcement:
    // Triage nurse cannot perform routine doctor assignment. That is strictly OPD Coordinator's responsibility.
    if (!isEmergency && (doctor_id || department_id) && req.user.role === 'nurse') {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        message: 'Triage nurses cannot perform routine department or doctor assignment. Normal and urgent patients must proceed to Vitals and OPD Coordinator assignment.'
      });
    }

    const parsedTemp = toNullableNumber(temperature);
    const parsedSys = toNullableInt(blood_pressure_systolic);
    const parsedDia = toNullableInt(blood_pressure_diastolic);
    const parsedHR = toNullableInt(heart_rate);
    const parsedRR = toNullableInt(respiratory_rate);
    const parsedSpO2 = toNullableNumber(oxygen_saturation);
    const parsedWeight = toNullableNumber(weight);
    const parsedHeight = toNullableNumber(height);
    const parsedPain = toNullableInt(pain_score);
    const calculatedBmi = computeSafeBmi(parsedWeight, parsedHeight);

    // Upsert triage assessment
    const existing = await client.query('SELECT id FROM triage_assessments WHERE encounter_id = $1', [req.params.id]);
    if (existing.rows.length) {
      await client.query(
        `UPDATE triage_assessments SET
          temperature=$1, blood_pressure_systolic=$2, blood_pressure_diastolic=$3,
          heart_rate=$4, respiratory_rate=$5, oxygen_saturation=$6, weight=$7, height=$8,
          chief_complaint=$9, preliminary_observations=$10, priority=$11,
          pain_score=$12, bmi=$13, assessed_by=$14, assessed_at=NOW(), updated_at=NOW()
         WHERE encounter_id=$15`,
        [parsedTemp, parsedSys, parsedDia,
         parsedHR, parsedRR, parsedSpO2, parsedWeight, parsedHeight,
         chief_complaint, preliminary_observations || null, normalizedPriority,
         parsedPain, calculatedBmi, req.user.id, req.params.id]
      );
    } else {
      await client.query(
        `INSERT INTO triage_assessments
          (encounter_id, patient_id, temperature, blood_pressure_systolic, blood_pressure_diastolic,
           heart_rate, respiratory_rate, oxygen_saturation, weight, height,
           chief_complaint, preliminary_observations, priority, pain_score, bmi, assessed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [req.params.id, enc.rows[0].patient_id,
         parsedTemp, parsedSys, parsedDia,
         parsedHR, parsedRR, parsedSpO2, parsedWeight, parsedHeight,
         chief_complaint, preliminary_observations || null, normalizedPriority,
         parsedPain, calculatedBmi, req.user.id]
      );
    }

    // Emergency Bypass Logic
    let emergencyAlertId = null;
    if (isEmergency) {
      // Auto-create persistent emergency alert
      const existingAlert = await client.query(
        `SELECT id FROM emergency_alerts WHERE encounter_id = $1 AND status != 'resolved'`,
        [req.params.id]
      );
      if (existingAlert.rows.length) {
        emergencyAlertId = existingAlert.rows[0].id;
        await client.query(
          `UPDATE emergency_alerts 
           SET priority = $1, reason = $2, department_id = COALESCE($3, department_id), updated_at = NOW() 
           WHERE id = $4`,
          [priority, chief_complaint, department_id ? parseInt(department_id) : null, emergencyAlertId]
        );
      } else {
        const ins = await client.query(
          `INSERT INTO emergency_alerts 
             (encounter_id, patient_id, department_id, priority, reason, status, created_by)
           VALUES ($1, $2, $3, $4, $5, 'active', $6) RETURNING id`,
          [req.params.id, enc.rows[0].patient_id, department_id ? parseInt(department_id) : null, priority, chief_complaint, req.user.id]
        );
        emergencyAlertId = ins.rows[0].id;
      }
      await client.query(
        `INSERT INTO emergency_audit_logs (alert_id, action, performed_by, notes)
         VALUES ($1, 'created', $2, $3)`,
        [emergencyAlertId, req.user.id, `Emergency alert flagged during triage. Priority: ${priority}`]
      );

      // Emergency cases immediately route to WAITING_FOR_CONSULTATION / emergency doctor
      let resolvedDocId = doctor_id ? parseInt(doctor_id) : null;
      let resolvedDeptId = department_id ? parseInt(department_id) : null;

      if (resolvedDocId) {
        await client.query(
          `INSERT INTO encounter_assignments (encounter_id, patient_id, department_id, doctor_id, assigned_by, notes)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (encounter_id) DO UPDATE SET
             department_id = COALESCE(EXCLUDED.department_id, encounter_assignments.department_id),
             doctor_id     = COALESCE(EXCLUDED.doctor_id, encounter_assignments.doctor_id),
             assigned_by   = EXCLUDED.assigned_by,
             notes         = EXCLUDED.notes,
             assigned_at   = NOW()`,
          [req.params.id, enc.rows[0].patient_id, resolvedDeptId, resolvedDocId, req.user.id, 'Assigned via emergency bypass']
        );
      }

      await transitionStatus(client, req.params.id, 'WAITING_FOR_CONSULTATION', req.user.id, 'Emergency bypass directly to consultation');
    } else {
      // Normal and urgent cases proceed directly to the Vitals Nurse queue
      await transitionStatus(client, req.params.id, 'WAITING_FOR_VITALS', req.user.id, 'Triage assessment complete. Sent to vitals queue');
    }

    await client.query('COMMIT');

    // Append a new, timestamped record in vitals whenever physiological measurements were captured during triage
    const hasTriageVitals =
      parsedTemp !== null ||
      parsedSys !== null ||
      parsedDia !== null ||
      parsedHR !== null ||
      parsedRR !== null ||
      parsedSpO2 !== null ||
      parsedWeight !== null ||
      parsedHeight !== null;
    if (hasTriageVitals) {
      try {
        await pool.query(
          `INSERT INTO vitals
            (patient_id, encounter_id, nurse_id, temperature, blood_pressure_systolic, blood_pressure_diastolic,
             heart_rate, respiratory_rate, oxygen_saturation, weight, height, pain_score, bmi, notes, recorded_at)
           VALUES ($1, $2, (SELECT id FROM nurses WHERE user_id = $3 LIMIT 1), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())`,
          [
            enc.rows[0].patient_id,
            req.params.id,
            req.user.id,
            parsedTemp,
            parsedSys,
            parsedDia,
            parsedHR,
            parsedRR,
            parsedSpO2,
            parsedWeight,
            parsedHeight,
            parsedPain,
            calculatedBmi,
            preliminary_observations || null
          ]
        );
      } catch (_) {}
    }

    // Broadcast emergency alert via socket
    if (emergencyAlertId) {
      try {
        const alertRes = await pool.query(`
          SELECT ea.*, pe.encounter_number, p.first_name, p.last_name, p.gender, p.phone, d.name AS department_name
          FROM emergency_alerts ea
          JOIN patient_encounters pe ON pe.id = ea.encounter_id
          JOIN patients p ON p.id = ea.patient_id
          LEFT JOIN departments d ON d.id = ea.department_id
          WHERE ea.id = $1
        `, [emergencyAlertId]);
        if (alertRes.rows.length) {
          socketService.broadcast('emergency:alert', {
            type: 'emergency_alert',
            alert: alertRes.rows[0],
            timestamp: new Date().toISOString()
          });
        }
      } catch (sErr) {}
    }

    resolvePatientSummary(enc.rows[0].patient_id).then((pat) => {
      const encLabel = enc.rows[0].encounter_number || `#${enc.rows[0].id}`;
      if (isEmergency) {
        notifyRoles({
          roles: ['doctor', 'opd_coordinator', 'hospital_manager'],
          patientId: enc.rows[0].patient_id,
          type: 'alert',
          title: 'Emergency Triage Bypass Alert',
          message: `${pat.name} (${encLabel}) flagged as EMERGENCY (${chief_complaint}) and routed immediately to consultation.`,
          metadata: { encounter_id: enc.rows[0].id, priority: 'emergency' },
          excludeUserId: req.user.id
        }).catch(() => {});
      } else {
        notifyRoles({
          roles: ['nurse'],
          patientId: enc.rows[0].patient_id,
          type: normalizedPriority === 'urgent' ? 'alert' : 'system',
          title: normalizedPriority === 'urgent' ? 'Urgent Triage Awaiting Vitals' : 'Triage Completed — Vitals Needed',
          message: `${pat.name} (${encLabel}) completed triage (${normalizedPriority}) and is ready in Vitals queue.`,
          metadata: { encounter_id: enc.rows[0].id, priority: normalizedPriority },
          excludeUserId: req.user.id
        }).catch(() => {});
      }
    }).catch(() => {});

    res.json({
      success: true,
      message: isEmergency
        ? 'Emergency triage completed. Patient dispatched immediately to consultation queue.'
        : 'Triage assessment completed. Patient forwarded to Vitals queue.'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Triage error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Triage failed') });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 5. VITALS NURSE QUEUE & RECORDING
// Receives patients who completed triage (WAITING_FOR_VITALS)
// Records BP, Temp, Pulse, RR, SpO2, Weight, Height, Pain score (0-10)
// Calculates BMI and abnormal flags
// On completion, automatically sends patient to OPD Coordinator (WAITING_FOR_OPD_COORDINATOR)
// ══════════════════════════════════════════════════════════════
router.get('/vitals-queue', authenticate,
  authorize('nurse', 'doctor', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pe.*, p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.blood_type, p.allergies,
             ta.priority, ta.chief_complaint, ta.preliminary_observations, ta.assessed_at,
             ta.temperature, ta.blood_pressure_systolic, ta.blood_pressure_diastolic,
             ta.heart_rate, ta.respiratory_rate, ta.oxygen_saturation, ta.weight, ta.height,
             ta.pain_score, ta.bmi, ta.abnormal_flags
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      WHERE UPPER(pe.status) IN ('WAITING_FOR_VITALS', 'RECORDING_VITALS')
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal')
          WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3
        END,
        pe.updated_at ASC
    `);
    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error('Vitals queue error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Start vitals recording (status -> RECORDING_VITALS)
router.post('/:id/start-vitals', authenticate,
  authorize('nurse', 'doctor', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Encounter not found' });
    
    const curStatus = (enc.rows[0].status || '').toUpperCase();
    if (!['WAITING_FOR_VITALS', 'RECORDING_VITALS'].includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot start vitals from status: ${enc.rows[0].status}` });
    }

    await transitionStatus(client, req.params.id, 'RECORDING_VITALS', req.user.id, 'Nurse started recording vitals');
    await client.query('COMMIT');
    res.json({ success: true, message: 'Vitals recording started' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

// Record complete vitals and send to OPD Coordinator
router.post('/:id/vitals', authenticate,
  authorize('nurse', 'doctor', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Encounter not found' });

    const curStatus = (enc.rows[0].status || '').toUpperCase();
    const allowedVitalsStatuses = [
      'WAITING_FOR_VITALS',
      'RECORDING_VITALS',
      'VITALS_COMPLETED',
      'WAITING_FOR_OPD_COORDINATOR',
      'IN_TRIAGE',
      'WAITING_FOR_CONSULTATION',
      'WAITING_FOR_DOCTOR',
      'IN_CONSULTATION'
    ];
    if (!allowedVitalsStatuses.includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot record vitals for encounter in status: ${enc.rows[0].status}` });
    }

    const {
      temperature, blood_pressure_systolic, blood_pressure_diastolic,
      heart_rate, respiratory_rate, oxygen_saturation, weight, height,
      pain_score, blood_glucose, notes
    } = req.body;

    // Validate pain score
    let parsedPainScore = null;
    if (pain_score !== undefined && pain_score !== null && pain_score !== '') {
      parsedPainScore = parseInt(pain_score, 10);
      if (isNaN(parsedPainScore) || parsedPainScore < 0 || parsedPainScore > 10) {
        return res.status(400).json({ success: false, message: 'Pain score must be an integer between 0 and 10' });
      }
    }

    // Calculate BMI safely
    const numWeight = toNullableNumber(weight);
    const numHeight = toNullableNumber(height);
    const calculatedBmi = computeSafeBmi(numWeight, numHeight);

    // Determine abnormal measurements
    const abnormalList = [];
    const numSys = toNullableInt(blood_pressure_systolic);
    const numDia = toNullableInt(blood_pressure_diastolic);
    const numTemp = toNullableNumber(temperature);
    const numHR = toNullableInt(heart_rate);
    const numRR = toNullableInt(respiratory_rate);
    const numSpO2 = toNullableNumber(oxygen_saturation);
    const numGlucose = toNullableNumber(blood_glucose);

    if (numSys !== null && (numSys >= 140 || numSys < 90)) {
      abnormalList.push(`Systolic BP ${numSys} mmHg`);
    }
    if (numDia !== null && (numDia >= 90 || numDia < 60)) {
      abnormalList.push(`Diastolic BP ${numDia} mmHg`);
    }
    if (numTemp !== null && (numTemp >= 38.0 || numTemp < 36.0)) {
      abnormalList.push(`Temp ${numTemp}°C`);
    }
    if (numHR !== null && (numHR > 100 || numHR < 60)) {
      abnormalList.push(`Heart Rate ${numHR} bpm`);
    }
    if (numRR !== null && (numRR > 20 || numRR < 12)) {
      abnormalList.push(`Resp Rate ${numRR}/min`);
    }
    if (numSpO2 !== null && numSpO2 < 95) {
      abnormalList.push(`SpO₂ ${numSpO2}%`);
    }
    if (parsedPainScore !== null && parsedPainScore >= 7) {
      abnormalList.push(`Severe Pain ${parsedPainScore}/10`);
    }
    const abnormalFlags = abnormalList.length > 0 ? abnormalList.join(', ') : null;

    // 1. Insert new timestamped record into vitals table (never overwrite prior measurements)
    await client.query(
      `INSERT INTO vitals
        (patient_id, encounter_id, nurse_id, temperature, blood_pressure_systolic, blood_pressure_diastolic,
         heart_rate, respiratory_rate, oxygen_saturation, weight, height, blood_glucose,
         pain_score, bmi, abnormal_flags, notes, recorded_at)
       VALUES ($1, $2, (SELECT id FROM nurses WHERE user_id = $3 LIMIT 1), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())`,
      [enc.rows[0].patient_id, req.params.id, req.user.id,
       numTemp, numSys, numDia,
       numHR, numRR, numSpO2,
       numWeight, numHeight, numGlucose,
       parsedPainScore, calculatedBmi, abnormalFlags, notes || null]
    );

    // 2. Also update triage_assessments with recorded vitals
    await client.query(
      `UPDATE triage_assessments SET
        temperature = COALESCE($1, temperature),
        blood_pressure_systolic = COALESCE($2, blood_pressure_systolic),
        blood_pressure_diastolic = COALESCE($3, blood_pressure_diastolic),
        heart_rate = COALESCE($4, heart_rate),
        respiratory_rate = COALESCE($5, respiratory_rate),
        oxygen_saturation = COALESCE($6, oxygen_saturation),
        weight = COALESCE($7, weight),
        height = COALESCE($8, height),
        pain_score = COALESCE($9, pain_score),
        bmi = COALESCE($10, bmi),
        abnormal_flags = COALESCE($11, abnormal_flags),
        updated_at = NOW()
       WHERE encounter_id = $12`,
      [numTemp, numSys, numDia,
       numHR, numRR, numSpO2,
       numWeight, numHeight,
       parsedPainScore, calculatedBmi, abnormalFlags, req.params.id]
    );

    // 3. Status Transitions: advance pre-coordinator encounters -> VITALS_COMPLETED -> WAITING_FOR_OPD_COORDINATOR
    const dispatchedToOpd = ['WAITING_FOR_VITALS', 'RECORDING_VITALS', 'IN_TRIAGE'].includes(curStatus);
    if (dispatchedToOpd) {
      await transitionStatus(client, req.params.id, 'VITALS_COMPLETED', req.user.id, 'Vitals assessment completed by nurse');
      await transitionStatus(client, req.params.id, 'WAITING_FOR_OPD_COORDINATOR', req.user.id, 'Sent to OPD Coordinator queue for doctor/dept assignment');
    }

    await client.query('COMMIT');

    resolvePatientSummary(enc.rows[0].patient_id).then((pat) => {
      const encLabel = enc.rows[0].encounter_number || `#${enc.rows[0].id}`;
      if (dispatchedToOpd) {
        notifyRoles({
          roles: ['opd_coordinator'],
          patientId: enc.rows[0].patient_id,
          type: abnormalFlags ? 'alert' : 'system',
          title: 'Vitals Completed — Ready for OPD Assignment',
          message: `${pat.name} (${encLabel}) vitals recorded${abnormalFlags ? ` · Alert: ${abnormalFlags}` : ''} and dispatched to OPD Coordinator queue.`,
          metadata: { encounter_id: enc.rows[0].id, stage: 'opd_coordinator', abnormal_flags: abnormalFlags },
          excludeUserId: req.user.id
        }).catch(() => {});
      }
      if (abnormalFlags) {
        notifyRoles({
          roles: ['doctor'],
          patientId: enc.rows[0].patient_id,
          type: 'alert',
          title: 'Abnormal Vital Signs Recorded',
          message: `${pat.name} (${encLabel}) has abnormal vitals: ${abnormalFlags}.`,
          metadata: { encounter_id: enc.rows[0].id, abnormal_flags: abnormalFlags },
          excludeUserId: req.user.id
        }).catch(() => {});
      }
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Vitals recorded successfully. Patient dispatched to OPD Coordinator queue.',
      data: {
        bmi: calculatedBmi,
        abnormal_flags: abnormalFlags
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Vitals recording error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Failed to record vitals') });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 6. OPD COORDINATOR: QUEUE & ASSIGNMENT
// Only authorized OPD Coordinators and administrators can assign department and doctor.
// View patients who completed triage and vitals (WAITING_FOR_OPD_COORDINATOR)
// Select department, view doctors with availability and active workload, assign doctor.
// After assignment: sends patient to doctor consultation queue (WAITING_FOR_CONSULTATION).
// ══════════════════════════════════════════════════════════════
router.get('/opd-coordinator-queue', authenticate,
  authorize('opd_coordinator', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pe.*,
             p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.blood_type, p.allergies, p.medical_history,
             ta.priority, ta.chief_complaint, ta.preliminary_observations, ta.assessed_at,
             COALESCE(v.temperature, ta.temperature) AS temperature,
             COALESCE(v.blood_pressure_systolic, ta.blood_pressure_systolic) AS blood_pressure_systolic,
             COALESCE(v.blood_pressure_diastolic, ta.blood_pressure_diastolic) AS blood_pressure_diastolic,
             COALESCE(v.heart_rate, ta.heart_rate) AS heart_rate,
             COALESCE(v.respiratory_rate, ta.respiratory_rate) AS respiratory_rate,
             COALESCE(v.oxygen_saturation, ta.oxygen_saturation) AS oxygen_saturation,
             COALESCE(v.weight, ta.weight) AS weight,
             COALESCE(v.height, ta.height) AS height,
             COALESCE(v.pain_score, ta.pain_score) AS pain_score,
             COALESCE(v.bmi, ta.bmi) AS bmi,
             COALESCE(v.abnormal_flags, ta.abnormal_flags) AS abnormal_flags,
             v.recorded_at AS vitals_recorded_at
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN LATERAL (
        SELECT * FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1
      ) v ON true
      WHERE UPPER(pe.status) IN ('WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED')
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal')
          WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3
        END,
        pe.updated_at ASC
    `);
    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error('OPD coordinator queue error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Alias for assignment queue
router.get('/assignment-queue', authenticate,
  authorize('opd_coordinator', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pe.*,
             p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.blood_type, p.allergies, p.medical_history,
             ta.priority, ta.chief_complaint, ta.preliminary_observations, ta.assessed_at,
             COALESCE(v.temperature, ta.temperature) AS temperature,
             COALESCE(v.blood_pressure_systolic, ta.blood_pressure_systolic) AS blood_pressure_systolic,
             COALESCE(v.blood_pressure_diastolic, ta.blood_pressure_diastolic) AS blood_pressure_diastolic,
             COALESCE(v.heart_rate, ta.heart_rate) AS heart_rate,
             COALESCE(v.respiratory_rate, ta.respiratory_rate) AS respiratory_rate,
             COALESCE(v.oxygen_saturation, ta.oxygen_saturation) AS oxygen_saturation,
             COALESCE(v.weight, ta.weight) AS weight,
             COALESCE(v.height, ta.height) AS height,
             COALESCE(v.pain_score, ta.pain_score) AS pain_score,
             COALESCE(v.bmi, ta.bmi) AS bmi,
             COALESCE(v.abnormal_flags, ta.abnormal_flags) AS abnormal_flags,
             v.recorded_at AS vitals_recorded_at
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN LATERAL (
        SELECT * FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1
      ) v ON true
      WHERE UPPER(pe.status) IN ('WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED')
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal')
          WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3
        END,
        pe.updated_at ASC
    `);
    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// OPD COORDINATOR ASSIGNMENT HANDLER
async function handleCoordinatorAssignment(req, res) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { department_id, doctor_id, notes } = req.body;
    if (!department_id || !doctor_id) {
      return res.status(400).json({ success: false, message: 'department_id and doctor_id are required' });
    }

    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Encounter not found' });
    
    const curStatus = (enc.rows[0].status || '').toUpperCase();
    const validAssignmentStatuses = ['WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'DEPARTMENT_ASSIGNED', 'TRIAGE_COMPLETED'];
    if (!validAssignmentStatuses.includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot perform OPD Coordinator assignment from status: ${enc.rows[0].status}` });
    }

    // Check doctor availability and department
    const docRes = await client.query(
      'SELECT id, first_name, last_name, is_available, department_id FROM doctors WHERE id = $1',
      [doctor_id]
    );
    if (!docRes.rows.length) return res.status(404).json({ success: false, message: 'Doctor not found' });
    const doc = docRes.rows[0];

    if (!doc.is_available) {
      return res.status(400).json({ success: false, message: `Dr. ${doc.first_name} ${doc.last_name} is currently marked unavailable` });
    }

    if (doc.department_id && Number(doc.department_id) !== Number(department_id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Dr. ${doc.first_name} ${doc.last_name} belongs to department #${doc.department_id}, not the selected department #${department_id}.`
      });
    }

    // Check department exists
    const deptRes = await client.query('SELECT id, name FROM departments WHERE id = $1', [department_id]);
    const deptName = deptRes.rows[0]?.name || `Department #${department_id}`;

    // Prevent duplicate assignment if patient is already actively assigned and waiting
    const existingAssign = await client.query(
      'SELECT doctor_id FROM encounter_assignments WHERE encounter_id = $1',
      [req.params.id]
    );

    // Upsert assignment record with coordinator ID and timestamp
    await client.query(
      `INSERT INTO encounter_assignments (encounter_id, patient_id, department_id, doctor_id, assigned_by, notes, assigned_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (encounter_id) DO UPDATE SET
         department_id = EXCLUDED.department_id,
         doctor_id     = EXCLUDED.doctor_id,
         assigned_by   = EXCLUDED.assigned_by,
         notes         = EXCLUDED.notes,
         assigned_at   = NOW()`,
      [req.params.id, enc.rows[0].patient_id, department_id, doctor_id, req.user.id, notes || 'Assigned by OPD Coordinator']
    );

    // Transitions: DEPARTMENT_ASSIGNED -> DOCTOR_ASSIGNED -> WAITING_FOR_CONSULTATION
    await transitionStatus(client, req.params.id, 'DEPARTMENT_ASSIGNED', req.user.id, `Assigned to ${deptName}`);
    await transitionStatus(client, req.params.id, 'DOCTOR_ASSIGNED', req.user.id, `Assigned to Dr. ${doc.first_name} ${doc.last_name}`);
    await transitionStatus(client, req.params.id, 'WAITING_FOR_CONSULTATION', req.user.id, notes || 'Dispatched to Doctor Consultation queue');

    // Auto bill consultation fee
    try {
      await billing.createBillingItem({
        patientId: enc.rows[0].patient_id,
        encounterId: req.params.id,
        doctorId: doctor_id,
        sourceType: 'consultation',
        sourceId: req.params.id,
        description: `Standard Doctor Consultation Fee (${deptName})`,
        unitPrice: 500,
        quantity: 1,
        createdBy: req.user.id
      });
    } catch (bErr) {
      console.warn('Consultation billing warning:', bErr.message);
    }

    await client.query('COMMIT');

    const prevAssign = existingAssign.rows[0] || {};
    const histAction = prevAssign.doctor_id ? 'reassigned' : 'assigned';

    // Best-effort immutable OPD assignment history & audit logging (non-blocking)
    try {
      await pool.query(
        `INSERT INTO opd_assignment_history
           (encounter_id, patient_id, action, from_department_id, from_doctor_id, to_department_id, to_doctor_id, reason, performed_by, performed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
        [req.params.id, enc.rows[0].patient_id, histAction, prevAssign.department_id || null, prevAssign.doctor_id || null, department_id, doctor_id, notes || 'Assigned via OPD Coordinator', req.user.id]
      );
      await pool.query(
        `INSERT INTO opd_audit_logs (actor_user_id, action, entity_type, entity_id, old_values, new_values, reason, created_at)
         VALUES ($1, $2, 'opd_assignment', $3, $4, $5, $6, NOW())`,
        [
          req.user.id,
          histAction === 'reassigned' ? 'OPD_PATIENT_REASSIGNED' : 'OPD_PATIENT_ASSIGNED',
          req.params.id,
          prevAssign.doctor_id ? JSON.stringify(prevAssign) : null,
          JSON.stringify({ department_id, doctor_id }),
          notes || null
        ]
      );
    } catch (_) {}

    await notifyDoctorPatientAssigned({
      doctorId: doc.id,
      doctorUserId: doc.user_id || null,
      patientId: enc.rows[0].patient_id,
      encounterId: req.params.id,
      encounterNumber: enc.rows[0].encounter_number || null,
      departmentName: deptName,
      action: histAction
    });

    // Broadcast real-time socket event for doctor queue update
    try {
      socketService.broadcast('patient:assigned', {
        encounter_id: req.params.id,
        patient_id: enc.rows[0].patient_id,
        department_id,
        department_name: deptName,
        doctor_id: doc.id,
        doctor_name: `Dr. ${doc.first_name} ${doc.last_name}`,
        assigned_by: req.user.id,
        action: histAction,
        timestamp: new Date().toISOString()
      });
    } catch (sErr) {}

    res.json({
      success: true,
      message: `Encounter assigned successfully to Dr. ${doc.first_name} ${doc.last_name} (${deptName}). Patient sent to consultation queue.`,
      data: {
        encounter_id: req.params.id,
        department_id,
        doctor_id,
        status: 'WAITING_FOR_CONSULTATION'
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Coordinator assignment error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Assignment failed') });
  } finally { client.release(); }
}

// Routes for assignment:
router.post('/:id/coordinator-assign', authenticate,
  authorize('opd_coordinator', 'admin', 'super_admin', 'hospital_manager'), handleCoordinatorAssignment);

router.post('/:id/assign', authenticate,
  authorize('opd_coordinator', 'admin', 'super_admin', 'hospital_manager'), handleCoordinatorAssignment);

// ══════════════════════════════════════════════════════════════
// 7. DOCTOR CONSULTATION QUEUE
// ══════════════════════════════════════════════════════════════
router.get('/doctor-queue', authenticate,
  authorize('doctor', 'opd_coordinator', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  try {
    let doctorId = req.query.doctor_id ? parseInt(String(req.query.doctor_id), 10) : null;
    let doctorDeptId = null;

    if (req.user.role === 'doctor') {
      const doc = await pool.query('SELECT id, department_id FROM doctors WHERE user_id = $1', [req.user.id]);
      doctorId = doc.rows[0]?.id || null;
      doctorDeptId = doc.rows[0]?.department_id || null;
      if (!doctorId) {
        return res.json({ success: true, data: { encounters: [] } });
      }
    }

    const baseQuery = `
      SELECT pe.*,
             p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone,
             p.allergies, p.blood_type, p.medical_history,
             ta.priority, ta.chief_complaint, ta.preliminary_observations,
             COALESCE(v.temperature, ta.temperature) AS temperature,
             COALESCE(v.blood_pressure_systolic, ta.blood_pressure_systolic) AS blood_pressure_systolic,
             COALESCE(v.blood_pressure_diastolic, ta.blood_pressure_diastolic) AS blood_pressure_diastolic,
             COALESCE(v.heart_rate, ta.heart_rate) AS heart_rate,
             COALESCE(v.respiratory_rate, ta.respiratory_rate) AS respiratory_rate,
             COALESCE(v.oxygen_saturation, ta.oxygen_saturation) AS oxygen_saturation,
             COALESCE(v.weight, ta.weight) AS weight,
             COALESCE(v.height, ta.height) AS height,
             COALESCE(v.pain_score, ta.pain_score) AS pain_score,
             COALESCE(v.bmi, ta.bmi) AS bmi,
             COALESCE(v.abnormal_flags, ta.abnormal_flags) AS abnormal_flags,
             ea.doctor_id,
             d.name AS department_name,
             NULLIF(TRIM(COALESCE(dr.first_name, '') || ' ' || COALESCE(dr.last_name, '')), '') AS doctor_name
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN LATERAL (
        SELECT * FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1
      ) v ON true
      LEFT JOIN LATERAL (
        SELECT ea.department_id, ea.doctor_id, ea.assigned_at
        FROM encounter_assignments ea
        WHERE ea.encounter_id = pe.id
        ORDER BY ea.assigned_at DESC NULLS LAST LIMIT 1
      ) ea ON true
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors dr ON dr.id = ea.doctor_id
      WHERE UPPER(pe.status) IN ('WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'IN_CONSULTATION')
    `;

    const orderBy = `
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal')
          WHEN 'emergency' THEN 1 WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3
        END,
        pe.updated_at ASC
    `;

    let result;
    if (doctorId) {
      result = await pool.query(
        `${baseQuery}
         AND (
           ea.doctor_id = $1
           OR (
             ea.doctor_id IS NULL
             AND (
               LOWER(COALESCE(ta.priority, '')) IN ('emergency', 'critical', 'resuscitation')
               OR LOWER(COALESCE(pe.encounter_type, '')) = 'emergency'
             )
             AND ($2::int IS NULL OR ea.department_id IS NULL OR ea.department_id = $2::int)
           )
         )
         ${orderBy}`,
        [doctorId, doctorDeptId]
      );
    } else {
      result = await pool.query(`${baseQuery} ${orderBy}`);
    }

    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error('Doctor queue error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 8. DOCTOR: START CONSULTATION
// ══════════════════════════════════════════════════════════════
router.post('/:id/start-consultation', authenticate,
  authorize('doctor', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    
    const curStatus = (enc.rows[0].status || '').toUpperCase();
    if (!['WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'IN_CONSULTATION'].includes(curStatus)) {
      return res.status(400).json({ success: false, message: `Cannot start consultation from: ${enc.rows[0].status}` });
    }

    let doctorId = req.body.doctor_id;
    if (req.user.role === 'doctor') {
      const doc = await client.query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);
      doctorId = doc.rows[0]?.id;
    }

    // Upsert consultation record
    await client.query(
      `INSERT INTO doctor_consultations (encounter_id, patient_id, doctor_id, status)
       VALUES ($1, $2, $3, 'in_progress')
       ON CONFLICT (encounter_id) DO UPDATE SET status = 'in_progress', updated_at = NOW()`,
      [req.params.id, enc.rows[0].patient_id, doctorId]
    );

    await transitionStatus(client, req.params.id, 'IN_CONSULTATION', req.user.id, 'Doctor started active consultation');
    await client.query('COMMIT');

    const encLabel = enc.rows[0].encounter_number || `#${enc.rows[0].id}`;
    notifyPatientUser({
      patientId: enc.rows[0].patient_id,
      type: 'system',
      title: 'Consultation Started',
      message: `Your doctor consultation (${encLabel}) is now in progress.`,
      metadata: { encounter_id: enc.rows[0].id }
    }).catch(() => {});
    try {
      socketService.emitToRole('opd_coordinator', 'opd-queue-update', {
        encounter_id: enc.rows[0].id,
        status: 'IN_CONSULTATION'
      });
    } catch (_) {}

    res.json({ success: true, message: 'Consultation started' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 9. DOCTOR: COMPLETE CONSULTATION
// Supports completion destination statuses:
// - COMPLETED (standard completed)
// - PENDING_INVESTIGATION (lab/radiology ordered)
// - REFERRED (referred out)
// - FOLLOW_UP_REQUIRED (scheduled follow up)
// - DISCHARGED (consultation completed and patient discharged)
// ══════════════════════════════════════════════════════════════
router.post('/:id/complete-consultation', authenticate,
  authorize('doctor', 'admin', 'super_admin', 'hospital_manager'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const enc = await client.query('SELECT * FROM patient_encounters WHERE id = $1', [req.params.id]);
    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Not found' });

    const {
      consultation_notes, diagnosis, icd_code, treatment_plan, follow_up_instructions,
      completion_status = 'COMPLETED'
    } = req.body;

    const validCompletions = ['COMPLETED', 'PENDING_INVESTIGATION', 'REFERRED', 'FOLLOW_UP_REQUIRED', 'DISCHARGED'];
    const targetStatus = validCompletions.includes(String(completion_status).toUpperCase())
      ? String(completion_status).toUpperCase()
      : 'COMPLETED';

    let doctorId;
    if (req.user.role === 'doctor') {
      const doc = await client.query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);
      doctorId = doc.rows[0]?.id;
    }

    // Check if already completed to enforce medical record immutability
    const existingConsult = await client.query(
      'SELECT id, status FROM doctor_consultations WHERE encounter_id = $1',
      [req.params.id]
    );
    if (existingConsult.rows.length && existingConsult.rows[0].status === 'completed') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'This consultation is already finalized and legally locked. To add corrections or subsequent notes, please submit a clinical addendum.'
      });
    }

    // Update or insert consultation record
    const consult = await client.query(
      `INSERT INTO doctor_consultations
         (encounter_id, patient_id, doctor_id, consultation_notes, diagnosis, icd_code, treatment_plan, follow_up_instructions, status, completed_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'completed', NOW(), NOW())
       ON CONFLICT (encounter_id) DO UPDATE SET
         consultation_notes = EXCLUDED.consultation_notes,
         diagnosis = EXCLUDED.diagnosis,
         icd_code = EXCLUDED.icd_code,
         treatment_plan = EXCLUDED.treatment_plan,
         follow_up_instructions = EXCLUDED.follow_up_instructions,
         status = 'completed',
         completed_at = NOW(),
         updated_at = NOW()
       RETURNING *`,
      [req.params.id, enc.rows[0].patient_id, doctorId,
       consultation_notes, diagnosis, icd_code, treatment_plan, follow_up_instructions]
    );

    // Record immutable audit event
    if (consult.rows.length) {
      await client.query(`
        INSERT INTO clinical_audit_events
          (patient_id, consultation_id, record_type, record_id, action_type, performed_by, reason, metadata)
        VALUES ($1, $2, 'consultation', $3, 'FINALIZED', $4, 'Doctor finalized medical consultation', $5)
      `, [
        enc.rows[0].patient_id,
        consult.rows[0].id,
        consult.rows[0].id,
        req.user.id,
        JSON.stringify({ diagnosis, icd_code, encounter_id: enc.rows[0].id, targetStatus })
      ]);
    }

    // Auto-bill consultation fee
    if (consult.rows.length) {
      await billing.billConsultation({
        consultationId: consult.rows[0].id,
        patientId: enc.rows[0].patient_id,
        encounterId: enc.rows[0].id,
        doctorId,
        createdBy: req.user.id
      }).catch(e => console.error('Consultation billing error:', e.message));
    }

    // Transition encounter status
    await transitionStatus(client, req.params.id, targetStatus, req.user.id, `Consultation finalized with status: ${targetStatus}`);

    await client.query('COMMIT');

    resolvePatientSummary(enc.rows[0].patient_id).then((pat) => {
      const encLabel = enc.rows[0].encounter_number || `#${enc.rows[0].id}`;
      notifyPatientUser({
        patientId: enc.rows[0].patient_id,
        type: 'system',
        title: 'Consultation Completed',
        message: `Your consultation (${encLabel}) has been finalized (${targetStatus.replace(/_/g, ' ')}).`,
        metadata: { encounter_id: enc.rows[0].id, status: targetStatus }
      }).catch(() => {});

      notifyRoles({
        roles: ['cashier'],
        patientId: enc.rows[0].patient_id,
        type: 'payment',
        title: 'Consultation Ready for Settlement',
        message: `${pat.name} (${encLabel}) consultation completed — review pending charges at Cashier.`,
        metadata: { encounter_id: enc.rows[0].id, status: targetStatus },
        excludeUserId: req.user.id
      }).catch(() => {});

      if (['REFERRED', 'FOLLOW_UP_REQUIRED'].includes(targetStatus)) {
        notifyRoles({
          roles: ['receptionist', 'opd_coordinator'],
          patientId: enc.rows[0].patient_id,
          type: 'system',
          title: targetStatus === 'REFERRED' ? 'Patient Referred Out' : 'Follow-Up Scheduling Required',
          message: `${pat.name} (${encLabel}) requires ${targetStatus === 'REFERRED' ? 'referral coordination' : 'a follow-up appointment'}.`,
          metadata: { encounter_id: enc.rows[0].id, status: targetStatus },
          excludeUserId: req.user.id
        }).catch(() => {});
      }
    }).catch(() => {});

    res.json({
      success: true,
      message: `Consultation completed successfully (${targetStatus})`,
      data: {
        encounter_id: req.params.id,
        status: targetStatus,
        consultation: consult.rows[0]
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Complete consultation error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

// ══════════════════════════════════════════════════════════════
// 9b. PATIENT VISIT HISTORY (Role-safe non-clinical summary for Receptionist & Staff)
// ══════════════════════════════════════════════════════════════
router.get('/patient/:patientId/visit-history', authenticate, authorize('receptionist', 'doctor', 'nurse', 'admin', 'super_admin', 'hospital_manager', 'opd_coordinator', 'opd_manager'), async (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid patient ID' });
    }

    const canViewDoctor = req.user.role !== 'cashier';

    const result = await pool.query(`
      SELECT pe.id,
             pe.encounter_number,
             pe.patient_id,
             p.first_name || ' ' || p.last_name AS patient_name,
             CONCAT('PAT-', LPAD(p.id::text, 4, '0')) AS patient_mrn,
             pe.encounter_type,
             pe.status,
             pe.created_at AS visit_date,
             pe.updated_at,
             COALESCE(d.name, 'General OPD') AS department_name${
               canViewDoctor
                 ? `, NULLIF(TRIM(COALESCE(dr.first_name, '') || ' ' || COALESCE(dr.last_name, '')), '') AS doctor_name`
                 : ''
             }
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT department_id${canViewDoctor ? ', doctor_id' : ''} FROM encounter_assignments
        WHERE encounter_id = pe.id
        ORDER BY id DESC
        LIMIT 1
      ) ea ON true
      LEFT JOIN departments d ON d.id = ea.department_id
      ${canViewDoctor ? 'LEFT JOIN doctors dr ON dr.id = ea.doctor_id' : ''}
      WHERE pe.patient_id = $1
      ORDER BY pe.created_at DESC
      LIMIT 100
    `, [patientId]);

    res.json({
      success: true,
      data: {
        visits: result.rows.map(r => ({
          id: r.id,
          encounter_number: r.encounter_number,
          patient_id: r.patient_id,
          patient_name: r.patient_name,
          patient_mrn: r.patient_mrn,
          visit_date: r.visit_date,
          visit_type: r.encounter_type || 'outpatient',
          department_name: r.department_name || 'General OPD',
          doctor_name: canViewDoctor ? (r.doctor_name || null) : null,
          doctor_restricted: !canViewDoctor,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error('Patient visit history error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 10. GET SINGLE ENCOUNTER (Full clinical detail & history)
// ══════════════════════════════════════════════════════════════
router.get('/:id', authenticate, async (req, res) => {
  try {
    const enc = await pool.query(`
      SELECT pe.*,
             p.first_name, p.last_name, p.date_of_birth, p.gender, p.phone, p.email,
             p.blood_type, p.allergies, p.medical_history,
             ta.priority, ta.chief_complaint, ta.preliminary_observations,
             COALESCE(v.temperature, ta.temperature) AS temperature,
             COALESCE(v.blood_pressure_systolic, ta.blood_pressure_systolic) AS blood_pressure_systolic,
             COALESCE(v.blood_pressure_diastolic, ta.blood_pressure_diastolic) AS blood_pressure_diastolic,
             COALESCE(v.heart_rate, ta.heart_rate) AS heart_rate,
             COALESCE(v.respiratory_rate, ta.respiratory_rate) AS respiratory_rate,
             COALESCE(v.oxygen_saturation, ta.oxygen_saturation) AS oxygen_saturation,
             COALESCE(v.weight, ta.weight) AS weight,
             COALESCE(v.height, ta.height) AS height,
             COALESCE(v.pain_score, ta.pain_score) AS pain_score,
             COALESCE(v.bmi, ta.bmi) AS bmi,
             COALESCE(v.abnormal_flags, ta.abnormal_flags) AS abnormal_flags,
             ta.assessed_at,
             ea.department_id, d.name AS department_name,
             ea.doctor_id, dr.first_name||' '||dr.last_name AS doctor_name,
             ea.assigned_by AS coordinator_id,
             ea.assigned_at,
             ea.notes AS assignment_notes,
             dc.consultation_notes, dc.diagnosis, dc.icd_code, dc.treatment_plan, dc.follow_up_instructions,
             dc.status AS consultation_status
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN LATERAL (
        SELECT * FROM vitals WHERE encounter_id = pe.id ORDER BY recorded_at DESC LIMIT 1
      ) v ON true
      LEFT JOIN encounter_assignments ea ON ea.encounter_id = pe.id
      LEFT JOIN departments d ON d.id = ea.department_id
      LEFT JOIN doctors dr ON dr.id = ea.doctor_id
      LEFT JOIN doctor_consultations dc ON dc.encounter_id = pe.id
      WHERE pe.id = $1
    `, [req.params.id]);

    if (!enc.rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    const row = enc.rows[0];

    // Enforce patient ownership
    if (req.user.role === 'patient') {
      const ownPat = await pool.query('SELECT user_id FROM patients WHERE id = $1', [row.patient_id]);
      if (!ownPat.rows.length || ownPat.rows[0].user_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
    }

    const role = req.user.role;
    const isAdminOnlyRole = ['receptionist', 'cashier'].includes(role);
    const isOpdCoordinator = role === 'opd_coordinator';
    const allowClinicalOrders = ['doctor', 'nurse', 'super_admin', 'admin', 'hospital_manager', 'patient'].includes(role);
    const allowPrescriptions = allowClinicalOrders || role === 'pharmacist';
    const allowLabTests = allowClinicalOrders || role === 'lab_technician';

    // Fetch related records only when role is authorized
    const [prescriptions, labTests, radOrders, procOrders, billingInfo, history] = await Promise.all([
      allowPrescriptions
        ? pool.query(
            `SELECT pr.*, d.first_name||' '||d.last_name AS doctor_name
             FROM prescriptions pr LEFT JOIN doctors d ON d.id = pr.doctor_id
             WHERE pr.encounter_id = $1 ORDER BY pr.prescribed_date DESC`,
            [req.params.id]
          )
        : Promise.resolve({ rows: [] }),
      allowLabTests
        ? pool.query(
            `SELECT lt.*, lr.results, lr.is_abnormal
             FROM lab_tests lt LEFT JOIN lab_results lr ON lr.lab_test_id = lt.id
             WHERE lt.encounter_id = $1 ORDER BY lt.requested_date DESC`,
            [req.params.id]
          )
        : Promise.resolve({ rows: [] }),
      allowClinicalOrders
        ? pool.query('SELECT * FROM radiology_orders WHERE encounter_id = $1 ORDER BY created_at DESC', [req.params.id])
        : Promise.resolve({ rows: [] }),
      allowClinicalOrders
        ? pool.query('SELECT * FROM procedure_orders WHERE encounter_id = $1 ORDER BY created_at DESC', [req.params.id])
        : Promise.resolve({ rows: [] }),
      billing.getEncounterBilling(req.params.id),
      pool.query(
        `SELECT wsh.*, u.email AS changed_by_email
         FROM workflow_status_history wsh LEFT JOIN users u ON u.id = wsh.changed_by
         WHERE wsh.entity_type = 'encounter' AND wsh.entity_id = $1
         ORDER BY wsh.created_at ASC`,
        [req.params.id]
      )
    ]);

    let scopedEncounter = row;
    if (isAdminOnlyRole) {
      scopedEncounter = {
        id: row.id,
        encounter_number: row.encounter_number,
        patient_id: row.patient_id,
        encounter_type: row.encounter_type,
        status: row.status,
        intake_pathway: row.intake_pathway,
        billing_status: row.billing_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        first_name: row.first_name,
        last_name: row.last_name,
        phone: row.phone,
        department_id: row.department_id,
        department_name: row.department_name || 'General OPD'
      };
    } else if (isOpdCoordinator) {
      const {
        consultation_notes, diagnosis, icd_code, treatment_plan, follow_up_instructions,
        medical_history, ...operationalRow
      } = row;
      scopedEncounter = operationalRow;
    }

    res.json({
      success: true,
      data: {
        encounter: scopedEncounter,
        prescriptions: prescriptions.rows,
        labTests: labTests.rows,
        radiologyOrders: radOrders.rows,
        procedureOrders: procOrders.rows,
        billing: billingInfo,
        history: history.rows
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 11. LIST ENCOUNTERS (with filters)
// ══════════════════════════════════════════════════════════════
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, patient_id, limit = 50, offset = 0 } = req.query;
    let where = 'WHERE 1=1';
    const params = [];
    let idx = 1;

    if (status) {
      if (Array.isArray(status)) {
        where += ` AND UPPER(pe.status) = ANY($${idx++})`;
        params.push(status.map(s => String(s).toUpperCase()));
      } else {
        where += ` AND UPPER(pe.status) = UPPER($${idx++})`;
        params.push(status);
      }
    }
    if (patient_id) { where += ` AND pe.patient_id = $${idx++}`; params.push(patient_id); }

    // Role-based filtering
    if (req.user.role === 'doctor') {
      const doc = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);
      const dId = doc.rows[0]?.id;
      if (dId) {
        where += ` AND ea.doctor_id = $${idx++}`;
        params.push(dId);
      } else {
        where += ' AND 1=0';
      }
    } else if (req.user.role === 'patient') {
      where += ` AND p.user_id = $${idx++}`;
      params.push(req.user.id);
    }

    const isReceptionist = ['receptionist', 'cashier'].includes(req.user.role);
    const canViewDoctor = req.user.role !== 'cashier';

    const result = await pool.query(`
      SELECT ${isReceptionist
        ? `pe.id, pe.encounter_number, pe.patient_id, pe.encounter_type, pe.status, pe.created_at, pe.updated_at,
           p.first_name, p.last_name, p.phone, p.date_of_birth, p.gender,
           CONCAT('PAT-', LPAD(p.id::text, 4, '0')) AS mrn,
           q.queue_token,
           COALESCE(d.name, 'General OPD') AS department_name${
             canViewDoctor
               ? `, NULLIF(TRIM(COALESCE(dr.first_name, '') || ' ' || COALESCE(dr.last_name, '')), '') AS doctor_name`
               : ''
           }`
        : `pe.*,
           p.first_name, p.last_name, p.phone, p.date_of_birth, p.gender,
           CONCAT('PAT-', LPAD(p.id::text, 4, '0')) AS mrn,
           q.queue_token,
           ta.priority, ta.chief_complaint,
           d.name AS department_name,
           dr.first_name||' '||dr.last_name AS doctor_name`}
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT queue_token FROM opd_queues WHERE encounter_id = pe.id ORDER BY id DESC LIMIT 1
      ) q ON true
      ${isReceptionist ? '' : `LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true`}
      LEFT JOIN LATERAL (
        SELECT department_id${canViewDoctor ? ', doctor_id' : ''} FROM encounter_assignments
        WHERE encounter_id = pe.id
        ORDER BY id DESC
        LIMIT 1
      ) ea ON true
      LEFT JOIN departments d ON d.id = ea.department_id
      ${canViewDoctor ? 'LEFT JOIN doctors dr ON dr.id = ea.doctor_id' : ''}
      ${where}
      ORDER BY pe.updated_at DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `, [...params, limit, offset]);

    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 12. BILLING INFO for encounter
// ══════════════════════════════════════════════════════════════
router.get('/:id/billing', authenticate, async (req, res) => {
  try {
    const billingInfo = await billing.getEncounterBilling(req.params.id);
    if (!billingInfo) return res.json({ success: true, data: { invoice: null, items: [] } });
    res.json({ success: true, data: billingInfo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 13. CASHIER — Pending payment queue
// ══════════════════════════════════════════════════════════════
router.get('/cashier/pending', authenticate, authorize('cashier', 'admin', 'super_admin'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pe.*,
             p.first_name, p.last_name, p.phone,
             ta.priority, ta.chief_complaint,
             i.id AS invoice_id, i.total_amount, i.status AS invoice_status,
             COALESCE(paid.amount_paid, 0) AS amount_paid,
             i.total_amount - COALESCE(paid.amount_paid, 0) AS balance
      FROM patient_encounters pe
      JOIN patients p ON p.id = pe.patient_id
      LEFT JOIN LATERAL (
        SELECT * FROM triage_assessments WHERE encounter_id = pe.id ORDER BY assessed_at DESC NULLS LAST LIMIT 1
      ) ta ON true
      LEFT JOIN invoices i ON i.encounter_id = pe.id
      LEFT JOIN (
        SELECT invoice_id, SUM(amount) AS amount_paid
        FROM payments GROUP BY invoice_id
      ) paid ON paid.invoice_id = i.id
      WHERE UPPER(pe.status) IN ('BILLING_GENERATED', 'PAYMENT_PENDING')
        AND i.id IS NOT NULL
      ORDER BY
        CASE COALESCE(LOWER(ta.priority),'normal') WHEN 'emergency' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
        pe.updated_at ASC
    `);
    res.json({
      success: true,
      data: {
        encounters: result.rows.map(r => ({
          ...r,
          status: String(r.status || '').trim().toLowerCase()
        }))
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ══════════════════════════════════════════════════════════════
// 14. MARK ENCOUNTER PAID / COMPLETED
// ══════════════════════════════════════════════════════════════
router.post('/:id/mark-paid', authenticate, authorize('cashier', 'admin', 'super_admin'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const encRes = await client.query('SELECT id, patient_id, encounter_number FROM patient_encounters WHERE id = $1', [req.params.id]);
    await transitionStatus(client, req.params.id, 'PAID', req.user.id, 'Payment received by cashier');
    await client.query('COMMIT');

    const encRow = encRes?.rows?.[0];
    if (encRow) {
      resolvePatientSummary(encRow.patient_id).then((pat) => {
        const encLabel = encRow.encounter_number || `#${encRow.id}`;
        notifyPatientUser({
          patientId: encRow.patient_id,
          type: 'payment',
          title: 'Visit Payment Confirmed',
          message: `Payment for visit ${encLabel} has been settled.`,
          metadata: { encounter_id: encRow.id }
        }).catch(() => {});
        notifyRoles({
          roles: ['receptionist'],
          patientId: encRow.patient_id,
          type: 'payment',
          title: 'Patient Visit Paid',
          message: `${pat.name} (${encLabel}) invoice marked as paid by Cashier.`,
          metadata: { encounter_id: encRow.id },
          excludeUserId: req.user.id
        }).catch(() => {});
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Encounter marked as paid' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: 'Server error' });
  } finally { client.release(); }
});

module.exports = router;
