import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import VitalsPage from '../pages/VitalsPage';
import api from '../services/api';

const mockRefetchHistory = vi.fn().mockResolvedValue({});
const mockCreateVital = vi.fn().mockResolvedValue({ data: { success: true } });

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="vitals-trend-chart">{children}</div>
  ),
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 7, firstName: 'Tigist', lastName: 'Haile', role: 'nurse' },
  }),
}));

vi.mock('../hooks/useRoleAccess', () => ({
  useRoleAccess: () => ({
    can: () => true,
  }),
}));

vi.mock('../hooks/useApi', () => ({
  useVitals: () => ({
    data: [
      {
        id: 101,
        patient_id: 34,
        patient_name: 'Azanaw Nega',
        nurse_name: 'Tigist Haile',
        recorded_at: new Date().toISOString(),
        temperature: 36.8,
        blood_pressure_systolic: 118,
        blood_pressure_diastolic: 76,
        heart_rate: 78,
        respiratory_rate: 16,
        oxygen_saturation: 98,
        weight: 68,
        height: 174,
        blood_glucose: 5.2,
        pain_score: 0,
        bmi: 22.5,
        notes: '',
      },
    ],
    isLoading: false,
    refetch: mockRefetchHistory,
  }),
  useCreateVital: () => ({ mutateAsync: mockCreateVital }),
  useUpdateVital: () => ({ mutateAsync: vi.fn() }),
  useDeleteVital: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../components/WristbandScannerModal', () => ({
  default: () => null,
}));

describe('VitalsPage (Nurse Vital Signs & Triage Queue UI)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/encounters/vitals-queue') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              encounters: [
                {
                  id: 18,
                  encounter_number: 'ENC-20261221-0018',
                  patient_id: 34,
                  first_name: 'Azanaw',
                  last_name: 'Nega',
                  date_of_birth: '1994-05-10',
                  gender: 'Male',
                  status: 'waiting_for_vitals',
                  priority: 'normal',
                  visit_type: 'outpatient',
                  chief_complaint: 'Routine checkup',
                  created_at: new Date().toISOString(),
                },
              ],
            },
          },
        });
      }
      if (url.startsWith('/encounters/triage-queue')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              encounters: [
                {
                  id: 18,
                  encounter_number: 'ENC-20261221-0018',
                  patient_id: 34,
                  first_name: 'Azanaw',
                  last_name: 'Nega',
                  date_of_birth: '1994-05-10',
                  gender: 'Male',
                  status: 'waiting_for_vitals',
                  priority: 'normal',
                  visit_type: 'outpatient',
                  chief_complaint: 'Routine checkup',
                  created_at: new Date().toISOString(),
                },
                {
                  id: 19,
                  encounter_number: 'ENC-20261221-0019',
                  patient_id: 35,
                  first_name: 'Aster',
                  last_name: 'Bedaso',
                  date_of_birth: '1998-02-14',
                  gender: 'Female',
                  status: 'in_triage',
                  priority: 'urgent',
                  visit_type: 'outpatient',
                  chief_complaint: 'Headache',
                  created_at: new Date().toISOString(),
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });
    (api.post as any).mockResolvedValue({
      data: { success: true, message: 'Vitals recorded successfully.' },
    });
  });

  it('renders header, 4 KPI cards, 7-column Awaiting Vitals Queue table, Vitals Trend, and Quick Info', async () => {
    render(
      <MemoryRouter>
        <VitalsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Patient Vitals & Clinical Measurements')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /scan qr/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('Awaiting Vitals Queue (2)').length).toBeGreaterThanOrEqual(2);
    });

    expect(screen.getByText("Today's Checked In")).toBeInTheDocument();
    expect(screen.getByText('Waiting for Triage')).toBeInTheDocument();
    expect(screen.getAllByText('In Triage').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Completed Today')).toBeInTheDocument();

    expect(screen.getByText('Azanaw Nega')).toBeInTheDocument();
    expect(screen.getByText('PAT-00034')).toBeInTheDocument();
    expect(screen.getByText('Aster Bedaso')).toBeInTheDocument();
    expect(screen.getByText('PAT-00035')).toBeInTheDocument();
    expect(screen.getByLabelText(/filter by/i)).toBeInTheDocument();

    expect(screen.getByText('Vitals Trend')).toBeInTheDocument();
    expect(screen.getByTestId('vitals-trend-chart')).toBeInTheDocument();
    expect(screen.getByText('Quick Info')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /manual record/i })).not.toBeInTheDocument();
  });

  it('opens Record Vitals modal from queue row and submits vitals to encounter endpoint', async () => {
    render(
      <MemoryRouter>
        <VitalsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Azanaw Nega')).toBeInTheDocument();
    });

    const recordButtons = screen.getAllByRole('button', { name: /record vitals/i });
    await userEvent.click(recordButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Record Vitals for Azanaw Nega')).toBeInTheDocument();
    });

    await userEvent.type(screen.getByLabelText(/systolic bp/i), '120');
    await userEvent.type(screen.getByLabelText(/diastolic bp/i), '80');
    await userEvent.type(screen.getByLabelText(/heart rate/i), '78');
    await userEvent.type(screen.getByLabelText(/temperature/i), '36.8');
    await userEvent.type(screen.getByLabelText(/respiratory rate/i), '16');
    await userEvent.type(screen.getByLabelText(/oxygen|spo/i), '98');

    await userEvent.click(screen.getByRole('button', { name: /complete vitals & forward/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/encounters/18/vitals',
        expect.objectContaining({
          blood_pressure_systolic: 120,
          blood_pressure_diastolic: 80,
          heart_rate: 78,
          temperature: 36.8,
          respiratory_rate: 16,
          oxygen_saturation: 98,
        })
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /vitals history & records/i }));
    expect(
      screen.getByText(/every vital measurement is saved as a separate timestamped clinical record/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit vitals record/i })).not.toBeInTheDocument();
  });
});
