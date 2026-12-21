/**
 * Receptionist Workflow Page — Patient Intake
 * - Search/register patients with live status pills and pagination
 * - Today's Overview KPIs & Quick Actions
 * - Initiate encounters, print wristbands/tickets, handle intake fees & triage routing
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  Search, UserPlus, Users, Clock,
  Eye, Stethoscope, Receipt, Calendar, QrCode, Plus, ArrowRight,
  CheckCircle2, Printer, Banknote, ShieldCheck, X,
  Loader2, ClipboardList, History, Ban, MoreVertical,
  User, Droplet, Phone, Activity, FlaskConical, Bed, Siren, Info, Send, ShieldAlert
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';
import QueueTokenTicket, { QueueTicketData } from '../components/queue/QueueTokenTicket';
import PatientWristbandModal from '../components/PatientWristbandModal';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientRegistrationModal from '../components/PatientRegistrationModal';
import { formatVisitDate, formatVisitType, getVisitHistoryStatusBadge, VisitHistoryEntry } from '../components/reception/VisitHistoryPanel';
import { useToast } from '../contexts/ToastContext';

interface Patient {
  id: number;
  mrn?: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  gender?: string;
  phone?: string;
  email?: string;
  blood_type?: string;
  allergies?: string;
  encounter_count?: number;
  last_encounter_at?: string | null;
  last_visit?: string | null;
  active_encounter_id?: number | null;
  active_encounter_number?: string | null;
  active_encounter_status?: string | null;
  active_encounter_type?: string | null;
}

interface InvoiceSummary {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_phone?: string;
  total_amount: string | number;
  amount_paid?: string | number;
  status: string;
  notes?: string;
  created_at: string;
  invoice_date?: string;
}

interface Encounter {
  id: number;
  encounter_number: string;
  patient_id: number;
  encounter_type?: string;
  department_name?: string;
  status: string;
  first_name: string;
  last_name: string;
  phone?: string;
  date_of_birth?: string;
  gender?: string;
  mrn?: string;
  queue_token?: string | null;
  created_at: string;
  updated_at?: string;
}

type VisitStatusBucket = 'waiting_triage' | 'in_progress' | 'completed' | 'cancelled';

const getVisitStatusBucket = (rawStatus?: string): VisitStatusBucket => {
  const s = String(rawStatus || 'registered').toLowerCase();
  if (s === 'registered' || s === 'waiting_for_triage') return 'waiting_triage';
  if (s === 'completed' || s === 'discharged' || s === 'paid') return 'completed';
  if (s === 'cancelled' || s === 'no_show') return 'cancelled';
  return 'in_progress';
};

type StatusBadgeConfig = {
  label: string;
  pillClass: string;
  dotClass: string;
};

const getStatusBadge = (rawStatus?: string): StatusBadgeConfig => {
  const s = String(rawStatus || 'registered').toLowerCase();
  if (s === 'waiting_for_triage' || s === 'registered') {
    return {
      label: 'Waiting Triage',
      pillClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
      dotClass: 'bg-amber-500'
    };
  }
  if (s === 'in_triage' || s === 'waiting_for_vitals' || s === 'recording_vitals') {
    return {
      label: 'In Triage',
      pillClass: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
      dotClass: 'bg-blue-600'
    };
  }
  if (
    s === 'waiting_for_doctor' ||
    s === 'waiting_for_consultation' ||
    s === 'doctor_assigned' ||
    s === 'department_assigned' ||
    s === 'waiting_for_opd_coordinator' ||
    s === 'vitals_completed' ||
    s === 'triage_completed' ||
    s === 'in_consultation'
  ) {
    return {
      label: s === 'in_consultation' ? 'In Consultation' : 'In Progress',
      pillClass: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
      dotClass: 'bg-purple-600'
    };
  }
  if (s === 'billing_generated' || s === 'payment_pending' || s === 'services_ordered') {
    return {
      label: 'Pending Fees',
      pillClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
      dotClass: 'bg-amber-500'
    };
  }
  if (s === 'completed' || s === 'discharged' || s === 'paid') {
    return {
      label: 'Completed',
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
      dotClass: 'bg-emerald-500'
    };
  }
  if (s === 'cancelled' || s === 'no_show') {
    return {
      label: s === 'no_show' ? 'No Show' : 'Cancelled',
      pillClass: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
      dotClass: 'bg-rose-500'
    };
  }
  return {
    label: 'In Progress',
    pillClass: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
    dotClass: 'bg-purple-600'
  };
};

type VisitTypeBadge = {
  label: string;
  pillClass: string;
};

const getVisitTypeBadge = (rawType?: string): VisitTypeBadge => {
  const t = String(rawType || '').toLowerCase();
  if (t.includes('follow')) {
    return {
      label: 'Follow-up',
      pillClass: 'bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
    };
  }
  if (t.includes('emerg')) {
    return {
      label: 'Emergency',
      pillClass: 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    };
  }
  if (t.includes('inpat')) {
    return {
      label: 'Inpatient',
      pillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
    };
  }
  if (t === 'registered') {
    return {
      label: 'Registered',
      pillClass: 'bg-slate-100 text-slate-600 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
  }
  return {
    label: 'OPD',
    pillClass: 'bg-blue-50 text-blue-700 border-blue-200/70 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  };
};

const toLocalDateKey = (value?: string | Date): string => {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatArrivalTime = (isoDate?: string): string => {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};

const formatShortVisitDate = (isoDate?: string | null): string => {
  if (!isoDate) return 'Never';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Never';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
};

const formatCompactPatientMeta = (mrnLabel: string, dob?: string, gender?: string): string => {
  const parts = [mrnLabel];
  if (dob) {
    const parsed = new Date(dob);
    if (!Number.isNaN(parsed.getTime())) {
      const yrs = Math.floor((Date.now() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      if (yrs >= 0 && yrs < 130) parts.push(`${yrs} yrs`);
    }
  }
  if (gender) {
    const g = gender.trim().charAt(0).toUpperCase();
    if (g) parts.push(g);
  }
  return parts.join(' · ');
};

const computePatientAgeLabel = (dob?: string): string => {
  if (!dob) return 'Age N/A';
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return 'Age N/A';
  const age = Math.floor((Date.now() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  return age >= 0 && age < 130 ? `${age} years` : 'Age N/A';
};

const resolveLifecycleStep = (status?: string | null): number => {
  const s = String(status || '').toUpperCase();
  if (!s || s === 'REGISTERED') return 1;
  if (['WAITING_FOR_TRIAGE', 'IN_TRIAGE', 'WAITING_FOR_VITALS', 'RECORDING_VITALS', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED'].includes(s)) return 2;
  if (['WAITING_FOR_OPD_COORDINATOR', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'WAITING_FOR_DOCTOR', 'WAITING_FOR_CONSULTATION', 'IN_CONSULTATION'].includes(s)) return 3;
  if (['SERVICES_ORDERED'].includes(s)) return 4;
  if (['BILLING_GENERATED', 'PAYMENT_PENDING', 'PAID', 'COMPLETED', 'DISCHARGED'].includes(s)) return 5;
  return 1;
};

const getInitials = (first?: string, last?: string): string => {
  const f = (first || '').trim()[0] || '';
  const l = (last || '').trim()[0] || '';
  return (f + l).toUpperCase() || 'PT';
};

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
];

const MiniWaveSvg: React.FC<{ color: string }> = ({ color }) => (
  <svg
    viewBox="0 0 120 38"
    className="w-24 h-8 opacity-45 pointer-events-none select-none"
    fill="none"
  >
    <path
      d="M2 32 C 18 28, 24 18, 38 22 C 52 26, 62 12, 76 16 C 90 20, 102 6, 118 4"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M2 32 C 18 28, 24 18, 38 22 C 52 26, 62 12, 76 16 C 90 20, 102 6, 118 4 L 118 38 L 2 38 Z"
      fill={color}
      fillOpacity="0.14"
    />
  </svg>
);

const ReceptionistWorkflow: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [selectedPatientInvoice, setSelectedPatientInvoice] = useState<InvoiceSummary | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilterTab, setStatusFilterTab] = useState<'all' | VisitStatusBucket>('all');
  const [dateRange, setDateRange] = useState<'today' | 'yesterday' | 'week' | 'custom'>('today');
  const [customStartDate, setCustomStartDate] = useState(() => toLocalDateKey(new Date()));
  const [customEndDate, setCustomEndDate] = useState(() => toLocalDateKey(new Date()));
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [loading, setLoading] = useState(false);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [showStartVisitModal, setShowStartVisitModal] = useState(false);
  const [visitSearchQuery, setVisitSearchQuery] = useState('');
  const [visitSearchResults, setVisitSearchResults] = useState<Patient[]>([]);
  const [visitSearchLoading, setVisitSearchLoading] = useState(false);
  const debouncedVisitSearch = useDebouncedValue(visitSearchQuery, 220);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [patientModalTab, setPatientModalTab] = useState<'intake' | 'history'>('intake');
  const [selectedEncounterType, setSelectedEncounterType] = useState<'outpatient' | 'emergency' | 'inpatient'>('outpatient');
  const [patientVisitHistory, setPatientVisitHistory] = useState<VisitHistoryEntry[]>([]);
  const [loadingVisitHistory, setLoadingVisitHistory] = useState(false);
  const [printTicket, setPrintTicket] = useState<QueueTicketData | null>(null);
  const [wristbandPatient, setWristbandPatient] = useState<any | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showRegForm, setShowRegForm] = useState(false);
  const [regSuccessNotice, setRegSuccessNotice] = useState('');
  const [busyEncounterId, setBusyEncounterId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Encounter | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellingEncounter, setCancellingEncounter] = useState(false);
  const actionLockRef = useRef<string | null>(null);

  const urlPatientId = searchParams.get('patient_id');

  useEffect(() => {
    if (urlPatientId) {
      const pid = parseInt(urlPatientId, 10);
      if (!isNaN(pid)) {
        loadPatientById(pid);
      }
    }
  }, [urlPatientId]);

  useEffect(() => {
    fetchEncounters();
    fetchInvoices();
  }, []);

  useEffect(() => {
    if (!openMenuKey) return;
    const handleOutside = () => setOpenMenuKey(null);
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [openMenuKey]);

  useEffect(() => {
    let cancelled = false;
    const fetchInitialPatients = async () => {
      try {
        const res = await api.get('/patients?limit=50');
        if (!cancelled) {
          setPatients(res.data?.data?.patients || []);
        }
      } catch {
        // ignore initial background patient lookup failure
      }
    };
    fetchInitialPatients();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!showStartVisitModal) return;
    let cancelled = false;
    const fetchModalPatients = async () => {
      setVisitSearchLoading(true);
      try {
        const q = debouncedVisitSearch.trim();
        const url = q
          ? `/patients?search=${encodeURIComponent(q)}&limit=20`
          : '/patients?limit=10';
        const res = await api.get(url);
        if (!cancelled) {
          setVisitSearchResults(res.data?.data?.patients || []);
        }
      } catch {
        if (!cancelled) showToast('error', 'Failed to search patients');
      } finally {
        if (!cancelled) setVisitSearchLoading(false);
      }
    };
    fetchModalPatients();
    return () => {
      cancelled = true;
    };
  }, [showStartVisitModal, debouncedVisitSearch]);

  const fetchPatientVisitHistory = async (patientId: number) => {
    setLoadingVisitHistory(true);
    try {
      const res = await api.get(`/encounters/patient/${patientId}/visit-history`);
      const list = res.data?.data?.visits || [];
      setPatientVisitHistory(Array.isArray(list) ? list : []);
    } catch {
      setPatientVisitHistory([]);
    } finally {
      setLoadingVisitHistory(false);
    }
  };

  const openPatientIntakeModal = (p: Patient) => {
    setSelectedPatient(p);
    setPatientModalTab('intake');
    setSelectedEncounterType('outpatient');
    fetchPatientInvoice(p.id);
    fetchPatientVisitHistory(p.id);
  };

  const fetchPatientInvoice = async (patientId: number) => {
    try {
      const res = await api.get(`/invoices?patient_id=${patientId}&limit=5`);
      const list = res.data?.data?.invoices || [];
      const pendingInv = list.find((i: any) => i.status === 'pending' || i.status === 'partial') || list[0] || null;
      setSelectedPatientInvoice(pendingInv);
    } catch {
      setSelectedPatientInvoice(null);
    }
  };

  const fetchInvoices = async () => {
    try {
      const res = await api.get('/invoices?status=pending&limit=100');
      const list = res.data?.data?.invoices || [];
      setInvoices(Array.isArray(list) ? list : []);
    } catch {
      // ignore
    }
  };

  const fetchEncounters = async () => {
    try {
      const res = await api.get('/encounters?limit=100');
      setEncounters(res.data?.data?.encounters || []);
    } catch {
      // ignore
    }
  };

  const handleRefreshAll = async () => {
    try {
      const [patRes] = await Promise.all([
        api.get('/patients?limit=50').catch(() => null),
        fetchEncounters(),
        fetchInvoices(),
      ]);
      if (patRes?.data?.data?.patients) {
        setPatients(patRes.data.data.patients);
      }
    } catch {
      // ignore
    }
  };

  const applyCbhiWaiver = async (invoiceId: number) => {
    const lockKey = `cbhi:${invoiceId}`;
    if (actionLockRef.current === lockKey || loading) return;
    actionLockRef.current = lockKey;
    try {
      setLoading(true);
      await api.put(`/invoices/${invoiceId}`, {
        status: 'paid',
        discount: 50.0,
        notes: 'CBHI Member Card Verified - 100% Intake Card Fee Covered (Waiver Applied)',
      });
      showToast('success', 'CBHI Verification Applied! 50 ETB card fee waived.');
      fetchInvoices();
      if (selectedPatient) {
        fetchPatientInvoice(selectedPatient.id);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to apply CBHI waiver');
    } finally {
      actionLockRef.current = null;
      setLoading(false);
    }
  };

  const loadPatientById = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/patients/${id}`);
      if (res.data?.success && res.data.data) {
        openPatientIntakeModal(res.data.data);
        showToast(
          'success',
          `Identified patient: ${res.data.data.first_name} ${res.data.data.last_name} (${res.data.data.mrn || 'ID #' + id})`
        );
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handlePatientScanVerified = async (result: any) => {
    setShowScannerModal(false);
    const scannedPatient = result?.patient;
    if (!scannedPatient) return;
    try {
      const res = await api.get(`/patients/${scannedPatient.id}`);
      openPatientIntakeModal(res.data.data);
      showToast(
        'success',
        `Identified patient: ${scannedPatient.first_name} ${scannedPatient.last_name} (${scannedPatient.mrn || 'ID #' + scannedPatient.id})`
      );
    } catch {
      openPatientIntakeModal(scannedPatient);
    }
  };

  const printOrReprintTicket = async (patientId: number, encounterId?: number) => {
    try {
      const res = await api.post('/opd', {
        patient_id: patientId,
        encounter_id: encounterId || null,
        department_id: 1,
        priority: 'normal',
      });
      if (res.data.data?.queue) {
        setPrintTicket(res.data.data.queue);
      }
    } catch {
      showToast('error', 'Failed to generate queue ticket');
    }
  };

  const createEncounterAndSendToTriage = async (patientId: number, encounterType = 'outpatient') => {
    const lockKey = `checkin:${patientId}`;
    if (actionLockRef.current || loading) return;
    actionLockRef.current = lockKey;
    setLoading(true);

    const idemKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `enc-${patientId}-${Date.now()}`;

    try {
      const encRes = await api.post(
        '/encounters',
        { patient_id: patientId, encounter_type: encounterType, idempotency_key: idemKey },
        { headers: { 'X-Idempotency-Key': idemKey } }
      );
      const encounter = encRes.data.data.encounter;
      await api.post(`/encounters/${encounter.id}/send-to-triage`);
      showToast('success', `Visit ${encounter.encounter_number} created & sent to triage!`);
      setSelectedPatient(null);
      await handleRefreshAll();
      await printOrReprintTicket(patientId, encounter.id);
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      const msg = err?.response?.data?.message || 'Failed to create encounter';
      if (status === 409) {
        showToast('warning', msg, 6000);
        fetchEncounters();
        if (code === 'ALREADY_IN_TRIAGE') {
          setSelectedPatient(null);
        }
      } else {
        showToast('error', msg);
      }
    } finally {
      actionLockRef.current = null;
      setLoading(false);
    }
  };

  const handleSendEncounterToTriage = async (enc: Encounter) => {
    const lockKey = `triage:${enc.id}`;
    if (actionLockRef.current === lockKey || busyEncounterId === enc.id) return;
    actionLockRef.current = lockKey;
    setBusyEncounterId(enc.id);
    try {
      await api.post(`/encounters/${enc.id}/send-to-triage`);
      showToast('success', `${enc.encounter_number || 'Visit #' + enc.id} sent to triage queue.`);
      fetchEncounters();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to send visit to triage';
      if (err?.response?.status === 409) {
        showToast('warning', msg, 5500);
        fetchEncounters();
      } else {
        showToast('error', msg);
      }
    } finally {
      actionLockRef.current = null;
      setBusyEncounterId(null);
    }
  };

  const handleCancelEncounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || actionLockRef.current === `cancel:${cancelTarget.id}` || cancellingEncounter) return;
    actionLockRef.current = `cancel:${cancelTarget.id}`;
    setCancellingEncounter(true);
    try {
      const res = await api.post(`/encounters/${cancelTarget.id}/cancel`, {
        reason: cancelReason.trim() || 'Cancelled by receptionist',
      });
      showToast('success', res.data?.message || `Visit ${cancelTarget.encounter_number} cancelled.`);
      setCancelTarget(null);
      setCancelReason('');
      fetchEncounters();
      fetchInvoices();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to cancel visit';
      if (err?.response?.status === 409) {
        showToast('warning', msg, 5500);
        setCancelTarget(null);
        fetchEncounters();
      } else {
        showToast('error', msg);
      }
    } finally {
      actionLockRef.current = null;
      setCancellingEncounter(false);
    }
  };

  // Quick lookups for patients, latest encounters, and pending invoices
  const patientById = useMemo(() => {
    const map = new Map<number, Patient>();
    patients.forEach((p) => map.set(p.id, p));
    return map;
  }, [patients]);

  const latestEncounterByPatient = useMemo(() => {
    const map = new Map<number, Encounter>();
    encounters.forEach((enc) => {
      const existing = map.get(enc.patient_id);
      if (!existing || new Date(enc.created_at) > new Date(existing.created_at)) {
        map.set(enc.patient_id, enc);
      }
    });
    return map;
  }, [encounters]);

  const pendingInvoicePatientIds = useMemo(() => {
    return new Set(invoices.map((i) => i.patient_id));
  }, [invoices]);

  const todayKey = toLocalDateKey(new Date());
  const yesterdayKey = toLocalDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const weekStartKey = toLocalDateKey(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));

  const todayEncounters = useMemo(
    () => encounters.filter((e) => toLocalDateKey(e.created_at) === todayKey),
    [encounters, todayKey]
  );

  const yesterdayCount = useMemo(
    () => encounters.filter((e) => toLocalDateKey(e.created_at) === yesterdayKey).length,
    [encounters, yesterdayKey]
  );

  const dateFilteredEncounters = useMemo(() => {
    return encounters.filter((e) => {
      const key = toLocalDateKey(e.created_at);
      if (!key) return false;
      if (dateRange === 'today') return key === todayKey;
      if (dateRange === 'yesterday') return key === yesterdayKey;
      if (dateRange === 'week') return key >= weekStartKey && key <= todayKey;
      if (dateRange === 'custom') {
        if (customStartDate && key < customStartDate) return false;
        if (customEndDate && key > customEndDate) return false;
        return true;
      }
      return true;
    });
  }, [encounters, dateRange, todayKey, yesterdayKey, weekStartKey, customStartDate, customEndDate]);

  // KPI metrics (Today's Visits, Waiting for Triage, In Progress, Completed Today)
  const todaysVisitsCount = todayEncounters.length;
  const todaysDelta = todaysVisitsCount - yesterdayCount;
  const waitingForTriageCount = todayEncounters.filter(
    (e) => getVisitStatusBucket(e.status) === 'waiting_triage'
  ).length;
  const inProgressCount = todayEncounters.filter(
    (e) => getVisitStatusBucket(e.status) === 'in_progress'
  ).length;
  const completedTodayCount = todayEncounters.filter(
    (e) => getVisitStatusBucket(e.status) === 'completed'
  ).length;

  // Status tab counts for the active date range
  const statusTabCounts = useMemo(() => {
    const counts = {
      all: dateFilteredEncounters.length,
      waiting_triage: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
    };
    dateFilteredEncounters.forEach((e) => {
      counts[getVisitStatusBucket(e.status)] += 1;
    });
    return counts;
  }, [dateFilteredEncounters]);

  const filteredAndSortedVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = dateFilteredEncounters.filter((enc) => {
      if (statusFilterTab !== 'all' && getVisitStatusBucket(enc.status) !== statusFilterTab) {
        return false;
      }
      if (!q) return true;
      const linkedPatient = patientById.get(enc.patient_id);
      const mrnLabel = enc.mrn || linkedPatient?.mrn || `PAT-${String(enc.patient_id).padStart(4, '0')}`;
      const fullName = `${enc.first_name} ${enc.last_name}`.toLowerCase();
      return (
        fullName.includes(q) ||
        mrnLabel.toLowerCase().includes(q) ||
        String(enc.patient_id).includes(q) ||
        (enc.encounter_number || '').toLowerCase().includes(q) ||
        (enc.phone || linkedPatient?.phone || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === 'name') {
        return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [dateFilteredEncounters, statusFilterTab, search, sortBy, patientById]);

  const visitsPag = useClientPagination(filteredAndSortedVisits, 5);
  const visitModalPag = useClientPagination(visitSearchResults, 5);

  const dateRangeLabel = useMemo(() => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    if (dateRange === 'today') return `Today, ${new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())}`;
    if (dateRange === 'yesterday') {
      const y = new Date(Date.now() - 24 * 60 * 60 * 1000);
      return `Yesterday, ${new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(y)}`;
    }
    if (dateRange === 'week') return 'This Week (Last 7 Days)';
    if (customStartDate && customEndDate) {
      return `${customStartDate} to ${customEndDate}`;
    }
    return fmt.format(new Date());
  }, [dateRange, customStartDate, customEndDate]);

  const handleViewEncounter = (enc: Encounter) => {
    const linked = patientById.get(enc.patient_id);
    if (linked) {
      openPatientIntakeModal(linked);
    } else {
      loadPatientById(enc.patient_id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-blue-100/90 dark:bg-blue-900/50 border border-blue-200/70 dark:border-blue-800 text-primary flex items-center justify-center shrink-0 shadow-2xs">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Patient Intake
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Manage patient visits, check-ins, and triage handoffs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-10 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold shadow-2xs transition flex items-center gap-2 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-primary" />
            <span>Scan QR</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Today's Visits */}
        <button
          type="button"
          onClick={() => {
            setDateRange('today');
            setStatusFilterTab('all');
          }}
          className="text-left relative overflow-hidden rounded-2xl border border-blue-200/70 dark:border-blue-900/50 bg-gradient-to-br from-[#eef4ff] via-[#f5f8ff] to-[#e2edff] dark:from-blue-950/35 dark:via-slate-900 dark:to-slate-900 p-4 shadow-2xs hover:shadow-md transition cursor-pointer"
        >
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Today&apos;s Visits
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                {todaysVisitsCount}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                {yesterdayCount > 0
                  ? `${todaysDelta >= 0 ? '↑ +' : '↓ '}${todaysDelta} vs yesterday`
                  : `↑ +${todaysVisitsCount} checked in today`}
              </div>
            </div>
          </div>
          <div className="absolute -bottom-1 right-0 pointer-events-none">
            <MiniWaveSvg color="#3b82f6" />
          </div>
        </button>

        {/* 2. Waiting for Triage */}
        <button
          type="button"
          onClick={() => {
            setDateRange('today');
            setStatusFilterTab('waiting_triage');
          }}
          className="text-left relative overflow-hidden rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-[#e7faf3] via-[#f2fcf8] to-[#d9f5ea] dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 p-4 shadow-2xs hover:shadow-md transition cursor-pointer"
        >
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-emerald-500/15 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Waiting for Triage
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                {waitingForTriageCount}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                ↑ {waitingForTriageCount} waiting
              </div>
            </div>
          </div>
          <div className="absolute -bottom-1 right-0 pointer-events-none">
            <MiniWaveSvg color="#10b981" />
          </div>
        </button>

        {/* 3. In Progress */}
        <button
          type="button"
          onClick={() => {
            setDateRange('today');
            setStatusFilterTab('in_progress');
          }}
          className="text-left relative overflow-hidden rounded-2xl border border-violet-200/70 dark:border-violet-900/50 bg-gradient-to-br from-[#f3efff] via-[#f8f5ff] to-[#ebe4ff] dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900 p-4 shadow-2xs hover:shadow-md transition cursor-pointer"
        >
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-violet-500/15 dark:bg-violet-900/60 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                In Progress
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                {inProgressCount}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Active in care
              </div>
            </div>
          </div>
          <div className="absolute -bottom-1 right-0 pointer-events-none">
            <MiniWaveSvg color="#8b5cf6" />
          </div>
        </button>

        {/* 4. Completed Today */}
        <button
          type="button"
          onClick={() => {
            setDateRange('today');
            setStatusFilterTab('completed');
          }}
          className="text-left relative overflow-hidden rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-[#eafaf0] via-[#f4fcf7] to-[#dcf5e6] dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 p-4 shadow-2xs hover:shadow-md transition cursor-pointer"
        >
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Completed Today
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                {completedTodayCount}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                Discharged / settled
              </div>
            </div>
          </div>
          <div className="absolute -bottom-1 right-0 pointer-events-none">
            <MiniWaveSvg color="#10b981" />
          </div>
        </button>
      </div>

      {/* Inline Registration Success Banner */}
      {regSuccessNotice && (
        <div role="status" className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 text-green-800 dark:text-green-200 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
            <span>{regSuccessNotice}</span>
          </div>
          <button type="button" onClick={() => setRegSuccessNotice('')} className="text-green-700 dark:text-green-300 hover:opacity-75">×</button>
        </div>
      )}

      {/* Status Filter Pill Tabs */}
      <div className="flex items-center gap-2.5 flex-wrap" role="tablist" aria-label="Visit status filters">
        {(
          [
            { id: 'all' as const, label: 'All Visits', count: statusTabCounts.all, icon: ClipboardList, activeIconClass: 'text-white', idleIconClass: 'text-primary' },
            { id: 'waiting_triage' as const, label: 'Waiting Triage', count: statusTabCounts.waiting_triage, icon: Clock, activeIconClass: 'text-white', idleIconClass: 'text-blue-600' },
            { id: 'in_progress' as const, label: 'In Progress', count: statusTabCounts.in_progress, icon: Stethoscope, activeIconClass: 'text-white', idleIconClass: 'text-indigo-600' },
            { id: 'completed' as const, label: 'Completed', count: statusTabCounts.completed, icon: CheckCircle2, activeIconClass: 'text-white', idleIconClass: 'text-emerald-600' },
            { id: 'cancelled' as const, label: 'Cancelled', count: statusTabCounts.cancelled, icon: Ban, activeIconClass: 'text-white', idleIconClass: 'text-rose-500' },
          ]
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = statusFilterTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setStatusFilterTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/20'
                  : 'bg-white dark:bg-card text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-border hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? tab.activeIconClass : tab.idleIconClass}`} />
              <span>
                {tab.label} ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar & Date Range Pills */}
      <div className="space-y-2.5">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, Patient ID, or Encounter ID..."
              className="w-full h-11 pl-11 pr-10 rounded-2xl border border-slate-200/90 dark:border-border bg-white dark:bg-card text-sm text-slate-900 dark:text-white placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'today' as const, label: 'Today' },
                { id: 'yesterday' as const, label: 'Yesterday' },
                { id: 'week' as const, label: 'This Week' },
                { id: 'custom' as const, label: 'Custom', withIcon: true },
              ]
            ).map((opt) => {
              const active = dateRange === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateRange(opt.id)}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/20'
                      : 'bg-white dark:bg-card border border-slate-200/90 dark:border-border text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.withIcon && <Calendar className="w-3.5 h-3.5" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {dateRange === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-2xs text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Date range:</span>
            <input
              type="date"
              aria-label="Start date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              aria-label="End date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            />
          </div>
        )}
      </div>

      {/* Main Visit Management Table Card */}
      <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-xs">
        <div className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Visit Management
            </h2>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
            <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
              {dateRangeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap self-end md:self-auto">
            <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Sort by:</span>
              <select
                aria-label="Sort visits"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name')}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Patient Name</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setVisitSearchQuery('');
                setShowStartVisitModal(true);
              }}
              className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm shadow-primary/25 transition active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Visit</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-y border-slate-200/80 dark:border-border bg-slate-50/60 dark:bg-slate-900/30">
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Patient
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Encounter ID
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Visit Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Check-in Time
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Status
                </th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-border text-xs">
              {visitsPag.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-muted-foreground">
                    <Users className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-foreground">
                      {search.trim()
                        ? `No visits match "${search.trim()}"`
                        : dateRange === 'today'
                          ? 'No visits recorded today'
                          : 'No visits found for this filter'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Start a new visit for a returning or newly registered patient.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setVisitSearchQuery(search.trim());
                        setShowStartVisitModal(true);
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Start New Visit</span>
                    </button>
                  </td>
                </tr>
              ) : (
                visitsPag.paginatedItems.map((enc, idx) => {
                  const linkedPatient = patientById.get(enc.patient_id);
                  const mrnLabel = enc.mrn || linkedPatient?.mrn || `PAT-${String(enc.patient_id).padStart(4, '0')}`;
                  const hasPending = pendingInvoicePatientIds.has(enc.patient_id);
                  const effectiveStatus =
                    hasPending && String(enc.status).toLowerCase() === 'registered'
                      ? 'payment_pending'
                      : enc.status;
                  const visitBadge = getVisitTypeBadge(enc.encounter_type);
                  const statusBadge = getStatusBadge(effectiveStatus);
                  const canSendTriage = String(enc.status || '').toLowerCase() === 'registered';
                  const canCancel = ['registered', 'waiting_for_triage'].includes(
                    String(enc.status || '').toLowerCase()
                  );
                  const rowKey = `enc-${enc.id}`;
                  const menuOpen = openMenuKey === rowKey;

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => handleViewEncounter(enc)}
                      className="cursor-pointer hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              AVATAR_TONES[(enc.patient_id + idx) % AVATAR_TONES.length]
                            }`}
                          >
                            {getInitials(enc.first_name, enc.last_name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                              {enc.first_name} {enc.last_name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              {formatCompactPatientMeta(
                                mrnLabel,
                                enc.date_of_birth || linkedPatient?.date_of_birth,
                                enc.gender || linkedPatient?.gender
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                        {enc.encounter_number || `ENC-${enc.id}`}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-semibold ${visitBadge.pillClass}`}
                        >
                          {visitBadge.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                        {formatArrivalTime(enc.created_at)}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold ${statusBadge.pillClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
                          {statusBadge.label}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewEncounter(enc);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 hover:border-blue-200 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" />
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            aria-label={`More actions for ${enc.first_name} ${enc.last_name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuKey(menuOpen ? null : rowKey);
                            }}
                            className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-left"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuKey(null);
                                  handleViewEncounter(enc);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-primary" />
                                <span>Intake &amp; Triage Details</span>
                              </button>

                              {canSendTriage && (
                                <button
                                  type="button"
                                  disabled={busyEncounterId === enc.id}
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    handleSendEncounterToTriage(enc);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-primary hover:bg-blue-50/70 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                  <span>Send to Triage</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuKey(null);
                                  printOrReprintTicket(enc.patient_id, enc.id);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5 text-slate-500" />
                                <span>Print Queue Ticket</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuKey(null);
                                  setWristbandPatient({
                                    id: enc.patient_id,
                                    first_name: enc.first_name,
                                    last_name: enc.last_name,
                                    created_at: enc.created_at,
                                    encounterId: enc.id,
                                  });
                                }}
                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5 text-indigo-500" />
                                <span>Print Wristband</span>
                              </button>

                              {hasPending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    navigate(`/cashier?patient_id=${enc.patient_id}`);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50/70 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                >
                                  <Banknote className="w-3.5 h-3.5" />
                                  <span>Send to Cashier</span>
                                </button>
                              )}

                              {canCancel && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    setCancelTarget(enc);
                                    setCancelReason('');
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50/70 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer border-t border-slate-100 dark:border-slate-800 mt-1 pt-2"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Cancel Visit</span>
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

        <TablePagination
          page={visitsPag.page}
          limit={visitsPag.limit}
          totalItems={visitsPag.totalItems}
          onPageChange={visitsPag.setPage}
          onLimitChange={visitsPag.setLimit}
          pageSizeOptions={[5, 10, 20]}
          itemLabel="visits"
        />
      </div>

      {/* Start New Visit Lookup Modal */}
      {showStartVisitModal && (
        <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800 text-primary flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Start New Visit
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Search an existing patient to review prior visits and create an encounter, or register a new patient.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close start visit modal"
                onClick={() => setShowStartVisitModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-3.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center gap-2.5 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  autoFocus
                  value={visitSearchQuery}
                  onChange={(e) => {
                    setVisitSearchQuery(e.target.value);
                    visitModalPag.setPage(1);
                  }}
                  placeholder="Search existing patient by name, PAT-xxxx, or phone..."
                  className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
                {visitSearchLoading ? (
                  <Loader2 className="w-4 h-4 text-primary animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                ) : visitSearchQuery ? (
                  <button
                    type="button"
                    aria-label="Clear patient lookup search"
                    onClick={() => {
                      setVisitSearchQuery('');
                      visitModalPag.setPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowStartVisitModal(false);
                  setShowScannerModal(true);
                }}
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-primary" />
                <span>Scan QR</span>
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead className="sticky top-0 z-20">
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                      <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Patient
                      </th>
                      <th className="px-2.5 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Phone
                      </th>
                      <th className="px-2.5 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Previous Visits
                      </th>
                      <th className="px-2.5 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Last Visit
                      </th>
                      <th className="px-2.5 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Status
                      </th>
                      <th className="sticky right-0 z-20 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {visitSearchLoading && visitSearchResults.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                          <Loader2 className="w-5 h-5 text-primary animate-spin mx-auto mb-2" />
                          <span>Searching patient records...</span>
                        </td>
                      </tr>
                    ) : visitModalPag.paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center">
                          <Users className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {visitSearchQuery.trim()
                              ? `No existing patient matches "${visitSearchQuery.trim()}"`
                              : 'No patients found'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Register a new patient to create their record and check them in.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      visitModalPag.paginatedItems.map((p, idx) => {
                        const mrnLabel = p.mrn || `PAT-${String(p.id).padStart(4, '0')}`;
                        const latestEnc = latestEncounterByPatient.get(p.id);
                        const encounterCount =
                          typeof p.encounter_count === 'number'
                            ? p.encounter_count
                            : encounters.filter((e) => e.patient_id === p.id).length;
                        const lastVisitRaw = p.last_encounter_at || p.last_visit || latestEnc?.created_at || null;
                        const activeEncStatus =
                          p.active_encounter_status ||
                          (latestEnc &&
                          !['COMPLETED', 'DISCHARGED', 'CANCELLED', 'PAID', 'NO_SHOW', 'REFERRED'].includes(
                            String(latestEnc.status || '').toUpperCase()
                          )
                            ? latestEnc.status
                            : null);

                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              setShowStartVisitModal(false);
                              openPatientIntakeModal(p);
                            }}
                            className="group cursor-pointer hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5 min-w-0 max-w-[210px]">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                    AVATAR_TONES[(p.id + idx) % AVATAR_TONES.length]
                                  }`}
                                >
                                  {getInitials(p.first_name, p.last_name)}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {p.first_name} {p.last_name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                                    {formatCompactPatientMeta(mrnLabel, p.date_of_birth, p.gender)}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-2.5 py-3 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 text-primary shrink-0" />
                                <span>{p.phone || '—'}</span>
                              </span>
                            </td>

                            <td className="px-2.5 py-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                              {encounterCount === 0
                                ? 'No visits'
                                : encounterCount === 1
                                  ? '1 visit'
                                  : `${encounterCount} visits`}
                            </td>

                            <td className="px-2.5 py-3 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                              {formatShortVisitDate(lastVisitRaw)}
                            </td>

                            <td className="px-2.5 py-3 whitespace-nowrap">
                              {activeEncStatus ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                  Active: {getStatusBadge(activeEncStatus).label}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-200/80 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Ready for Visit
                                </span>
                              )}
                            </td>

                            <td className="sticky right-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowStartVisitModal(false);
                                  openPatientIntakeModal(p);
                                }}
                                className={`h-8 px-3 rounded-full text-[11px] font-bold shadow-2xs transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer ${
                                  activeEncStatus
                                    ? 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200'
                                    : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                                }`}
                              >
                                <span>{activeEncStatus ? 'View Active Visit' : 'Select & Start Visit'}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <TablePagination
              page={visitModalPag.page}
              limit={visitModalPag.limit}
              totalItems={visitModalPag.totalItems}
              onPageChange={visitModalPag.setPage}
              onLimitChange={visitModalPag.setLimit}
              pageSizeOptions={[5, 10, 20]}
              itemLabel="patients"
              roundedFooter={false}
            />

            <div className="px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Patient not in the system yet?
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowStartVisitModal(false);
                  setShowRegForm(true);
                }}
                className="h-9 px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register New Patient</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Patient Intake & Triage Action Modal (Triggered on row/View click or QR Scan) */}
      {selectedPatient && (() => {
        const latestEnc = latestEncounterByPatient.get(selectedPatient.id);
        const terminalStatuses = new Set(['COMPLETED', 'DISCHARGED', 'CANCELLED', 'PAID', 'NO_SHOW', 'REFERRED']);
        const activeEnc = latestEnc && !terminalStatuses.has(String(latestEnc.status || '').toUpperCase())
          ? latestEnc
          : null;
        const activeStatus = selectedPatient.active_encounter_status || activeEnc?.status || null;
        const activeNumber = selectedPatient.active_encounter_number || activeEnc?.encounter_number || null;
        const currentStep = resolveLifecycleStep(activeStatus);
        const mrnLabel = selectedPatient.mrn || `PAT-${String(selectedPatient.id).padStart(4, '0')}`;
        const genderDisplay = selectedPatient.gender
          ? selectedPatient.gender.charAt(0).toUpperCase() + selectedPatient.gender.slice(1).toLowerCase()
          : 'Not specified';
        const lifecycleSteps = [
          { step: 1, label: 'Intake', icon: Stethoscope },
          { step: 2, label: 'Triage', icon: UserPlus },
          { step: 3, label: 'Clinical', icon: ClipboardList },
          { step: 4, label: 'Lab', icon: FlaskConical },
          { step: 5, label: 'Billing', icon: Receipt },
        ];
        const visitTypeOptions: Array<{
          key: 'outpatient' | 'emergency' | 'inpatient';
          title: string;
          subtitle: string;
          icon: React.ComponentType<{ className?: string }>;
          idleBorder: string;
          activeCard: string;
          iconWrap: string;
          radioRing: string;
          radioDot: string;
        }> = [
          {
            key: 'outpatient',
            title: 'Outpatient',
            subtitle: 'Regular visit to OPD',
            icon: Stethoscope,
            idleBorder: 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-300',
            activeCard: 'border-primary bg-blue-50/50 dark:bg-blue-950/35 ring-2 ring-primary/15',
            iconWrap: 'text-primary',
            radioRing: 'border-primary',
            radioDot: 'bg-primary',
          },
          {
            key: 'emergency',
            title: 'Emergency',
            subtitle: 'Urgent care',
            icon: Siren,
            idleBorder: 'border-rose-200/80 dark:border-rose-900/60 bg-rose-50/45 dark:bg-rose-950/20 hover:border-rose-300',
            activeCard: 'border-rose-500 bg-rose-50/85 dark:bg-rose-950/40 ring-2 ring-rose-500/15',
            iconWrap: 'text-rose-500',
            radioRing: 'border-rose-500',
            radioDot: 'bg-rose-500',
          },
          {
            key: 'inpatient',
            title: 'Inpatient',
            subtitle: 'Admission request',
            icon: Bed,
            idleBorder: 'border-purple-200/80 dark:border-purple-900/60 bg-purple-50/45 dark:bg-purple-950/20 hover:border-purple-300',
            activeCard: 'border-purple-500 bg-purple-50/85 dark:bg-purple-950/40 ring-2 ring-purple-500/15',
            iconWrap: 'text-purple-600',
            radioRing: 'border-purple-500',
            radioDot: 'bg-purple-600',
          },
        ];

        const isRegisteredOnly = String(activeStatus || '').toUpperCase() === 'REGISTERED';
        const alreadyPastIntake = Boolean(activeStatus) && !isRegisteredOnly;

        return (
          <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                      Patient Intake &amp; Triage Handoff
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Verify patient information and create a visit, then send the patient to triage.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setSelectedPatient(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Sub-Tabs: Intake & Triage | Visit History */}
              <div className="px-6 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-6 bg-white dark:bg-slate-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setPatientModalTab('intake')}
                  className={`pb-3 text-xs font-bold border-b-2 transition inline-flex items-center gap-2 cursor-pointer ${
                    patientModalTab === 'intake'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Intake &amp; Triage</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPatientModalTab('history')}
                  className={`pb-3 text-xs font-bold border-b-2 transition inline-flex items-center gap-2 cursor-pointer ${
                    patientModalTab === 'history'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Visit History</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-primary text-[11px] font-bold">
                    {patientVisitHistory.length}
                  </span>
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div className="overflow-y-auto flex-1">
                {patientModalTab === 'history' ? (
                  <div className="p-6 space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Previous visits for <strong className="text-foreground">{selectedPatient.first_name} {selectedPatient.last_name}</strong>
                      </span>
                      <span className="text-[11px] italic">Clinical notes restricted by role</span>
                    </div>
                    <div className="rounded-2xl border border-border overflow-hidden">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-border text-slate-600 dark:text-slate-300">
                            <th className="px-4 py-3 text-left text-xs font-bold">Visit Date</th>
                            <th className="px-4 py-3 text-left text-xs font-bold">Visit Type</th>
                            <th className="px-4 py-3 text-left text-xs font-bold">Department</th>
                            <th className="px-4 py-3 text-left text-xs font-bold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-xs">
                          {loadingVisitHistory ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                                Loading visit history...
                              </td>
                            </tr>
                          ) : patientVisitHistory.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                                No previous visits recorded for this patient.
                              </td>
                            </tr>
                          ) : (
                            patientVisitHistory.map((v) => {
                              const badge = getVisitHistoryStatusBadge(v.status);
                              return (
                                <tr key={v.id} className="hover:bg-primary/[0.03]">
                                  <td className="px-4 py-3 font-semibold text-foreground" title={new Date(v.visit_date).toLocaleString()}>
                                    {formatVisitDate(v.visit_date)}
                                  </td>
                                  <td className="px-4 py-3 text-foreground">{formatVisitType(v.visit_type)}</td>
                                  <td className="px-4 py-3 text-muted-foreground">{v.department_name || 'General OPD'}</td>
                                  <td className="px-4 py-3">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.pillClass}`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                                      {badge.label}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 space-y-5">
                    {/* 1. Soft Ice-Blue Patient Identity Banner */}
                    <div className="relative overflow-hidden rounded-2xl border border-blue-100/90 dark:border-slate-700 bg-gradient-to-r from-[#edf4fc] via-[#f4f8ff] to-[#e7f3fb] dark:from-slate-800/90 dark:via-slate-800 dark:to-slate-900 p-4 sm:p-5">
                      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0">
                            {getInitials(selectedPatient.first_name, selectedPatient.last_name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                                {selectedPatient.first_name} {selectedPatient.last_name}
                              </h4>
                              <span className="px-2.5 py-0.5 rounded-full bg-blue-100/90 dark:bg-blue-900/60 text-primary dark:text-blue-200 text-[11px] font-bold">
                                {mrnLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 mt-1.5 flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <User className="w-3.5 h-3.5 text-slate-400" />
                                {genderDisplay}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">|</span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                {computePatientAgeLabel(selectedPatient.date_of_birth)}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">|</span>
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <Droplet className="w-3.5 h-3.5 text-rose-500" />
                                {selectedPatient.blood_type || 'N/A'}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">|</span>
                              <span className="inline-flex items-center gap-1 font-medium">
                                <Phone className="w-3.5 h-3.5 text-primary" />
                                {selectedPatient.phone || 'No phone'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Status Badge Card */}
                        {activeStatus ? (
                          <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 shrink-0 self-start sm:self-center">
                            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                                Active Encounter
                              </div>
                              <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 leading-tight mt-0.5">
                                {activeNumber ? `${activeNumber} · ` : ''}{getStatusBadge(activeStatus).label}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 shrink-0 self-start sm:self-center">
                            <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                                Registered Patient
                              </div>
                              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 leading-tight mt-0.5">
                                No active encounter
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Allergy Alert if present */}
                    {selectedPatient.allergies && selectedPatient.allergies.trim() && selectedPatient.allergies.toLowerCase() !== 'none' && (
                      <div className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500" />
                        <span>Clinical Allergy Warning: <strong>{selectedPatient.allergies}</strong></span>
                      </div>
                    )}

                    {/* 2. Active Patient Lifecycle Progress */}
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-4 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-primary" />
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            Active Patient Lifecycle Progress
                          </h4>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 text-[11px] font-bold text-primary">
                          Step {currentStep} of 5
                        </span>
                      </div>

                      <div className="relative pt-2">
                        <div className="hidden sm:block absolute top-5 left-[10%] right-[10%] h-px bg-slate-200 dark:bg-slate-700 z-0" />
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 relative z-10">
                          {lifecycleSteps.map((st) => {
                            const Icon = st.icon;
                            const isCurrent = st.step === currentStep;
                            const isDone = st.step < currentStep;

                            return (
                              <div key={st.step} className="flex flex-col items-center">
                                <div
                                  className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center mb-[-10px] z-10 border-2 border-white dark:border-slate-900 ${
                                    isCurrent
                                      ? 'bg-primary text-white shadow-xs'
                                      : isDone
                                        ? 'bg-emerald-500 text-white'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                                  }`}
                                >
                                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : st.step}
                                </div>

                                <div
                                  className={`w-full rounded-xl border pt-4 pb-3 px-2 text-center transition ${
                                    isCurrent
                                      ? 'border-primary bg-blue-50/45 dark:bg-blue-950/30 shadow-2xs'
                                      : isDone
                                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                                        : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40'
                                  }`}
                                >
                                  <Icon
                                    className={`w-4 h-4 mx-auto mb-1 ${
                                      isCurrent
                                        ? 'text-primary'
                                        : isDone
                                          ? 'text-emerald-600'
                                          : 'text-slate-400'
                                    }`}
                                  />
                                  <div
                                    className={`text-xs font-bold ${
                                      isCurrent
                                        ? 'text-slate-900 dark:text-white'
                                        : isDone
                                          ? 'text-emerald-800 dark:text-emerald-300'
                                          : 'text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {st.label}
                                  </div>
                                  <div
                                    className={`text-[10px] font-medium mt-0.5 ${
                                      isCurrent
                                        ? 'text-primary'
                                        : isDone
                                          ? 'text-emerald-600'
                                          : 'text-slate-400'
                                    }`}
                                  >
                                    {isCurrent ? '(In Progress)' : isDone ? '(Done)' : '(Queued)'}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* 3. Create Visit by Acuity / Department */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-primary" />
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          Create Visit by Acuity / Department
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Visit acuity type">
                        {visitTypeOptions.map((opt) => {
                          const Icon = opt.icon;
                          const isSelected = selectedEncounterType === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => setSelectedEncounterType(opt.key)}
                              className={`relative text-left rounded-2xl border p-3.5 transition flex items-center gap-3 cursor-pointer ${
                                isSelected ? opt.activeCard : opt.idleBorder
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-xl bg-white/80 dark:bg-slate-800/80 flex items-center justify-center shrink-0 shadow-2xs ${opt.iconWrap}`}>
                                <Icon className="w-5 h-5" />
                              </div>
                              <div className="min-w-0 pr-5">
                                <div className="text-sm font-bold text-slate-900 dark:text-white">
                                  {opt.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {opt.subtitle}
                                </div>
                              </div>
                              <span
                                className={`absolute top-3 right-3 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                  isSelected ? opt.radioRing : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isSelected && <span className={`w-2 h-2 rounded-full ${opt.radioDot}`} />}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Info Callout */}
                      <div className="rounded-xl bg-blue-50/75 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <div className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                          <Info className="w-3.5 h-3.5" />
                        </div>
                        <span>Select the appropriate visit type based on the patient&apos;s condition and department needs.</span>
                      </div>
                    </div>

                    {/* Intake Card Fee & CBHI Status (only when invoice exists or pending) */}
                    {selectedPatientInvoice && (
                      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Receipt className="h-4 w-4 text-amber-500" />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Intake Card Fee (50 ETB)
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                              selectedPatientInvoice.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : (selectedPatientInvoice.notes || '').includes('CBHI')
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {selectedPatientInvoice.status === 'paid'
                              ? 'Paid ✓'
                              : (selectedPatientInvoice.notes || '').includes('CBHI')
                                ? 'CBHI Waived ✓'
                                : 'Pending Cashier'}
                          </span>
                        </div>

                        {selectedPatientInvoice.status !== 'paid' &&
                          !(selectedPatientInvoice.notes || '').includes('CBHI') && (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => navigate(`/cashier?patient_id=${selectedPatient.id}`)}
                                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 rounded-xl text-xs font-semibold transition cursor-pointer"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                <span>Send to Cashier (Pay 50 ETB)</span>
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => applyCbhiWaiver(selectedPatientInvoice.id)}
                                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-xl text-xs font-semibold transition cursor-pointer"
                                title="Verify Ethiopian CBHI insurance card and waive 50 ETB fee"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>Apply CBHI Waiver</span>
                              </button>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setWristbandPatient(selectedPatient)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-primary" />
                  <span>Print Wristband</span>
                </button>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedPatient(null)}
                    className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-500" />
                    <span>Cancel</span>
                  </button>

                  {patientModalTab === 'intake' && (
                    <button
                      type="button"
                      disabled={loading || alreadyPastIntake}
                      onClick={() => {
                        if (isRegisteredOnly && activeEnc) {
                          handleSendEncounterToTriage(activeEnc);
                        } else {
                          createEncounterAndSendToTriage(selectedPatient.id, selectedEncounterType);
                        }
                      }}
                      className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-xs font-bold shadow-sm shadow-primary/25 transition inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : alreadyPastIntake ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>In {getStatusBadge(activeStatus || '').label}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Send to Triage</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cancel Visit Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Cancel Patient Visit</h3>
                  <p className="text-xs text-muted-foreground">
                    {cancelTarget.first_name} {cancelTarget.last_name} · {cancelTarget.encounter_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCancelEncounter} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Cancellation Reason
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g., Duplicate check-in, patient left before triage..."
                  className="input text-xs sm:text-sm"
                  maxLength={300}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Keep Visit
                </button>
                <button
                  type="submit"
                  disabled={cancellingEncounter}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {cancellingEncounter ? 'Cancelling...' : 'Confirm Cancel Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register New Patient Modal (Shared Component) */}
      <PatientRegistrationModal
        isOpen={showRegForm}
        onClose={() => setShowRegForm(false)}
        showSendToTriageOption={true}
        defaultSendToTriage={false}
        onSelectExistingPatient={async (dup) => {
          setShowRegForm(false);
          await loadPatientById(dup.id);
        }}
        onSuccess={({ patient, pathway, sentToTriage }) => {
          let successMsg = `Patient ${patient.first_name} ${patient.last_name} registered successfully!`;
          if (pathway === 'cbhi') {
            successMsg += ' CBHI 50 ETB fee waived & authorized for Triage queue.';
          } else if (pathway === 'indigent') {
            successMsg += ' Indigent 50 ETB fee waived & authorized for Triage queue.';
          } else if (pathway === 'emergency') {
            successMsg += ' Emergency intake priority activated; billing deferred.';
          } else if (sentToTriage) {
            successMsg += ' Sent directly to Triage queue.';
          } else {
            successMsg += ' 50 ETB Card Invoice created for Cashier clearance.';
          }

          setRegSuccessNotice(successMsg);
          setTimeout(() => setRegSuccessNotice(''), 6000);
          showToast('success', successMsg);
          setSelectedPatient(patient);
          fetchPatientInvoice(patient.id);
          fetchInvoices();
          fetchEncounters();
          setShowRegForm(false);
          setPatients((prev) => [patient, ...prev.filter((p) => p.id !== patient.id)]);
        }}
      />

      {/* Printable Queue Ticket Modal */}
      {printTicket && (
        <QueueTokenTicket
          ticket={printTicket}
          onClose={() => setPrintTicket(null)}
          onReprint={() => {
            if (printTicket.patient_id) {
              printOrReprintTicket(printTicket.patient_id, printTicket.encounter_id);
            }
          }}
        />
      )}

      {/* Printable Patient Wristband Modal */}
      {wristbandPatient && (
        <PatientWristbandModal
          isOpen={!!wristbandPatient}
          onClose={() => setWristbandPatient(null)}
          patient={wristbandPatient}
          encounterId={wristbandPatient?.encounterId}
        />
      )}

      {/* Patient QR Scanner Modal */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Select Patient Record"
        />
      )}
    </div>
  );
};

export default ReceptionistWorkflow;
