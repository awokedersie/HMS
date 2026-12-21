import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye, EyeOff, CheckCircle2,
  AlertCircle, Lock, X
} from 'lucide-react';
import api from '../services/api';
import { useAuth, getDemoAuthUser, updateDemoUserPassword } from '../contexts/AuthContext';
import { getAuthToken } from '../utils/authStorage';

const getPasswordStrength = (pw: string) => {
  if (!pw) {
    return { score: 0, label: '', color: 'bg-muted', textColor: 'text-muted-foreground' };
  }
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8 && (/[A-Z]/.test(pw) || /[a-z]/.test(pw))) score += 1;
  if (/[0-9]/.test(pw) && /[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 10) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak', color: 'bg-rose-500', textColor: 'text-rose-600 dark:text-rose-400' };
  }
  if (score === 2) {
    return { score: 2, label: 'Fair', color: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400' };
  }
  if (score === 3) {
    return { score: 3, label: 'Good', color: 'bg-primary', textColor: 'text-primary' };
  }
  return { score: 4, label: 'Strong', color: 'bg-emerald-600', textColor: 'text-emerald-600 dark:text-emerald-400' };
};

const ChangePasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const strength = useMemo(() => getPasswordStrength(newPassword), [newPassword]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!oldPassword) {
      setError('Current password is required.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === oldPassword) {
      setError('New password must be different from your current password.');
      return;
    }

    setLoading(true);
    try {
      const token = getAuthToken();
      if (token === 'demo-token' && user?.email) {
        const validDemo = getDemoAuthUser(user.email, oldPassword);
        if (!validDemo) {
          setError('Current password is incorrect.');
          return;
        }
        updateDemoUserPassword(user.email, newPassword);
        setSuccess('Your password has been updated securely.');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        return;
      }

      await api.post('/auth/change-password', { oldPassword, newPassword });
      setSuccess('Your password has been updated securely.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.errors?.[0]?.message ||
        'Failed to update password. Please verify your current password.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-8">
      {/* Top Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-foreground leading-tight">
              Change Password
            </h1>
            <p className="text-xs text-muted-foreground">Keep your account secure</p>
          </div>
        </div>
      </div>

      {/* Main Centered Security Card */}
      <div className="card p-6 sm:p-8 shadow-sm">
        {/* Padlock + Shield Vector Illustration */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="mb-3">
            <svg viewBox="0 0 180 110" className="w-40 h-24" aria-hidden="true">
              <path
                d="M36,78 C16,74 14,48 34,42 C38,20 68,14 86,28 C102,12 134,18 140,42 C160,46 160,76 138,80 C122,94 56,94 36,78 Z"
                className="fill-primary/10 dark:fill-primary/20"
              />
              {/* Accent sparkles */}
              <line x1="126" y1="22" x2="132" y2="14" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="133" y1="30" x2="142" y2="27" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="134" y1="38" x2="141" y2="41" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
              {/* Padlock shackle */}
              <path
                d="M66,46 V34 C66,21 76,13 88,13 C100,13 110,21 110,34 V46"
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              {/* Padlock body */}
              <rect x="58" y="43" width="60" height="46" rx="11" fill="#2563eb" />
              {/* Keyhole */}
              <circle cx="88" cy="61" r="5.5" fill="#ffffff" />
              <path d="M85.2,64 L90.8,64 L92.2,76 L83.8,76 Z" fill="#ffffff" />
              {/* Shield check badge */}
              <path
                d="M119,52 L136,59 V71 C136,82 128.5,90.5 119,94 C109.5,90.5 102,82 102,71 V59 Z"
                fill="#0ea5e9"
                stroke="#ffffff"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <polyline
                points="112.5,72 117,76.5 126.5,67"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <h2 className="text-xl font-extrabold text-foreground tracking-tight">
            Update Your Password
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Choose a strong password to keep your account secure.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-300" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 rounded-xl flex items-center gap-2 text-xs font-semibold text-green-800 dark:text-green-200" role="status">
            <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          {/* Current Password */}
          <div>
            <label htmlFor="current-password" className="block text-xs font-bold text-foreground mb-1.5">
              Current Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                value={oldPassword}
                onChange={e => setOldPassword(e.target.value)}
                placeholder="Enter your current password"
                className="input text-sm pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(prev => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* New Password + 4-step Strength Bar */}
          <div>
            <label htmlFor="new-password" className="block text-xs font-bold text-foreground mb-1.5">
              New Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="new-password"
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Enter a new password"
                className="input text-sm pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew(prev => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <div className="grid grid-cols-4 gap-1.5 flex-1">
                {[1, 2, 3, 4].map(step => (
                  <span
                    key={step}
                    className={`h-1.5 rounded-full transition-colors ${
                      strength.score >= step ? strength.color : 'bg-muted'
                    }`}
                  />
                ))}
              </div>
              {strength.label && (
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 ${strength.textColor}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {strength.label}
                </span>
              )}
            </div>
          </div>

          {/* Confirm New Password */}
          <div>
            <label htmlFor="confirm-password" className="block text-xs font-bold text-foreground mb-1.5">
              Confirm New Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Confirm your new password"
                className="input text-sm pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(prev => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Bottom Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Cancel</span>
            </button>

            <button
              type="submit"
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{loading ? 'Updating...' : 'Change Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ChangePasswordPage;
