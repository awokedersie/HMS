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

jest.mock('../src/services/billingService', () => ({
  getEncounterBilling: jest.fn().mockResolvedValue({ invoice: { id: 10 }, items: [] })
}));

jest.mock('../src/services/socketService', () => ({
  init: jest.fn(),
  broadcast: jest.fn(),
  emitToUser: jest.fn()
}));

const app = require('../src/server');
const pool = require('../src/config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'hms_jwt_secret_alem_ketema_enat_2024_change_in_production';
const tokenFor = (role, id = 500) => jwt.sign({ id, email: `${role}@hospital.com`, role }, JWT_SECRET, { expiresIn: '1h' });

describe('Backend Security Enforcement (Clinical Isolation & Ownership)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.query.mockReset();
    pool.connect.mockReset();
    pool.connect.mockResolvedValue(mockClient);
    pool.query.mockResolvedValue({ rows: [] });
  });

  it('blocks receptionist from direct clinical endpoints (/diagnoses, /vitals, /prescriptions, /patients/:id/history)', async () => {
    const receptionistToken = tokenFor('receptionist', 101);

    const [diag, vit, rx, patHist] = await Promise.all([
      request(app).get('/api/diagnoses').set('Authorization', `Bearer ${receptionistToken}`),
      request(app).get('/api/vitals').set('Authorization', `Bearer ${receptionistToken}`),
      request(app).get('/api/prescriptions').set('Authorization', `Bearer ${receptionistToken}`),
      request(app).get('/api/patients/42/history').set('Authorization', `Bearer ${receptionistToken}`)
    ]);

    expect(diag.statusCode).toBe(403);
    expect(vit.statusCode).toBe(403);
    expect(rx.statusCode).toBe(403);
    expect(patHist.statusCode).toBe(403);
  });

  it('strips medical_history and allergies from GET /api/patients/:id for receptionist', async () => {
    const receptionistToken = tokenFor('receptionist', 101);
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 42,
        first_name: 'Abebe',
        last_name: 'Bikila',
        phone: '+251911223344',
        medical_history: 'Confidential HIV/Diabetes history',
        allergies: 'Penicillin'
      }]
    });

    const res = await request(app)
      .get('/api/patients/42')
      .set('Authorization', `Bearer ${receptionistToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.first_name).toBe('Abebe');
    expect(res.body.data.medical_history).toBeUndefined();
    expect(res.body.data.allergies).toBeUndefined();
  });

  it('redacts clinical encounter notes, diagnoses, prescriptions, and lab results on GET /api/encounters/:id for receptionist and opd_coordinator', async () => {
    const fullEncounter = {
      id: 701,
      encounter_number: 'ENC-701',
      patient_id: 42,
      encounter_type: 'outpatient',
      status: 'COMPLETED',
      first_name: 'Abebe',
      last_name: 'Bikila',
      phone: '+251911223344',
      department_id: 2,
      department_name: 'Internal Medicine',
      temperature: 37.2,
      priority: 'normal',
      chief_complaint: 'Mild fever',
      consultation_notes: 'Restricted doctor clinical note',
      diagnosis: 'Community Acquired Pneumonia',
      icd_code: 'J18.9',
      treatment_plan: 'Azithromycin 500mg'
    };

    // 1. Receptionist view
    const receptionistToken = tokenFor('receptionist', 101);
    pool.query
      .mockResolvedValueOnce({ rows: [fullEncounter] })
      .mockResolvedValueOnce({ rows: [{ id: 1, to_status: 'COMPLETED' }] });

    const recRes = await request(app)
      .get('/api/encounters/701')
      .set('Authorization', `Bearer ${receptionistToken}`);

    expect(recRes.statusCode).toBe(200);
    expect(recRes.body.data.encounter.encounter_number).toBe('ENC-701');
    expect(recRes.body.data.encounter.consultation_notes).toBeUndefined();
    expect(recRes.body.data.encounter.diagnosis).toBeUndefined();
    expect(recRes.body.data.encounter.temperature).toBeUndefined();
    expect(recRes.body.data.prescriptions).toEqual([]);
    expect(recRes.body.data.labTests).toEqual([]);

    // 2. OPD Coordinator view (operational + vitals allowed, consultation diagnosis/notes stripped)
    const opdToken = tokenFor('opd_coordinator', 882);
    pool.query
      .mockResolvedValueOnce({ rows: [fullEncounter] })
      .mockResolvedValueOnce({ rows: [{ id: 1, to_status: 'COMPLETED' }] });

    const opdRes = await request(app)
      .get('/api/encounters/701')
      .set('Authorization', `Bearer ${opdToken}`);

    expect(opdRes.statusCode).toBe(200);
    expect(opdRes.body.data.encounter.temperature).toBe(37.2);
    expect(opdRes.body.data.encounter.consultation_notes).toBeUndefined();
    expect(opdRes.body.data.encounter.diagnosis).toBeUndefined();
    expect(opdRes.body.data.prescriptions).toEqual([]);
  });

  it('prevents a patient from accessing another patient encounter or medical record (403)', async () => {
    const patientToken = tokenFor('patient', 999);
    pool.query.mockResolvedValueOnce({ rows: [{ id: 42, user_id: 111, first_name: 'Other' }] });

    const patRes = await request(app)
      .get('/api/patients/42')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(patRes.statusCode).toBe(403);

    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 42 }] })
      .mockResolvedValueOnce({ rows: [{ user_id: 111 }] });
    const encRes = await request(app)
      .get('/api/encounters/701')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(encRes.statusCode).toBe(403);
  });

  it('allows receptionist to access role-safe administrative Visit History endpoint', async () => {
    const receptionistToken = tokenFor('receptionist', 101);
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10,
        encounter_number: 'ENC-010',
        patient_id: 42,
        visit_date: '2026-12-10T09:00:00Z',
        visit_type: 'outpatient',
        department_name: 'General Medicine',
        status: 'completed'
      }]
    });

    const res = await request(app)
      .get('/api/encounters/patient/42/visit-history')
      .set('Authorization', `Bearer ${receptionistToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.visits).toHaveLength(1);
    expect(res.body.data.visits[0].department_name).toBe('General Medicine');
  });

  it('does not leak other doctors patients into GET /api/encounters/doctor-queue when a doctor has zero assigned encounters', async () => {
    const doctorToken = tokenFor('doctor', 4);

    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 1, department_id: 2 }] }) // Dr. Awoke Desta lookup
      .mockResolvedValueOnce({ rows: [] }); // 0 assigned encounters

    const res = await request(app)
      .get('/api/encounters/doctor-queue')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.encounters).toEqual([]);
    expect(pool.query).toHaveBeenCalledTimes(2);
  });
});
