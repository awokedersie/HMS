import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { GlobalNavigation } from '../components/navigation/GlobalNavigation';
import { ToastProvider } from '../contexts/ToastContext';
import api from '../services/api';

const mockNavigate = vi.fn();
const mockLogout = vi.fn();
let mockCurrentUser: { id: number; firstName: string; lastName: string; role: string; email: string } = {
  id: 22,
  firstName: 'Tigist',
  lastName: 'Haile',
  role: 'nurse',
  email: 'nurse@hospital.et',
};
const socketListeners: Record<string, ((payload: any) => void)[]> = {};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    logout: mockLogout,
  }),
}));

vi.mock('../services/socket', () => ({
  getHospitalSocket: () => ({
    on: (event: string, cb: (payload: any) => void) => {
      socketListeners[event] = socketListeners[event] || [];
      socketListeners[event].push(cb);
    },
    off: (event: string, cb: (payload: any) => void) => {
      socketListeners[event] = (socketListeners[event] || []).filter((fn) => fn !== cb);
    },
  }),
}));

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn((url: string) => {
      if (url === '/notifications') {
        return Promise.resolve({ data: { success: true, data: { notifications: [] } } });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    }),
    post: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
    put: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
  },
}));

vi.mock('../components/common/PrinterSettingsModal', () => ({ default: () => null }));
vi.mock('../components/WristbandScannerModal', () => ({ default: () => null }));
vi.mock('../components/CriticalAlertChimeModal', () => ({ default: () => null }));
vi.mock('../components/ProfileAvatar', () => ({ default: () => <div /> }));

const renderNav = (initialRoute: string) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <GlobalNavigation>
          <div>Workspace</div>
        </GlobalNavigation>
      </MemoryRouter>
    </ToastProvider>
  );

describe('GlobalNavigation Multi-Role Live Notifications & Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(socketListeners).forEach((k) => delete socketListeners[k]);
  });

  it('shows live toast and bell notification to Nurse on Receptionist triage handoff and navigates to /vitals', async () => {
    mockCurrentUser = {
      id: 22,
      firstName: 'Tigist',
      lastName: 'Haile',
      role: 'nurse',
      email: 'nurse@hospital.et',
    };
    renderNav('/nurse');

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/notifications');
    });

    await act(async () => {
      socketListeners['notification:new'].forEach((cb) =>
        cb({
          notification: {
            id: 1001,
            user_id: 22,
            patient_id: 34,
            type: 'system',
            title: 'New Patient Sent to Triage',
            message: 'Azanaw Nega (ENC-2026-0701) was sent from Reception.',
            is_read: false,
            created_at: new Date().toISOString(),
          },
        })
      );
    });

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText(/New Patient Sent to Triage: Azanaw Nega/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /notifications/i }));
    await userEvent.click(screen.getByText('New Patient Sent to Triage'));
    expect(mockNavigate).toHaveBeenCalledWith('/vitals');
  });

  it('shows live toast and bell notification to OPD Coordinator after Nurse vitals and navigates to /opd/assignment', async () => {
    mockCurrentUser = {
      id: 44,
      firstName: 'Dawit',
      lastName: 'Mekonnen',
      role: 'opd_coordinator',
      email: 'opd@hospital.et',
    };
    renderNav('/opd-dashboard');

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/notifications');
    });

    await act(async () => {
      socketListeners['notification:new'].forEach((cb) =>
        cb({
          notification: {
            id: 1002,
            user_id: 44,
            patient_id: 34,
            type: 'system',
            title: 'Vitals Completed — Ready for OPD Assignment',
            message: 'Azanaw Nega (ENC-2026-0702) vitals recorded.',
            is_read: false,
            created_at: new Date().toISOString(),
          },
        })
      );
    });

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText(/Vitals Completed — Ready for OPD Assignment/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /notifications/i }));
    await userEvent.click(screen.getByText('Vitals Completed — Ready for OPD Assignment'));
    expect(mockNavigate).toHaveBeenCalledWith('/opd/assignment');
  });

  it('routes Lab Technician, Pharmacist, and Cashier notifications to their respective workflows', async () => {
    const cases = [
      {
        role: 'lab_technician',
        route: '/lab-dashboard',
        notif: { id: 1003, user_id: 61, type: 'lab_result', title: 'New Lab Order Received', message: 'CBC ordered' },
        expectedNav: '/lab-tests',
      },
      {
        role: 'pharmacist',
        route: '/pharmacy',
        notif: { id: 1004, user_id: 62, type: 'prescription', title: 'New Prescription Ordered', message: 'Amoxicillin 500mg' },
        expectedNav: '/prescriptions',
      },
      {
        role: 'cashier',
        route: '/cashier',
        notif: { id: 1005, user_id: 63, type: 'payment', title: 'New Visit Pending Billing', message: 'Invoice ready' },
        expectedNav: '/cashier-workflow',
      },
    ];

    for (const c of cases) {
      Object.keys(socketListeners).forEach((k) => delete socketListeners[k]);
      mockNavigate.mockClear();
      mockCurrentUser = {
        id: c.notif.user_id,
        firstName: 'Staff',
        lastName: c.role,
        role: c.role,
        email: `${c.role}@hospital.et`,
      };
      const { unmount } = renderNav(c.route);

      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith('/notifications');
      });

      await act(async () => {
        socketListeners['notification:new'].forEach((cb) =>
          cb({
            notification: {
              ...c.notif,
              is_read: false,
              created_at: new Date().toISOString(),
            },
          })
        );
      });

      await userEvent.click(screen.getByRole('button', { name: /notifications/i }));
      await userEvent.click(screen.getByText(c.notif.title));
      expect(mockNavigate).toHaveBeenCalledWith(c.expectedNav);
      unmount();
    }
  });
});
