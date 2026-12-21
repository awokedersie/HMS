import React, { useEffect, useState } from 'react';
import {
  User, Mail, Phone, Briefcase, Building2, Shield,
  Calendar, CheckCircle2, Camera, Info, ShieldCheck
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import ProfileAvatar from '../components/ProfileAvatar';
import { getUserInitials } from '../utils/format';
import { setStoredUser } from '../utils/authStorage';

interface ProfileData {
  id: number;
  fullName: string;
  firstName: string;
  lastName: string;
  employeeId: string;
  username: string;
  email: string;
  phone: string;
  department: string;
  role: string;
  isActive: boolean;
  profilePhotoUpdatedAt?: string | null;
  lastLogin?: string | null;
}

const formatJobRole = (role?: string) => {
  if (!role) return 'Staff';
  if (role === 'hospital_manager') return 'Medical Director';
  if (role === 'super_admin') return 'Super Admin';
  return role
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
};

const ROLE_DEFAULT_DEPARTMENTS: Record<string, string> = {
  super_admin: 'System Administration',
  hospital_manager: 'Medical Direction',
  receptionist: 'Reception',
  cashier: 'Finance & Cashiering',
  pharmacist: 'Hospital Pharmacy',
  lab_technician: 'Diagnostic Laboratory',
  doctor: 'Clinical Medicine',
  nurse: 'Nursing & Triage',
  patient: 'Patient Portal',
};

const formatLastLogin = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return 'Today';
  const datePart = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return `${datePart} • ${timePart}`;
};

const MyProfilePage: React.FC = () => {
  const { user, setUser } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const res = await api.get('/auth/me');
        if (active && res.data?.success && res.data?.data?.profile) {
          setProfile(res.data.data.profile);
        }
      } catch {
        if (active && user) {
          const full = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email.split('@')[0];
          setProfile({
            id: user.id,
            fullName: full,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            employeeId: user.role === 'patient'
              ? `PAT-${String(user.id).padStart(4, '0')}`
              : `EMP-${String(user.id).padStart(4, '0')}`,
            username: user.email.split('@')[0],
            email: user.email,
            phone: 'Not provided',
            department: ROLE_DEFAULT_DEPARTMENTS[user.role] || 'Hospital Operations',
            role: user.role,
            isActive: true,
            profilePhotoUpdatedAt: user.profilePhotoUpdatedAt || null,
            lastLogin: null,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [user]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoNotice(null);
    setPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await api.put('/auth/profile-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedAt = res.data?.data?.profilePhotoUpdatedAt || new Date().toISOString();
      if (user) {
        const updatedUser = { ...user, profilePhotoUpdatedAt: updatedAt };
        setUser(updatedUser);
        setStoredUser(updatedUser);
      }
      setProfile(prev => (prev ? { ...prev, profilePhotoUpdatedAt: updatedAt } : prev));
      setPhotoNotice({ text: 'Profile photo updated.', type: 'success' });
    } catch (err: any) {
      setPhotoNotice({ text: err?.response?.data?.message || 'Unable to upload photo.', type: 'error' });
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };

  const isActive = profile?.isActive !== false;
  const infoRows = profile
    ? [
        { icon: User, label: 'Full Name', value: profile.fullName },
        { icon: Mail, label: 'Email', value: profile.email },
        { icon: Phone, label: 'Phone', value: profile.phone },
        { icon: Briefcase, label: 'Employee ID', value: profile.employeeId },
        { icon: Building2, label: 'Department', value: profile.department },
        { icon: Shield, label: 'Role', value: formatJobRole(profile.role) },
      ]
    : [];

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-8">
      {/* Top Page Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-foreground leading-tight">
              My Profile
            </h1>
            <p className="text-xs text-muted-foreground">View your account information</p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
            isActive
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70'
              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
          <span>{isActive ? 'Active Account' : 'Inactive Account'}</span>
        </span>
      </div>

      {/* Healthcare Blue Gradient Profile Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 via-primary to-blue-500 text-white p-6 shadow-md">
        {/* Decorative Heart & Pulse Watermark */}
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-44 h-36 opacity-15"
          aria-hidden="true"
        >
          <path
            d="M90 124C86 124 82 122 79 119C50 93 18 66 18 39C18 20 33 6 52 6C65 6 77 12 85 22C93 12 105 6 118 6C137 6 152 20 152 39C152 66 120 93 91 119C89 122 87 124 90 124Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5"
          />
          <polyline
            points="10,66 56,66 70,40 84,88 98,52 108,66 170,66"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-fit shrink-0">
            <ProfileAvatar
              userId={profile?.id || user?.id || 0}
              hasPhoto={Boolean(profile?.profilePhotoUpdatedAt || user?.profilePhotoUpdatedAt)}
              photoVersion={profile?.profilePhotoUpdatedAt || user?.profilePhotoUpdatedAt}
              initials={getUserInitials(profile || user)}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white/20 text-white ring-4 ring-white/90 flex items-center justify-center text-2xl font-black shadow-lg"
            />
            {user?.role !== 'patient' && (
              <label
                title="Update profile photo"
                className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white text-primary flex items-center justify-center shadow-md cursor-pointer hover:scale-105 transition"
              >
                <Camera className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={photoUploading}
                  onChange={handlePhotoUpload}
                />
              </label>
            )}
          </div>

          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {loading ? 'Loading...' : profile?.fullName}
            </h2>
            <p className="text-sm italic text-blue-100 font-medium">
              {formatJobRole(profile?.role || user?.role)}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-blue-100/95 pt-1">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Last Login: {formatLastLogin(profile?.lastLogin)}</span>
            </div>
            {photoNotice && (
              <p
                role={photoNotice.type === 'error' ? 'alert' : 'status'}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg mt-1 ${
                  photoNotice.type === 'success'
                    ? 'bg-green-600 text-white border border-green-400/60'
                    : 'bg-red-600 text-white border border-red-400/60'
                }`}
              >
                {photoNotice.text}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Personal Information Card */}
      <div className="card shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5" />
          </span>
          <h3 className="text-sm font-extrabold text-foreground">Personal Information</h3>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-muted-foreground">Loading profile details...</div>
        ) : (
          <div className="divide-y divide-border/70">
            {infoRows.map(row => {
              const RowIcon = row.icon;
              return (
                <div
                  key={row.label}
                  className="px-5 py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-center hover:bg-muted/20 transition-colors"
                >
                  <div className="sm:col-span-4 flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
                    <RowIcon className="w-4 h-4 text-primary shrink-0" />
                    <span>{row.label}</span>
                  </div>
                  <div className="sm:col-span-8 text-xs sm:text-sm font-semibold text-foreground break-all">
                    {row.value}
                  </div>
                </div>
              );
            })}

            {/* Account Status Row */}
            <div className="px-5 py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-center hover:bg-muted/20 transition-colors">
              <div className="sm:col-span-4 flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
                <Calendar className="w-4 h-4 text-primary shrink-0" />
                <span>Account Status</span>
              </div>
              <div className="sm:col-span-8">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70'
                      : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isActive ? 'Active' : 'Inactive'}</span>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Security Reminder Footer Card */}
      <div className="rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 px-5 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-0.5">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-foreground">Security Reminder</h4>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Keep your password confidential and do not share your account with others.
            </p>
          </div>
        </div>
        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
};

export default MyProfilePage;
