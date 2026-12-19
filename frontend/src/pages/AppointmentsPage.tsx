import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useRoleAccess } from '../hooks/useRoleAccess';
import {
  useAppointments, useCreateAppointment,
  useCancelAppointment, useRescheduleAppointment,
} from '../hooks/useApi';
import {
  Calendar, Clock, CheckCircle2, XCircle, X, RefreshCw, Search,
  Plus, CalendarX, Eye, Stethoscope, Filter, UserCheck,
  User, ChevronDown, Info, CalendarCheck, Check, AlertTriangle
} from 'lucide-react';
import { StatusToast } from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface Appointment {
  id: number;
  patient_id: number;
  doctor_id: number;
  patient_name?: string;
  patient_phone?: string;
  doctor_name?: string;
  doctor_specialization?: string;
  appointment_date: string;
  status: string;
  reason?: string;
  notes?: string;
}

interface PatientOption {
  id: number;
  first_name: string;
  last_name: string;
  phone?: string;
  mrn?: string;
}

interface DoctorOption {
  id: number;
  first_name: string;
  last_name: string;
  specialization?: string;
  is_available?: boolean;
}

const inp =
  'w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none transition';
const lbl = 'block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5';

const STATUS_BADGE: Record<string, { label: string; pill: string; dot: string }> = {
  scheduled: {
    label: 'Scheduled',
    pill: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
    dot: 'bg-purple-600',
  },
  confirmed: {
    label: 'Confirmed',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    dot: 'bg-emerald-500',
  },
  completed: {
    label: 'Completed',
    pill: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    dot: 'bg-blue-600',
  },
  cancelled: {
    label: 'Cancelled',
    pill: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dot: 'bg-slate-500',
  },
  rescheduled: {
    label: 'Rescheduled',
    pill: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    dot: 'bg-amber-500',
  },
};

const MiniWaveSvg: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 120 36" className="w-24 h-7 opacity-45 pointer-events-none select-none" fill="none">
    <path
      d="M2 30 C 18 26, 26 16, 40 20 C 54 24, 64 10, 78 15 C 92 20, 104 6, 118 4"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M2 30 C 18 26, 26 16, 40 20 C 54 24, 64 10, 78 15 C 92 20, 104 6, 118 4 L 118 36 L 2 36 Z"
      fill={color}
      fillOpacity="0.14"
    />
  </svg>
);

const formatAppointmentId = (appt: Appointment): string => {
  const year = new Date(appt.appointment_date).getFullYear() || new Date().getFullYear();
  return `APT-${year}-${String(appt.id).padStart(5, '0')}`;
};

const formatDoctorName = (name?: string, id?: number): string => {
  if (!name) return `Doctor #${id ?? ''}`;
  const trimmed = name.trim();
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
};

const getInitials = (name?: string): string => {
  const parts = (name || 'Patient').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'P').slice(0, 2).toUpperCase();
};

const VISIT_TYPES = [
  'General Consultation',
  'Follow-up Visit',
  'Prenatal Care',
  'Pediatrics',
  'Cardiology',
  'Specialist Referral',
  'Routine Check-up',
  'Urgent Review',
];

const QUICK_TIME_SLOTS = [
  { label: '09:00 AM', value: '09:00' },
  { label: '09:30 AM', value: '09:30' },
  { label: '10:00 AM', value: '10:00' },
];

const EXTRA_TIME_SLOTS = [
  { label: '10:30 AM', value: '10:30' },
  { label: '11:00 AM', value: '11:00' },
  { label: '11:30 AM', value: '11:30' },
  { label: '02:00 PM', value: '14:00' },
  { label: '02:30 PM', value: '14:30' },
  { label: '03:00 PM', value: '15:00' },
  { label: '04:00 PM', value: '16:00' },
];

const formatSlotTime12h = (time24: string): string => {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr.slice(0, 2)} ${suffix}`;
};

const formatDisplayDate = (dateStr: string): string => {
  if (!dateStr) return 'Select date';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const AppointmentsPage: React.FC = () => {
  const { user } = useAuth();
  const { can } = useRoleAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming' | 'past'>('all');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [detailAppt, setDetailAppt] = useState<Appointment | null>(null);
  const [selectedAppt, setSelectedAppt] = useState<Appointment | null>(null);

  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);

  const [formData, setFormData] = useState({
    patientId: '',
    doctorId: '',
    appointmentDate: '',
    reason: 'General Consultation',
    notes: '',
  });
  const [patientSearch, setPatientSearch] = useState('');
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const [doctorSearch, setDoctorSearch] = useState('');
  const [showDoctorDropdown, setShowDoctorDropdown] = useState(false);
  const [selectedDateOnly, setSelectedDateOnly] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('09:00');
  const [showMoreTimes, setShowMoreTimes] = useState(false);
  const [rescheduleData, setRescheduleData] = useState({ newDate: '', reason: '' });
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'warning'; msg: string } | null>(null);

  const showToast = (type: 'success' | 'error' | 'warning', msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 5000);
  };

  // TanStack Query
  const { data, isLoading, refetch } = useAppointments({ status: statusFilter });
  const appointments: Appointment[] = data?.appointments ?? [];

  const createAppointment = useCreateAppointment();
  const cancelAppointment = useCancelAppointment();
  const rescheduleAppointment = useRescheduleAppointment();

  useEffect(() => {
    const loadDirectoryOptions = async () => {
      try {
        const docsRes = await api.get('/doctors');
        const docs = docsRes.data?.data?.doctors || docsRes.data?.doctors || [];
        if (Array.isArray(docs)) setDoctors(docs);
      } catch {
        // fallback to numeric input if unavailable
      }
      if (can('patients:view')) {
        try {
          const patsRes = await api.get('/patients?limit=100');
          const pats = patsRes.data?.data?.patients || patsRes.data?.patients || [];
          if (Array.isArray(pats)) setPatients(pats);
        } catch {
          // fallback to numeric input
        }
      }
    };
    void loadDirectoryOptions();
  }, []);

  const handleBook = () => {
    const defaultDate = new Date().toISOString().slice(0, 10);
    setSelectedDateOnly(defaultDate);
    setSelectedTimeSlot('09:00');
    setShowMoreTimes(false);
    setPatientSearch('');
    setDoctorSearch('');
    setShowPatientDropdown(false);
    setShowDoctorDropdown(false);
    setFormData({
      patientId: patients[0]?.id ? String(patients[0].id) : '',
      doctorId: doctors[0]?.id ? String(doctors[0].id) : '',
      appointmentDate: `${defaultDate}T09:00`,
      reason: 'General Consultation',
      notes: '',
    });
    navigate('/appointments/new');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createAppointment.isPending) return;
    setBookingError(null);
    if (!formData.patientId || !formData.doctorId) {
      const msg = 'Please select both a patient and an attending doctor.';
      setBookingError(msg);
      showToast('error', msg);
      return;
    }
    const combinedDate = formData.appointmentDate || `${selectedDateOnly}T${selectedTimeSlot}`;
    try {
      await createAppointment.mutateAsync({
        patientId: parseInt(formData.patientId, 10),
        doctorId: parseInt(formData.doctorId, 10),
        appointmentDate: combinedDate,
        reason: formData.reason || 'General Consultation',
        notes: formData.notes || undefined,
      });
      closeModal();
      showToast('success', 'Appointment booked successfully.');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to book appointment. Please try again.';
      setBookingError(msg);
      showToast('error', msg);
    }
  };

  const handleCancel = (appt: Appointment) => {
    setCancelTarget(appt);
  };

  const confirmCancelAppointment = async () => {
    if (!cancelTarget || cancelAppointment.isPending) return;
    try {
      await cancelAppointment.mutateAsync({ id: cancelTarget.id, reason: 'Cancelled by staff' });
      if (detailAppt?.id === cancelTarget.id) {
        setDetailAppt(null);
      }
      showToast('success', `Appointment for ${cancelTarget.patient_name || 'patient'} cancelled.`);
      setCancelTarget(null);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || err.message || 'Failed to cancel appointment');
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setBookingError(null);
    if (location.pathname.endsWith('/new')) {
      navigate('/appointments');
    }
  };

  const openReschedule = (appt: Appointment) => {
    setSelectedAppt(appt);
    setRescheduleError(null);
    setRescheduleData({ newDate: appt.appointment_date.slice(0, 16), reason: '' });
    setShowRescheduleModal(true);
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRescheduleError(null);
    try {
      await rescheduleAppointment.mutateAsync({
        id: selectedAppt!.id,
        newDate: rescheduleData.newDate,
        reason: rescheduleData.reason || 'Rescheduled',
      });
      setShowRescheduleModal(false);
      setDetailAppt(null);
      showToast('success', 'Appointment rescheduled successfully.');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to reschedule appointment';
      setRescheduleError(msg);
      showToast('error', msg);
    }
  };

  useEffect(() => {
    if (location.pathname.endsWith('/new')) {
      const patientId = searchParams.get('patient');
      const defaultDate = new Date().toISOString().slice(0, 10);
      setBookingError(null);
      setSelectedDateOnly(defaultDate);
      setSelectedTimeSlot('09:00');
      setShowMoreTimes(false);
      setPatientSearch('');
      setDoctorSearch('');
      setShowPatientDropdown(false);
      setShowDoctorDropdown(false);
      setFormData({
        patientId: patientId || '',
        doctorId: '',
        appointmentDate: `${defaultDate}T09:00`,
        reason: 'General Consultation',
        notes: '',
      });
      setShowModal(true);
    } else {
      setShowModal(false);
    }
  }, [location.pathname, searchParams]);

  const selectedPatientObj = useMemo(
    () => patients.find((p) => String(p.id) === String(formData.patientId)) || null,
    [patients, formData.patientId]
  );

  const selectedDoctorObj = useMemo(
    () => doctors.find((d) => String(d.id) === String(formData.doctorId)) || null,
    [doctors, formData.doctorId]
  );

  const filteredPatientOptions = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients.slice(0, 25);
    return patients
      .filter((p) => {
        const name = `${p.first_name} ${p.last_name}`.toLowerCase();
        return (
          name.includes(q) ||
          (p.mrn || '').toLowerCase().includes(q) ||
          String(p.id).includes(q) ||
          (p.phone || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [patients, patientSearch]);

  const filteredDoctorOptions = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter((d) => {
      const name = `${d.first_name} ${d.last_name}`.toLowerCase();
      return name.includes(q) || (d.specialization || '').toLowerCase().includes(q);
    });
  }, [doctors, doctorSearch]);

  const doctorFilterOptions = useMemo(() => {
    const names = new Set<string>();
    appointments.forEach((a) => {
      if (a.doctor_name) names.add(a.doctor_name);
    });
    doctors.forEach((d) => {
      names.add(`${d.first_name} ${d.last_name}`);
    });
    return Array.from(names).sort();
  }, [appointments, doctors]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    return appointments.filter((a) => {
      const apptCode = formatAppointmentId(a).toLowerCase();
      const matchesSearch =
        !q ||
        (a.patient_name || '').toLowerCase().includes(q) ||
        (a.doctor_name || '').toLowerCase().includes(q) ||
        (a.reason || '').toLowerCase().includes(q) ||
        apptCode.includes(q) ||
        String(a.id).includes(q);
      if (!matchesSearch) return false;

      if (doctorFilter && (a.doctor_name || '') !== doctorFilter) {
        return false;
      }

      if (dateFilter !== 'all') {
        const apptDate = new Date(a.appointment_date);
        if (dateFilter === 'today' && !(apptDate >= startOfToday && apptDate < endOfToday)) return false;
        if (dateFilter === 'upcoming' && !(apptDate >= startOfToday)) return false;
        if (dateFilter === 'past' && !(apptDate < startOfToday)) return false;
      }

      return true;
    });
  }, [appointments, search, doctorFilter, dateFilter]);

  const {
    page,
    limit,
    setPage,
    setLimit,
    totalItems,
    paginatedItems: paginatedAppointments,
  } = useClientPagination(filtered || [], 10);

  const todaysCount = appointments.filter((a) => String(a.appointment_date || '').slice(0, 10) === todayIso).length;
  const pendingCount = appointments.filter((a) =>
    ['scheduled', 'confirmed', 'rescheduled'].includes((a.status || '').toLowerCase())
  ).length;
  const completedCount = appointments.filter((a) => (a.status || '').toLowerCase() === 'completed').length;
  const cancelledCount = appointments.filter((a) => (a.status || '').toLowerCase() === 'cancelled').length;

  const hasActiveFilters = Boolean(search || dateFilter !== 'all' || doctorFilter || statusFilter);
  const canCheckIn = ['receptionist', 'admin', 'super_admin'].includes(user?.role || '');

  const clearFilters = () => {
    setSearch('');
    setDateFilter('all');
    setDoctorFilter('');
    setStatusFilter('');
  };

  return (
    <div className="space-y-5">
      {toast && (
        <StatusToast
          type={toast.type}
          message={toast.msg}
          onClose={() => setToast(null)}
        />
      )}

      {/* Hero Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-100/90 dark:border-slate-700 bg-gradient-to-r from-[#eef4fc] via-[#f4f8fe] to-[#e6effb] dark:from-slate-800 dark:via-slate-800/95 dark:to-slate-900 px-5 py-5 sm:px-6 shadow-xs">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/50 border border-blue-200/70 dark:border-blue-800 text-primary flex items-center justify-center shrink-0">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Appointments
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                View and manage patient appointments
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {can('appointments:create') && (
              <button
                type="button"
                onClick={handleBook}
                className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm transition active:scale-95 flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Book Appointment</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-blue-100 dark:border-blue-900/50 bg-gradient-to-br from-blue-50/90 via-white to-blue-50/40 dark:from-blue-950/30 dark:via-slate-800 dark:to-slate-800 p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Today&apos;s Appointments</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">{todaysCount}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Scheduled for today</p>
            </div>
          </div>
          <div className="flex justify-end mt-1">
            <MiniWaveSvg color="#3b82f6" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/30 dark:via-slate-800 dark:to-slate-800 p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Completed</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">{completedCount}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Completed visits</p>
            </div>
          </div>
          <div className="flex justify-end mt-1">
            <MiniWaveSvg color="#10b981" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 dark:border-amber-900/50 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/40 dark:from-amber-950/30 dark:via-slate-800 dark:to-slate-800 p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pending</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">{pendingCount}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Awaiting visit</p>
            </div>
          </div>
          <div className="flex justify-end mt-1">
            <MiniWaveSvg color="#f59e0b" />
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100 dark:border-violet-900/50 bg-gradient-to-br from-violet-50/90 via-white to-purple-50/40 dark:from-violet-950/30 dark:via-slate-800 dark:to-slate-800 p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-violet-500 text-white flex items-center justify-center shrink-0">
              <CalendarX className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Cancelled</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">{cancelledCount}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Cancelled appointments</p>
            </div>
          </div>
          <div className="flex justify-end mt-1">
            <MiniWaveSvg color="#8b5cf6" />
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white dark:bg-card rounded-2xl border border-border p-3 shadow-2xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by patient name, doctor, or appointment ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-10 pr-4 bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition"
          />
        </div>

        <div className="relative">
          <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
            className="h-10 pl-8 pr-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
        </div>

        <div className="relative">
          <Stethoscope className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="h-10 pl-8 pr-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer max-w-[180px]"
          >
            <option value="">All Doctors</option>
            {doctorFilterOptions.map((doc) => (
              <option key={doc} value={doc}>
                {formatDoctorName(doc)}
              </option>
            ))}
          </select>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <option value="">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="confirmed">Confirmed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="rescheduled">Rescheduled</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 text-primary" />
            <span>Clear</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isLoading}
          className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-primary' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Mobile Card List (< sm) */}
      <div className="sm:hidden space-y-3">
        {isLoading ? (
          <div className="p-8 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 mx-auto mb-2 animate-spin text-primary" />
            Loading appointments...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border p-8 text-center text-slate-400">
            <Calendar className="w-10 h-10 mx-auto mb-2 opacity-30 text-primary" />
            No appointments found
          </div>
        ) : (
          paginatedAppointments.map((appt) => {
            const conf = STATUS_BADGE[(appt.status || '').toLowerCase()] || STATUS_BADGE.scheduled;
            const isEditable = appt.status !== 'cancelled' && appt.status !== 'completed';
            return (
              <div
                key={appt.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-border p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/40 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(appt.patient_name)}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                        {appt.patient_name || `Patient #${appt.patient_id}`}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {formatAppointmentId(appt)} · {formatDoctorName(appt.doctor_name, appt.doctor_id)}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${conf.pill}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                    <span>{conf.label}</span>
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    <span>
                      {new Date(appt.appointment_date).toLocaleDateString()} at{' '}
                      {new Date(appt.appointment_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Visit Type: <span className="text-slate-800 dark:text-slate-200 font-medium">{appt.reason || 'General Consultation'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDetailAppt(appt)}
                    className="flex-1 py-2 text-xs font-semibold text-primary bg-primary/10 rounded-xl hover:bg-primary/20 transition cursor-pointer"
                  >
                    View
                  </button>
                  {can('appointments:edit') && isEditable && (
                    <button
                      type="button"
                      onClick={() => openReschedule(appt)}
                      className="flex-1 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 transition cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}
                  {can('appointments:cancel') && isEditable && (
                    <button
                      type="button"
                      onClick={() => handleCancel(appt)}
                      className="flex-1 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl hover:bg-rose-100 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        {!isLoading && totalItems > 0 && (
          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
            <TablePagination
              page={page}
              limit={limit}
              totalItems={totalItems}
              onPageChange={setPage}
              onLimitChange={setLimit}
              itemLabel="appointments"
            />
          </div>
        )}
      </div>

      {/* Desktop Data Table (>= sm) */}
      <div className="hidden sm:block bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">#</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Appointment ID</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Date &amp; Time</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Doctor</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Visit Type</th>
                <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    <RefreshCw className="w-6 h-6 mx-auto mb-2 animate-spin text-primary opacity-60" />
                    Loading appointments...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    <Calendar className="w-8 h-8 mx-auto mb-2 opacity-30 text-primary" />
                    No appointments matched your filters
                  </td>
                </tr>
              ) : (
                paginatedAppointments.map((appt, idx) => {
                  const conf = STATUS_BADGE[(appt.status || '').toLowerCase()] || STATUS_BADGE.scheduled;
                  const isEditable = appt.status !== 'cancelled' && appt.status !== 'completed';
                  const rowNum = (page - 1) * limit + idx + 1;
                  return (
                    <tr key={appt.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-300">{rowNum}</td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatAppointmentId(appt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                            {getInitials(appt.patient_name)}
                          </div>
                          <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                            {appt.patient_name || `Patient #${appt.patient_id}`}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs font-semibold text-foreground">
                          {new Date(appt.appointment_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(appt.appointment_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-foreground whitespace-nowrap">
                        {formatDoctorName(appt.doctor_name, appt.doctor_id)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted-foreground max-w-[180px] truncate" title={appt.reason}>
                        {appt.reason || 'General Consultation'}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${conf.pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                          <span>{conf.label}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailAppt(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary/50 hover:text-primary text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" />
                            <span>View</span>
                          </button>

                          {canCheckIn && isEditable && (
                            <button
                              type="button"
                              onClick={() => navigate(`/reception-workflow?patient_id=${appt.patient_id}`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 text-xs font-semibold text-primary transition cursor-pointer"
                              title="Open patient in Patient Intake"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Check-in</span>
                            </button>
                          )}

                          {can('appointments:edit') && isEditable && (
                            <button
                              type="button"
                              onClick={() => openReschedule(appt)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary/50 hover:text-primary text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5 text-primary" />
                              <span>Reschedule</span>
                            </button>
                          )}

                          {can('appointments:cancel') && isEditable && (
                            <button
                              type="button"
                              onClick={() => handleCancel(appt)}
                              aria-label="Cancel appointment"
                              title="Cancel appointment"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-full text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          limit={limit}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="appointments"
        />
      </div>

      {/* View Appointment Details Modal */}
      {detailAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Appointment {formatAppointmentId(detailAppt)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Scheduled visit details &amp; actions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAppt(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Patient</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {detailAppt.patient_name || `Patient #${detailAppt.patient_id}`}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Attending Doctor</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatDoctorName(detailAppt.doctor_name, detailAppt.doctor_id)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Date &amp; Time</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {new Date(detailAppt.appointment_date).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Status</span>
                  <span className="font-semibold capitalize text-primary">{detailAppt.status}</span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">Visit Type / Reason</span>
                <p className="text-slate-800 dark:text-slate-200 mt-0.5">{detailAppt.reason || 'General Consultation'}</p>
              </div>

              {detailAppt.notes && (
                <div>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">Notes</span>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5">{detailAppt.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {canCheckIn && detailAppt.status !== 'cancelled' && detailAppt.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => navigate(`/reception-workflow?patient_id=${detailAppt.patient_id}`)}
                    className="px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold cursor-pointer"
                  >
                    Open Intake / Check-in
                  </button>
                )}
                {can('appointments:edit') && detailAppt.status !== 'cancelled' && detailAppt.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAppt;
                      setDetailAppt(null);
                      openReschedule(target);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    Reschedule
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailAppt(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Booking Modal — Step-by-Step Clinical Appointment Flow */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800 text-primary flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-900 dark:text-white leading-tight">
                    Book Clinical Appointment
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Schedule a new appointment for a patient
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
              {bookingError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-rose-700 dark:text-rose-200"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="break-words">{bookingError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookingError(null)}
                    className="p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer shrink-0"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: Steps 1 to 5 */}
                <div className="lg:col-span-8 space-y-3.5">
                  {/* Step 1: Select Patient */}
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center">
                          1
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">Select Patient</span>
                      </div>
                      {patients.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowPatientDropdown((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/80 dark:bg-blue-950/50 text-primary text-xs font-semibold hover:bg-blue-100 transition cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Search Patient</span>
                        </button>
                      )}
                    </div>

                    {patients.length > 0 ? (
                      <div className="space-y-2 relative">
                        <div className="relative flex items-center">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                          <input
                            type="text"
                            value={patientSearch}
                            onFocus={() => setShowPatientDropdown(true)}
                            onChange={(e) => {
                              setPatientSearch(e.target.value);
                              setShowPatientDropdown(true);
                            }}
                            placeholder="Search patient by name, PID, or phone number..."
                            className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          />
                          {patientSearch && (
                            <button
                              type="button"
                              onClick={() => setPatientSearch('')}
                              className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                              aria-label="Clear patient search"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {showPatientDropdown && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredPatientOptions.length === 0 ? (
                              <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
                                No matching patients found
                              </div>
                            ) : (
                              filteredPatientOptions.map((p) => {
                                const isSel = String(p.id) === String(formData.patientId);
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                      setFormData((prev) => ({ ...prev, patientId: String(p.id) }));
                                      setShowPatientDropdown(false);
                                    }}
                                    className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                                      isSel
                                        ? 'bg-blue-50/80 dark:bg-blue-950/40 text-primary'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-semibold text-slate-900 dark:text-white">
                                        {p.first_name} {p.last_name}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        PID: {p.mrn || `PAT-${String(p.id).padStart(4, '0')}`}
                                        {p.phone ? ` • Phone: ${p.phone}` : ''}
                                      </div>
                                    </div>
                                    {isSel && <Check className="w-4 h-4 text-primary shrink-0" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}

                        {selectedPatientObj ? (
                          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/60 text-primary flex items-center justify-center shrink-0">
                                <User className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                  {selectedPatientObj.first_name} {selectedPatientObj.last_name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  PID: {selectedPatientObj.mrn || `PAT-${String(selectedPatientObj.id).padStart(4, '0')}`}
                                  {selectedPatientObj.phone ? ` • Phone: ${selectedPatientObj.phone}` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-emerald-700 text-[11px] font-semibold shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verified
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowPatientDropdown(true)}
                            className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-500 hover:border-primary hover:text-primary transition text-left cursor-pointer"
                          >
                            Click to choose a patient from directory...
                          </button>
                        )}
                      </div>
                    ) : (
                      <input
                        type="number"
                        required
                        placeholder="Enter Patient ID (e.g. 1)"
                        value={formData.patientId}
                        onChange={(e) => setFormData({ ...formData, patientId: e.target.value })}
                        className={inp}
                      />
                    )}
                  </div>

                  {/* Step 2: Select Doctor */}
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center">
                        2
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">Select Doctor</span>
                    </div>

                    {doctors.length > 0 ? (
                      <div className="space-y-2 relative">
                        <div className="relative flex items-center">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                          <input
                            type="text"
                            value={doctorSearch}
                            onFocus={() => setShowDoctorDropdown(true)}
                            onChange={(e) => {
                              setDoctorSearch(e.target.value);
                              setShowDoctorDropdown(true);
                            }}
                            placeholder="Search doctor by name or department..."
                            className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          />
                          {doctorSearch && (
                            <button
                              type="button"
                              onClick={() => setDoctorSearch('')}
                              className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                              aria-label="Clear doctor search"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {showDoctorDropdown && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredDoctorOptions.length === 0 ? (
                              <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
                                No matching doctors found
                              </div>
                            ) : (
                              filteredDoctorOptions.map((d) => {
                                const isSel = String(d.id) === String(formData.doctorId);
                                const isAvail = d.is_available !== false;
                                return (
                                  <button
                                    key={d.id}
                                    type="button"
                                    onClick={() => {
                                      setFormData((prev) => ({ ...prev, doctorId: String(d.id) }));
                                      setShowDoctorDropdown(false);
                                    }}
                                    className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                                      isSel
                                        ? 'bg-blue-50/80 dark:bg-blue-950/40 text-primary'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-semibold text-slate-900 dark:text-white">
                                        Dr. {d.first_name} {d.last_name}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {d.specialization || 'General Medicine'}
                                      </div>
                                    </div>
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      isAvail ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                                    }`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${isAvail ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                      {isAvail ? 'Available' : 'Busy'}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}

                        {selectedDoctorObj ? (
                          <button
                            type="button"
                            onClick={() => setShowDoctorDropdown((v) => !v)}
                            className="w-full rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-blue-50 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/60 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                                {`${selectedDoctorObj.first_name[0] || 'D'}${selectedDoctorObj.last_name[0] || ''}`.toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                  Dr. {selectedDoctorObj.first_name} {selectedDoctorObj.last_name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {formData.reason || 'General Consultation'} • {selectedDoctorObj.specialization || 'General Medicine'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-emerald-700 text-[11px] font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {selectedDoctorObj.is_available === false ? 'Busy' : 'Available'}
                              </span>
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowDoctorDropdown(true)}
                            className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-500 hover:border-primary hover:text-primary transition text-left cursor-pointer"
                          >
                            Click to choose an attending doctor...
                          </button>
                        )}
                      </div>
                    ) : (
                      <input
                        type="number"
                        required
                        placeholder="Enter Doctor ID (e.g. 2)"
                        value={formData.doctorId}
                        onChange={(e) => setFormData({ ...formData, doctorId: e.target.value })}
                        className={inp}
                      />
                    )}
                  </div>

                  {/* Steps 3 & 4 Row: Appointment Date & Time + Visit Type */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    {/* Step 3: Appointment Date & Time */}
                    <div className="md:col-span-7 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center">
                          3
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          Appointment Date &amp; Time
                        </span>
                      </div>

                      <div className="relative flex items-center">
                        <Calendar className="w-4 h-4 text-primary absolute left-3 pointer-events-none" />
                        <input
                          type="date"
                          required
                          value={selectedDateOnly}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setSelectedDateOnly(nextDate);
                            setFormData((prev) => ({
                              ...prev,
                              appointmentDate: nextDate ? `${nextDate}T${selectedTimeSlot}` : '',
                            }));
                          }}
                          className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {QUICK_TIME_SLOTS.map((slot) => {
                          const active = selectedTimeSlot === slot.value;
                          return (
                            <button
                              key={slot.value}
                              type="button"
                              onClick={() => {
                                setSelectedTimeSlot(slot.value);
                                setFormData((prev) => ({
                                  ...prev,
                                  appointmentDate: `${selectedDateOnly}T${slot.value}`,
                                }));
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                active
                                  ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                  : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-primary/50'
                              }`}
                            >
                              {slot.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setShowMoreTimes((v) => !v)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-primary hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>More</span>
                          <ChevronDown className={`w-3 h-3 transition-transform ${showMoreTimes ? 'rotate-180' : ''}`} />
                        </button>
                      </div>

                      {showMoreTimes && (
                        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {EXTRA_TIME_SLOTS.map((slot) => {
                              const active = selectedTimeSlot === slot.value;
                              return (
                                <button
                                  key={slot.value}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTimeSlot(slot.value);
                                    setFormData((prev) => ({
                                      ...prev,
                                      appointmentDate: `${selectedDateOnly}T${slot.value}`,
                                    }));
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                    active
                                      ? 'bg-primary text-primary-foreground border-primary'
                                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-primary/50'
                                  }`}
                                >
                                  {slot.label}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">Custom time:</span>
                            <input
                              type="time"
                              value={selectedTimeSlot}
                              onChange={(e) => {
                                const t = e.target.value || '09:00';
                                setSelectedTimeSlot(t);
                                setFormData((prev) => ({
                                  ...prev,
                                  appointmentDate: `${selectedDateOnly}T${t}`,
                                }));
                              }}
                              className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Step 4: Visit Type */}
                    <div className="md:col-span-5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center">
                          4
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">Visit Type</span>
                      </div>
                      <div className="relative flex items-center">
                        <Stethoscope className="w-4 h-4 text-primary absolute left-3 pointer-events-none" />
                        <select
                          value={formData.reason}
                          onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                          className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary cursor-pointer"
                        >
                          {VISIT_TYPES.map((vt) => (
                            <option key={vt} value={vt}>
                              {vt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Step 5: Reason / Note (Optional) */}
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center">
                        5
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        Reason / Note <span className="font-normal text-xs text-slate-400">(Optional)</span>
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                      <textarea
                        rows={2}
                        maxLength={250}
                        placeholder="e.g. Follow-up visit, routine check-up, or specific reason..."
                        value={formData.notes}
                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                        className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none"
                      />
                      <div className="text-right text-[10px] text-slate-400">
                        {formData.notes.length}/250
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Appointment Summary + Important Notes */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Appointment Summary Card */}
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                    <div className="bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">
                      Appointment Summary
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 px-4 py-1 text-xs">
                      <div className="py-3 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 mt-0.5">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-400">Patient</div>
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {selectedPatientObj
                                ? `${selectedPatientObj.first_name} ${selectedPatientObj.last_name}`
                                : formData.patientId
                                  ? `Patient #${formData.patientId}`
                                  : 'Not selected'}
                            </div>
                          </div>
                        </div>
                        {selectedPatientObj && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100/90 text-emerald-700 text-[10px] font-semibold shrink-0">
                            <Check className="w-3 h-3" /> Verified
                          </span>
                        )}
                      </div>

                      <div className="py-3 flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <UserCheck className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-400">Doctor</div>
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {selectedDoctorObj
                              ? `Dr. ${selectedDoctorObj.first_name} ${selectedDoctorObj.last_name}`
                              : formData.doctorId
                                ? `Doctor #${formData.doctorId}`
                                : 'Not selected'}
                          </div>
                          {selectedDoctorObj && (
                            <div className="text-[11px] text-slate-500 truncate">
                              {selectedDoctorObj.specialization || 'General Medicine'}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="py-3 flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Calendar className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-400">Date &amp; Time</div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {formatDisplayDate(selectedDateOnly)} • {formatSlotTime12h(selectedTimeSlot)}
                          </div>
                        </div>
                      </div>

                      <div className="py-3 flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Stethoscope className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-400">Visit Type</div>
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {formData.reason || 'General Consultation'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Important Notes Card */}
                  <div className="rounded-xl bg-blue-50/75 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <Info className="w-4 h-4 text-primary shrink-0" />
                      <span>Important Notes</span>
                    </div>
                    <ul className="space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Please arrive 15 minutes early.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Bring your ID and relevant documents.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Contact us if you need to reschedule.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeModal}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={createAppointment.isPending || !formData.patientId || !formData.doctorId}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>{createAppointment.isPending ? 'Booking...' : 'Book Appointment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {showRescheduleModal && selectedAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-primary" /> Reschedule Appointment
              </h3>
              <button
                type="button"
                onClick={() => setShowRescheduleModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleReschedule} className="space-y-3.5">
              {rescheduleError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-200"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="break-words">{rescheduleError}</span>
                </div>
              )}
              <div>
                <label className={lbl}>New Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={rescheduleData.newDate}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, newDate: e.target.value })}
                  className={inp}
                />
              </div>
              <div>
                <label className={lbl}>Reason for Change</label>
                <input
                  type="text"
                  placeholder="e.g. Patient requested, Doctor in surgery"
                  value={rescheduleData.reason}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, reason: e.target.value })}
                  className={inp}
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRescheduleModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rescheduleAppointment.isPending}
                  className="px-5 py-2 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {rescheduleAppointment.isPending ? 'Updating...' : 'Save New Time'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal (In-App Replacement for Native confirm) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Cancel Appointment?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Cancel the appointment for <strong className="text-slate-700 dark:text-slate-200">{cancelTarget.patient_name || 'this patient'}</strong>?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                Keep Appointment
              </button>
              <button
                type="button"
                disabled={cancelAppointment.isPending}
                onClick={confirmCancelAppointment}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {cancelAppointment.isPending ? 'Cancelling...' : 'Yes, Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppointmentsPage;
