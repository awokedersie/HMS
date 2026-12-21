/**
 * Centralized session-scoped authentication and workstation lock storage.
 * Uses sessionStorage so closing the browser or shutting down the PC
 * automatically terminates the session and requires a fresh login.
 */

const AUTH_STORAGE_KEYS = {
  TOKEN: 'token',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
  LOCKED: 'hms_is_locked',
  LAST_ACTIVITY: 'hms_last_activity',
} as const;

const ALL_AUTH_KEYS = Object.values(AUTH_STORAGE_KEYS);

const getStorage = (type: 'sessionStorage' | 'localStorage'): Storage | null => {
  try {
    if (typeof window !== 'undefined' && window[type]) {
      return window[type];
    }
    if (typeof globalThis !== 'undefined' && (globalThis as Record<string, unknown>)[type]) {
      return (globalThis as Record<string, unknown>)[type] as Storage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
};

const safeGet = (storage: Storage | null, key: string): string | null => {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const safeSet = (storage: Storage | null, key: string, value: string): void => {
  try {
    storage?.setItem(key, value);
  } catch {
    // Ignore storage write errors
  }
};

const safeRemove = (storage: Storage | null, key: string): void => {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
};

/** Remove any legacy persistent auth keys from localStorage. */
export const clearLegacyLocalAuth = (): void => {
  const local = getStorage('localStorage');
  ALL_AUTH_KEYS.forEach((key) => safeRemove(local, key));
};

export const getAuthToken = (): string | null =>
  safeGet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.TOKEN);

export const setAuthToken = (token: string): void => {
  safeSet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.TOKEN, token);
};

export const getRefreshToken = (): string | null =>
  safeGet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.REFRESH_TOKEN);

export const getStoredUser = <T = unknown>(): T | null => {
  const raw = safeGet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export const setStoredUser = (user: unknown): void => {
  safeSet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.USER, JSON.stringify(user));
};

export const clearLockState = (): void => {
  const session = getStorage('sessionStorage');
  safeRemove(session, AUTH_STORAGE_KEYS.LOCKED);
  safeSet(session, AUTH_STORAGE_KEYS.LAST_ACTIVITY, String(Date.now()));
};

export const setAuthSession = (token: string, refreshToken: string, user: unknown): void => {
  clearLegacyLocalAuth();
  const session = getStorage('sessionStorage');
  safeSet(session, AUTH_STORAGE_KEYS.TOKEN, token);
  safeSet(session, AUTH_STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
  safeSet(session, AUTH_STORAGE_KEYS.USER, JSON.stringify(user));
  clearLockState();
};

export const clearAuthSession = (): void => {
  const session = getStorage('sessionStorage');
  ALL_AUTH_KEYS.forEach((key) => safeRemove(session, key));
  clearLegacyLocalAuth();
};

export const getLockState = (): boolean =>
  safeGet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.LOCKED) === 'true';

export const setLockState = (locked: boolean): void => {
  safeSet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.LOCKED, locked ? 'true' : 'false');
};

export const getLastActivity = (): number | null => {
  const raw = safeGet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.LAST_ACTIVITY);
  if (!raw) return null;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

export const setLastActivity = (timestamp: number): void => {
  safeSet(getStorage('sessionStorage'), AUTH_STORAGE_KEYS.LAST_ACTIVITY, String(timestamp));
};
