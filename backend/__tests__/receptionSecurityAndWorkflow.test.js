const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockClient = {
  query: jest.fn(),
  release: jest.fn()
};

jest.mock('../src/config/database', () => ({
  query: jest.fn().mockResolvedValue({ rows: [{ count: 1 }] }),
  connect: jest.fn().mockResolvedValue(mockClient),
  on: jest.fn()
}));

jest.mock('../src/services/billingService', () => ({
  getOrCreateInvoice: jest.fn().mockResolvedValue({ id: 101, total_amount: 50 }),
  createBillingItem: jest.fn().mockResolvedValue({ id: 201 }),
  billConsultation: jest.fn().mockResolvedValue({ id: 301 }),
  getEncounterBilling: jest.fn().mockResolvedValue({ invoice: { id: 101 }, items: [] })
}));

jest.mock('../src/services/socketService', () => ({
  init: jest.fn(),
  broadcast: jest.fn(),
  emitToUser: jest.fn()
}));

const app = require('../src/server');
const pool = require('../src/config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const tokenFor = (role, id = 201) =>
  jwt.sign({ id, email: `${role}@hospital.com`, role }, JWT_SECRET, { expiresIn: '1h' });

describe('Reception Security & Workflow Safeguards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.query.mockReset();
    mockClient.query.mockReset();
    pool.connect.mockResolvedValue(mockClient);
    pool.query.mockResolvedValue({ rows: [{ count: 1 }] });
    mockClient.query.mockResolvedValue({ rows: [] });
  });

  describe('1. Double Submission & Duplicate Patient Prevention', () => {
    test('rejects duplicate patient registration with 409 and matching duplicates payload', async () => {
      const receptionistToken = tokenFor('receptionist', 201);

      pool.query.mockResolvedValueOnce({ rows: [] }); // email check

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // pg_advisory_xact_lock
        .mockResolvedValueOnce({
          rows: [{
            id: 55,
            first_name: 'Meron',
            last_name: 'Tadesse',
            date_of_birth: '1993-06-15',
            gender: 'female',
            phone: '+251911554433',
            insurance_number: null,
            created_at: new Date()
          }]
        }) // findDuplicatePatients match
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/patients')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .set('X-Idempotency-Key', `dup-patient-${Date.now()}`)
        .send({
          firstName: 'Meron',
          lastName: 'Tadesse',
          dateOfBirth: '1993-06-15',
          gender: 'female',
          phone: '0911554433'
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('DUPLICATE_PATIENT');
      expect(res.body.message).toContain('Meron Tadesse');
      expect(res.body.data.duplicates[0].mrn).toBe('PAT-0055');
    });

    test('prevents double submission with identical X-Idempotency-Key after registration succeeds', async () => {
      const receptionistToken = tokenFor('receptionist', 202);
      const idemKey = `patient-idem-${Date.now()}`;
      const mockPatient = {
        id: 77,
        first_name: 'Dawit',
        last_name: 'Mekonnen',
        gender: 'male',
        date_of_birth: '1991-03-10',
        phone: '+251912345678',
        email: 'dawit.test@example.com'
      };

      pool.query
        .mockResolvedValueOnce({ rows: [] }) // email check
        .mockResolvedValue({ rows: [] }); // audit_logs insert

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // pg_advisory_xact_lock
        .mockResolvedValueOnce({ rows: [] }) // findDuplicatePatients
        .mockResolvedValueOnce({ rows: [{ id: 801 }] }) // insert user
        .mockResolvedValueOnce({ rows: [mockPatient] }) // insert patient
        .mockResolvedValueOnce({ rows: [{ ...mockPatient, user_id: 801 }] }) // QR patient lookup
        .mockResolvedValueOnce({ rows: [] }) // existing QR
        .mockResolvedValueOnce({ rows: [] }) // deactivate expired
        .mockResolvedValueOnce({ rows: [{ id: 901, token: 'b'.repeat(43), created_at: new Date(), expires_at: null }] }) // insert QR
        .mockResolvedValueOnce({ rows: [] }) // QR audit log
        .mockResolvedValueOnce({ rows: [{ id: 301, total_amount: 50, status: 'pending' }] }) // auto invoice
        .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // invoice item
        .mockResolvedValueOnce({ rows: [{ id: 401, patient_id: 77, status: 'registered' }] }) // initial encounter
        .mockResolvedValueOnce({}) // update encounter_number
        .mockResolvedValueOnce({}) // update invoice encounter_id
        .mockResolvedValueOnce({}) // workflow_status_history
        .mockResolvedValueOnce({}); // COMMIT

      const first = await request(app)
        .post('/api/patients')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .set('X-Idempotency-Key', idemKey)
        .send({
          firstName: 'Dawit',
          lastName: 'Mekonnen',
          dateOfBirth: '1991-03-10',
          gender: 'male',
          phone: '+251912345678',
          email: 'dawit.test@example.com'
        });

      expect(first.statusCode).toBe(201);

      const second = await request(app)
        .post('/api/patients')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .set('X-Idempotency-Key', idemKey)
        .send({
          firstName: 'Dawit',
          lastName: 'Mekonnen',
          dateOfBirth: '1991-03-10',
          gender: 'male',
          phone: '+251912345678',
          email: 'dawit.test@example.com'
        });

      expect(second.statusCode).toBe(409);
      expect(second.body.code).toBe('DUPLICATE_SUBMISSION');
      expect(second.body.message).toContain('Duplicate submission prevented');

      const auditCall = pool.query.mock.calls.find(
        ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO audit_logs')
      );
      expect(auditCall).toBeDefined();
      expect(auditCall[1][1]).toBe('PATIENT_REGISTERED');
      expect(auditCall[1][2]).toBe('patient');
      expect(auditCall[1][3]).toBe(77);
    });
  });

  describe('2. Concurrent Check-in & Duplicate Triage Handoff', () => {
    test('blocks concurrent/duplicate visit creation with 409 when active encounter exists', async () => {
      const receptionistToken = tokenFor('receptionist', 203);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 42, first_name: 'Abebe', last_name: 'Bikila' }] }) // SELECT ... FOR UPDATE
        .mockResolvedValueOnce({
          rows: [{
            id: 701,
            encounter_number: 'ENC-20261219-0701',
            encounter_type: 'outpatient',
            status: 'waiting_for_triage',
            created_at: new Date()
          }]
        }) // active check
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/encounters')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ patient_id: 42, encounter_type: 'outpatient' });

      expect(res.statusCode).toBe(409);
      expect(res.body.code).toBe('DUPLICATE_ACTIVE_ENCOUNTER');
      expect(res.body.message).toContain('ENC-20261219-0701');
      expect(res.body.data.existingEncounter.id).toBe(701);
    });

    test('blocks duplicate send-to-triage handoff with 409 when already in triage', async () => {
      const receptionistToken = tokenFor('receptionist', 203);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            id: 701,
            patient_id: 42,
            encounter_number: 'ENC-20261219-0701',
            status: 'WAITING_FOR_TRIAGE'
          }]
        }) // FOR UPDATE
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/encounters/701/send-to-triage')
        .set('Authorization', `Bearer ${receptionistToken}`);

      expect(res.statusCode).toBe(409);
      expect(res.body.code).toBe('ALREADY_IN_TRIAGE');
      expect(res.body.message).toContain('already been sent to triage');
    });
  });

  describe('3. Audit Logs for Edit, Check-in, Triage Handoff & Cancellation', () => {
    test('records PATIENT_UPDATED audit log with before/after diff', async () => {
      const receptionistToken = tokenFor('receptionist', 204);
      const oldPatient = { id: 42, first_name: 'Abebe', last_name: 'Bikila', phone: '+251911000001' };
      const updatedPatient = { ...oldPatient, phone: '+251911000099' };

      pool.query
        .mockResolvedValueOnce({ rows: [oldPatient] }) // SELECT existing
        .mockResolvedValueOnce({ rows: [updatedPatient] }) // UPDATE RETURNING
        .mockResolvedValueOnce({ rows: [] }); // audit_logs INSERT

      const res = await request(app)
        .put('/api/patients/42')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ phone: '+251911000099' });

      expect(res.statusCode).toBe(200);
      const auditCall = pool.query.mock.calls.find(
        ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO audit_logs')
      );
      expect(auditCall).toBeDefined();
      expect(auditCall[1][1]).toBe('PATIENT_UPDATED');
      expect(auditCall[1][3]).toBe(42);
      expect(JSON.parse(auditCall[1][4])).toEqual({ phone: '+251911000001' });
      expect(JSON.parse(auditCall[1][5])).toEqual({ phone: '+251911000099' });
    });

    test('records ENCOUNTER_CANCELLED audit log and blocks receptionist from cancelling in_consultation visit', async () => {
      const receptionistToken = tokenFor('receptionist', 205);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 702, patient_id: 42, encounter_number: 'ENC-20261219-0702', status: 'WAITING_FOR_TRIAGE' }]
        }) // FOR UPDATE
        .mockResolvedValueOnce({ rows: [{ status: 'WAITING_FOR_TRIAGE' }] }) // transitionStatus current
        .mockResolvedValueOnce({}) // UPDATE status
        .mockResolvedValueOnce({}) // workflow_status_history
        .mockResolvedValueOnce({}) // UPDATE opd_queues
        .mockResolvedValueOnce({}); // COMMIT

      pool.query.mockResolvedValue({ rows: [] });

      const okRes = await request(app)
        .post('/api/encounters/702/cancel')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ reason: 'Patient left before triage' });

      expect(okRes.statusCode).toBe(200);
      expect(okRes.body.data.status).toBe('cancelled');

      const cancelAudit = pool.query.mock.calls.find(
        ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO audit_logs')
      );
      expect(cancelAudit).toBeDefined();
      expect(cancelAudit[1][1]).toBe('ENCOUNTER_CANCELLED');
      expect(cancelAudit[1][2]).toBe('encounter');
      expect(cancelAudit[1][3]).toBe(702);

      // Blocked when already IN_CONSULTATION
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 703, patient_id: 42, encounter_number: 'ENC-20261219-0703', status: 'IN_CONSULTATION' }]
        }) // FOR UPDATE
        .mockResolvedValueOnce({}); // ROLLBACK

      const blockedRes = await request(app)
        .post('/api/encounters/703/cancel')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ reason: 'Mistake' });

      expect(blockedRes.statusCode).toBe(403);
    });

    test('records APPOINTMENT_CANCELLED audit log via middleware', async () => {
      const receptionistToken = tokenFor('receptionist', 206);
      const appt = { id: 88, patient_id: 42, doctor_id: 5, status: 'scheduled', notes: '' };

      pool.query
        .mockResolvedValueOnce({ rows: [appt] }) // SELECT appointment
        .mockResolvedValueOnce({ rows: [{ ...appt, status: 'cancelled' }] }) // UPDATE appointment
        .mockResolvedValueOnce({ rows: [] }) // notifyAppointmentPatient
        .mockResolvedValue({ rows: [] }); // auditLog middleware

      const res = await request(app)
        .put('/api/appointments/88/cancel')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ reason: 'Patient rescheduled' });

      expect(res.statusCode).toBe(200);
      await new Promise((r) => setTimeout(r, 20));

      const apptAudit = pool.query.mock.calls.find(
        ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO audit_logs')
      );
      expect(apptAudit).toBeDefined();
      expect(apptAudit[1][1]).toBe('APPOINTMENT_CANCELLED');
      expect(apptAudit[1][2]).toBe('appointment');
      expect(apptAudit[1][3]).toBe(88);
    });
  });
});
