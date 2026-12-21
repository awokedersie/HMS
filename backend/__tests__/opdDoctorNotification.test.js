const mockClient = {
  query: jest.fn(),
  release: jest.fn()
};

jest.mock('../src/config/database', () => ({
  query: jest.fn(),
  connect: jest.fn().mockResolvedValue(mockClient),
  on: jest.fn()
}));

jest.mock('../src/services/socketService', () => ({
  init: jest.fn(),
  broadcast: jest.fn(),
  emitToUser: jest.fn(),
  emitToRole: jest.fn()
}));

const pool = require('../src/config/database');
const socketService = require('../src/services/socketService');
const { notifyDoctorPatientAssigned } = require('../src/services/notificationService');
const { assignOrReassignEncounter } = require('../src/services/opdAssignmentService');

describe('OPD Coordinator -> Doctor Assignment Notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.connect.mockResolvedValue(mockClient);
  });

  it('persists an in-app notification row and emits notification:new to the assigned doctor userId', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ user_id: 55 }] }) // lookup doctor.user_id
      .mockResolvedValueOnce({ rows: [{ first_name: 'Azanaw', last_name: 'Nega' }] }) // patient name
      .mockResolvedValueOnce({
        rows: [
          {
            id: 901,
            user_id: 55,
            patient_id: 34,
            type: 'system',
            title: 'New Patient Assigned',
            message: 'Azanaw Nega has been assigned to your consultation queue (ENC-2026-01 · Token OPD-001 · Internal Medicine).',
            is_read: false
          }
        ]
      });

    const created = await notifyDoctorPatientAssigned({
      doctorId: 10,
      patientId: 34,
      encounterId: 701,
      encounterNumber: 'ENC-2026-01',
      departmentName: 'Internal Medicine',
      queueToken: 'OPD-001',
      action: 'assigned'
    });

    expect(created).toBeTruthy();
    expect(created.user_id).toBe(55);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      [
        55,
        34,
        'system',
        'New Patient Assigned',
        expect.stringContaining('Azanaw Nega'),
        'in_app'
      ]
    );
    expect(socketService.emitToUser).toHaveBeenCalledWith(
      55,
      'notification:new',
      expect.objectContaining({
        encounter_id: 701,
        patient_id: 34,
        department_name: 'Internal Medicine',
        queue_token: 'OPD-001',
        action: 'assigned'
      })
    );
  });

  it('triggers doctor notification and user-targeted socket event inside assignOrReassignEncounter', async () => {
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 701, patient_id: 34, encounter_number: 'ENC-701', status: 'WAITING_FOR_OPD_COORDINATOR' }] }) // encounter lock
      .mockResolvedValueOnce({ rows: [] }) // existing assignment check
      .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Internal Medicine', setting_active: true, max_active_patients_per_doctor: 10, queue_prefix: 'OPD' }] }) // dept check
      .mockResolvedValueOnce({ rows: [{ id: 10, user_id: 55, first_name: 'Selam', last_name: 'Bekele', department_id: 2, is_available: true, active_workload: 1, max_workload: 10, is_on_leave: false }] }) // doctor lock
      .mockResolvedValueOnce({}) // upsert encounter_assignments
      .mockResolvedValueOnce({ rows: [{ id: 1, action: 'assigned' }] }) // opd_assignment_history
      .mockResolvedValueOnce({ rows: [{ status: 'WAITING_FOR_OPD_COORDINATOR' }] }) // transition 1 select
      .mockResolvedValueOnce({}) // transition 1 update
      .mockResolvedValueOnce({}) // transition 1 history
      .mockResolvedValueOnce({ rows: [{ status: 'DEPARTMENT_ASSIGNED' }] }) // transition 2 select
      .mockResolvedValueOnce({}) // transition 2 update
      .mockResolvedValueOnce({}) // transition 2 history
      .mockResolvedValueOnce({ rows: [{ status: 'DOCTOR_ASSIGNED' }] }) // transition 3 select
      .mockResolvedValueOnce({}) // transition 3 update
      .mockResolvedValueOnce({}) // transition 3 history
      .mockResolvedValueOnce({ rows: [] }) // existing opd_queues
      .mockResolvedValueOnce({ rows: [{ next_num: 1 }] }) // token_number
      .mockResolvedValueOnce({}) // insert opd_queues
      .mockResolvedValueOnce({}) // opd_audit_logs
      .mockResolvedValueOnce({}); // COMMIT

    pool.query
      .mockResolvedValueOnce({ rows: [{ first_name: 'Azanaw', last_name: 'Nega' }] }) // patient lookup
      .mockResolvedValueOnce({
        rows: [
          {
            id: 902,
            user_id: 55,
            patient_id: 34,
            type: 'system',
            title: 'New Patient Assigned',
            message: 'Azanaw Nega has been assigned to your consultation queue (ENC-701 · Token OPD-001 · Internal Medicine).',
            is_read: false
          }
        ]
      });

    const result = await assignOrReassignEncounter({
      encounterId: 701,
      departmentId: 2,
      doctorId: 10,
      userId: 88
    });

    expect(result.status).toBe(200);
    expect(socketService.emitToUser).toHaveBeenCalledWith(
      55,
      'notification:new',
      expect.objectContaining({
        encounter_id: 701,
        patient_id: 34,
        queue_token: 'OPD-001'
      })
    );
    expect(socketService.broadcast).toHaveBeenCalledWith(
      'patient:assigned',
      expect.objectContaining({
        encounter_id: 701,
        doctor_id: 10,
        doctor_user_id: 55
      })
    );
  });
});
