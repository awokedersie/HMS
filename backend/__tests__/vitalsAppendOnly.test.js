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
  getOrCreateInvoice: jest.fn().mockResolvedValue({ id: 101 }),
  createBillingItem: jest.fn().mockResolvedValue({ id: 201 }),
  billConsultation: jest.fn().mockResolvedValue({ id: 301 }),
  getEncounterBilling: jest.fn().mockResolvedValue({ invoice: { id: 101 }, items: [] })
}));

jest.mock('../src/services/socketService', () => ({
  init: jest.fn(),
  broadcast: jest.fn(),
  emitToUser: jest.fn(),
  emitToRole: jest.fn()
}));

const app = require('../src/server');
const pool = require('../src/config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const tokenFor = (role, id = 201) =>
  jwt.sign({ id, email: `${role}@hospital.com`, role }, JWT_SECRET, { expiresIn: '1h' });

describe('Vitals Append-Only Timestamped Persistence (No Overwrite)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.connect.mockResolvedValue(mockClient);
    pool.query.mockResolvedValue({ rows: [] });
    mockClient.query.mockResolvedValue({ rows: [] });
  });

  it('POST /api/vitals inserts a new timestamped record and returns 201', async () => {
    const nurseToken = tokenFor('nurse', 201);
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 12 }] }) // nurse lookup
      .mockResolvedValueOnce({
        rows: [
          {
            id: 501,
            patient_id: 34,
            nurse_id: 12,
            temperature: 36.9,
            heart_rate: 76,
            recorded_at: '2026-12-21T15:05:00.000Z'
          }
        ]
      });

    const res = await request(app)
      .post('/api/vitals')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({
        patient_id: 34,
        temperature: 36.9,
        heart_rate: 76
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.vital.id).toBe(501);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO vitals'),
      expect.any(Array)
    );
    const sqlCalls = pool.query.mock.calls.map((c) => String(c[0]));
    expect(sqlCalls.some((sql) => /UPDATE\s+vitals/i.test(sql))).toBe(false);
  });

  it('PUT /api/vitals/:id never runs UPDATE vitals and instead appends a new timestamped record', async () => {
    const nurseToken = tokenFor('nurse', 201);
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 501, patient_id: 34, encounter_id: 18 }] }) // existing check
      .mockResolvedValueOnce({ rows: [{ id: 12 }] }) // nurse lookup
      .mockResolvedValueOnce({
        rows: [
          {
            id: 502,
            patient_id: 34,
            encounter_id: 18,
            nurse_id: 12,
            temperature: 37.4,
            heart_rate: 84,
            recorded_at: '2026-12-21T15:10:00.000Z'
          }
        ]
      });

    const res = await request(app)
      .put('/api/vitals/501')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({
        temperature: 37.4,
        heart_rate: 84
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.vital.id).toBe(502);
    expect(res.body.data.preserved_previous_id).toBe(501);
    const sqlCalls = pool.query.mock.calls.map((c) => String(c[0]));
    expect(sqlCalls.some((sql) => /UPDATE\s+vitals/i.test(sql))).toBe(false);
    expect(sqlCalls.some((sql) => /INSERT INTO vitals[\s\S]*recorded_at[\s\S]*NOW\(\)/i.test(sql))).toBe(true);
  });

  it('POST /api/encounters/:id/vitals appends a new timestamped vital row even when patient is already waiting for consultation', async () => {
    const nurseToken = tokenFor('nurse', 201);
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42, status: 'WAITING_FOR_CONSULTATION' }] }) // enc check
      .mockResolvedValueOnce({}) // INSERT INTO vitals (... recorded_at NOW())
      .mockResolvedValueOnce({}) // UPDATE triage_assessments
      .mockResolvedValueOnce({}); // COMMIT (no workflow status regression!)

    const res = await request(app)
      .post('/api/encounters/701/vitals')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({
        temperature: 37.8,
        heart_rate: 92,
        blood_pressure_systolic: 122,
        blood_pressure_diastolic: 80,
        pain_score: 2
      });

    expect(res.statusCode).toBe(200);
    const clientSqlCalls = mockClient.query.mock.calls.map((c) => String(c[0]));
    expect(clientSqlCalls.some((sql) => /INSERT INTO vitals[\s\S]*recorded_at[\s\S]*NOW\(\)/i.test(sql))).toBe(true);
    expect(clientSqlCalls.some((sql) => /UPDATE\s+vitals/i.test(sql))).toBe(false);
    expect(clientSqlCalls.some((sql) => /WAITING_FOR_OPD_COORDINATOR/i.test(sql))).toBe(false);
  });
});
