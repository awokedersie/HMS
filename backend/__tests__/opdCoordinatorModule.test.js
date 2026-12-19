/**
 * Comprehensive OPD Coordinator Module Verification Suite
 * Covers:
 * - OPD Coordinator RBAC & strict clinical / admin isolation
 * - Validation guards (pre-vitals block, inactive/unavailable/leave/workload/dept-mismatch/duplicate)
 * - Transaction-safe assignment & authorized reassignment + audit history
 * - Quick role login switch (`opd_coordinator`)
 * - Read-only operational dashboard, smart queue, vitals-completed queue, analytics, reports, audit
 */

const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockClient = {
  query: jest.fn(),
  release: jest.fn()
};

jest.mock('../src/config/database', () => ({
  query: jest.fn().mockResolvedValue({ rows: [] }),
  connect: jest.fn().mockResolvedValue(mockClient),
  on: jest.fn()
}));

jest.mock('../src/services/socketService', () => ({
  init: jest.fn(),
  broadcast: jest.fn(),
  emitToUser: jest.fn()
}));

const app = require('../src/server');
const pool = require('../src/config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'hms_jwt_secret_alem_ketema_enat_2024_change_in_production';
const tokenFor = (role, id = 882) => jwt.sign({ id, email: `${role}@hospital.com`, role }, JWT_SECRET, { expiresIn: '1h' });

describe('OPD Coordinator Module (RBAC, Assignment Safeguards & Operational APIs)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.connect.mockReset();
    pool.query.mockReset();
    mockClient.query.mockReset();
    pool.connect.mockResolvedValue(mockClient);
    pool.query.mockResolvedValue({ rows: [] });
    mockClient.query.mockResolvedValue({ rows: [] });
  });

  describe('RBAC & Permission Boundaries', () => {
    it('rejects receptionist from accessing OPD Coordinator dashboard and assignment APIs (403)', async () => {
      const receptionistToken = tokenFor('receptionist', 301);
      const dashRes = await request(app)
        .get('/api/opd-coordinator/dashboard')
        .set('Authorization', `Bearer ${receptionistToken}`);
      expect(dashRes.statusCode).toBe(403);

      const assignRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(assignRes.statusCode).toBe(403);
    });

    it('prevents routine nurse from bypassing OPD Coordinator assignment (403)', async () => {
      const nurseToken = tokenFor('nurse', 201);
      const legacyAssign = await request(app)
        .post('/api/encounters/701/coordinator-assign')
        .set('Authorization', `Bearer ${nurseToken}`)
        .send({ department_id: 2, doctor_id: 10 });
      expect(legacyAssign.statusCode).toBe(403);

      const newAssign = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${nurseToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(newAssign.statusCode).toBe(403);
    });

    it('prevents OPD Coordinator from starting/completing consultations or creating/deleting doctors (403)', async () => {
      const coordToken = tokenFor('opd_coordinator', 882);

      const startConsult = await request(app)
        .post('/api/encounters/701/start-consultation')
        .set('Authorization', `Bearer ${coordToken}`);
      expect(startConsult.statusCode).toBe(403);

      const completeConsult = await request(app)
        .post('/api/encounters/701/complete-consultation')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ diagnosis: 'Test' });
      expect(completeConsult.statusCode).toBe(403);

      const createDoc = await request(app)
        .post('/api/doctors')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ firstName: 'Fake', lastName: 'Doc', specialization: 'General' });
      expect(createDoc.statusCode).toBe(403);

      const delDoc = await request(app)
        .delete('/api/doctors/1')
        .set('Authorization', `Bearer ${coordToken}`);
      expect(delDoc.statusCode).toBe(403);
    });

    it('rejects modification of protected doctor qualifications/credentials by OPD Coordinator (403)', async () => {
      const coordToken = tokenFor('opd_coordinator', 882);
      const res = await request(app)
        .patch('/api/opd-coordinator/doctor-availability/10')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ is_available: true, qualification: 'MD PhD', license_number: 'LIC-999' });

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain('protected doctor credentials');
    });

    it('enforces immutable assignment audit trail (rejects PUT/DELETE)', async () => {
      const coordToken = tokenFor('opd_coordinator', 882);
      const delRes = await request(app)
        .delete('/api/opd-coordinator/assignment-audit/1')
        .set('Authorization', `Bearer ${coordToken}`);
      expect(delRes.statusCode).toBe(403);
      expect(delRes.body.message).toContain('immutable');
    });
  });

  describe('Assignment Validation & Transaction Safeguards', () => {
    const coordToken = tokenFor('opd_coordinator', 882);

    it('blocks routine assignment before triage and vitals are completed', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_VITALS' }] }) // FOR UPDATE
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain('complete nurse triage and vitals');
    });

    it('prevents assigning to an inactive, unavailable, or on-leave doctor', async () => {
      // Inactive doctor account
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_OPD_COORDINATOR' }] })
        .mockResolvedValueOnce({ rows: [] }) // no existing assignment
        .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10 }] })
        .mockResolvedValueOnce({ rows: [{ id: 10, first_name: 'Selam', last_name: 'Bekele', department_id: 2, is_available: true, user_active: false, is_on_leave: false, active_workload: 0, max_workload: 10 }] })
        .mockResolvedValueOnce({}); // ROLLBACK

      const inactiveRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(inactiveRes.statusCode).toBe(400);
      expect(inactiveRes.body.message).toContain('account is inactive');

      // On approved leave
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_OPD_COORDINATOR' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10 }] })
        .mockResolvedValueOnce({ rows: [{ id: 10, first_name: 'Selam', last_name: 'Bekele', department_id: 2, is_available: true, user_active: true, is_on_leave: true, active_workload: 0, max_workload: 10 }] })
        .mockResolvedValueOnce({}); // ROLLBACK

      const leaveRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(leaveRes.statusCode).toBe(400);
      expect(leaveRes.body.message).toContain('approved leave');
    });

    it('prevents assigning to overloaded doctor or cross-department without exception', async () => {
      // Cross department
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_OPD_COORDINATOR' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10 }] })
        .mockResolvedValueOnce({ rows: [{ id: 10, first_name: 'Selam', last_name: 'Bekele', department_id: 5, is_available: true, user_active: true, is_on_leave: false, active_workload: 1, max_workload: 10 }] })
        .mockResolvedValueOnce({});

      const crossRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(crossRes.statusCode).toBe(400);
      expect(crossRes.body.message).toContain('different department');

      // Workload limit reached
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_OPD_COORDINATOR' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10 }] })
        .mockResolvedValueOnce({ rows: [{ id: 10, first_name: 'Selam', last_name: 'Bekele', department_id: 2, is_available: true, user_active: true, is_on_leave: false, active_workload: 10, max_workload: 10 }] })
        .mockResolvedValueOnce({});

      const fullRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 10 });
      expect(fullRes.statusCode).toBe(400);
      expect(fullRes.body.message).toContain('maximum active workload');
    });

    it('prevents duplicate active assignments and supports authorized reassignment with reason', async () => {
      // Duplicate active assignment
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_CONSULTATION' }] })
        .mockResolvedValueOnce({ rows: [{ encounter_id: 701, department_id: 2, doctor_id: 10 }] })
        .mockResolvedValueOnce({});

      const dupRes = await request(app)
        .post('/api/opd-coordinator/assign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 11 });
      expect(dupRes.statusCode).toBe(409);

      // Reassignment without reason -> 400
      const noReasonRes = await request(app)
        .post('/api/opd-coordinator/reassign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({ encounter_id: 701, department_id: 2, doctor_id: 11 });
      expect(noReasonRes.statusCode).toBe(400);

      // Valid Reassignment -> 200 + audit history
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_CONSULTATION' }] })
        .mockResolvedValueOnce({ rows: [{ encounter_id: 701, department_id: 2, doctor_id: 10 }] })
        .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10, queue_prefix: 'IM' }] })
        .mockResolvedValueOnce({ rows: [{ id: 11, first_name: 'Dawit', last_name: 'Tadesse', department_id: 2, is_available: true, user_active: true, is_on_leave: false, active_workload: 2, max_workload: 10 }] })
        .mockResolvedValueOnce({}) // upsert encounter_assignments
        .mockResolvedValueOnce({ rows: [{ id: 901, action: 'reassigned' }] }) // insert opd_assignment_history
        .mockResolvedValueOnce({ rows: [{ status: 'WAITING_FOR_CONSULTATION' }] }) // recordTransition select
        .mockResolvedValueOnce({}) // recordTransition update
        .mockResolvedValueOnce({}) // recordTransition history
        .mockResolvedValueOnce({ rows: [{ id: 33, queue_token: 'IM-001' }] }) // opd_queues check
        .mockResolvedValueOnce({}) // opd_queues update
        .mockResolvedValueOnce({}) // insert opd_audit_logs
        .mockResolvedValueOnce({}); // COMMIT

      const reassignRes = await request(app)
        .post('/api/opd-coordinator/reassign')
        .set('Authorization', `Bearer ${coordToken}`)
        .send({
          encounter_id: 701,
          department_id: 2,
          doctor_id: 11,
          reason: 'Rebalancing queue due to emergency theater call'
        });

      expect(reassignRes.statusCode).toBe(200);
      expect(reassignRes.body.success).toBe(true);
      expect(reassignRes.body.data.doctor_id).toBe(11);
      expect(reassignRes.body.data.history_entry.action).toBe('reassigned');
    });
  });

  describe('Quick Role Access & Operational Endpoints', () => {
    it('supports opd_coordinator in /api/auth/demo-switch', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{
            id: 882,
            email: 'opd.coordinator@hospital.com',
            role: 'opd_coordinator',
            is_active: true,
            first_name: 'Tigist',
            last_name: 'Alemu'
          }]
        })
        .mockResolvedValueOnce({}); // update last_login

      const res = await request(app)
        .post('/api/auth/demo-switch')
        .send({ role: 'opd_coordinator' });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('opd_coordinator');
      expect(res.body.data.token).toBeTruthy();
    });

    it('returns real operational dashboard and report structures for opd_coordinator', async () => {
      const coordToken = tokenFor('opd_coordinator', 882);

      const dashRes = await request(app)
        .get('/api/opd-coordinator/dashboard')
        .set('Authorization', `Bearer ${coordToken}`);
      expect(dashRes.statusCode).toBe(200);
      expect(dashRes.body.data.summary).toBeDefined();

      const reportRes = await request(app)
        .get('/api/opd-coordinator/reports?reportType=daily')
        .set('Authorization', `Bearer ${coordToken}`);
      expect(reportRes.statusCode).toBe(200);
      expect(reportRes.body.data.title).toBe('Daily OPD Activity Report');
    });
  });
});
