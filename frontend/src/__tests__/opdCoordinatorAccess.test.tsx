import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import { ROLE_DASHBOARD_ROUTES } from '../utils/roleRoutes';
import { DEMO_USERS } from '../contexts/AuthContext';
import { LanguageProvider } from '../contexts/LanguageContext';

vi.mock('../contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../contexts/AuthContext')>();
  return {
    ...actual,
    useAuth: () => ({
      login: vi.fn(),
      user: null,
      isAuthenticated: false,
      loading: false,
      logout: vi.fn(),
    }),
  };
});

describe('OPD Coordinator Login Quick Access & Routing', () => {
  it('maps opd_coordinator role to /opd-dashboard and configures demo user', () => {
    expect(ROLE_DASHBOARD_ROUTES.opd_coordinator).toBe('/opd-dashboard');
    expect(DEMO_USERS['opd.coordinator@hospital.com']?.role).toBe('opd_coordinator');
  });

  it('renders OPD Coordinator Quick Role Access button on LoginPage when modal is opened', () => {
    render(
      <LanguageProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </LanguageProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Login with QR Code/i }));
    expect(screen.getByText('OPD Coordinator')).toBeInTheDocument();
  });
});
