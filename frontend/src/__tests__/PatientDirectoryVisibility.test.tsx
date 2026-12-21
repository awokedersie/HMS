import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GlobalNavigation } from '../components/navigation/GlobalNavigation';

let mockUser = {
  id: 1,
  firstName: 'Test',
  lastName: 'User',
  role: 'receptionist',
  email: 'test@hospital.et',
};
const mockLogout = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    logout: mockLogout,
  }),
}));

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
    post: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
    put: vi.fn().mockResolvedValue({ data: { success: true, data: {} } }),
  },
}));

vi.mock('../components/common/PrinterSettingsModal', () => ({
  default: () => null,
}));

vi.mock('../components/WristbandScannerModal', () => ({
  default: () => null,
}));

vi.mock('../components/CriticalAlertChimeModal', () => ({
  default: () => null,
}));

vi.mock('../components/ProfileAvatar', () => ({
  default: () => <div data-testid="profile-avatar" />,
}));

const ALL_ROLES = [
  'receptionist',
  'nurse',
  'doctor',
  'lab_technician',
  'pharmacist',
  'cashier',
  'opd_coordinator',
  'hospital_manager',
  'super_admin',
];

function renderWithRole(role: string) {
  mockUser = { ...mockUser, role };
  return render(
    <MemoryRouter initialEntries={['/']}>
      <GlobalNavigation>
        <div>Content</div>
      </GlobalNavigation>
    </MemoryRouter>
  );
}

describe('GlobalNavigation role-based sidebar tab visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Patient Directory and Patient QR Scanner only for receptionist', () => {
    renderWithRole('receptionist');
    expect(screen.getAllByText('Patient Directory').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Patient QR Scanner').length).toBeGreaterThanOrEqual(1);
  });

  it.each(ALL_ROLES.filter((r) => r !== 'receptionist'))(
    'hides Patient Directory and Patient QR Scanner for %s',
    (role) => {
      renderWithRole(role);
      expect(screen.queryByText('Patient Directory')).not.toBeInTheDocument();
      expect(screen.queryByText('Patient QR Scanner')).not.toBeInTheDocument();
    }
  );

  it('shows Vital Signs & Triage only for nurse', () => {
    renderWithRole('nurse');
    expect(screen.getAllByText('Vital Signs & Triage').length).toBeGreaterThanOrEqual(1);
  });

  it.each(ALL_ROLES.filter((r) => r !== 'nurse'))(
    'hides Vital Signs & Triage for %s',
    (role) => {
      renderWithRole(role);
      expect(screen.queryByText('Vital Signs & Triage')).not.toBeInTheDocument();
    }
  );

  it('shows Smart Patient Queue only for opd_coordinator', () => {
    renderWithRole('opd_coordinator');
    expect(screen.getAllByText('Smart Patient Queue').length).toBeGreaterThanOrEqual(1);
  });

  it.each(ALL_ROLES.filter((r) => r !== 'opd_coordinator'))(
    'hides Smart Patient Queue for %s',
    (role) => {
      renderWithRole(role);
      expect(screen.queryByText('Smart Patient Queue')).not.toBeInTheDocument();
      expect(screen.queryByText('Off Duty')).not.toBeInTheDocument();
    }
  );
});
