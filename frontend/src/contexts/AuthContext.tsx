import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

export interface User {
  id: number;
  email: string;
  role: string;
  firstName?: string;
  lastName?: string;
  mustChangePassword?: boolean;
  profilePhotoUpdatedAt?: string | null;
}

export const DEMO_USERS: Record<string, User> = {
  'admin@hospital.com': { id: 37, email: 'admin@hospital.com', role: 'super_admin', firstName: 'Yonas', lastName: 'Girma' },
  'superadmin@hospital.com': { id: 1, email: 'superadmin@hospital.com', role: 'super_admin', firstName: 'Yonas', lastName: 'Girma' },
  'manager@hospital.com': { id: 38, email: 'manager@hospital.com', role: 'hospital_manager', firstName: 'Meron', lastName: 'Bekele' },
  'opd.coordinator@hospital.com': { id: 882, email: 'opd.coordinator@hospital.com', role: 'opd_coordinator', firstName: 'Tigist', lastName: 'Alemu' },
  'doctor@hospital.com': { id: 4, email: 'doctor@hospital.com', role: 'doctor', firstName: 'Dawit', lastName: 'Mekonnen' },
  'nurse@hospital.com': { id: 18, email: 'nurse@hospital.com', role: 'nurse', firstName: 'Selamawit', lastName: 'Tadesse' },
  'nurse@gmail.com': { id: 7, email: 'nurse@gmail.com', role: 'nurse', firstName: 'Nurse', lastName: 'Bethlehem' },
  'reception@hospital.com': { id: 5, email: 'reception@hospital.com', role: 'receptionist', firstName: 'Tigist', lastName: 'Hailu' },
  'receptionist@hospital.com': { id: 40, email: 'receptionist@hospital.com', role: 'receptionist', firstName: 'Tigist', lastName: 'Hailu' },
  'cashier@hospital.com': { id: 3, email: 'cashier@hospital.com', role: 'cashier', firstName: 'Abebe', lastName: 'Kebede' },
  'labtech@hospital.com': { id: 41, email: 'labtech@hospital.com', role: 'lab_technician', firstName: 'Hanna', lastName: 'Tesfaye' },
  'lab@hospital.com': { id: 42, email: 'lab@hospital.com', role: 'lab_technician', firstName: 'Hanna', lastName: 'Tesfaye' },
  'pharmacist@hospital.com': { id: 43, email: 'pharmacist@hospital.com', role: 'pharmacist', firstName: 'Biniyam', lastName: 'Alemu' },
  'patient@hospital.com': { id: 45, email: 'patient@hospital.com', role: 'patient', firstName: 'Azanaw', lastName: 'Nega' },
};

const DEMO_PASSWORD_STORAGE_KEY = 'hms-demo-passwords';
const DEMO_LOCKOUT_STORAGE_KEY = 'hms-demo-lockout';
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const demoPasswordMemoryCache: Record<string, string> = {};
const demoLockoutMemoryCache: Record<string, { attempts: number; lockedUntil: number | null }> = {};

const getDemoPasswordOverrides = (): Record<string, string> => {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(DEMO_PASSWORD_STORAGE_KEY);
      if (raw) {
        return { ...demoPasswordMemoryCache, ...JSON.parse(raw) };
      }
    }
  } catch {
    // ignore storage errors and use memory cache
  }
  return { ...demoPasswordMemoryCache };
};

const getDemoLockoutMap = (): Record<string, { attempts: number; lockedUntil: number | null }> => {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = localStorage.getItem(DEMO_LOCKOUT_STORAGE_KEY);
      if (raw) {
        return { ...demoLockoutMemoryCache, ...JSON.parse(raw) };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ...demoLockoutMemoryCache };
};

const saveDemoLockoutEntry = (email: string, entry: { attempts: number; lockedUntil: number | null }) => {
  const normalizedEmail = email.trim().toLowerCase();
  demoLockoutMemoryCache[normalizedEmail] = entry;
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      const map = getDemoLockoutMap();
      map[normalizedEmail] = entry;
      localStorage.setItem(DEMO_LOCKOUT_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage errors
  }
};

export const unlockDemoAccount = (email: string): void => {
  saveDemoLockoutEntry(email, { attempts: 0, lockedUntil: null });
};

export const attemptDemoLogin = (email: string, password: string): User => {
  const normalizedEmail = email.trim().toLowerCase();
  const demoUser = DEMO_USERS[normalizedEmail];
  if (!demoUser) {
    const err: any = new Error('Invalid email or password');
    err.response = { status: 401, data: { message: 'Invalid email or password' } };
    throw err;
  }

  const lockoutMap = getDemoLockoutMap();
  const state = lockoutMap[normalizedEmail] || { attempts: 0, lockedUntil: null };
  if (state.lockedUntil && Date.now() < state.lockedUntil) {
    const remainingMins = Math.ceil((state.lockedUntil - Date.now()) / (60 * 1000));
    const msg = `Account is temporarily locked due to multiple failed login attempts. Please try again in ${remainingMins} minute(s).`;
    const err: any = new Error(msg);
    err.response = { status: 423, data: { message: msg } };
    throw err;
  }

  const overrides = getDemoPasswordOverrides();
  const expectedPassword = overrides[normalizedEmail] || 'Hospital@2024';
  if (password !== expectedPassword) {
    const baseAttempts = state.lockedUntil && Date.now() >= state.lockedUntil ? 0 : (state.attempts || 0);
    const attempts = baseAttempts + 1;
    if (attempts >= 5) {
      saveDemoLockoutEntry(normalizedEmail, { attempts, lockedUntil: Date.now() + LOCKOUT_DURATION_MS });
      const msg = 'Account locked for 15 minutes due to 5 consecutive failed login attempts.';
      const err: any = new Error(msg);
      err.response = { status: 423, data: { message: msg } };
      throw err;
    }
    saveDemoLockoutEntry(normalizedEmail, { attempts, lockedUntil: null });
    const err: any = new Error('Invalid email or password');
    err.response = { status: 401, data: { message: 'Invalid email or password' } };
    throw err;
  }

  saveDemoLockoutEntry(normalizedEmail, { attempts: 0, lockedUntil: null });
  return { ...demoUser };
};

export const updateDemoUserPassword = (email: string, newPassword: string): void => {
  const normalizedEmail = email.trim().toLowerCase();
  demoPasswordMemoryCache[normalizedEmail] = newPassword;
  unlockDemoAccount(normalizedEmail);
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      const overrides = getDemoPasswordOverrides();
      overrides[normalizedEmail] = newPassword;
      localStorage.setItem(DEMO_PASSWORD_STORAGE_KEY, JSON.stringify(overrides));
    }
  } catch {
    // ignore storage errors; memory cache retains updated password
  }
};

export const getDemoAuthUser = (email: string, password: string): User | null => {
  const normalizedEmail = email.trim().toLowerCase();
  const overrides = getDemoPasswordOverrides();
  const expectedPassword = overrides[normalizedEmail] || 'Hospital@2024';
  if (password !== expectedPassword) return null;

  const demoUser = DEMO_USERS[normalizedEmail];
  return demoUser ? { ...demoUser } : null;
};

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  demoSwitchRole: (role: string) => Promise<User>;
  logout: () => void;
  isAuthenticated: boolean;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const token = localStorage.getItem('token');
      const userData = localStorage.getItem('user');
      if (token && userData) {
        const parsed = JSON.parse(userData);
        setUser(parsed);
        if (token !== 'demo-token') {
          api.get('/auth/me').then(res => {
            const p = res.data?.data?.profile;
            if (p) {
              setUser(prev => {
                if (!prev) return prev;
                const synced: User = {
                  ...prev,
                  firstName: p.firstName || prev.firstName,
                  lastName: p.lastName || prev.lastName,
                  profilePhotoUpdatedAt: p.profilePhotoUpdatedAt ?? prev.profilePhotoUpdatedAt,
                };
                localStorage.setItem('user', JSON.stringify(synced));
                return synced;
              });
            }
          }).catch(() => {});
        }
      }
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
    }
    setLoading(false);
  }, []);

  const clearLockState = () => {
    localStorage.removeItem('hms_is_locked');
    localStorage.setItem('hms_last_activity', String(Date.now()));
  };

  const login = async (email: string, password: string): Promise<User> => {
    try {
      const response = await api.post('/auth/login', { email: email.trim(), password });
      const { token, refreshToken, user: userData } = response.data.data;
      localStorage.setItem('token', token);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(userData));
      clearLockState();
      setUser(userData);
      return userData;
    } catch (error: any) {
      // Only fall back to offline demo auth when backend is unreachable or returned 5xx.
      // Never mask real backend 401/403/423/429 responses with demo credentials.
      const status = error?.response?.status;
      if (status && status < 500) {
        throw error;
      }
      const demoUser = attemptDemoLogin(email, password);

      localStorage.setItem('token', 'demo-token');
      localStorage.setItem('refreshToken', 'demo-refresh-token');
      localStorage.setItem('user', JSON.stringify(demoUser));
      clearLockState();
      setUser(demoUser);
      return demoUser;
    }
  };

  const demoSwitchRole = async (role: string): Promise<User> => {
    try {
      const response = await api.post('/auth/demo-switch', { role });
      const { token, refreshToken, user: userData } = response.data.data;
      localStorage.setItem('token', token);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(userData));
      clearLockState();
      setUser(userData);
      return userData;
    } catch (err) {
      const targetUser = Object.values(DEMO_USERS).find(u => u.role === role);
      if (targetUser) {
        localStorage.setItem('token', 'demo-token');
        localStorage.setItem('refreshToken', 'demo-refresh-token');
        localStorage.setItem('user', JSON.stringify(targetUser));
        clearLockState();
        setUser(targetUser);
        return targetUser;
      }
      throw err;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('hms_is_locked');
    localStorage.removeItem('hms_last_activity');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, demoSwitchRole, logout, isAuthenticated: !!user, loading, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
