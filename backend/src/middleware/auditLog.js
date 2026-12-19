const pool = require('../config/database');

const auditLog = async (req, res, next) => {
  // Store original json and end methods
  const originalJson = res.json;
  const originalEnd = res.end;

  // Intercept response to log after it's sent
  res.json = function(data) {
    res.locals.responseData = data;
    return originalJson.call(this, data);
  };

  res.end = function(chunk, encoding) {
    if (res.statusCode >= 200 && res.statusCode < 300 && req.method !== 'GET') {
      logAuditEntry(req, res).catch(err => {
        console.error('Failed to log audit entry:', err);
      });
    }
    return originalEnd.call(this, chunk, encoding);
  };

  next();
};

async function logAuditEntry(req, res) {
  try {
    if (res.locals && res.locals.auditLogged) return;
    const user = req.user;
    if (!user) return;

    const action = getActionFromRequest(req);
    const requestPath = `${req.baseUrl}${req.path}`;
    if (requestPath === '/api/patients/scan' || requestPath.startsWith('/api/patients/') && requestPath.includes('/qr')) {
      return;
    }

    const entityType = getEntityTypeFromPath(requestPath);
    const entityId = getEntityIdFromRequest(req, res);

    // Only log important actions
    const importantActions = [
      'CREATE', 'UPDATE', 'DELETE', 'PAYMENT', 'REFUND',
      'DISPENSE', 'PRESCRIBE', 'ORDER', 'REGISTER', 'ADMIT',
      'CHECK_IN', 'HANDOFF', 'CANCEL', 'BOOK', 'RESCHEDULE'
    ];

    if (!importantActions.some(a => action.includes(a))) {
      return;
    }

    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        user.id,
        action,
        entityType,
        entityId,
        entityType === 'patient'
          ? JSON.stringify({ operation: action })
          : req.body ? JSON.stringify(req.body) : null,
        entityType === 'patient'
          ? JSON.stringify({ patient_id: entityId, success: true })
          : res.locals.responseData ? JSON.stringify(res.locals.responseData) : null,
        req.ip || req.connection.remoteAddress,
        req.get('user-agent')
      ]
    );
  } catch (error) {
    console.error('Audit log error:', error);
    // Don't throw error to avoid breaking the main request
  }
}

function getActionFromRequest(req) {
  const method = req.method;
  const path = `${req.baseUrl}${req.path}`;

  if (path === '/api/patients/scan') return 'PATIENT_QR_SCAN';
  if (path.startsWith('/api/patients/') && path.includes('/qr')) return 'PATIENT_QR_IDENTITY';
  
  if (method === 'POST') {
    if (path.includes('/payments')) return 'PAYMENT_CREATED';
    if (path.includes('/invoices')) return 'INVOICE_CREATED';
    if (path.includes('/patients')) return 'PATIENT_REGISTERED';
    if (path.includes('/encounters') && path.includes('/send-to-triage')) return 'TRIAGE_HANDOFF';
    if (path.includes('/encounters') && path.includes('/cancel')) return 'ENCOUNTER_CANCELLED';
    if (path.includes('/encounters')) return 'ENCOUNTER_CHECK_IN';
    if (path.includes('/appointments')) return 'APPOINTMENT_BOOKED';
    if (path.includes('/prescriptions')) return 'PRESCRIPTION_CREATED';
    if (path.includes('/lab-tests')) return 'LAB_TEST_ORDERED';
    if (path.includes('/admissions')) return 'PATIENT_ADMITTED';
    return 'CREATE';
  }
  
  if (method === 'PUT' || method === 'PATCH') {
    if (path.includes('/payments')) return 'PAYMENT_UPDATED';
    if (path.includes('/invoices')) return 'INVOICE_UPDATED';
    if (path.includes('/patients')) return 'PATIENT_UPDATED';
    if (path.includes('/appointments') && path.includes('/cancel')) return 'APPOINTMENT_CANCELLED';
    if (path.includes('/appointments') && path.includes('/reschedule')) return 'APPOINTMENT_RESCHEDULED';
    if (path.includes('/appointments')) return 'APPOINTMENT_UPDATED';
    if (path.includes('/prescriptions')) return 'PRESCRIPTION_UPDATED';
    if (path.includes('/lab-tests')) return 'LAB_TEST_UPDATED';
    return 'UPDATE';
  }
  
  if (method === 'DELETE') {
    if (path.includes('/payments')) return 'PAYMENT_DELETED';
    if (path.includes('/invoices')) return 'INVOICE_DELETED';
    if (path.includes('/patients')) return 'PATIENT_DELETED';
    return 'DELETE';
  }
  
  return 'UNKNOWN';
}

function getEntityTypeFromPath(path) {
  if (path.includes('/payments')) return 'payment';
  if (path.includes('/invoices')) return 'invoice';
  if (path.includes('/patients')) return 'patient';
  if (path.includes('/prescriptions')) return 'prescription';
  if (path.includes('/lab-tests')) return 'lab_test';
  if (path.includes('/encounters')) return 'encounter';
  if (path.includes('/admissions')) return 'admission';
  if (path.includes('/appointments')) return 'appointment';
  if (path.includes('/opd')) return 'opd_queue';
  if (path.includes('/users')) return 'user';
  return 'unknown';
}

function getEntityIdFromRequest(req, res) {
  // Try to get ID from URL params
  if (req.params && req.params.id) return parseInt(req.params.id, 10) || null;
  if (req.params && req.params.receiptNumber) return req.params.receiptNumber;
  
  // Try to get ID from request body
  if (req.body && req.body.id) return parseInt(req.body.id, 10) || null;
  if (req.body && req.body.invoice_id) return parseInt(req.body.invoice_id, 10) || null;
  if (req.body && req.body.patient_id) return parseInt(req.body.patient_id, 10) || null;

  // Fallback to created entity ID in response payload (e.g. POST creations)
  const respData = res?.locals?.responseData?.data || res?.locals?.responseData;
  const candidate = respData?.id ?? respData?.patient?.id ?? respData?.encounter?.id ?? respData?.appointment?.id;
  if (candidate !== undefined && candidate !== null && Number.isFinite(Number(candidate))) {
    return Number(candidate);
  }
  
  return null;
}

module.exports = auditLog;