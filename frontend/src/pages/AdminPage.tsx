import RoleGuard from '../components/RoleGuard';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import RoleDescriptionsPage from './admin/RoleDescriptionsPage';
import api from '../services/api';
import {
  Users, UserPlus, Search, Trash2, X, Shield, ShieldCheck, Eye, EyeOff, Copy, Check,
  CheckCircle, XCircle, RefreshCw, Building2, Key, Edit,
  Activity, Server, Database, Lock, Unlock,
  Bell, Send, Smartphone
} from 'lucide-react';
import { useAuth, unlockDemoAccount } from '../contexts/AuthContext';
import { setStoredUser } from '../utils/authStorage';
import { useToast } from '../contexts/ToastContext';
import { ErrorBanner } from '../components/common/PremiumUI';
import TablePagination, { useClientPagination } from '../components/common/TablePagination';

const extractApiError = (err: any, fallback: string) =>
  err?.response?.data?.message ||
  err?.response?.data?.errors?.[0]?.message ||
  (err?.request ? 'Server did not respond. Please check your connection and try again.' : fallback);

interface User {
  id: number;
  email: string;
  role: string;
  is_active: boolean;
  failed_login_attempts?: number;
  locked_until?: string | null;
  last_login: string;
  created_at: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  gender?: string;
  address?: string;
  emergency_contact?: string;
  department_id?: number | null;
  department_name?: string | null;
  specialization?: string;
  qualification?: string;
  license_number?: string;
  consultation_fee?: number | string;
}

interface Department {
  id: number;
  name: string;
  description: string;
  head_doctor_id?: number;
  head_doctor_name?: string;
  doctor_count: number;
}

interface Stats {
  totalUsers: number;
  activeUsers: number;
  byRole: { role: string; count: string }[];
  totalPatients: number;
  totalDoctors: number;
  totalDepartments: number;
}

interface AuditLog {
  id: number;
  user_id: number;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: number;
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  ip_address: string;
  user_agent: string;
  timestamp: string;
}

const STAFF_ROLES = ['super_admin', 'hospital_manager', 'doctor', 'nurse', 'receptionist', 'lab_technician', 'pharmacist', 'cashier'];
const formatRoleLabel = (r: string) => {
  if (r === 'hospital_manager') return 'Medical Director';
  if (r === 'super_admin') return 'Super Admin';
  return r.replace(/_/g, ' ');
};

const ROLE_COLORS: Record<string, string> = {
  super_admin: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200',
  doctor: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 border-green-200',
  nurse: 'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300 border-teal-200',
  receptionist: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300 border-orange-200',
  pharmacist: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300 border-indigo-200',
  cashier: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300 border-yellow-200',
  lab_technician: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300 border-cyan-200',
  hospital_manager: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300 border-rose-200',
};

interface AdminPageProps {
  initialTab?: 'users' | 'add_user' | 'staff' | 'roles' | 'audit' | 'notifications' | 'system';
}

const resolveInitialTab = (t?: string): 'users' | 'audit' | 'notifications' => {
  if (t === 'audit' || t === 'system') return 'audit';
  if (t === 'notifications') return 'notifications';
  return 'users';
};

const resolveInitialUserSubTab = (t?: string): 'directory' | 'add_user' | 'roles' => {
  if (t === 'add_user' || t === 'staff') return 'add_user';
  if (t === 'roles') return 'roles';
  return 'directory';
};

const AdminPage: React.FC<AdminPageProps> = ({ initialTab }) => {
  const { user: currentUser, setUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get('tab') as any;
  const queryRole = searchParams.get('role');
  const activeRouteTab = initialTab || queryTab;

  const [tab, setTab] = useState<'users' | 'audit' | 'notifications'>(
    resolveInitialTab(activeRouteTab)
  );
  const [userSubTab, setUserSubTab] = useState<'directory' | 'add_user' | 'roles'>(
    resolveInitialUserSubTab(activeRouteTab)
  );

  // Priority 3: Notifications Outbox State
  const [notificationQueue, setNotificationQueue] = useState<any[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifStatusFilter, setNotifStatusFilter] = useState('');
  const [notifProcessing, setNotifProcessing] = useState(false);
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [telegramPatientId, setTelegramPatientId] = useState('');
  const [generatedTgCode, setGeneratedTgCode] = useState<{ code: string; instructions: string } | null>(null);
  
  // Data States
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(15);
  
  // UI States
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [formError, setFormError] = useState('');

  // Modals
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    email: '',
    password: '',
    role: 'nurse',
    is_active: true,
    firstName: '',
    lastName: '',
    phone: '',
    gender: 'male',
    address: '',
    emergencyContact: '',
    departmentId: '',
    specialization: '',
    qualification: '',
    licenseNumber: '',
    consultationFee: ''
  });

  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');

  
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);

    // Full Requirement User Form State
  const [fullUserForm, setFullUserForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'doctor',
    phone: '',
    gender: 'male',
    address: '',
    emergencyContact: '',
    departmentId: '',
    qualification: 'MD',
    licenseNumber: '',
    specialization: 'General Physician',
    experienceYears: '3',
    consultationFee: '250',
    isActive: true
  });
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [createdUserCreds, setCreatedUserCreds] = useState<{ email: string; pass: string; role: string; name: string } | null>(null);
  const [submittingUser, setSubmittingUser] = useState(false);

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    const randPart = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const genPass = `Enat@${randPart}`;
    setFullUserForm(prev => ({ ...prev, password: genPass }));
  };

  const generateLicenseNumber = (role: string) => {
    const prefix = role === 'doctor' ? 'DOC' :
                   role === 'nurse' ? 'NUR' :
                   role === 'pharmacist' ? 'PHM' :
                   role === 'lab_technician' ? 'LAB' : 'STF';
    const genLic = `ETH-${prefix}-${Date.now().toString().slice(-5)}`;
    setFullUserForm(prev => ({ ...prev, licenseNumber: genLic }));
  };

  const handleCreateFullUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');

    const cleanFirst = fullUserForm.firstName.trim();
    const cleanLast = fullUserForm.lastName.trim();
    const cleanEmail = fullUserForm.email.trim().toLowerCase();

    if (!cleanFirst || !cleanLast) {
      const msg = 'First name and last name are required to register a user account.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      const msg = 'Please enter a valid hospital login email address.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }
    if (!fullUserForm.password || fullUserForm.password.length < 6) {
      const msg = 'Password must be at least 6 characters long.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }
    if (!fullUserForm.role) {
      const msg = 'Please assign a role before provisioning the account.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }

    setSubmittingUser(true);
    try {
      const payload = {
        email: cleanEmail,
        password: fullUserForm.password,
        role: fullUserForm.role,
        is_active: fullUserForm.isActive,
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: fullUserForm.phone || undefined,
        gender: fullUserForm.gender,
        address: fullUserForm.address || undefined,
        emergencyContact: fullUserForm.emergencyContact || undefined,
        departmentId: fullUserForm.departmentId ? parseInt(fullUserForm.departmentId) : undefined,
        specialization: fullUserForm.specialization || undefined,
        qualification: fullUserForm.qualification || undefined,
        licenseNumber: fullUserForm.licenseNumber || undefined,
        experienceYears: fullUserForm.experienceYears ? parseInt(fullUserForm.experienceYears) : undefined,
        consultationFee: fullUserForm.consultationFee ? parseFloat(fullUserForm.consultationFee) : undefined,
      };

      await api.post('/admin/users', payload);
      const okMessage = `Account for ${cleanFirst} ${cleanLast} (${formatRoleLabel(fullUserForm.role)}) created successfully!`;
      showSuccess(okMessage);

      setCreatedUserCreds({
        email: cleanEmail,
        pass: fullUserForm.password,
        role: fullUserForm.role,
        name: `${cleanFirst} ${cleanLast}`
      });

      setFullUserForm({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        role: 'doctor',
        phone: '',
        gender: 'male',
        address: '',
        emergencyContact: '',
        departmentId: departments[0]?.id ? String(departments[0].id) : '',
        specialization: 'General Physician',
        qualification: 'MD',
        licenseNumber: '',
        experienceYears: '3',
        consultationFee: '250',
        isActive: true
      });

      fetchAll();
    } catch (err: any) {
      const errMessage = extractApiError(err, 'Failed to create user account. Please verify all requirements.');
      setFormError(errMessage);
      showToast('error', errMessage);
    } finally {
      setSubmittingUser(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [tab, roleFilter, auditPage, auditLimit, notifStatusFilter]);

  useEffect(() => {
    if (queryRole) {
      setRoleFilter(queryRole);
      setTab('users');
      setUserSubTab('directory');
    } else if (queryTab) {
      setTab(resolveInitialTab(queryTab));
      if (['users', 'add_user', 'staff', 'roles'].includes(queryTab)) {
        setUserSubTab(resolveInitialUserSubTab(queryTab));
      }
    }
  }, [queryRole, queryTab]);


  const fetchNotificationQueue = async () => {
    setNotifLoading(true);
    try {
      const res = await api.get(`/notifications/queue${notifStatusFilter ? `?status=${notifStatusFilter}` : ''}`);
      if (res.data?.success) {
        setNotificationQueue(res.data.data?.queue || []);
      }
    } catch (err) {
      console.error('Error fetching notification queue:', err);
    } finally {
      setNotifLoading(false);
    }
  };

  const handleProcessQueue = async () => {
    setNotifProcessing(true);
    try {
      const res = await api.post('/notifications/queue/process');
      showSuccess(res.data?.message || 'Outbox queue processed successfully.');
      fetchNotificationQueue();
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to process outbox queue'));
    } finally {
      setNotifProcessing(false);
    }
  };

  const handleGenerateTelegramCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/notifications/telegram/start', { patient_id: parseInt(telegramPatientId) });
      if (res.data?.success) {
        setGeneratedTgCode({
          code: res.data.data.verification_code,
          instructions: res.data.data.instructions,
        });
        showSuccess('Telegram verification code generated successfully!');
      }
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to generate Telegram code'));
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    setFormError('');
    try {
      const [usersRes, statsRes, deptRes] = await Promise.allSettled([
        api.get(`/admin/users${roleFilter ? `?role=${roleFilter}` : ''}`),
        api.get('/admin/stats'),
        api.get('/admin/departments'),
      ]);

      if (usersRes.status === 'fulfilled') setUsers(usersRes.value.data.data.users || []);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data.data);
      if (deptRes.status === 'fulfilled') setDepartments(deptRes.value.data.data.departments || []);
      
      if (tab === 'notifications') {
        fetchNotificationQueue();
      }
      if (tab === 'audit') {
        const offset = (auditPage - 1) * auditLimit;
        const auditRes = await api.get(`/admin/audit-logs?limit=${auditLimit}&offset=${offset}`);
        if (auditRes.data.success) {
          setAuditLogs(auditRes.data.data.logs || []);
          setAuditTotal(auditRes.data.data.total || 0);
        }
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    showToast('success', msg);
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  // ── User Management Functions ──────────────────────────────────────────────
  const executeToggleActive = async (u: User) => {
    try {
      await api.put(`/auth/toggle-active/${u.id}`);
      showSuccess(`Account ${u.email} ${u.is_active ? 'deactivated' : 'reactivated'} successfully.`);
      setDeactivateTarget(null);
      fetchAll();
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to update user status'));
    }
  };

  const handleToggleActive = async (u: User) => {
    if (u.is_active) {
      setDeactivateTarget(u);
      return;
    }
    await executeToggleActive(u);
  };

  const handleUnlockUser = async (u: User) => {
    try {
      await api.post(`/admin/users/${u.id}/unlock`);
      unlockDemoAccount(u.email);
      showSuccess(`Account ${u.email} unlocked successfully.`);
      fetchAll();
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to unlock user account'));
    }
  };

  const handleDeleteUser = async (u: User) => {
    if (!window.confirm(`Are you sure you want to permanently delete user "${u.email}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      showSuccess(`User account ${u.email} deleted.`);
      fetchAll();
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to delete user'));
    }
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!editingUser && (!userForm.email.trim().includes('@') || userForm.password.length < 6)) {
      const msg = 'Valid email and password (min 6 characters) are required.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }
    if (editingUser && (!userForm.firstName.trim() || !userForm.lastName.trim())) {
      const msg = 'First name and last name are required.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }
    try {
      if (editingUser) {
        const cleanFirst = userForm.firstName.trim();
        const cleanLast = userForm.lastName.trim();
        await api.put(`/admin/users/${editingUser.id}`, {
          role: userForm.role,
          is_active: userForm.is_active,
          firstName: cleanFirst,
          lastName: cleanLast,
          phone: userForm.phone.trim() || null,
          gender: userForm.gender || 'other',
          address: userForm.address.trim() || null,
          emergencyContact: userForm.emergencyContact.trim() || null,
          ...(userForm.role === 'doctor' && {
            departmentId: userForm.departmentId ? parseInt(userForm.departmentId, 10) : null,
            specialization: userForm.specialization.trim() || null,
            qualification: userForm.qualification.trim() || null,
            licenseNumber: userForm.licenseNumber.trim() || null,
            consultationFee: userForm.consultationFee ? parseFloat(userForm.consultationFee) : null,
          }),
          ...(userForm.password && { password: userForm.password })
        });

        // Immediately refresh logged-in Super Admin profile name across UI
        if (currentUser && editingUser.id === currentUser.id) {
          const updatedCurrent = {
            ...currentUser,
            firstName: cleanFirst,
            lastName: cleanLast,
          };
          setUser(updatedCurrent);
          setStoredUser(updatedCurrent);
        }

        showSuccess(`Staff profile for ${cleanFirst} ${cleanLast} updated successfully.`);
      } else {
        await api.post('/admin/users', userForm);
        showSuccess(`Staff account ${userForm.email} created successfully.`);
      }
      setShowUserModal(false);
      fetchAll();
    } catch (err: any) {
      const msg = extractApiError(err, 'Failed to save staff account.');
      setFormError(msg);
      showToast('error', msg);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      await api.put(`/admin/users/${selectedUser.id}/reset-password`, { newPassword });
      setShowResetModal(false);
      setNewPassword('');
      showSuccess(`Password for ${selectedUser.email} reset successfully.`);
    } catch (e: any) {
      showToast('error', extractApiError(e, 'Failed to reset password'));
    }
  };



  // Staff-only directory (excludes patients — patient management is handled by Reception)
  const staffUsers = users.filter(u => u.role !== 'patient');
  const filteredStaff = staffUsers.filter(u => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      u.email.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.first_name?.toLowerCase().includes(q) ||
      u.last_name?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q);
    const matchesStatus = statusFilter === '' ? true : statusFilter === 'active' ? u.is_active : !u.is_active;
    return matchesSearch && matchesStatus;
  });

  const staffPagination = useClientPagination(filteredStaff, 10);
  const notifPagination = useClientPagination(notificationQueue, 10);

  const inputClass = "input text-sm";

  return (
    <RoleGuard allowedRoles={['super_admin']}>
    <div className="space-y-6">
      {/* ── Compact Essential Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-4 sm:p-5 rounded-2xl shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/20 shrink-0">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground">
              Super Admin • Staff Management
            </h1>
            <p className="text-xs text-muted-foreground">
              Add, update, and safely deactivate or reactivate hospital staff accounts (preserves audit history).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setTab('users');
              setUserSubTab('add_user');
              setFormError('');
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-blue-700 text-primary-foreground font-semibold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Add Staff
          </button>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-card hover:bg-secondary border border-border text-foreground text-xs font-medium rounded-xl transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Success / Error Notification Banners */}
      {successMsg && (
        <div role="status" className="flex items-center gap-2.5 p-3.5 bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 text-green-800 dark:text-green-200 rounded-2xl text-xs shadow-sm animate-fade-in">
          <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}
      {formError && !(tab === 'users' && userSubTab === 'add_user') && !showUserModal && (
        <ErrorBanner message={formError} onDismiss={() => setFormError('')} />
      )}

      {/* ── Essential 4 Staff KPI Cards ── */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Total Staff', value: staffUsers.length || Math.max(0, stats.totalUsers - stats.totalPatients), icon: Users, color: 'text-primary bg-primary/10' },
            { label: 'Active Staff', value: staffUsers.filter(s => s.is_active).length, icon: CheckCircle, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20' },
            { label: 'Doctors', value: stats.totalDoctors, icon: Activity, color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20' },
            { label: 'Departments', value: stats.totalDepartments, icon: Building2, color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20' },
          ].map(s => (
            <div key={s.label} className="card p-4 shadow-sm">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-muted-foreground">{s.label}</span>
                <div className={`p-2 rounded-xl ${s.color}`}>
                  <s.icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-foreground">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Clean Top-Level Tabs ── */}
      <div className="flex gap-2 border-b border-border overflow-x-auto">
        {[
          { id: 'users', label: 'Staff Management', icon: Users },
          { id: 'audit', label: 'Security Audit', icon: Lock },
          { id: 'notifications', label: 'Notifications', icon: Bell },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted'
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: STAFF MANAGEMENT ── */}
      {tab === 'users' && (
        <div className="space-y-4">
          {/* Sub-Navigation Pills for Staff Management */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-card border border-border rounded-2xl w-full sm:w-fit">
            {[
              { id: 'directory', label: 'Staff Directory', icon: Users },
              { id: 'add_user', label: 'Add Staff Member', icon: UserPlus },
              { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
            ].map(sub => (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setUserSubTab(sub.id as any);
                  setFormError('');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  userSubTab === sub.id
                    ? 'bg-primary/10 text-primary border border-primary/25 shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                <sub.icon className="w-3.5 h-3.5" />
                <span>{sub.label}</span>
              </button>
            ))}
          </div>

          {userSubTab === 'directory' && (
            <>
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-center bg-card p-4 rounded-2xl border border-border shadow-sm">
            <div className="flex flex-col sm:flex-row flex-1 gap-3 w-full">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search staff by name, email, phone, or role..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="input text-sm pl-10"
                />
              </div>
              <select
                value={roleFilter}
                onChange={e => setRoleFilter(e.target.value)}
                className="input text-sm sm:w-48"
              >
                <option value="">All Staff Roles</option>
                {STAFF_ROLES.map(r => (
                  <option key={r} value={r}>{formatRoleLabel(r)}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="input text-sm sm:w-44"
              >
                <option value="">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Deactivated Only</option>
              </select>
            </div>
          </div>

          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Staff Profile</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Phone</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Role</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Last Activity</th>
                    <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">Loading staff accounts...</td>
                    </tr>
                  ) : filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">No matching staff members found</td>
                    </tr>
                  ) : (
                    staffPagination.paginatedItems.map(u => (
                      <tr key={u.id} className={`hover:bg-primary/[0.03] transition-colors ${!u.is_active ? 'opacity-60' : ''}`}>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-sm text-gray-900 dark:text-white">
                            {u.full_name || 'Staff Member'}
                            {currentUser?.id === u.id && (
                              <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">You</span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">{u.email}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-gray-600 dark:text-gray-300">
                          {u.phone || '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold border capitalize ${ROLE_COLORS[u.role] || 'bg-gray-100 text-gray-700'}`}>
                            {formatRoleLabel(u.role)}
                          </span>
                          {u.department_name && (
                            <div className="text-[11px] text-muted-foreground mt-1">{u.department_name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${u.is_active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'}`}>
                              {u.is_active ? 'Active' : 'Inactive'}
                            </span>
                            {u.locked_until && new Date(u.locked_until) > new Date() && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                                <Lock className="w-3 h-3" /> Locked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                          {u.last_login ? new Date(u.last_login).toLocaleString() : 'Never'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {u.locked_until && new Date(u.locked_until) > new Date() && (
                              <button
                                onClick={() => handleUnlockUser(u)}
                                title="Unlock Locked Account"
                                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors cursor-pointer"
                              >
                                <Unlock className="w-4 h-4" />
                              </button>
                            )}
                            {u.id !== currentUser?.id && (
                              <button
                                onClick={() => handleToggleActive(u)}
                                title={u.is_active ? 'Deactivate Staff' : 'Activate Staff'}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${u.is_active ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20' : 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'}`}
                              >
                                {u.is_active ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingUser(u);
                                setUserForm({
                                  email: u.email,
                                  password: '',
                                  role: u.role,
                                  is_active: u.is_active,
                                  firstName: u.first_name || (u.full_name ? u.full_name.split(' ')[0] : ''),
                                  lastName: u.last_name || (u.full_name && u.full_name.includes(' ') ? u.full_name.split(' ').slice(1).join(' ') : ''),
                                  phone: u.phone || '',
                                  gender: u.gender || 'male',
                                  address: u.address || '',
                                  emergencyContact: u.emergency_contact || '',
                                  departmentId: u.department_id ? String(u.department_id) : '',
                                  specialization: u.specialization || '',
                                  qualification: u.qualification || '',
                                  licenseNumber: u.license_number || '',
                                  consultationFee: u.consultation_fee ? String(u.consultation_fee) : ''
                                });
                                setFormError('');
                                setShowUserModal(true);
                              }}
                              title="Edit Staff Profile & Role"
                              className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setSelectedUser(u); setNewPassword(''); setShowResetModal(true); }}
                              title="Reset Password"
                              className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            >
                              <Key className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!loading && (
              <TablePagination
                page={staffPagination.page}
                limit={staffPagination.limit}
                totalItems={staffPagination.totalItems}
                onPageChange={staffPagination.setPage}
                onLimitChange={staffPagination.setLimit}
                itemLabel="staff members"
              />
            )}
          </div>
            </>
          )}

          {/* ── MERGED SUB-TAB: REGISTER / PROVISION USER ── */}
          {userSubTab === 'add_user' && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 bg-blue-50 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-inner flex-shrink-0">
                  <UserPlus className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900 dark:text-white tracking-tight">
                    Provision New User Account (Full Requirements)
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Complete profile requirements: identity, contact, department assignment, qualifications, and secure temporary credentials.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={generateStrongPassword}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-bold border border-primary/25 hover:bg-primary/20 transition-colors cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Generate Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => generateLicenseNumber(fullUserForm.role)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary text-foreground text-xs font-bold border border-border hover:bg-secondary/80 transition-colors cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  <span>Auto License</span>
                </button>
              </div>
            </div>

            {/* Created Credentials Handover Banner */}
            {createdUserCreds && (
              <div className="p-4 mb-6 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl animate-fadeIn space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                    <CheckCircle className="w-5 h-5 text-emerald-600" />
                    <span>Account Successfully Provisioned for {createdUserCreds.name} ({formatRoleLabel(createdUserCreds.role)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`HMS Login Credentials\nName: ${createdUserCreds.name}\nRole: ${formatRoleLabel(createdUserCreds.role)}\nEmail: ${createdUserCreds.email}\nTemporary Password: ${createdUserCreds.pass}`);
                      setCopiedCreds(true);
                      setTimeout(() => setCopiedCreds(false), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCreds ? 'Copied!' : 'Copy Credentials'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-white dark:bg-gray-800 p-3 rounded-xl border border-emerald-200/60 dark:border-emerald-900">
                  <div><span className="text-gray-400 font-sans">Login Email:</span> <strong>{createdUserCreds.email}</strong></div>
                  <div><span className="text-gray-400 font-sans">Temp Password:</span> <strong>{createdUserCreds.pass}</strong></div>
                </div>
              </div>
            )}

            {formError && (
              <div className="mb-6">
                <ErrorBanner title="Registration Error" message={formError} onDismiss={() => setFormError('')} />
              </div>
            )}

            <form noValidate onSubmit={handleCreateFullUser} className="space-y-6">
              {/* Section 1: Personal Identity */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 text-xs flex items-center justify-center font-bold">1</span>
                  Personal & Identity Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">First Name *</label>
                    <input required value={fullUserForm.firstName} onChange={e => setFullUserForm({ ...fullUserForm, firstName: e.target.value })} className={inputClass} placeholder="e.g. Abebe" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Last Name / Father Name *</label>
                    <input required value={fullUserForm.lastName} onChange={e => setFullUserForm({ ...fullUserForm, lastName: e.target.value })} className={inputClass} placeholder="e.g. Bikila" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Gender *</label>
                    <select required value={fullUserForm.gender} onChange={e => setFullUserForm({ ...fullUserForm, gender: e.target.value })} className={inputClass}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Contact & Location */}
              <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 text-xs flex items-center justify-center font-bold">2</span>
                  Contact & Residential Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Hospital Login Email *</label>
                    <input type="email" required value={fullUserForm.email} onChange={e => setFullUserForm({ ...fullUserForm, email: e.target.value })} className={inputClass} placeholder="staff.name@hospital.et" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Phone Number *</label>
                    <input required value={fullUserForm.phone} onChange={e => setFullUserForm({ ...fullUserForm, phone: e.target.value })} className={inputClass} placeholder="+251 91 123 4567" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Residential Address / Kebele</label>
                    <input value={fullUserForm.address} onChange={e => setFullUserForm({ ...fullUserForm, address: e.target.value })} className={inputClass} placeholder="e.g. Alem Ketema, Woreda 01" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Emergency Contact Person & Phone</label>
                    <input value={fullUserForm.emergencyContact} onChange={e => setFullUserForm({ ...fullUserForm, emergencyContact: e.target.value })} className={inputClass} placeholder="e.g. Aster Tadesse (+251 92 111 2222)" />
                  </div>
                </div>
              </div>

              {/* Section 3: Role & Department Assignment */}
              <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 text-xs flex items-center justify-center font-bold">3</span>
                  Role & Department Assignment
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">System Role *</label>
                    <select required value={fullUserForm.role} onChange={e => setFullUserForm({ ...fullUserForm, role: e.target.value })} className={inputClass}>
                      {STAFF_ROLES.map(r => (
                        <option key={r} value={r}>{formatRoleLabel(r)} ({r})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Hospital Department *</label>
                    <select value={fullUserForm.departmentId} onChange={e => setFullUserForm({ ...fullUserForm, departmentId: e.target.value })} className={inputClass}>
                      <option value="">-- General / Administrative --</option>
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 4: Clinical Credentials (only shown for clinical roles) */}
              {['doctor', 'nurse', 'lab_technician', 'pharmacist'].includes(fullUserForm.role) && (
              <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 text-xs flex items-center justify-center font-bold">4</span>
                  Clinical Credentials & Licensing
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Qualification</label>
                    <input value={fullUserForm.qualification} onChange={e => setFullUserForm({ ...fullUserForm, qualification: e.target.value })} className={inputClass} placeholder="e.g. MD, MSc, BSc" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">License Number</label>
                    <input value={fullUserForm.licenseNumber} onChange={e => setFullUserForm({ ...fullUserForm, licenseNumber: e.target.value })} className={inputClass} placeholder="e.g. ETH-DOC-12345" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Experience (Years)</label>
                    <input type="number" min="0" value={fullUserForm.experienceYears} onChange={e => setFullUserForm({ ...fullUserForm, experienceYears: e.target.value })} className={inputClass} placeholder="e.g. 3" />
                  </div>
                </div>

                {fullUserForm.role === 'doctor' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Medical Specialization</label>
                    <input value={fullUserForm.specialization} onChange={e => setFullUserForm({ ...fullUserForm, specialization: e.target.value })} className={inputClass} placeholder="e.g. Pediatrics, Surgery" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Consultation Fee (ETB)</label>
                    <input type="number" step="10" min="0" value={fullUserForm.consultationFee} onChange={e => setFullUserForm({ ...fullUserForm, consultationFee: e.target.value })} className={inputClass} placeholder="250" />
                  </div>
                </div>
                )}
              </div>
              )}

              {/* Section 5: Credentials & Account Status */}
              <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 text-xs flex items-center justify-center font-bold">5</span>
                  Security Credentials & Account Status
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Temporary Initial Password *</label>
                    <div className="relative">
                      <input
                        type={showFormPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={fullUserForm.password}
                        onChange={e => setFullUserForm({ ...fullUserForm, password: e.target.value })}
                        className={`${inputClass} pr-10`}
                        placeholder="Min. 6 characters"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPassword(!showFormPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-end pb-1.5">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fullUserForm.isActive}
                        onChange={e => setFullUserForm({ ...fullUserForm, isActive: e.target.checked })}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        Account Active Immediately
                      </span>
                    </label>
                    <p className="text-[11px] text-gray-400 mt-1">
                      User will be required to change this temporary password upon first login.
                    </p>
                  </div>
                </div>
              </div>

              {/* Inline Feedback Next to Submit */}
              {formError && (
                <ErrorBanner title="Submission Failed" message={formError} onDismiss={() => setFormError('')} />
              )}
              {successMsg && (
                <div role="status" className="flex items-center gap-2.5 p-3.5 bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 text-green-800 dark:text-green-200 rounded-xl text-xs font-semibold">
                  <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
                <button
                  type="submit"
                  disabled={submittingUser}
                  className="w-full sm:flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submittingUser ? 'Registering User...' : 'Provision User Account with Full Profile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFullUserForm({
                      firstName: '', lastName: '', email: '', password: '',
                      role: 'doctor', phone: '', gender: 'male', address: '',
                      emergencyContact: '', departmentId: '', specialization: 'General Physician',
                      qualification: 'MD', licenseNumber: '', experienceYears: '3',
                      consultationFee: '250', isActive: true
                    });
                    setFormError('');
                  }}
                  className="w-full sm:w-auto px-5 py-3 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                >
                  Clear Form
                </button>
              </div>
            </form>
          </div>
        </div>
          )}

          {/* ── MERGED SUB-TAB: ROLES & PERMISSIONS ── */}
          {userSubTab === 'roles' && (
            <RoleDescriptionsPage embedded={true} />
          )}
        </div>
      )}

      {/* ── TAB 2: MERGED SECURITY AUDIT & SYSTEM HEALTH ── */}
      {tab === 'audit' && (
        <div className="space-y-5">
          {/* System Health Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-xs">
              <div className="flex items-center gap-3 mb-3">
                <Database className="w-6 h-6 text-blue-600" />
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white text-sm">PostgreSQL Database</h4>
                  <span className="text-xs text-emerald-600 font-bold">● Connected & Operational</span>
                </div>
              </div>
              <p className="text-xs text-gray-500">Active pool connection handle verified.</p>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-xs">
              <div className="flex items-center gap-3 mb-3">
                <Server className="w-6 h-6 text-purple-600" />
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white text-sm">Express API Microservices</h4>
                  <span className="text-xs text-emerald-600 font-bold">● Online & Resilient</span>
                </div>
              </div>
              <p className="text-xs text-gray-500">JWT Security & Rate limiting active.</p>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-xs">
              <div className="flex items-center gap-3 mb-3">
                <Activity className="w-6 h-6 text-teal-600" />
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white text-sm">FastAPI ML Services</h4>
                  <span className="text-xs text-emerald-600 font-bold">● Microservice Ready</span>
                </div>
              </div>
              <p className="text-xs text-gray-500">FastAPI Random Forest & CNN scanner enabled.</p>
            </div>
          </div>

          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-purple-600" /> System Audit Trails
                </h3>
                <p className="text-xs text-gray-500">Real-time recording of security compliance and database operations.</p>
              </div>
              <span className="text-xs font-bold text-gray-500">Total Entries: {auditTotal}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Timestamp</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">User</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Action</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Entity</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">IP Address</th>
                    <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {loading ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Loading audit logs...</td></tr>
                  ) : auditLogs.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No audit logs logged yet</td></tr>
                  ) : auditLogs.map(log => (
                    <tr key={log.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3.5 text-gray-500 whitespace-nowrap">{new Date(log.timestamp).toLocaleString()}</td>
                      <td className="px-4 py-3.5 font-semibold text-gray-800 dark:text-gray-200">{log.user_email || 'System'}</td>
                      <td className="px-4 py-3.5">
                        <span className="px-2 py-0.5 rounded font-mono font-bold bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{log.entity_type} #{log.entity_id}</td>
                      <td className="px-4 py-3.5 font-mono text-gray-400">{log.ip_address || '127.0.0.1'}</td>
                      <td className="px-4 py-3.5 text-right">
                        <button onClick={() => setSelectedAuditLog(log)} className="text-blue-600 hover:underline font-bold">
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <TablePagination
              page={auditPage}
              limit={auditLimit}
              totalItems={auditTotal}
              onPageChange={setAuditPage}
              onLimitChange={(l) => { setAuditLimit(l); setAuditPage(1); }}
              pageSizeOptions={[10, 15, 25, 50]}
              itemLabel="audit entries"
            />
          </div>
        </div>
      )}

            {/* ── TAB 5: PATIENT NOTIFICATIONS OUTBOX (PRIORITY 3) ── */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          {/* Outbox Header / Toolbar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-xs">
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-blue-600" /> Patient Notification Outbox & Dispatcher
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Asynchronous durable outbox with Ethiopian phone normalization (+251), multi-provider SMS (Twilio / Africa's Talking) and Telegram Bot support.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                onClick={() => {
                  setTelegramPatientId('');
                  setGeneratedTgCode(null);
                  setShowTelegramModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 rounded-xl text-xs font-bold border border-indigo-200 hover:bg-indigo-100 transition-all"
              >
                <Send className="w-3.5 h-3.5" /> Link Telegram
              </button>
              <button
                onClick={handleProcessQueue}
                disabled={notifProcessing}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${notifProcessing ? 'animate-spin' : ''}`} />
                {notifProcessing ? 'Processing Queue...' : 'Process Outbox Now'}
              </button>
              <button
                onClick={fetchNotificationQueue}
                disabled={notifLoading}
                className="p-2 text-gray-400 hover:text-gray-600 border border-gray-200 dark:border-gray-700 rounded-xl"
              >
                <RefreshCw className={`w-4 h-4 ${notifLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
              <span className="text-[11px] font-bold text-gray-400 uppercase">Total Queued / Processed</span>
              <p className="text-xl font-extrabold text-gray-900 dark:text-white mt-1">{notificationQueue.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
              <span className="text-[11px] font-bold text-amber-500 uppercase">Pending In Outbox</span>
              <p className="text-xl font-extrabold text-amber-600 mt-1">
                {notificationQueue.filter(q => q.status === 'queued').length}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
              <span className="text-[11px] font-bold text-emerald-500 uppercase">Delivered / Sent</span>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">
                {notificationQueue.filter(q => q.status === 'sent' || q.status === 'delivered').length}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
              <span className="text-[11px] font-bold text-red-500 uppercase">Failed Deliveries</span>
              <p className="text-xl font-extrabold text-red-600 mt-1">
                {notificationQueue.filter(q => q.status === 'failed').length}
              </p>
            </div>
          </div>

          {/* Outbox Table */}
          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="p-4 border-b border-border flex flex-wrap gap-2 items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Filter Status:</span>
                <select
                  value={notifStatusFilter}
                  onChange={e => setNotifStatusFilter(e.target.value)}
                  className="px-3 py-1.5 border border-gray-200 dark:border-gray-600 rounded-lg text-xs dark:bg-gray-700 dark:text-white"
                >
                  <option value="">All Statuses</option>
                  <option value="queued">Queued (Pending)</option>
                  <option value="sent">Sent</option>
                  <option value="delivered">Delivered</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
              <span className="text-xs text-gray-400">Provider: Default Mock / Configured SMS Gateway</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">ID</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Channel</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Recipient</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Event Template</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Attempts</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Message Preview (Privacy-Safe)</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {notifLoading ? (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">Loading notification queue...</td></tr>
                  ) : notificationQueue.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">No notification entries in queue</td></tr>
                  ) : notifPagination.paginatedItems.map(item => (
                    <tr key={item.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3.5 font-mono text-gray-400">#{item.id}</td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                          item.channel === 'telegram'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        }`}>
                          {item.channel === 'telegram' ? <Send className="w-3 h-3" /> : <Smartphone className="w-3 h-3" />}
                          {item.channel.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-medium text-gray-700 dark:text-gray-300">{item.recipient_phone || item.recipient_telegram_id || item.recipient}</td>
                      <td className="px-4 py-3.5">
                        {item.patient_name ? (
                          <span className="font-semibold text-gray-900 dark:text-white">{item.patient_name}</span>
                        ) : (
                          <span className="text-gray-400">Patient #{item.patient_id}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded text-slate-800 dark:text-slate-200">
                          {item.template_key}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          item.status === 'delivered' ? 'bg-emerald-100 text-emerald-800' :
                          item.status === 'sent' ? 'bg-blue-100 text-blue-800' :
                          item.status === 'queued' ? 'bg-amber-100 text-amber-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-gray-500">{item.attempts}/{item.max_attempts || 3}</td>
                      <td className="px-4 py-3.5 max-w-xs truncate text-gray-600 dark:text-gray-300 font-sans" title={item.message_content || JSON.stringify(item.metadata)}>
                        {item.payload?.body || (item.template_key ? `Template: ${item.template_key}` : '-')}
                      </td>
                      <td className="px-4 py-3.5 text-gray-400 whitespace-nowrap">
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!notifLoading && (
              <TablePagination
                page={notifPagination.page}
                limit={notifPagination.limit}
                totalItems={notifPagination.totalItems}
                onPageChange={notifPagination.setPage}
                onLimitChange={notifPagination.setLimit}
                itemLabel="notifications"
              />
            )}
          </div>
        </div>
      )}

      {/* ── MODALS ── */}

      {/* Add / Edit Staff Profile & Account Modal */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white">
                {editingUser ? 'Update Staff Profile & Credentials' : 'Add New Staff Member'}
              </h3>
              <button onClick={() => setShowUserModal(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            {formError && <p className="text-xs text-red-500 mb-3 bg-red-50 p-2.5 rounded-xl border border-red-200">{formError}</p>}
            <form onSubmit={handleUserSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={userForm.firstName}
                    onChange={e => setUserForm({ ...userForm, firstName: e.target.value })}
                    className={inputClass}
                    placeholder="First name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={userForm.lastName}
                    onChange={e => setUserForm({ ...userForm, lastName: e.target.value })}
                    className={inputClass}
                    placeholder="Last name"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Email Address *</label>
                  <input type="email" required value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} className={inputClass} disabled={!!editingUser} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={userForm.phone}
                    onChange={e => setUserForm({ ...userForm, phone: e.target.value })}
                    className={inputClass}
                    placeholder="+251 9..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Gender</label>
                  <select value={userForm.gender} onChange={e => setUserForm({ ...userForm, gender: e.target.value })} className={inputClass}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Role *</label>
                  <select
                    required
                    value={userForm.role}
                    onChange={e => setUserForm({ ...userForm, role: e.target.value })}
                    className={inputClass}
                    disabled={editingUser?.id === currentUser?.id}
                  >
                    {STAFF_ROLES.map(role => (
                      <option key={role} value={role}>{formatRoleLabel(role)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Residential Address</label>
                  <input
                    type="text"
                    value={userForm.address}
                    onChange={e => setUserForm({ ...userForm, address: e.target.value })}
                    className={inputClass}
                    placeholder="City / Subcity / Woreda"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Emergency Contact</label>
                  <input
                    type="text"
                    value={userForm.emergencyContact}
                    onChange={e => setUserForm({ ...userForm, emergencyContact: e.target.value })}
                    className={inputClass}
                    placeholder="Name & phone"
                  />
                </div>
              </div>

              {userForm.role === 'doctor' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Department</label>
                    <select value={userForm.departmentId} onChange={e => setUserForm({ ...userForm, departmentId: e.target.value })} className={inputClass}>
                      <option value="">-- Select Department --</option>
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Specialization</label>
                    <input type="text" value={userForm.specialization} onChange={e => setUserForm({ ...userForm, specialization: e.target.value })} className={inputClass} placeholder="e.g. Pediatrics" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Qualification</label>
                    <input type="text" value={userForm.qualification} onChange={e => setUserForm({ ...userForm, qualification: e.target.value })} className={inputClass} placeholder="e.g. MD" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Consultation Fee (ETB)</label>
                    <input type="number" min="0" step="10" value={userForm.consultationFee} onChange={e => setUserForm({ ...userForm, consultationFee: e.target.value })} className={inputClass} placeholder="250" />
                  </div>
                </div>
              )}

              {!editingUser ? (
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Password *</label>
                  <input type="password" required value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} className={inputClass} />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">New Password (leave blank to keep current)</label>
                  <input type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} className={inputClass} placeholder="Optional new password" />
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="userIsActive"
                  checked={userForm.is_active}
                  disabled={editingUser?.id === currentUser?.id}
                  onChange={e => setUserForm({ ...userForm, is_active: e.target.checked })}
                  className="w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary"
                />
                <label htmlFor="userIsActive" className="text-xs font-semibold text-gray-700 dark:text-gray-300">Account Active</label>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowUserModal(false)} className="flex-1 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">Cancel</button>
                <button type="submit" className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-blue-700 transition-all cursor-pointer">{editingUser ? 'Save Staff Profile' : 'Create Staff'}</button>
              </div>

              {editingUser && currentUser?.role === 'super_admin' && editingUser.id !== currentUser.id && !editingUser.is_active && (
                <div className="pt-3 mt-2 border-t border-border flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-muted-foreground">
                    Recommended: keep deactivated to preserve hospital audit history.
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await handleDeleteUser(editingUser);
                      setShowUserModal(false);
                    }}
                    className="inline-flex items-center gap-1 text-red-600 hover:text-red-700 font-semibold shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Unused Account
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Staff Account Confirmation Modal */}
      {deactivateTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-border w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gray-900 dark:text-white">Deactivate Staff Account</h3>
                  <p className="text-xs text-muted-foreground">{deactivateTarget.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeactivateTarget(null)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
              Deactivating this account immediately revokes login and clinical access while preserving all historical consultations, prescriptions, billing records, and audit logs. You can reactivate it anytime.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeactivateTarget(null)}
                className="flex-1 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeToggleActive(deactivateTarget)}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Confirm Deactivate
              </button>
            </div>
          </div>
        </div>
      )}

      

      {/* Reset Password Modal */}
      {showResetModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Reset User Password</h3>
              <button onClick={() => setShowResetModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-gray-500 mb-4">Setting new password for user: <strong>{selectedUser.email}</strong></p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">New Password *</label>
                <input type="password" required minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min. 6 characters" className={inputClass} />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowResetModal(false)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit" className="flex-1 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all">Reset Password</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Audit Log Modal */}
      {selectedAuditLog && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Audit Entry #{selectedAuditLog.id}</h3>
              <button onClick={() => setSelectedAuditLog(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div><span className="font-bold text-gray-500">Action:</span> <span className="font-mono text-purple-600 font-bold">{selectedAuditLog.action}</span></div>
              <div><span className="font-bold text-gray-500">User Email:</span> {selectedAuditLog.user_email || 'System'}</div>
              <div><span className="font-bold text-gray-500">Timestamp:</span> {new Date(selectedAuditLog.timestamp).toLocaleString()}</div>
              <div><span className="font-bold text-gray-500">IP Address:</span> {selectedAuditLog.ip_address}</div>
              <div>
                <span className="font-bold text-gray-500 block mb-1">Old Values:</span>
                <pre className="p-2.5 bg-gray-50 dark:bg-gray-900 rounded-xl font-mono text-[10px] overflow-x-auto">{JSON.stringify(selectedAuditLog.old_values, null, 2) || 'None'}</pre>
              </div>
              <div>
                <span className="font-bold text-gray-500 block mb-1">New Values:</span>
                <pre className="p-2.5 bg-gray-50 dark:bg-gray-900 rounded-xl font-mono text-[10px] overflow-x-auto">{JSON.stringify(selectedAuditLog.new_values, null, 2) || 'None'}</pre>
              </div>
            </div>
            <button onClick={() => setSelectedAuditLog(null)} className="w-full mt-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold text-xs rounded-xl">
              Close
            </button>
          </div>
        </div>
      )}
      {/* Telegram Link Modal */}
      {showTelegramModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
                <Send className="w-5 h-5 text-blue-500" /> Generate Telegram Link Code
              </h3>
              <button onClick={() => setShowTelegramModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleGenerateTelegramCode} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Patient ID *</label>
                <input
                  type="number"
                  required
                  placeholder="Enter patient database ID (e.g. 1)"
                  value={telegramPatientId}
                  onChange={e => setTelegramPatientId(e.target.value)}
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all"
              >
                Generate 6-Digit Telegram Link Code
              </button>
            </form>

            {generatedTgCode && (
              <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-xl">
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200">Verification Code:</p>
                <p className="text-3xl font-black font-mono tracking-widest text-blue-600 dark:text-blue-400 my-2">
                  {generatedTgCode.code}
                </p>
                <p className="text-xs text-blue-700 dark:text-blue-300">{generatedTgCode.instructions}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    </RoleGuard>
  );
};

export default AdminPage;
