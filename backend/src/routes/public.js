const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const crypto = require('crypto');
const pool = require('../config/database');
const validate = require('../middleware/validation');
const { handleAsync, sendSuccess, sendError } = require('../utils/response');

const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests submitted. Please wait a few minutes and try again.' }
});

// GET /api/public/overview - Verified PostgreSQL hospital profile & non-PHI summary metrics
router.get('/overview', handleAsync(async (req, res) => {
  const [cfgRes, countsRes] = await Promise.all([
    pool.query(
      `SELECT hospital_name_en, hospital_name_am, address_en, address_am, telephone
       FROM hospital_financial_config
       LIMIT 1`
    ).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM departments) AS departments_count,
        (SELECT COUNT(*)::int FROM doctors) AS doctors_count,
        (SELECT COUNT(*)::int FROM doctors WHERE is_available = true) AS available_doctors_count,
        (SELECT COUNT(*)::int FROM services WHERE is_active = true) AS active_services_count,
        (SELECT COUNT(*)::int FROM beds) AS beds_count
    `)
  ]);

  const cfg = cfgRes.rows[0] || {};
  const counts = countsRes.rows[0] || {};

  sendSuccess(res, {
    hospital: {
      nameEn: cfg.hospital_name_en || 'Alem Ketema Enat General Hospital',
      nameAm: cfg.hospital_name_am || 'አለም ከተማ እናት ጠቅላላ ሆስፒታል',
      shortName: 'AKEH',
      tagline: 'Better Healthcare. Healthier Community.',
      addressEn: cfg.address_en || 'Alem Ketema, Merhabete Woreda, North Shewa Zone, Amhara Region, Ethiopia',
      addressAm: cfg.address_am || 'ዓለም ከተማ፣ ሰሜን ሸዋ ዞን፣ አማራ ክልል፣ ኢትዮጵያ',
      telephone: cfg.telephone || '+251 58 226 0123 / +251 91 123 4567',
      email: process.env.HOSPITAL_CONTACT_EMAIL || 'info@alemketemaenat.et',
      hours: {
        outpatient: 'Mon – Sat: 8:00 AM – 8:00 PM',
        emergency: 'Emergency & Triage: 24/7'
      }
    },
    metrics: {
      departmentsCount: counts.departments_count || 0,
      doctorsCount: counts.doctors_count || 0,
      availableDoctorsCount: counts.available_doctors_count || 0,
      activeServicesCount: counts.active_services_count || 0,
      bedsCount: counts.beds_count || 0
    }
  });
}));

// GET /api/public/departments - Public department directory (non-PHI)
router.get('/departments', handleAsync(async (req, res) => {
  const result = await pool.query(
    `SELECT dep.id, dep.name, dep.description,
            TRIM(CONCAT(d.first_name, ' ', d.last_name)) AS head_doctor_name,
            COUNT(DISTINCT doc.id)::int AS doctor_count
     FROM departments dep
     LEFT JOIN doctors d ON d.id = dep.head_doctor_id
     LEFT JOIN doctors doc ON doc.department_id = dep.id
     GROUP BY dep.id, d.first_name, d.last_name
     ORDER BY dep.name ASC`
  );
  sendSuccess(res, { departments: result.rows });
}));

// GET /api/public/doctors - Public specialist directory (excludes private PII)
router.get('/doctors', handleAsync(async (req, res) => {
  const { department_id, search } = req.query;
  const params = [];
  const clauses = [];

  if (department_id) {
    params.push(parseInt(department_id, 10));
    clauses.push(`doc.department_id = $${params.length}`);
  }
  if (search && String(search).trim()) {
    params.push(`%${String(search).trim()}%`);
    const p = `$${params.length}`;
    clauses.push(`(
      doc.first_name ILIKE ${p}
      OR doc.last_name ILIKE ${p}
      OR (doc.first_name || ' ' || doc.last_name) ILIKE ${p}
      OR COALESCE(doc.specialization, '') ILIKE ${p}
      OR COALESCE(dep.name, '') ILIKE ${p}
    )`);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT doc.id, doc.first_name, doc.last_name, doc.specialization,
            doc.department_id, dep.name AS department_name,
            doc.qualification, doc.experience_years,
            doc.consultation_fee, doc.is_available,
            (u.profile_photo_updated_at IS NOT NULL) AS has_photo
     FROM doctors doc
     LEFT JOIN departments dep ON dep.id = doc.department_id
     LEFT JOIN users u ON u.id = doc.user_id
     ${whereSql}
     ORDER BY doc.is_available DESC, doc.first_name ASC, doc.last_name ASC`,
    params
  );

  sendSuccess(res, { doctors: result.rows });
}));

// GET /api/public/services - Public active hospital services catalog
router.get('/services', handleAsync(async (req, res) => {
  const { category } = req.query;
  const params = [];
  let categorySql = '';
  if (category) {
    params.push(String(category).trim());
    categorySql = `AND s.category = $1`;
  }

  const result = await pool.query(
    `SELECT s.id, s.name, s.category, s.description, s.unit_price, s.department_id,
            d.name AS department_name
     FROM services s
     LEFT JOIN departments d ON d.id = s.department_id
     WHERE s.is_active = true ${categorySql}
     ORDER BY s.category ASC, s.name ASC`,
    params
  );

  sendSuccess(res, { services: result.rows });
}));

// POST /api/public/appointments - Online Appointment Booking Request persisted to PostgreSQL
router.post(
  '/appointments',
  publicFormLimiter,
  [
    body('fullName').isString().trim().isLength({ min: 2, max: 140 }).withMessage('Full name is required'),
    body('phone').isString().trim().isLength({ min: 7, max: 35 }).withMessage('Valid phone number is required'),
    body('email').optional({ checkFalsy: true }).isEmail().withMessage('Valid email is required'),
    body('appointmentDate').isISO8601().withMessage('Valid appointment date is required'),
    body('preferredTime').optional().isString().trim().isLength({ max: 32 }),
    body('reason').isString().trim().isLength({ min: 3, max: 1000 }).withMessage('Please provide reason for visit')
  ],
  validate,
  handleAsync(async (req, res) => {
    const {
      fullName,
      patientId,
      phone,
      email,
      departmentId,
      doctorId,
      appointmentDate,
      preferredTime = '09:00 AM',
      reason
    } = req.body;

    const chosenDate = new Date(appointmentDate);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    if (isNaN(chosenDate.getTime()) || chosenDate < todayStart) {
      return sendError(res, 'Appointment date must be today or a future date', 400);
    }

    let validPatientId = null;
    if (patientId && /^\d+$/.test(String(patientId).replace(/^PAT-0*/i, ''))) {
      const pid = parseInt(String(patientId).replace(/^PAT-0*/i, ''), 10);
      const pRes = await pool.query('SELECT id FROM patients WHERE id = $1 LIMIT 1', [pid]);
      if (pRes.rows.length > 0) validPatientId = pid;
    }

    let validDepartmentId = null;
    if (departmentId) {
      const did = parseInt(departmentId, 10);
      if (Number.isInteger(did) && did > 0) {
        const dRes = await pool.query('SELECT id FROM departments WHERE id = $1 LIMIT 1', [did]);
        if (!dRes.rows.length) return sendError(res, 'Selected department was not found', 400);
        validDepartmentId = did;
      }
    }

    let validDoctorId = null;
    if (doctorId) {
      const docId = parseInt(doctorId, 10);
      if (Number.isInteger(docId) && docId > 0) {
        const docRes = await pool.query('SELECT id, is_available FROM doctors WHERE id = $1 LIMIT 1', [docId]);
        if (!docRes.rows.length) return sendError(res, 'Selected doctor was not found', 400);
        validDoctorId = docId;
      }
    }

    const dateCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const bookingReference = `AKEH-APT-${dateCompact}-${suffix}`;

    const insertRes = await pool.query(
      `INSERT INTO public_appointment_requests (
        booking_reference, full_name, patient_id, phone, email,
        department_id, doctor_id, appointment_date, preferred_time, reason, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending_confirmation')
      RETURNING id, booking_reference, full_name, appointment_date, preferred_time, status, created_at`,
      [
        bookingReference,
        fullName.trim(),
        validPatientId,
        phone.trim(),
        email ? email.trim() : null,
        validDepartmentId,
        validDoctorId,
        appointmentDate,
        preferredTime,
        reason.trim()
      ]
    );

    sendSuccess(res, {
      booking: insertRes.rows[0],
      message: 'Appointment request recorded. Reception will confirm your outpatient slot.'
    }, 'Appointment request submitted successfully', 201);
  })
);

// POST /api/public/contact - Public Contact Us Inquiry persisted to PostgreSQL
router.post(
  '/contact',
  publicFormLimiter,
  [
    body('fullName').isString().trim().isLength({ min: 2, max: 140 }).withMessage('Full name is required'),
    body('email').isEmail().withMessage('Valid email address is required'),
    body('phone').optional({ checkFalsy: true }).isString().trim().isLength({ max: 35 }),
    body('subject').isString().trim().isLength({ min: 2, max: 180 }).withMessage('Subject is required'),
    body('message').isString().trim().isLength({ min: 5, max: 2000 }).withMessage('Message must be at least 5 characters')
  ],
  validate,
  handleAsync(async (req, res) => {
    const { fullName, email, phone, subject, message } = req.body;
    const dateCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const ticketNumber = `AKEH-MSG-${dateCompact}-${suffix}`;

    const insertRes = await pool.query(
      `INSERT INTO public_contact_messages (
        ticket_number, full_name, email, phone, subject, message, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'unread')
      RETURNING id, ticket_number, full_name, subject, status, created_at`,
      [ticketNumber, fullName.trim(), email.trim(), phone ? phone.trim() : null, subject.trim(), message.trim()]
    );

    sendSuccess(res, {
      inquiry: insertRes.rows[0]
    }, 'Your message has been delivered to Alem Ketema Enat General Hospital.', 201);
  })
);

module.exports = router;
