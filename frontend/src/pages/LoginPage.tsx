import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, User as AuthUser } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { getDashboardRouteForRole } from '../utils/roleRoutes';
import api from '../services/api';
import {
  Stethoscope, Eye, EyeOff, AlertCircle, Shield, Building2, User,
  HeartPulse, Receipt, Banknote, FlaskConical, Pill, Zap, ArrowRight,
  KeyRound, Lock, CheckCircle2, QrCode, ShieldCheck, X,
  Users, Cpu, HeartHandshake, UserCheck
} from 'lucide-react';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as { registrationSuccess?: string; registeredEmail?: string } | null) || null;
  const { login, demoSwitchRole, logout, setUser } = useAuth();
  const { t } = useLanguage();
  const { isDark } = useTheme();

  const [email, setEmail] = useState(navState?.registeredEmail || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [registrationNotice, setRegistrationNotice] = useState(navState?.registrationSuccess || '');
  const [infoNotice, setInfoNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingRole, setLoadingRole] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showQuickAccessModal, setShowQuickAccessModal] = useState(false);

  // Forced password change state
  const [showPasswordChangeModal, setShowPasswordChangeModal] = useState(false);
  const [pendingUser, setPendingUser] = useState<AuthUser | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState('');
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setError('');
    setRegistrationNotice('');
    setInfoNotice('');
    setLoading(true);
    try {
      const user = await login(loginEmail, loginPass);
      if (user?.mustChangePassword) {
        setPendingUser(user);
        setTempPassword(loginPass);
        setNewPassword('');
        setConfirmPassword('');
        setChangePasswordError('');
        setShowPasswordChangeModal(true);
        return;
      }
      const target = getDashboardRouteForRole(user?.role);
      navigate(target);
    } catch (err: any) {
      const message = err.response?.data?.message
        || (err.response?.data?.errors && err.response.data.errors[0]?.message)
        || (err.request ? 'Server did not respond. Please check your network connection.' : 'Login failed. Please check your credentials.');
      setError(message);
    } finally {
      setLoading(false);
      setLoadingRole(null);
    }
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setChangePasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangePasswordError('Passwords do not match.');
      return;
    }
    setChangePasswordLoading(true);
    setChangePasswordError('');
    try {
      await api.post('/auth/change-password', {
        oldPassword: tempPassword,
        newPassword: newPassword,
      });

      if (pendingUser) {
        const updatedUser = { ...pendingUser, mustChangePassword: false };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        setUser(updatedUser);
        setShowPasswordChangeModal(false);
        const target = getDashboardRouteForRole(updatedUser.role);
        navigate(target);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to change password. Please check your credentials.';
      setChangePasswordError(msg);
    } finally {
      setChangePasswordLoading(false);
    }
  };

  const handleCancelPasswordChange = () => {
    logout();
    setShowPasswordChangeModal(false);
    setPendingUser(null);
    setTempPassword('');
    setError('Password change is required before accessing your account.');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email.trim(), password);
  };

  const handleQuickRoleLogin = async (accEmail: string, roleLabel: string, roleKey: string) => {
    setEmail(accEmail);
    setPassword('Hospital@2024');
    setLoadingRole(roleLabel);
    setShowQuickAccessModal(false);
    try {
      await performLogin(accEmail, 'Hospital@2024');
    } catch {
      if (typeof demoSwitchRole === 'function') {
        setError('');
        setLoading(true);
        try {
          const switched = await demoSwitchRole(roleKey);
          navigate(getDashboardRouteForRole(switched?.role));
        } catch {
          // keep error from performLogin
        } finally {
          setLoading(false);
          setLoadingRole(null);
        }
      }
    }
  };

  const demoAccounts = [
    { label: 'Super Admin', role: 'super_admin', email: 'superadmin@hospital.com', icon: Shield },
    { label: 'Medical Director', role: 'hospital_manager', email: 'manager@hospital.com', icon: Building2 },
    { label: 'OPD Coordinator', role: 'opd_coordinator', email: 'opd.coordinator@hospital.com', icon: UserCheck },
    { label: 'Doctor', role: 'doctor', email: 'doctor@hospital.com', icon: Stethoscope },
    { label: 'Nurse / Triage', role: 'nurse', email: 'nurse@hospital.com', icon: HeartPulse },
    { label: 'Receptionist', role: 'receptionist', email: 'reception@hospital.com', icon: Receipt },
    { label: 'Cashier POS', role: 'cashier', email: 'cashier@hospital.com', icon: Banknote },
    { label: 'Lab Tech', role: 'lab_technician', email: 'labtech@hospital.com', icon: FlaskConical },
    { label: 'Pharmacist', role: 'pharmacist', email: 'pharmacist@hospital.com', icon: Pill },
    { label: 'Patient Portal', role: 'patient', email: 'patient@hospital.com', icon: User },
  ];

  const pillars = [
    { icon: Users, label: 'Quality Care' },
    { icon: Cpu, label: 'Advanced\nTechnology' },
    { icon: HeartHandshake, label: 'Better Tomorrow' },
  ];

  return (
    <div className="min-h-screen lg:h-screen w-full relative overflow-x-hidden lg:overflow-hidden bg-blue-50 dark:bg-slate-950 flex flex-col justify-between transition-colors">
      {/* Full-Screen Hospital Background Image */}
      <img
        src="/images/hms-login-hero.jpg"
        alt="Alem Ketema Enat Hospital exterior"
        className="absolute inset-0 w-full h-full object-cover object-[24%_48%] lg:object-[18%_45%] select-none pointer-events-none dark:opacity-35"
      />

      {/* Top-Left Soft Sky Readability Feather (keeps building & signage crystal-clear) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isDark
            ? 'linear-gradient(115deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.45) 50%, rgba(15,23,42,0.85) 100%)'
            : 'radial-gradient(ellipse at 14% 18%, rgba(242,248,255,0.88) 0%, rgba(242,248,255,0.52) 28%, rgba(242,248,255,0) 56%)',
        }}
      />

      {/* Graceful Curved Right White/Ice-Blue Swoop Backdrop (lg+) */}
      <svg
        viewBox="0 0 640 900"
        preserveAspectRatio="none"
        className="hidden lg:block pointer-events-none absolute top-0 right-0 h-full w-[50%] xl:w-[46%] z-[1]"
        aria-hidden="true"
      >
        {/* Outer soft icy-blue ribbon border */}
        <path
          d="M120,0 C15,240 25,620 40,900 L640,900 L640,0 Z"
          fill={isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(226, 239, 255, 0.82)'}
        />
        {/* Inner crisp white/dark curved canvas */}
        <path
          d="M155,0 C55,250 65,630 85,900 L640,900 L640,0 Z"
          fill={isDark ? '#0b1220' : '#f8fbff'}
        />
      </svg>

      {/* Main Content Area (Left Hero + Right Floating Login Card) */}
      <div className="relative z-20 flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-12 py-5 lg:py-6 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 items-center gap-6">

        {/* ── LEFT HERO BRAND & HEADLINE (7 cols) ────────────────────── */}
        <div className="hidden lg:flex lg:col-span-7 flex-col justify-start self-start pt-2 xl:pt-5 pr-6">
          {/* Brand Header Lockup */}
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 64 58" className="w-12 h-11 drop-shadow-sm shrink-0" aria-hidden="true">
              <path
                d="M32 54.5C30.8 54.5 29.7 54 28.9 53.2C20.1 45 6 33.4 6 19.6C6 10.7 13 3.8 21.8 3.8C26.5 3.8 30.8 5.9 33.6 9.3C36.4 5.9 40.7 3.8 45.4 3.8C54.2 3.8 61.2 10.7 61.2 19.6C61.2 33.4 47.1 45 38.3 53.2C37.5 54 36.4 54.5 35.2 54.5H32Z"
                fill="hsl(var(--theme-hue, 222), var(--theme-saturation, 60%), 48%)"
              />
              <polyline
                points="11,26 21,26 25.5,16.5 31,34 36,20.5 40,26 53,26"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="w-px h-10 bg-blue-950/20 dark:bg-white/25" />
            <div>
              <div className="text-[30px] font-black tracking-tight text-blue-950 dark:text-white leading-none">
                HMS
              </div>
              <div className="text-xs font-semibold text-blue-900 dark:text-blue-200 mt-1">
                Alem Ketema Enat Hospital
              </div>
            </div>
          </div>

          {/* Two-Tone Hero Headline */}
          <div className="mt-10 max-w-xl">
            <h2 className="text-4xl xl:text-[44px] font-extrabold leading-[1.15] tracking-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
              <span className="text-blue-950 dark:text-white">Better Healthcare,</span>
              <br />
              <span className="text-primary dark:text-blue-400">A Healthier Community.</span>
            </h2>
            <p className="mt-3 text-base font-medium text-blue-950/85 dark:text-slate-200">
              Smart. Integrated. Patient-Centered.
            </p>
            <div className="mt-3.5 w-12 h-1 rounded-full bg-primary" />
          </div>
        </div>

        {/* ── RIGHT FLOATING SIGN-IN CARD (5 cols) ────────────────────── */}
        <div className="lg:col-span-5 flex items-center justify-center lg:justify-end xl:pr-2">
          <div className="w-full max-w-[445px] xl:max-w-[465px] bg-white dark:bg-slate-900 rounded-[28px] shadow-[0_24px_70px_-14px_rgba(37,83,214,0.22)] border border-blue-100/90 dark:border-slate-800 p-6 sm:p-7 xl:p-8">
            {/* Mobile compact brand title */}
            <div className="flex lg:hidden items-center justify-center gap-2 mb-3 text-xs font-bold text-primary dark:text-blue-400">
              <HeartPulse className="w-4 h-4" />
              <span>Alem Ketema Enat Hospital</span>
            </div>

            {/* Top Circular Lock Emblem */}
            <div className="flex flex-col items-center text-center mb-4">
              <div className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-950/70 border border-blue-100 dark:border-blue-800/80 flex items-center justify-center mb-2.5 shadow-inner">
                <div className="w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-md shadow-primary/30">
                  <Lock className="w-4 h-4" />
                </div>
              </div>
              <h1 className="text-2xl font-extrabold text-blue-950 dark:text-white tracking-tight">
                Welcome Back!
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Sign in to your HMS account
              </p>
              <span className="sr-only">Alem Ketema Enat Hospital</span>
            </div>

            {registrationNotice && (
              <div className="flex items-start gap-2.5 p-3 bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 rounded-xl mb-4" role="status">
                <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-green-800 dark:text-green-200">{registrationNotice}</p>
              </div>
            )}

            {infoNotice && (
              <div className="flex items-start gap-2.5 p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl mb-4" role="status">
                <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">{infoNotice}</p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl mb-4" role="alert">
                <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} aria-label="login form" className="space-y-3">
              <div>
                <label htmlFor="email" className="sr-only">
                  {t('auth.email', 'Email Address')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-primary/80 dark:text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="sr-only">
                  {t('auth.password', 'Password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-primary/80 dark:text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-primary dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary accent-primary"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => setInfoNotice('Please contact your Hospital System Administrator to reset your password.')}
                  className="font-semibold text-primary dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              {/* Primary Sign In CTA */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-primary hover:bg-blue-700 text-primary-foreground font-bold rounded-xl text-sm shadow-lg shadow-primary/30 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && !loadingRole ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{t('auth.signing_in', 'Signing in...')}</span>
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>

            {/* OR Divider */}
            <div className="relative flex items-center justify-center my-3.5">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              <span className="px-3 bg-white dark:bg-slate-900 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                OR
              </span>
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>

            {/* Secondary QR / Role Access Button */}
            <button
              type="button"
              onClick={() => setShowQuickAccessModal(true)}
              className="w-full py-2.5 px-4 bg-white dark:bg-slate-800/80 hover:bg-blue-50/70 dark:hover:bg-slate-800 border border-slate-200 hover:border-blue-200 dark:border-slate-700 rounded-xl text-xs font-bold text-blue-950 dark:text-slate-200 shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-primary dark:text-blue-400" />
              <span>Login with QR Code</span>
            </button>

            {/* Footer Security Badge & Back to Site */}
            <div className="mt-4 pt-1 flex flex-col items-center gap-1 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-950/80 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-primary dark:text-blue-400" />
                <span>Secure & Encrypted Access</span>
              </div>
              <Link to="/home" className="text-[11px] font-semibold text-slate-400 hover:text-primary transition-colors">
                ← Back to Hospital Main Website
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ── BOTTOM SWEEPING CURVED HEALTHCARE BLUE RIBBON & FOOTER BAR ── */}
      <div className="relative lg:absolute lg:bottom-0 lg:inset-x-0 z-10 w-full pointer-events-none select-none">
        {/* Sweeping Wave Curve rising on the left */}
        <svg
          viewBox="0 0 1440 150"
          preserveAspectRatio="none"
          className="hidden lg:block w-full h-24 xl:h-28 -mb-1"
          aria-hidden="true"
        >
          {/* Bright Healthcare Blue upper swoosh */}
          <path
            d="M0,12 C280,10 640,95 1060,138 L1440,145 L1440,150 L0,150 Z"
            fill="hsl(var(--theme-hue, 222), var(--theme-saturation, 60%), 54%)"
          />
          {/* Deep Royal Healthcare Blue main curve */}
          <path
            d="M0,36 C300,32 680,105 1120,142 L1440,148 L1440,150 L0,150 Z"
            fill="hsl(var(--theme-hue, 222), calc(var(--theme-saturation, 60%) * 0.9), 36%)"
          />
        </svg>

        {/* Left Pillars Strip floating over the deep curve */}
        <div
          className="hidden lg:block absolute left-10 xl:left-14 bottom-12 z-20 text-white"
        >
          <div className="flex items-center gap-6">
            {pillars.map((item, idx) => {
              const Icon = item.icon;
              return (
                <React.Fragment key={item.label}>
                  {idx > 0 && <div className="w-px h-8 bg-white/25" />}
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-white/15 border border-white/25 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-xs font-medium text-white/95 whitespace-pre-line leading-tight">
                      {item.label}
                    </span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Bottom-most full-width tagline strip */}
        <div
          className="w-full py-2.5 px-4 text-center text-white text-xs font-medium tracking-wide border-t border-white/15"
          style={{
            background:
              'linear-gradient(90deg, hsl(var(--theme-hue, 222), calc(var(--theme-saturation, 60%) * 0.9), 24%) 0%, hsl(var(--theme-hue, 222), calc(var(--theme-saturation, 60%) * 0.9), 31%) 50%, hsl(var(--theme-hue, 222), calc(var(--theme-saturation, 60%) * 0.9), 24%) 100%)',
          }}
        >
          <span>Alem Ketema Enat Hospital</span>
          <span className="mx-2 opacity-60">—</span>
          <span className="italic opacity-90">Your Health, Our Priority</span>
        </div>
      </div>

      {/* ── Quick Role Access Modal ─────────────────────────────────── */}
      {showQuickAccessModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setShowQuickAccessModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-extrabold text-blue-950 dark:text-white">
                  Quick Role Access
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickAccessModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoAccounts.map(acc => {
                const Icon = acc.icon;
                const isLoadingThis = loadingRole === acc.label;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickRoleLogin(acc.email, acc.label, acc.role)}
                    className="px-3.5 py-2.5 bg-blue-50/50 dark:bg-slate-800 hover:bg-blue-100/70 dark:hover:bg-slate-700 border border-blue-100 dark:border-slate-700 rounded-xl text-xs font-bold text-blue-950 dark:text-slate-200 transition flex items-center justify-between cursor-pointer disabled:opacity-50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="w-4 h-4 text-primary shrink-0" />
                      <span className="truncate">{acc.label}</span>
                    </span>
                    {isLoadingThis ? (
                      <div className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Force Password Change Modal */}
      {showPasswordChangeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {t('auth.change_password_required', 'Set New Secure Password')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('auth.first_login_policy', 'Temporary credentials detected. Hospital security policy requires updating your password before proceeding.')}
                </p>
              </div>
            </div>

            {changePasswordError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-300">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{changePasswordError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChangeSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                  {t('auth.new_password', 'New Password')} (min. 6 characters)
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full px-4 py-2.5 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium dark:bg-slate-800 dark:text-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                  {t('auth.confirm_new_password', 'Confirm New Password')}
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-4 py-2.5 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium dark:bg-slate-800 dark:text-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCancelPasswordChange}
                  disabled={changePasswordLoading}
                  className="flex-1 py-2.5 border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  {t('auth.cancel_logout', 'Cancel & Logout')}
                </button>
                <button
                  type="submit"
                  disabled={changePasswordLoading}
                  className="flex-1 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-black rounded-xl text-xs shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {changePasswordLoading ? t('auth.updating', 'Updating...') : t('auth.update_and_continue', 'Update & Continue')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
