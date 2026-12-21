const pool = require('../config/database');
const { sendSuccess, sendError, handleAsync } = require('../utils/response');
const notificationService = require('../services/notificationService');
const {
  claimIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey
} = require('../utils/idempotency');

const getPatientIdForUser = async (userId) => {
  const result = await pool.query('SELECT id FROM patients WHERE user_id = $1', [userId]);
  return result.rows[0]?.id || null;
};

const canAccessAppointment = async (appointment, user) => {
  if (['super_admin', 'admin', 'receptionist', 'hospital_manager'].includes(user.role)) return true;
  if (user.role === 'patient') return (await getPatientIdForUser(user.id)) === appointment.patient_id;
  if (user.role === 'doctor') {
    const result = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [user.id]);
    return result.rows[0]?.id === appointment.doctor_id;
  }
  return false;
};

const socketService = require('../services/socketService');
const notifyAppointmentPatient = async (appointment, title, message) => {
  try {
    const res = await pool.query(
      `INSERT INTO notifications (user_id, patient_id, type, title, message, channel)
       SELECT p.user_id, p.id, 'appointment', $1, $2, 'in_app'
       FROM patients p WHERE p.id = $3 AND p.user_id IS NOT NULL
       RETURNING *`,
      [title, message, appointment.patient_id]
    );
    const notif = res?.rows?.[0];
    if (notif && notif.user_id) {
      socketService.emitToUser(notif.user_id, 'notification:new', {
        notification: notif,
        appointment_id: appointment.id,
        patient_id: appointment.patient_id
      });
    }
  } catch (err) {
    console.warn('Appointment in-app notification skipped:', err.message);
  }
};

const notifyAppointmentDoctorAndStaff = async (appointment, title, message, actorUser) => {
  try {
    if (appointment.doctor_id) {
      const docRes = await pool.query('SELECT user_id FROM doctors WHERE id = $1 LIMIT 1', [appointment.doctor_id]);
      const docUserId = docRes?.rows?.[0]?.user_id;
      if (docUserId && Number(docUserId) !== Number(actorUser?.id)) {
        await notificationService.notifyUsers({
          userIds: [docUserId],
          patientId: appointment.patient_id,
          type: 'appointment',
          title,
          message,
          metadata: { appointment_id: appointment.id }
        });
      }
    }
    if (actorUser?.role === 'patient') {
      await notificationService.notifyRoles({
        roles: ['receptionist'],
        patientId: appointment.patient_id,
        type: 'appointment',
        title,
        message,
        metadata: { appointment_id: appointment.id },
        excludeUserId: actorUser?.id
      });
    }
  } catch (err) {
    console.warn('Appointment doctor/staff notification skipped:', err.message);
  }
};

const getAllAppointments = handleAsync(async (req, res) => {
  const { patientId, doctorId, date, status } = req.query;

  let query = `
    SELECT a.*,
      p.first_name || ' ' || p.last_name AS patient_name,
      p.phone AS patient_phone,
      d.first_name || ' ' || d.last_name AS doctor_name,
      d.specialization AS doctor_specialization
    FROM appointments a
    JOIN patients p ON a.patient_id = p.id
    JOIN doctors d ON a.doctor_id = d.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  // Patients can only see their own appointments
  if (req.user.role === 'patient') {
    const patRes = await pool.query('SELECT id FROM patients WHERE user_id = $1', [req.user.id]);
    if (!patRes.rows.length) return sendSuccess(res, { appointments: [] });
    paramCount++;
    query += ` AND a.patient_id = $${paramCount}`;
    params.push(patRes.rows[0].id);
  } else if (req.user.role === 'doctor') {
    const docRes = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);
    if (docRes.rows.length) {
      paramCount++;
      query += ` AND a.doctor_id = $${paramCount}`;
      params.push(docRes.rows[0].id);
    }
  } else {
    if (patientId) {
      paramCount++;
      query += ` AND a.patient_id = $${paramCount}`;
      params.push(patientId);
    }
    if (doctorId) {
      paramCount++;
      query += ` AND a.doctor_id = $${paramCount}`;
      params.push(doctorId);
    }
  }

  if (date) {
    paramCount++;
    query += ` AND DATE(a.appointment_date) = $${paramCount}`;
    params.push(date);
  }

  if (status) {
    paramCount++;
    query += ` AND a.status = $${paramCount}`;
    params.push(status);
  }

  const result = await pool.query(query + ' ORDER BY a.appointment_date DESC', params);
  sendSuccess(res, { appointments: result.rows });
});

const getAppointmentById = handleAsync(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    `SELECT a.*,
      p.first_name || ' ' || p.last_name AS patient_name,
      d.first_name || ' ' || d.last_name AS doctor_name
     FROM appointments a
     JOIN patients p ON a.patient_id = p.id
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return sendError(res, 'Appointment not found', 404);
  }

  if (!(await canAccessAppointment(result.rows[0], req.user))) {
    return sendError(res, 'You are not allowed to access this appointment', 403);
  }

  sendSuccess(res, result.rows[0]);
});

const bookAppointment = handleAsync(async (req, res) => {
  let { patientId, doctorId, appointmentDate, reason, notes, idempotency_key } = req.body;

  if (req.user.role === 'patient') {
    patientId = await getPatientIdForUser(req.user.id);
    if (!patientId) return sendError(res, 'Patient profile not found', 403);
  }

  if (!patientId || !doctorId || !appointmentDate) {
    return sendError(res, 'patientId, doctorId, and appointmentDate are required', 400);
  }

  const effectiveIdemKey = req.get('X-Idempotency-Key') || idempotency_key || null;
  const idem = claimIdempotencyKey('appt_book', req.user?.id, effectiveIdemKey);
  if (idem.conflict) {
    return res.status(409).json({
      success: false,
      code: idem.reason === 'in_progress' ? 'SUBMISSION_IN_PROGRESS' : 'DUPLICATE_SUBMISSION',
      message:
        idem.reason === 'in_progress'
          ? 'Appointment booking is already in progress. Please wait.'
          : 'Duplicate submission prevented: this appointment was already booked.',
      data: idem.data || undefined
    });
  }

  try {
    // Check the doctor exists and is available
    const doctorCheck = await pool.query(
      'SELECT id, is_available FROM doctors WHERE id = $1',
      [doctorId]
    );
    if (!doctorCheck.rows.length) {
      releaseIdempotencyKey(idem.compositeKey);
      return sendError(res, 'Doctor not found', 404);
    }
    if (!doctorCheck.rows[0].is_available) {
      releaseIdempotencyKey(idem.compositeKey);
      return sendError(res, 'Doctor is not currently available for appointments', 409);
    }

    // Prevent conflicting appointments for the same doctor within 20 minutes (Section 3)
    const conflictCheck = await pool.query(
      `SELECT id, appointment_date FROM appointments
       WHERE doctor_id = $1
         AND status NOT IN ('cancelled', 'no_show')
         AND ABS(EXTRACT(EPOCH FROM (appointment_date - $2::timestamp))) < 1200`,
      [doctorId, appointmentDate]
    );
    if (conflictCheck.rows.length) {
      releaseIdempotencyKey(idem.compositeKey);
      return sendError(res, 'Doctor already has an appointment scheduled near this time slot. Please select another time.', 409);
    }

    const result = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, reason, notes)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [patientId, doctorId, appointmentDate, reason, notes || null]
    );

    completeIdempotencyKey(idem.compositeKey, result.rows[0]);
    await notifyAppointmentPatient(result.rows[0], 'Appointment booked', `Your appointment is scheduled for ${new Date(appointmentDate).toLocaleString()}.`);
    notifyAppointmentDoctorAndStaff(result.rows[0], 'New Appointment Scheduled', `Appointment scheduled for ${new Date(appointmentDate).toLocaleString()}.`, req.user).catch(() => {});
    notificationService.sendAppointmentNotification(result.rows[0], 'appointment_booked').catch(e => console.error('Notification dispatch error:', e.message));

    sendSuccess(res, result.rows[0], 'Appointment booked successfully', 201);
  } catch (err) {
    releaseIdempotencyKey(idem.compositeKey);
    throw err;
  }
});

const rescheduleAppointment = handleAsync(async (req, res) => {
  const { id } = req.params;
  const { newDate, reason } = req.body;

  if (!newDate) {
    return sendError(res, 'newDate is required', 400);
  }

  // Verify the appointment exists and is reschedulable
  const existing = await pool.query('SELECT * FROM appointments WHERE id = $1', [id]);
  if (!existing.rows.length) {
    return sendError(res, 'Appointment not found', 404);
  }
  if (!(await canAccessAppointment(existing.rows[0], req.user))) {
    return sendError(res, 'You are not allowed to reschedule this appointment', 403);
  }
  if (existing.rows[0].status === 'cancelled' || existing.rows[0].status === 'completed') {
    return sendError(res, `Cannot reschedule a ${existing.rows[0].status} appointment`, 400);
  }

  // Prevent conflicting appointments for the same doctor within 20 minutes (Section 3)
  const conflictCheck = await pool.query(
    `SELECT id, appointment_date FROM appointments
     WHERE doctor_id = $1
       AND id != $2
       AND status NOT IN ('cancelled', 'no_show')
       AND ABS(EXTRACT(EPOCH FROM (appointment_date - $3::timestamp))) < 1200`,
    [existing.rows[0].doctor_id, id, newDate]
  );
  if (conflictCheck.rows.length) {
    return sendError(res, 'Doctor already has an appointment scheduled near this time slot. Please select another time.', 409);
  }

  const rescheduleNote = reason ? ` | Rescheduled: ${reason}` : ' | Rescheduled';
  const updatedNotes = (existing.rows[0].notes || '') + rescheduleNote;

  const result = await pool.query(
    `UPDATE appointments
     SET appointment_date = $1, status = 'rescheduled', notes = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3 RETURNING *`,
    [newDate, updatedNotes, id]
  );

  await notifyAppointmentPatient(result.rows[0], 'Appointment rescheduled', `Your appointment has been moved to ${new Date(newDate).toLocaleString()}.`);
  notifyAppointmentDoctorAndStaff(result.rows[0], 'Appointment Rescheduled', `Appointment moved to ${new Date(newDate).toLocaleString()}.`, req.user).catch(() => {});
  notificationService.sendAppointmentNotification(result.rows[0], 'appointment_rescheduled').catch(e => console.error('Notification dispatch error:', e.message));

  sendSuccess(res, result.rows[0], 'Appointment rescheduled successfully');
});

const cancelAppointment = handleAsync(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const existing = await pool.query('SELECT * FROM appointments WHERE id = $1', [id]);
  if (!existing.rows.length) {
    return sendError(res, 'Appointment not found', 404);
  }
  if (!(await canAccessAppointment(existing.rows[0], req.user))) {
    return sendError(res, 'You are not allowed to cancel this appointment', 403);
  }
  if (existing.rows[0].status === 'cancelled') {
    return sendError(res, 'Appointment is already cancelled', 400);
  }
  if (existing.rows[0].status === 'completed') {
    return sendError(res, 'Cannot cancel a completed appointment', 400);
  }

  const cancelNote = reason ? ` | Cancelled: ${reason}` : ' | Cancelled';
  const updatedNotes = (existing.rows[0].notes || '') + cancelNote;

  const result = await pool.query(
    `UPDATE appointments
     SET status = 'cancelled', notes = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 RETURNING *`,
    [updatedNotes, id]
  );

  await notifyAppointmentPatient(result.rows[0], 'Appointment cancelled', 'Your appointment has been cancelled. Please contact reception if you need a new time.');
  notifyAppointmentDoctorAndStaff(result.rows[0], 'Appointment Cancelled', 'An appointment has been cancelled.', req.user).catch(() => {});
  notificationService.sendAppointmentNotification(result.rows[0], 'appointment_cancelled').catch(e => console.error('Notification dispatch error:', e.message));

  sendSuccess(res, result.rows[0], 'Appointment cancelled successfully');
});

const getAvailableSlots = handleAsync(async (req, res) => {
  const { doctorId, date } = req.query;

  if (!doctorId || !date) {
    return sendError(res, 'doctorId and date are required', 400);
  }

  const bookedSlots = await pool.query(
    `SELECT EXTRACT(HOUR FROM appointment_date) AS hour,
            EXTRACT(MINUTE FROM appointment_date) AS minute
     FROM appointments
     WHERE doctor_id = $1 AND DATE(appointment_date) = $2 AND status != 'cancelled'`,
    [doctorId, date]
  );

  const allSlots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
                    '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];

  const bookedTimes = bookedSlots.rows.map(slot => {
    const hour = String(Math.floor(slot.hour)).padStart(2, '0');
    const minute = String(Math.floor(slot.minute)).padStart(2, '0');
    return `${hour}:${minute}`;
  });

  const availableSlots = allSlots.filter(slot => !bookedTimes.includes(slot));

  sendSuccess(res, { availableSlots, bookedSlots: bookedTimes });
});

module.exports = {
  getAllAppointments,
  getAppointmentById,
  bookAppointment,
  rescheduleAppointment,
  cancelAppointment,
  getAvailableSlots
};
