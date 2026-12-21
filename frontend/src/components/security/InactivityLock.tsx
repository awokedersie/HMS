/**
 * Hospital Workstation Inactivity Lock & Patient Privacy Guard
 * Alem Ketema Enat Hospital Management System
 * Conforms to Healthcare Computer Privacy & Multi-Tab Synchronization
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';
import {
  getLastActivity,
  getLockState,
  setLastActivity,
  setLockState,
} from '../../utils/authStorage';
import { Shield, Lock, AlertTriangle, KeyRound, LogOut, Clock } from 'lucide-react';

interface InactivityLockProps {
  children: React.ReactNode;
  /** Timeout in minutes (default 5, min 5, max 10) */
  timeoutMinutes?: number;
  /** Warning countdown in seconds before lock (default 60) */
  warningSeconds?: number;
}

export const InactivityLock: React.FC<InactivityLockProps> = ({
  children,
  timeoutMinutes = 5,
  warningSeconds = 60
}) => {
  const { user, logout, isAuthenticated } = useAuth();
  const [isLocked, setIsLocked] = useState<boolean>(() => getLockState());
  const [showWarning, setShowWarning] = useState<boolean>(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(warningSeconds);
  const [unlockPassword, setUnlockPassword] = useState<string>('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState<boolean>(false);

  const timeoutMs = Math.max(5, Math.min(10, timeoutMinutes)) * 60 * 1000;
  const warningMs = warningSeconds * 1000;
  const lastActivityRef = useRef<number>(Date.now());
  const timerCheckRef = useRef<any>(null);

  // Sync lock & preserve elapsed inactivity across page reloads
  useEffect(() => {
    const now = Date.now();
    if (user?.id) {
      const lockedFlag = getLockState();
      const previousActivity = getLastActivity();
      const timedOutAcrossReload = previousActivity !== null && now - previousActivity >= timeoutMs;

      if (lockedFlag || timedOutAcrossReload) {
        setIsLocked(true);
        setLockState(true);
        lastActivityRef.current = previousActivity ?? now;
      } else {
        setIsLocked(false);
        const baseline = previousActivity ?? now;
        lastActivityRef.current = baseline;
        if (previousActivity === null) {
          setLastActivity(now);
        }
      }
      setShowWarning(false);
    } else {
      lastActivityRef.current = now;
      setIsLocked(false);
      setShowWarning(false);
    }
  }, [user?.id, user?.email, timeoutMs]);

  // Record user interaction
  const recordActivity = useCallback(() => {
    if (isLocked) return; // Do not reset timer while locked
    const now = Date.now();
    lastActivityRef.current = now;
    setLastActivity(now);
    if (showWarning) {
      setShowWarning(false);
      setSecondsRemaining(warningSeconds);
    }
  }, [isLocked, showWarning, warningSeconds]);

  // Attach event listeners for user input
  useEffect(() => {
    if (!isAuthenticated) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    const throttledHandler = () => {
      // Throttle recording to once every 2 seconds to reduce localStorage writes
      if (Date.now() - lastActivityRef.current > 2000) {
        recordActivity();
      }
    };

    events.forEach(evt => window.addEventListener(evt, throttledHandler, { passive: true }));
    return () => {
      events.forEach(evt => window.removeEventListener(evt, throttledHandler));
    };
  }, [isAuthenticated, recordActivity]);

  // Multi-tab synchronization via storage event
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'hms_is_locked') {
        setIsLocked(e.newValue === 'true');
      } else if (e.key === 'hms_last_activity' && e.newValue) {
        lastActivityRef.current = parseInt(e.newValue, 10);
        if (showWarning) setShowWarning(false);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [showWarning]);

  // Periodic heartbeat checker
  useEffect(() => {
    if (!isAuthenticated) return;

    timerCheckRef.current = setInterval(() => {
      if (isLocked) return;

      const storedActivity = getLastActivity() ?? Date.now();
      const effectiveLastActivity = Math.max(lastActivityRef.current, storedActivity);
      const elapsed = Date.now() - effectiveLastActivity;

      if (elapsed >= timeoutMs) {
        // Trigger lock
        setIsLocked(true);
        setShowWarning(false);
        setLockState(true);
      } else if (elapsed >= timeoutMs - warningMs) {
        // Trigger warning countdown
        const remaining = Math.max(1, Math.ceil((timeoutMs - elapsed) / 1000));
        setShowWarning(true);
        setSecondsRemaining(remaining);
      } else {
        if (showWarning) setShowWarning(false);
      }
    }, 1000);

    return () => {
      if (timerCheckRef.current) clearInterval(timerCheckRef.current);
    };
  }, [isAuthenticated, isLocked, timeoutMs, warningMs, showWarning]);

  // Handle password unlock
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword) {
      setUnlockError('Password is required to resume workstation.');
      return;
    }

    setUnlocking(true);
    setUnlockError(null);

    try {
      await api.post('/auth/unlock', { password: unlockPassword });
      // Successful reauthentication
      setIsLocked(false);
      setShowWarning(false);
      setUnlockPassword('');
      setLockState(false);
      recordActivity();
    } catch (err: any) {
      setUnlockError(err.response?.data?.message || 'Invalid password. Workstation remains locked.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleSignOut = () => {
    logout();
    window.location.href = '/login';
  };

  return (
    <>
      {/* Underlying protected content */}
      <div className={isLocked ? 'filter blur-md select-none pointer-events-none' : ''}>
        {children}
      </div>

      {/* 1. Countdown Warning Modal (60s before lock) */}
      {showWarning && !isLocked && (
        <div className="fixed bottom-6 right-6 z-[120] max-w-md bg-[#0a1329] border-2 border-amber-500/50 rounded-2xl shadow-2xl p-5 text-white">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-500/15 border border-amber-500/30 rounded-xl text-amber-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h4 className="font-bold text-white text-sm">
                Inactivity Privacy Alert
              </h4>
              <p className="text-xs text-slate-300 mt-1">
                To protect patient privacy, this hospital terminal will lock in{' '}
                <span className="font-bold text-amber-400 text-sm">{secondsRemaining}s</span>.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={recordActivity}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  I'm Still Working
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Full-Screen Workstation Lock Screen */}
      {isLocked && (
        <div className="fixed inset-0 z-[9999] bg-[#070e1e]/95 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0a1329] border border-cyan-500/25 rounded-3xl p-8 shadow-2xl text-center relative overflow-hidden">
            {/* Top decorative gradient bar */}
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-cyan-500 via-blue-600 to-teal-500" />

            <div className="mx-auto w-16 h-16 bg-cyan-500/10 border border-cyan-500/30 rounded-2xl flex items-center justify-center text-cyan-400 mb-5 shadow-inner">
              <Lock className="h-8 w-8" />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 mb-3">
              <Shield className="h-3.5 w-3.5" /> Alem Ketema Enat Hospital
            </span>

            <h2 className="text-xl font-bold text-white tracking-tight">
              Workstation Locked
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Protected Health Information (PHI) obscured due to inactivity. Enter your password to resume.
            </p>

            {/* Staff info card */}
            <div className="mt-5 p-3.5 bg-[#070e1e] border border-navy-700/80 rounded-xl text-left flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">Authenticated Staff</p>
                <p className="text-sm font-semibold text-white">{user?.email || 'Medical Practitioner'}</p>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                {user?.role?.replace(/_/g, ' ')}
              </span>
            </div>

            {/* Unlock Form */}
            <form onSubmit={handleUnlock} className="mt-5 space-y-4">
              <div className="relative text-left">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Re-enter Password
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    autoFocus
                    value={unlockPassword}
                    onChange={(e) => setUnlockPassword(e.target.value)}
                    placeholder="Enter your login password"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#070e1e] border border-navy-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              {unlockError && (
                <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-center gap-2 text-left">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0 text-rose-400" />
                  <span>{unlockError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-xl text-sm transition shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {unlocking ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Verifying Credentials...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Unlock Workstation
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-navy-800 flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <span>Idle auto-lock (5 min)</span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-slate-300 hover:text-rose-400 transition flex items-center gap-1 font-medium cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Switch User
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default InactivityLock;
