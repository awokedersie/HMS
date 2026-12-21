import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useRoleAccess } from '../hooks/useRoleAccess';
import { usePatients, useDeletePatient, qk } from '../hooks/useApi';
import type { Patient } from '../hooks/useApi';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus, Search, Edit, Trash2, X, Eye, Users, QrCode,
  CheckCircle2, Phone, User as UserIcon, Check,
  MoreHorizontal, ChevronDown, Loader2, ArrowRight
} from 'lucide-react';
import { TablePagination } from '../components/common/TablePagination';
import api from '../services/api';
import PatientQRCode from '../components/PatientQRCode';
import type { PatientCardData } from '../components/PatientIDCard';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientRegistrationModal from '../components/PatientRegistrationModal';
import { useToast } from '../contexts/ToastContext';

const MaleSymbolIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="10" cy="14" r="5" />
    <path d="M19 5l-5.4 5.4" />
    <path d="M15 5h4v4" />
  </svg>
);

const FemaleSymbolIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="9" r="5" />
    <path d="M12 14v7" />
    <path d="M9 18h6" />
  </svg>
);

const GENDER_OPTIONS = [
  { value: 'all', label: 'All Genders' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const AVATAR_STYLES = [
  'bg-blue-500/12 text-blue-600 dark:text-blue-300 border-blue-500/20',
  'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/20',
  'bg-sky-500/12 text-sky-600 dark:text-sky-300 border-sky-500/20',
  'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/20',
];

const BLOOD_BADGE_STYLES: Record<string, string> = {
  'O+': 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  'O-': 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  'A+': 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
  'A-': 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
  'B+': 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  'B-': 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  'AB+': 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  'AB-': 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
};

const formatMrn = (p: Patient): string => p.mrn || `PAT-${String(p.id).padStart(4, '0')}`;

const formatShortDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
};

const computeAgeLabel = (dob?: string | null): string => {
  if (!dob) return '—';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return '—';
  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    years--;
  }
  return `${Math.max(0, years)} yrs`;
};

const formatRelativeVisit = (iso?: string | null): { label: string; dateText: string } => {
  if (!iso) return { label: 'No visits yet', dateText: 'Registered only' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { label: 'No visits yet', dateText: '—' };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfVisit = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfVisit) / (1000 * 60 * 60 * 24));

  let label = '';
  if (diffDays <= 0) {
    label = 'Today';
  } else if (diffDays === 1) {
    label = 'Yesterday';
  } else if (diffDays < 30) {
    label = `${diffDays} days ago`;
  } else if (diffDays < 365) {
    const months = Math.max(1, Math.floor(diffDays / 30));
    label = months === 1 ? '1 month ago' : `${months} months ago`;
  } else {
    const years = Math.max(1, Math.floor(diffDays / 365));
    label = years === 1 ? '1 year ago' : `${years} years ago`;
  }

  return { label, dateText: formatShortDate(iso) };
};

const PatientsPage: React.FC = () => {
  const { can, role } = useRoleAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const { id: routePatientId } = useParams();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [genderFilter, setGenderFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [openDropdown, setOpenDropdown] = useState<'gender' | 'status' | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [viewing, setViewing] = useState<Patient | null>(null);
  const [viewingQr, setViewingQr] = useState<PatientCardData | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
      if (filterBarRef.current && !filterBarRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handlePatientScanVerified = async (result: any) => {
    setShowScannerModal(false);
    const scanned = result?.patient;
    if (!scanned) return;
    try {
      const res = await api.get(`/patients/${scanned.id}`);
      setViewing(res.data.data);
      setViewingQr(null);
      setViewModal(true);
    } catch {
      setSearch(scanned.first_name + ' ' + scanned.last_name);
    }
  };
  // ── TanStack Query hooks ──────────────────────────────────────────────────
  const { data, isLoading, isFetching } = usePatients({
    page,
    limit,
    search: debouncedSearch.trim(),
    gender: genderFilter !== 'all' ? genderFilter : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  });
  const patients = data?.patients ?? [];
  const totalPatients = data?.pagination?.total ?? 0;

  const selectedGenderLabel = GENDER_OPTIONS.find(o => o.value === genderFilter)?.label || 'All Genders';
  const selectedStatusLabel = STATUS_OPTIONS.find(o => o.value === statusFilter)?.label || 'All Statuses';

  const deletePatient = useDeletePatient();

  const openAdd = () => {
    setEditing(null);
    navigate('/patients/new');
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setShowModal(true);
  };

  const openView = (p: Patient) => { setViewing(p); setViewModal(true); };

  const handleToggleStatus = async (patient: Patient) => {
    const newStatus = patient.status === 'active' ? 'inactive' : 'active';
    const action = newStatus === 'active' ? 'activate' : 'deactivate';
    
    try {
      await api.put(`/patients/${patient.id}`, { status: newStatus });
      showToast('success', `Patient ${action}d successfully`);
      
      // Invalidate and refetch the patients query
      queryClient.invalidateQueries({ queryKey: ['patients'] });
    } catch (e: any) {
      showToast('error', e.response?.data?.message || `Failed to ${action} patient`);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this patient? All related records will also be removed.')) return;
    try {
      await deletePatient.mutateAsync(id);
      showToast('success', 'Patient record deleted');
    } catch (e: any) {
      showToast('error', e.response?.data?.message || 'Failed to delete patient');
    }
  };

  React.useEffect(() => {
    if (location.pathname.endsWith('/new')) {
      setEditing(null);
      setShowModal(true);
    } else {
      setShowModal(false);
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (!routePatientId || routePatientId === 'new') return;
    let active = true;
    api.get(`/patients/${routePatientId}`)
      .then(response => {
        if (active) {
          setViewing(response.data.data);
          setViewingQr(null);
          setViewModal(true);
        }
      })
      .catch(error => {
        if (active) showToast('error', error.response?.data?.message || 'Unable to load patient profile');
      });
    return () => { active = false; };
  }, [routePatientId]);

  return (
    <div className="space-y-4">
      {/* ── Page Header (Matches Screenshot) ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary border border-primary/15 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight leading-tight">
              Patient Directory
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage and access hospital patient records
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-10 px-4 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary border border-primary/25 text-xs font-bold transition flex items-center gap-2 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan QR</span>
          </button>
          {can('patients:create') && (
            <button
              type="button"
              onClick={openAdd}
              className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Patient</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Search & Filter Toolbar ────────────────────────────────────────── */}
      <div ref={filterBarRef} className="bg-card border border-border rounded-2xl p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Live Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Search by patient name, PID or phone number..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-11 pl-10 pr-9 border border-border rounded-xl text-xs sm:text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
            {isFetching ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            ) : search ? (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {/* Gender Filter (Full-box clickable high-contrast dropdown) */}
          <div className="relative min-w-[165px] flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setOpenDropdown(prev => (prev === 'gender' ? null : 'gender'))}
              aria-haspopup="listbox"
              aria-expanded={openDropdown === 'gender'}
              className={`w-full flex items-center justify-between gap-2.5 h-11 px-3.5 border rounded-xl bg-background text-left transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                openDropdown === 'gender' ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserIcon className="w-4 h-4 text-primary shrink-0" />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="text-[10px] text-muted-foreground font-medium">Gender</span>
                  <span className="text-xs font-bold text-foreground truncate">{selectedGenderLabel}</span>
                </div>
              </div>
              <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${openDropdown === 'gender' ? 'rotate-180 text-primary' : ''}`} />
            </button>

            {openDropdown === 'gender' && (
              <div
                role="listbox"
                aria-label="Gender filter options"
                className="absolute left-0 right-0 sm:w-48 top-full mt-1.5 z-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5"
              >
                {GENDER_OPTIONS.map(opt => {
                  const selected = genderFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setGenderFilter(opt.value);
                        setPage(1);
                        setOpenDropdown(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'bg-primary/10 text-primary'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Status Filter (Full-box clickable high-contrast dropdown) */}
          <div className="relative min-w-[165px] flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setOpenDropdown(prev => (prev === 'status' ? null : 'status'))}
              aria-haspopup="listbox"
              aria-expanded={openDropdown === 'status'}
              className={`w-full flex items-center justify-between gap-2.5 h-11 px-3.5 border rounded-xl bg-background text-left transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                openDropdown === 'status' ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="text-[10px] text-muted-foreground font-medium">Status</span>
                  <span className="text-xs font-bold text-foreground truncate">{selectedStatusLabel}</span>
                </div>
              </div>
              <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${openDropdown === 'status' ? 'rotate-180 text-primary' : ''}`} />
            </button>

            {openDropdown === 'status' && (
              <div
                role="listbox"
                aria-label="Status filter options"
                className="absolute left-0 right-0 sm:w-48 top-full mt-1.5 z-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5"
              >
                {STATUS_OPTIONS.map(opt => {
                  const selected = statusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setStatusFilter(opt.value);
                        setPage(1);
                        setOpenDropdown(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'bg-primary/10 text-primary'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Card List (< sm) */}
      <div className="sm:hidden space-y-3">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground text-xs">Loading patient records...</div>
        ) : patients.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-xs bg-card rounded-2xl border border-border">
            No patients matching query
          </div>
        ) : (
          patients.map((p, idx) => {
            const visit = formatRelativeVisit(p.last_visit);
            const isInactive = p.status === 'inactive';
            return (
              <div key={p.id} className="p-4 rounded-2xl bg-card border border-border shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full font-bold text-xs flex items-center justify-center border shrink-0 ${AVATAR_STYLES[idx % AVATAR_STYLES.length]}`}>
                      {p.first_name?.[0]}{p.last_name?.[0]}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-foreground">{p.first_name} {p.last_name}</h3>
                      <p className="text-[11px] text-muted-foreground font-mono">{formatMrn(p)} • {computeAgeLabel(p.date_of_birth)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {p.blood_type && (
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${BLOOD_BADGE_STYLES[p.blood_type] || 'bg-rose-500/10 text-rose-600 border-rose-500/20'}`}>
                        {p.blood_type}
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full ${isInactive ? 'bg-blue-500/10 text-blue-600 dark:text-blue-300' : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${isInactive ? 'bg-blue-500' : 'bg-emerald-500'}`} />
                      {isInactive ? 'Inactive' : 'Active'}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span className="font-semibold text-foreground">{p.phone || 'None'}</span>
                  </div>
                  <div>DOB: {formatShortDate(p.date_of_birth)} · Gender: <span className="capitalize">{p.gender || 'N/A'}</span></div>
                  <div>Last Visit: {visit.label} ({visit.dateText})</div>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-border flex-wrap">
                  <button
                    type="button"
                    onClick={() => openView(p)}
                    className="flex-1 py-1.5 bg-primary/10 hover:bg-primary/15 text-primary font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                  {can('patients:edit') && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="py-1.5 px-3 bg-secondary text-foreground font-semibold rounded-xl text-xs cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(p)}
                        className={`py-1.5 px-3 font-semibold rounded-xl text-xs cursor-pointer ${
                          p.status === 'active' 
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' 
                            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {p.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </>
                  )}
                  {can('patients:delete') && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="py-1.5 px-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold rounded-xl text-xs cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View (>= sm) — Matching Reference Design */}
      <div ref={menuContainerRef} className="hidden sm:block bg-card rounded-2xl shadow-sm border border-border overflow-visible">
        <div className="overflow-x-auto rounded-t-2xl">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {['Patient', 'Contact', 'Age / DOB', 'Gender', 'Blood Group', 'Last Visit', 'Status'].map(label => (
                  <th
                    key={label}
                    className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap"
                  >
                    {label}
                  </th>
                ))}
                <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-4 py-4">
                      <div className="animate-pulse h-4 bg-muted rounded w-3/4" />
                    </td>
                  </tr>
                ))
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-foreground">No patients found</p>
                    <p className="text-[11px] mt-0.5">Try adjusting your search query or filters.</p>
                  </td>
                </tr>
              ) : (
                patients.map((p, idx) => {
                  const visit = formatRelativeVisit(p.last_visit);
                  const isInactive = p.status === 'inactive';
                  const genderNormalized = (p.gender || '').toLowerCase();
                  return (
                    <tr key={p.id} className="hover:bg-primary/[0.03] transition-colors">
                      {/* Patient */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openView(p)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${AVATAR_STYLES[idx % AVATAR_STYLES.length]}`}>
                            {p.first_name?.[0]}{p.last_name?.[0]}
                          </div>
                          <div>
                            <div className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                              {p.first_name} {p.last_name}
                            </div>
                            <div className="text-muted-foreground font-mono text-[11px]">
                              {formatMrn(p)}
                            </div>
                          </div>
                        </button>
                      </td>

                      {/* Contact */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-foreground font-medium">
                          <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>{p.phone || '—'}</span>
                        </div>
                      </td>

                      {/* Age / DOB */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-foreground">{computeAgeLabel(p.date_of_birth)}</div>
                        <div className="text-muted-foreground text-[11px]">({formatShortDate(p.date_of_birth)})</div>
                      </td>

                      {/* Gender */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-foreground font-semibold capitalize">
                          {genderNormalized === 'male' ? (
                            <span className="w-6 h-6 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25 inline-flex items-center justify-center shrink-0">
                              <MaleSymbolIcon className="w-3.5 h-3.5" />
                            </span>
                          ) : genderNormalized === 'female' ? (
                            <span className="w-6 h-6 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 inline-flex items-center justify-center shrink-0">
                              <FemaleSymbolIcon className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/25 inline-flex items-center justify-center shrink-0 text-[11px] font-bold">
                              ?
                            </span>
                          )}
                          <span>{p.gender ? p.gender : '—'}</span>
                        </span>
                      </td>

                      {/* Blood Group */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {p.blood_type ? (
                          <span className={`inline-flex items-center justify-center min-w-[38px] px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${BLOOD_BADGE_STYLES[p.blood_type] || 'bg-rose-500/10 text-rose-700 border-rose-500/20'}`}>
                            {p.blood_type}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      {/* Last Visit */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-foreground">{visit.label}</div>
                        <div className="text-muted-foreground text-[11px]">{visit.dateText}</div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isInactive
                              ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                              : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isInactive ? 'bg-blue-500' : 'bg-emerald-500'}`} />
                          <span>{isInactive ? 'Inactive' : 'Active'}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => openView(p)}
                            title="View Patient Details"
                            aria-label={`View ${p.first_name} ${p.last_name}`}
                            className="w-8 h-8 rounded-lg border border-border bg-background hover:bg-primary/10 hover:border-primary/40 text-primary flex items-center justify-center transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setOpenMenuId(prev => (prev === p.id ? null : p.id))}
                            title="More Actions"
                            aria-label={`More actions for ${p.first_name} ${p.last_name}`}
                            className="w-8 h-8 rounded-lg border border-border bg-background hover:bg-secondary text-muted-foreground hover:text-foreground flex items-center justify-center transition cursor-pointer"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {openMenuId === p.id && (
                            <div className="absolute right-0 top-9 z-30 w-48 rounded-xl bg-popover text-popover-foreground border border-border shadow-xl py-1 text-left">
                              <button
                                type="button"
                                onClick={() => { setOpenMenuId(null); openView(p); }}
                                className="w-full px-3 py-2 text-xs font-medium hover:bg-secondary flex items-center gap-2 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-primary" />
                                <span>View Medical File</span>
                              </button>
                              {(role === 'receptionist' || role === 'super_admin') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    navigate(`/reception-workflow?patient_id=${p.id}`);
                                  }}
                                  className="w-full px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 flex items-center gap-2 cursor-pointer"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                  <span>Start New Visit</span>
                                </button>
                              )}
                              {can('patients:edit') && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => { setOpenMenuId(null); openEdit(p); }}
                                    className="w-full px-3 py-2 text-xs font-medium hover:bg-secondary flex items-center gap-2 cursor-pointer"
                                  >
                                    <Edit className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                    <span>Edit Patient</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { setOpenMenuId(null); handleToggleStatus(p); }}
                                    className={`w-full px-3 py-2 text-xs font-medium hover:bg-secondary flex items-center gap-2 cursor-pointer ${
                                      p.status === 'active' 
                                        ? 'text-amber-600 dark:text-amber-400' 
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{p.status === 'active' ? 'Deactivate Patient' : 'Activate Patient'}</span>
                                  </button>
                                </>
                              )}
                              {can('patients:delete') && (
                                <button
                                  type="button"
                                  onClick={() => { setOpenMenuId(null); handleDelete(p.id); }}
                                  className="w-full px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Record</span>
                                </button>
                              )}
                            </div>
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

        {/* Footer Pagination (Shared Patient Directory Pager) */}
        <TablePagination
          page={page}
          limit={limit}
          totalItems={totalPatients}
          onPageChange={setPage}
          onLimitChange={newLimit => { setLimit(newLimit); setPage(1); }}
          itemLabel="patients"
        />
      </div>

      {/* Shared Patient Registration / Edit Modal */}
      <PatientRegistrationModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          if (location.pathname.endsWith('/new')) navigate('/patients');
        }}
        initialPatient={editing}
        showSendToTriageOption={true}
        defaultSendToTriage={false}
        onSelectExistingPatient={(dup) => {
          setShowModal(false);
          navigate(`/patients/${dup.id}`);
        }}
        onSuccess={({ patient, qr, isEdit }) => {
          queryClient.invalidateQueries({ queryKey: ['patients'] });
          if (isEdit) {
            if (editing?.id) {
              queryClient.invalidateQueries({ queryKey: qk.patient(editing.id) });
            }
            showToast('success', 'Patient Updated Successfully');
          } else {
            setViewing(patient);
            setViewingQr(qr || null);
            setViewModal(true);
            showToast(
              'success',
              `Patient ${patient.first_name || ''} ${patient.last_name || ''} registered successfully`
            );
          }
          setShowModal(false);
          if (location.pathname.endsWith('/new')) navigate('/patients');
        }}
      />

      {/* View Modal */}
      {viewModal && viewing && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-primary font-bold">
                  {viewing.first_name?.[0]}{viewing.last_name?.[0]}
                </div>
                <h2 className="text-lg font-bold text-foreground">{viewing.first_name} {viewing.last_name}</h2>
              </div>
              <button
                onClick={() => {
                  setViewModal(false);
                  if (routePatientId) navigate('/patients');
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4 text-sm">
              {([
                ['Email', viewing.email],
                ['Phone', viewing.phone || '—'],
                ['Date of Birth', viewing.date_of_birth ? new Date(viewing.date_of_birth).toLocaleDateString() : '—'],
                ['Gender', viewing.gender || '—'],
                ['Blood Type', viewing.blood_type || '—'],
                ['Insurance #', viewing.insurance_number || '—'],
                ['Emergency Contact', viewing.emergency_contact_name || '—'],
                ['Emergency Phone', viewing.emergency_contact_phone || '—'],
              ] as [string,string][]).map(([k,v]) => (
                <div key={k}>
                  <p className="text-xs text-muted-foreground mb-0.5">{k}</p>
                  <p className="font-medium text-foreground text-sm">{v}</p>
                </div>
              ))}
              {can('clinical_records:view') && viewing.allergies && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-0.5">Allergies</p>
                  <p className="text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{viewing.allergies}</p>
                </div>
              )}
              {can('clinical_records:view') && viewing.medical_history && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-0.5">Medical History</p>
                  <p className="text-sm text-foreground bg-muted rounded-lg px-3 py-2">{viewing.medical_history}</p>
                </div>
              )}
              <div className="col-span-2">
                <PatientQRCode
                  key={viewing.id}
                  patientId={viewing.id}
                  initialQr={viewingQr}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Open Patient Record"
        />
      )}
    </div>
  );
};

export default PatientsPage;
