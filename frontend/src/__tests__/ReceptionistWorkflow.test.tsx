import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ReceptionistWorkflow from '../pages/ReceptionistWorkflow';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

import api from '../services/api';

describe('ReceptionistWorkflow (Patient Intake - Visit Management UI)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const todayIso = new Date().toISOString();
    const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const mockGet = api.get as unknown as ReturnType<typeof vi.fn>;
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/patients')) {
        return Promise.resolve({
          data: {
            data: {
              patients: [
                {
                  id: 21,
                  mrn: 'PAT-00021',
                  first_name: 'Awoke',
                  last_name: 'Derssie',
                  date_of_birth: '1962-05-10',
                  gender: 'male',
                  phone: '+251 911 234 567',
                  encounter_count: 3,
                  last_encounter_at: '2026-12-19T10:15:00Z',
                  active_encounter_id: null,
                  active_encounter_number: null,
                  active_encounter_status: null,
                },
                {
                  id: 34,
                  mrn: 'PAT-00034',
                  first_name: 'Azanaw',
                  last_name: 'Nega',
                  date_of_birth: '1994-03-14',
                  gender: 'female',
                  phone: '+251 912 345 678',
                  encounter_count: 1,
                  last_encounter_at: todayIso,
                  active_encounter_id: 102,
                  active_encounter_number: 'ENC-20261221-0018',
                  active_encounter_status: 'waiting_for_triage',
                },
                {
                  id: 241,
                  mrn: 'PAT-0241',
                  first_name: 'Birhanu',
                  last_name: 'Ayele',
                  date_of_birth: '1962-01-01',
                  gender: 'male',
                  blood_type: 'O+',
                  phone: '+251 96 789 0123',
                  encounter_count: 3,
                  last_encounter_at: '2026-12-19T10:15:00Z',
                  active_encounter_id: null,
                  active_encounter_number: null,
                  active_encounter_status: null,
                },
              ],
            },
          },
        });
      }
      if (url.includes('/visit-history')) {
        return Promise.resolve({ data: { data: { visits: [] } } });
      }
      if (url.startsWith('/encounters')) {
        return Promise.resolve({
          data: {
            data: {
              encounters: [
                {
                  id: 101,
                  encounter_number: 'ENC-20261221-0019',
                  patient_id: 21,
                  encounter_type: 'outpatient',
                  status: 'in_triage',
                  first_name: 'Awoke',
                  last_name: 'Derssie',
                  mrn: 'PAT-00021',
                  date_of_birth: '1962-05-10',
                  gender: 'male',
                  created_at: todayIso,
                },
                {
                  id: 102,
                  encounter_number: 'ENC-20261221-0018',
                  patient_id: 34,
                  encounter_type: 'follow_up',
                  status: 'waiting_for_triage',
                  first_name: 'Azanaw',
                  last_name: 'Nega',
                  mrn: 'PAT-00034',
                  date_of_birth: '1994-03-14',
                  gender: 'female',
                  created_at: todayIso,
                },
                {
                  id: 99,
                  encounter_number: 'ENC-20261220-0005',
                  patient_id: 21,
                  encounter_type: 'outpatient',
                  status: 'completed',
                  first_name: 'Awoke',
                  last_name: 'Derssie',
                  mrn: 'PAT-00021',
                  created_at: yesterdayIso,
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { invoices: [] } } });
    });
  });

  it('renders header, 4 KPI cards, 5 status pills, date filters, and 6-column Visit Management table', async () => {
    render(
      <MemoryRouter>
        <ReceptionistWorkflow />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Patient Intake' })).toBeInTheDocument();
    expect(screen.getByText('Manage patient visits, check-ins, and triage handoffs.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /scan qr/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Awoke Derssie')).toBeInTheDocument();
    });

    // 4 KPI Cards
    expect(screen.getByText("Today's Visits")).toBeInTheDocument();
    expect(screen.getByText('Waiting for Triage')).toBeInTheDocument();
    expect(screen.getAllByText('In Progress').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Completed Today')).toBeInTheDocument();

    // 5 Status Filter Pills
    expect(screen.getByRole('tab', { name: /all visits \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /waiting triage \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /in progress \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /completed \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /cancelled \(0\)/i })).toBeInTheDocument();

    // Search & Date Pills
    expect(screen.getByPlaceholderText(/search patient, patient id, or encounter id/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^yesterday$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /this week/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /custom/i })).toBeInTheDocument();

    // Visit Management Table & Actions
    expect(screen.getByText('Visit Management')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start new visit/i })).toBeInTheDocument();
    expect(screen.getByText('Encounter ID')).toBeInTheDocument();
    expect(screen.getByText('Visit Type')).toBeInTheDocument();
    expect(screen.getByText('Check-in Time')).toBeInTheDocument();
    expect(screen.getByText('ENC-20261221-0019')).toBeInTheDocument();
    expect(screen.getByText('ENC-20261221-0018')).toBeInTheDocument();
    expect(screen.getByText('Follow-up')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^view$/i }).length).toBe(2);
  });

  it('filters visits by status pill and date range pill', async () => {
    render(
      <MemoryRouter>
        <ReceptionistWorkflow />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('ENC-20261221-0019')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: /waiting triage \(1\)/i }));
    expect(screen.queryByText('ENC-20261221-0019')).not.toBeInTheDocument();
    expect(screen.getByText('ENC-20261221-0018')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /all visits/i }));
    await userEvent.click(screen.getByRole('button', { name: /^yesterday$/i }));

    await waitFor(() => {
      expect(screen.getByText('ENC-20261220-0005')).toBeInTheDocument();
    });
    expect(screen.queryByText('ENC-20261221-0019')).not.toBeInTheDocument();
  });

  it('opens Start New Visit modal, selects existing patient, and sends selected acuity to triage', async () => {
    const mockPost = api.post as unknown as ReturnType<typeof vi.fn>;
    mockPost.mockImplementation((url: string) => {
      if (url === '/encounters') {
        return Promise.resolve({
          data: { data: { encounter: { id: 902, encounter_number: 'ENC-20261221-0020' } } },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    render(
      <MemoryRouter>
        <ReceptionistWorkflow />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Awoke Derssie')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /start new visit/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Start New Visit' })).toBeInTheDocument();
    });

    const modalSearch = screen.getByPlaceholderText(/search existing patient by name, pat-xxxx, or phone/i);
    await userEvent.type(modalSearch, 'Birhanu');

    await waitFor(() => {
      expect(screen.getByText('Birhanu Ayele')).toBeInTheDocument();
    });

    expect(screen.getByText('Previous Visits')).toBeInTheDocument();
    expect(screen.getByText('Last Visit')).toBeInTheDocument();
    expect(screen.getAllByText('3 visits').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Dec 19, 2026').length).toBeGreaterThanOrEqual(1);

    const selectBtns = screen.getAllByRole('button', { name: /select & start visit/i });
    await userEvent.click(selectBtns[selectBtns.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Patient Intake & Triage Handoff')).toBeInTheDocument();
    });

    const emergencyRadio = screen.getByRole('radio', { name: /emergency/i });
    await userEvent.click(emergencyRadio);
    expect(emergencyRadio).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(screen.getByRole('button', { name: /send to triage/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/encounters',
        expect.objectContaining({ patient_id: 241, encounter_type: 'emergency' }),
        expect.any(Object)
      );
      expect(mockPost).toHaveBeenCalledWith('/encounters/902/send-to-triage');
    });
  });
});
