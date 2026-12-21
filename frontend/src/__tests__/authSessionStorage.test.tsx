import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import {
  clearAuthSession,
  getAuthToken,
  getRefreshToken,
  getStoredUser,
  setAuthSession,
} from '../utils/authStorage';

vi.mock('../services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(() => Promise.resolve({ data: { data: {} } })),
  },
}));

import api from '../services/api';

const AuthProbe: React.FC = () => {
  const { user, isAuthenticated, loading, login, logout } = useAuth();
  if (loading) return <div>loading</div>;
  return (
    <div>
      <div data-testid="auth-state">{isAuthenticated ? `authed:${user?.email}:${user?.role}` : 'guest'}</div>
      <button type="button" onClick={() => login('doctor@hospital.com', 'Password1!')}>
        DoLogin
      </button>
      <button type="button" onClick={logout}>
        DoLogout
      </button>
    </div>
  );
};

const createMemoryStorage = (): Storage => {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear: () => {
      store = {};
    },
    getItem: (key: string) => (key in store ? store[key] : null),
    key: (index: number) => Object.keys(store)[index] ?? null,
    removeItem: (key: string) => {
      delete store[key];
    },
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
  };
};

describe('Session-scoped authentication storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const sessionMock = createMemoryStorage();
    const localMock = createMemoryStorage();
    vi.stubGlobal('sessionStorage', sessionMock);
    vi.stubGlobal('localStorage', localMock);
    Object.defineProperty(window, 'sessionStorage', { value: sessionMock, configurable: true });
    Object.defineProperty(window, 'localStorage', { value: localMock, configurable: true });
  });

  it('stores auth session in sessionStorage and clears legacy localStorage keys', () => {
    localStorage.setItem('token', 'legacy-token');
    localStorage.setItem('refreshToken', 'legacy-refresh');
    localStorage.setItem('user', JSON.stringify({ id: 4, role: 'doctor' }));
    localStorage.setItem('hms_is_locked', 'true');
    localStorage.setItem('hms_last_activity', '12345');

    setAuthSession('new-token', 'new-refresh', { id: 4, email: 'doctor@hospital.com', role: 'doctor' });

    expect(getAuthToken()).toBe('new-token');
    expect(getRefreshToken()).toBe('new-refresh');
    expect(getStoredUser()).toEqual({ id: 4, email: 'doctor@hospital.com', role: 'doctor' });

    expect(sessionStorage.getItem('token')).toBe('new-token');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(localStorage.getItem('hms_is_locked')).toBeNull();
    expect(localStorage.getItem('hms_last_activity')).toBeNull();
  });

  it('does not auto-login from legacy localStorage after browser/PC restart', async () => {
    localStorage.setItem('token', 'stale-token');
    localStorage.setItem('refreshToken', 'stale-refresh');
    localStorage.setItem('user', JSON.stringify({ id: 4, email: 'doctor@hospital.com', role: 'doctor' }));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('guest');
    });
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('restores active session from sessionStorage and clears it on logout', async () => {
    const mockPost = api.post as unknown as ReturnType<typeof vi.fn>;
    mockPost.mockResolvedValueOnce({
      data: {
        data: {
          token: 'fresh-jwt',
          refreshToken: 'fresh-refresh',
          user: { id: 4, email: 'doctor@hospital.com', role: 'doctor' },
        },
      },
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await userEvent.click(screen.getByRole('button', { name: 'DoLogin' }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('authed:doctor@hospital.com:doctor');
    });
    expect(sessionStorage.getItem('token')).toBe('fresh-jwt');
    expect(localStorage.getItem('token')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'DoLogout' }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('guest');
    });
    expect(sessionStorage.getItem('token')).toBeNull();
    clearAuthSession();
  });
});
