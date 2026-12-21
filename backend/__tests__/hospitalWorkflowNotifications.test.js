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
  emitToUser: jest.fn(),
  emitToRole: jest.fn()
}));

jest.mock('../src/services/billingService', () => ({
  getOrCreateInvoice: jest.fn().mockResolvedValue({ id: 101 }),
  createBillingItem: jest.fn().mockResolvedValue({ id: 201 }),
  billConsultation: jest.fn().mockResolvedValue({ id: 301 }),
  billLabOrder: jest.fn().mockResolvedValue({ alreadyExisted: false, invoice: { id: 102 } }),
  billPrescription: jest.fn().mockResolvedValue({ alreadyExisted: false, invoice: { id: 103 } }),
  getEncounterBilling: jest.fn().mockResolvedValue({ invoice: { id: 101 }, items: [] })
}));

const app = require('../src/server');
const pool = require('../src/config/database');
const socketService = require('../src/services/socketService');
const { notifyRoles, processNotificationQueue } = require('../src/services/notificationService');

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';
const tokenFor = (role, id = 101) =>
  jwt.sign({ id, email: `${role}@hospital.et`, role }, JWT_SECRET, { expiresIn: '1h' });

const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

describe('Hospital-Wide Workflow Notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.connect.mockResolvedValue(mockClient);
    pool.query.mockResolvedValue({ rows: [] });
    mockClient.query.mockResolvedValue({ rows: [] });
  });

  it('notifyRoles persists notification rows and emits notification:new + role refresh', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 31, role: 'nurse' }, { id: 32, role: 'nurse' }] })
      .mockResolvedValueOnce({
        rows: [{ id: 801, user_id: 31, patient_id: 12, type: 'system', title: 'New Patient Sent to Triage', message: 'Test' }]
      })
      .mockResolvedValueOnce({
        rows: [{ id: 802, user_id: 32, patient_id: 12, type: 'system', title: 'New Patient Sent to Triage', message: 'Test' }]
      });

    const created = await notifyRoles({
      roles: ['nurse'],
      patientId: 12,
      type: 'system',
      title: 'New Patient Sent to Triage',
      message: 'Azanaw Nega sent to triage.'
    });

    expect(created).toHaveLength(2);
    expect(socketService.emitToUser).toHaveBeenCalledWith(31, 'notification:new', expect.any(Object));
    expect(socketService.emitToUser).toHaveBeenCalledWith(32, 'notification:new', expect.any(Object));
    expect(socketService.emitToRole).toHaveBeenCalledWith('nurse', 'opd-queue-update', expect.any(Object));
  });

  it('Receptionist send-to-triage notifies nurse role in DB and via Socket.IO', async () => {
    const receptionistToken = tokenFor('receptionist', 10);

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 34, encounter_number: 'ENC-2026-0701', status: 'REGISTERED' }] }) // select enc
      .mockResolvedValueOnce({ rows: [{ status: 'REGISTERED' }] }) // transition select
      .mockResolvedValueOnce({}) // update status
      .mockResolvedValueOnce({}) // insert workflow_status_history
      .mockResolvedValueOnce({}); // COMMIT

    pool.query.mockImplementation((sql) => {
      const text = String(sql);
      if (text.includes('FROM patients WHERE id')) {
        return Promise.resolve({ rows: [{ id: 34, user_id: 500, first_name: 'Azanaw', last_name: 'Nega' }] });
      }
      if (text.includes('FROM users')) {
        return Promise.resolve({ rows: [{ id: 22, role: 'nurse' }] });
      }
      if (text.includes('INSERT INTO notifications')) {
        return Promise.resolve({
          rows: [{
            id: 910,
            user_id: 22,
            patient_id: 34,
            type: 'system',
            title: 'New Patient Sent to Triage',
            message: 'Azanaw Nega (ENC-2026-0701) was sent from Reception and is waiting for Triage & Vitals.'
          }]
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const res = await request(app)
      .post('/api/encounters/701/send-to-triage')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send();

    expect(res.statusCode).toBe(200);
    await flushPromises();
    await flushPromises();

    expect(socketService.emitToUser).toHaveBeenCalledWith(
      22,
      'notification:new',
      expect.objectContaining({
        notification: expect.objectContaining({
          title: 'New Patient Sent to Triage',
          user_id: 22
        })
      })
    );
  });

  it('Nurse vitals completion notifies OPD Coordinator role in DB and via Socket.IO', async () => {
    const nurseToken = tokenFor('nurse', 22);

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 702, patient_id: 34, encounter_number: 'ENC-2026-0702', status: 'WAITING_FOR_VITALS' }] }) // enc check
      .mockResolvedValueOnce({}) // INSERT vitals
      .mockResolvedValueOnce({}) // UPDATE triage_assessments
      .mockResolvedValueOnce({ rows: [{ status: 'WAITING_FOR_VITALS' }] }) // transition 1 select
      .mockResolvedValueOnce({}) // transition 1 update
      .mockResolvedValueOnce({}) // transition 1 history
      .mockResolvedValueOnce({ rows: [{ status: 'VITALS_COMPLETED' }] }) // transition 2 select
      .mockResolvedValueOnce({}) // transition 2 update
      .mockResolvedValueOnce({}) // transition 2 history
      .mockResolvedValueOnce({}); // COMMIT

    pool.query.mockImplementation((sql) => {
      const text = String(sql);
      if (text.includes('FROM patients WHERE id')) {
        return Promise.resolve({ rows: [{ id: 34, user_id: 500, first_name: 'Azanaw', last_name: 'Nega' }] });
      }
      if (text.includes('FROM users')) {
        return Promise.resolve({ rows: [{ id: 44, role: 'opd_coordinator' }] });
      }
      if (text.includes('INSERT INTO notifications')) {
        return Promise.resolve({
          rows: [{
            id: 911,
            user_id: 44,
            patient_id: 34,
            type: 'system',
            title: 'Vitals Completed — Ready for OPD Assignment',
            message: 'Azanaw Nega (ENC-2026-0702) vitals recorded and dispatched to OPD Coordinator queue.'
          }]
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const res = await request(app)
      .post('/api/encounters/702/vitals')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({
        temperature: 36.8,
        blood_pressure_systolic: 118,
        blood_pressure_diastolic: 76,
        heart_rate: 78,
        respiratory_rate: 16,
        oxygen_saturation: 98
      });

    expect(res.statusCode).toBe(200);
    await flushPromises();
    await flushPromises();

    expect(socketService.emitToUser).toHaveBeenCalledWith(
      44,
      'notification:new',
      expect.objectContaining({
        notification: expect.objectContaining({
          title: 'Vitals Completed — Ready for OPD Assignment',
          user_id: 44
        })
      })
    );
  });

  it('Doctor ordering a lab test notifies Lab Technician role with notification:new', async () => {
    const doctorToken = tokenFor('doctor', 55);

    pool.query.mockImplementation((sql) => {
      const text = String(sql);
      if (text.includes('SELECT id FROM doctors')) {
        return Promise.resolve({ rows: [{ id: 10 }] });
      }
      if (text.includes('INSERT INTO lab_tests')) {
        return Promise.resolve({ rows: [{ id: 300, patient_id: 34, test_name: 'CBC', status: 'pending' }] });
      }
      if (text.includes('FROM patients WHERE id')) {
        return Promise.resolve({ rows: [{ id: 34, user_id: 500, first_name: 'Azanaw', last_name: 'Nega' }] });
      }
      if (text.includes('FROM users')) {
        if (text.includes('lab_technician')) {
          return Promise.resolve({ rows: [{ id: 61, role: 'lab_technician' }] });
        }
        return Promise.resolve({ rows: [{ id: 61, role: 'lab_technician' }] });
      }
      if (text.includes('INSERT INTO notifications')) {
        return Promise.resolve({
          rows: [{
            id: 912,
            user_id: 61,
            patient_id: 34,
            type: 'lab_result',
            title: 'New Lab Order Received',
            message: 'CBC ordered for Azanaw Nega (Priority: urgent).'
          }]
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const res = await request(app)
      .post('/api/lab-tests')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        patient_id: 34,
        test_name: 'CBC',
        test_type: 'Hematology',
        priority: 'urgent'
      });

    expect(res.statusCode).toBe(201);
    expect(socketService.emitToUser).toHaveBeenCalledWith(
      61,
      'notification:new',
      expect.objectContaining({
        notification: expect.objectContaining({
          title: 'New Lab Order Received',
          user_id: 61
        })
      })
    );
  });

  it('serializes concurrent processNotificationQueue calls with FOR UPDATE SKIP LOCKED so an item is delivered once', async () => {
    let delivered = false;
    mockClient.query.mockImplementation(async (sql) => {
      const text = String(sql).trim().toUpperCase();
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
        return { rows: [] };
      }
      if (text.includes('FOR UPDATE SKIP LOCKED')) {
        return delivered
          ? { rows: [] }
          : {
              rows: [
                {
                  id: 1,
                  channel: 'sms',
                  recipient_phone: '+251912345678',
                  message_content: 'Appointment confirmed',
                  attempts: 0,
                  max_attempts: 3
                }
              ]
            };
      }
      if (text.startsWith('UPDATE NOTIFICATION_QUEUE')) {
        delivered = true;
        return { rows: [{ id: 1 }] };
      }
      return { rows: [] };
    });

    await Promise.all([
      processNotificationQueue({ batchSize: 10 }),
      processNotificationQueue({ batchSize: 10 })
    ]);

    const updates = mockClient.query.mock.calls.filter(([sql]) =>
      String(sql).trim().toUpperCase().startsWith('UPDATE NOTIFICATION_QUEUE')
    );
    expect(updates).toHaveLength(1);
  });
});
