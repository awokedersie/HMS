/**
 * Receptionist Workflow Page — Reception & Patient Intake Desk
 * - Search/register patients with live status pills and pagination
 * - Today's Overview KPIs & Quick Actions
 * - Initiate encounters, print wristbands/tickets, handle intake fees & triage routing
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  Search, UserPlus, Users, Clock, Hourglass, SlidersHorizontal,
  Eye, ChevronRight, ChevronLeft, BarChart2, Stethoscope, Receipt,
  Zap, Calendar, QrCode, Plus, ArrowRight, RefreshCw, CheckCircle2,
  Printer, Banknote, ShieldCheck, X, Loader2, ClipboardList
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useClientPagination } from '../components/common/TablePagination';
import QueueTokenTicket, { QueueTicketData } from '../components/queue/QueueTokenTicket';
import PatientWristbandModal from '../components/PatientWristbandModal';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientRegistrationModal from '../components/PatientRegistrationModal';
import PatientJourneyHandoff from '../components/workflow/PatientJourneyHandoff';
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
  status: string;
  first_name: string;
  last_name: string;
  created_at: string;
}

type StatusBadgeConfig = {
  label: string;
  pillClass: string;
  dotClass: string;
};

const getStatusBadge = (rawStatus?: string): StatusBadgeConfig => {
  const s = String(rawStatus || 'registered').toLowerCase();
  if (s === 'waiting_for_triage') {
    return {
      label: 'Waiting Triage',
      pillClass: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
      dotClass: 'bg-blue-600'
    };
  }
  if (s === 'in_triage' || s === 'waiting_for_vitals' || s === 'recording_vitals') {
    return {
      label: 'In Triage',
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
      dotClass: 'bg-emerald-500'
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
      label: s === 'in_consultation' ? 'In Consultation' : 'Waiting Doctor',
      pillClass: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
      dotClass: 'bg-purple-600'
    };
  }
  if (s === 'billing_generated' || s === 'payment_pending' || s === 'services_ordered') {
    return {
      label: 'Billing',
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
  return {
    label: 'Registered',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-500'
  };
};

const computeAge = (dob?: string): number | null => {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const diff = Date.now() - parsed.getTime();
  const age = Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  return age >= 0 && age < 130 ? age : null;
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
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [overviewPeriod, setOverviewPeriod] = useState<'today' | 'all'>('today');
  const [loading, setLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const [activeTab, setActiveTab] = useState<'directory' | 'arrivals' | 'queue'>('directory');
  const [queueSubTab, setQueueSubTab] = useState<'triage' | 'fees'>('triage');
  const [printTicket, setPrintTicket] = useState<QueueTicketData | null>(null);
  const [wristbandPatient, setWristbandPatient] = useState<any | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showRegForm, setShowRegForm] = useState(false);
  const [regSuccessNotice, setRegSuccessNotice] = useState('');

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
    let cancelled = false;
    const fetchLivePatients = async () => {
      setLoading(true);
      try {
        const q = debouncedSearch.trim();
        const url = q
          ? `/patients?search=${encodeURIComponent(q)}&limit=50`
          : `/patients?limit=50`;
        const res = await api.get(url);
        if (!cancelled) {
          setPatients(res.data?.data?.patients || []);
        }
      } catch {
        if (!cancelled) showToast('error', 'Failed to search patients');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchLivePatients();
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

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

  const applyCbhiWaiver = async (invoiceId: number) => {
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
    } catch {
      showToast('error', 'Failed to apply CBHI waiver');
    } finally {
      setLoading(false);
    }
  };

  const loadPatientById = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/patients/${id}`);
      if (res.data?.success && res.data.data) {
        setSelectedPatient(res.data.data);
        fetchPatientInvoice(res.data.data.id);
        setActiveTab('directory');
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
      setSelectedPatient(res.data.data);
      fetchPatientInvoice(res.data.data.id);
      setActiveTab('directory');
      showToast(
        'success',
        `Identified patient: ${scannedPatient.first_name} ${scannedPatient.last_name} (${scannedPatient.mrn || 'ID #' + scannedPatient.id})`
      );
    } catch {
      setSelectedPatient(scannedPatient);
      fetchPatientInvoice(scannedPatient.id);
      setActiveTab('directory');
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
    setLoading(true);
    try {
      const encRes = await api.post('/encounters', { patient_id: patientId, encounter_type: encounterType });
      const encounter = encRes.data.data.encounter;
      await api.post(`/encounters/${encounter.id}/send-to-triage`);
      showToast('success', `Encounter ${encounter.encounter_number} created & sent to triage!`);
      setSelectedPatient(null);
      fetchEncounters();
      fetchInvoices();
      await printOrReprintTicket(patientId, encounter.id);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to create encounter');
    } finally {
      setLoading(false);
    }
  };

  // Latest encounter status per patient + pending invoice check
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

  const resolvePatientWorkflowStatus = (patientId: number): string => {
    const enc = latestEncounterByPatient.get(patientId);
    if (enc) return enc.status;
    if (pendingInvoicePatientIds.has(patientId)) return 'payment_pending';
    return 'registered';
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayArrivals = useMemo(
    () => encounters.filter((e) => String(e.created_at || '').slice(0, 10) === todayIso),
    [encounters, todayIso]
  );

  const overviewSource = overviewPeriod === 'today' ? todayArrivals : encounters;
  const waitingForTriageEncounters = useMemo(
    () => encounters.filter((e) => String(e.status || '').toLowerCase() === 'waiting_for_triage' || String(e.status || '').toLowerCase() === 'registered'),
    [encounters]
  );

  const totalArrivalsCount = overviewSource.length;
  const waitingTriageCount = overviewSource.filter((e) => String(e.status || '').toLowerCase() === 'waiting_for_triage').length;
  const inTriageCount = overviewSource.filter((e) => String(e.status || '').toLowerCase() === 'in_triage').length;
  const pendingFeesCount = invoices.length;

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      const name = `${p.first_name} ${p.last_name}`.toLowerCase();
      const mrn = (p.mrn || `AKH-${String(p.id).padStart(6, '0')}`).toLowerCase();
      const matchesSearch =
        !q ||
        name.includes(q) ||
        String(p.id).includes(q) ||
        mrn.includes(q) ||
        (p.phone || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (genderFilter && String(p.gender || '').toLowerCase() !== genderFilter.toLowerCase()) {
        return false;
      }

      if (statusFilter) {
        const badge = getStatusBadge(resolvePatientWorkflowStatus(p.id)).label.toLowerCase();
        if (!badge.includes(statusFilter.toLowerCase())) return false;
      }

      return true;
    });
  }, [patients, search, genderFilter, statusFilter, latestEncounterByPatient, pendingInvoicePatientIds]);

  const directoryPag = useClientPagination(filteredPatients, 5);
  const arrivalsPag = useClientPagination(todayArrivals.length > 0 ? todayArrivals : encounters, 8);
  const queuePag = useClientPagination(waitingForTriageEncounters, 8);
  const feesPag = useClientPagination(invoices, 8);

  const directoryTotalPages = Math.max(1, Math.ceil(directoryPag.totalItems / directoryPag.limit));
  const showingFrom = directoryPag.totalItems === 0 ? 0 : (directoryPag.page - 1) * directoryPag.limit + 1;
  const showingTo = Math.min(directoryPag.page * directoryPag.limit, directoryPag.totalItems);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, directoryPag.page - 2);
    const end = Math.min(directoryTotalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  }, [directoryPag.page, directoryTotalPages]);

  return (
    <div className="space-y-5">
      {/* Hero Header Card */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-100/90 dark:border-slate-700 bg-gradient-to-r from-[#eef4fc] via-[#f4f8fe] to-[#e7effb] dark:from-slate-800 dark:via-slate-800/95 dark:to-slate-900 px-5 py-5 sm:px-6 shadow-xs">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/50 border border-blue-200/70 dark:border-blue-800 text-primary flex items-center justify-center shrink-0">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Reception & Patient Intake Desk
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Search for patients, manage check-ins, and proceed with registration or triage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              className="h-10 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 text-xs font-semibold shadow-xs transition flex items-center gap-2 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span>Scan QR</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRegForm(true)}
              className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm transition active:scale-95 flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Patient</span>
            </button>
          </div>
        </div>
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

      {/* Pill Navigation Tabs */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeTab === 'directory'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-white dark:bg-card text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-border hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>Check-In & Search</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('arrivals')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeTab === 'arrivals'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-white dark:bg-card text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-border hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Today's Arrivals</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
              activeTab === 'arrivals'
                ? 'bg-white/20 text-white'
                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
            }`}
          >
            {todayArrivals.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-white dark:bg-card text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-border hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Hourglass className="w-3.5 h-3.5" />
          <span>Waiting Queue</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
              activeTab === 'queue'
                ? 'bg-white/20 text-white'
                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
            }`}
          >
            {waitingForTriageEncounters.length}
          </span>
        </button>
      </div>

      {/* TAB 1: Patient Directory & Intake Workspace */}
      {activeTab === 'directory' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-5 items-start">
          {/* Left Card: Search Patient */}
          <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <span>Search Patient</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAdvancedSearch((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  showAdvancedSearch
                    ? 'bg-primary/10 text-primary'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Advanced Search</span>
              </button>
            </div>

            {/* Search Bar */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, ID, phone number..."
                  className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
                {loading ? (
                  <Loader2 className="w-4 h-4 text-primary animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                ) : search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => directoryPag.setPage(1)}
                className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
            </div>

            {/* Optional Advanced Filters */}
            {showAdvancedSearch && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="">All Workflow Statuses</option>
                  <option value="Waiting Triage">Waiting Triage</option>
                  <option value="In Triage">In Triage</option>
                  <option value="Waiting Doctor">Waiting Doctor</option>
                  <option value="Billing">Billing</option>
                  <option value="Completed">Completed</option>
                  <option value="Registered">Registered</option>
                </select>
                <select
                  value={genderFilter}
                  onChange={(e) => setGenderFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="">All Genders</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            )}

            {/* Patient Rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {directoryPag.paginatedItems.length === 0 ? (
                <div className="py-10 text-center">
                  <Users className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-sm text-slate-500 dark:text-slate-400">No patients match your search</p>
                  <button
                    type="button"
                    onClick={() => setShowRegForm(true)}
                    className="mt-2 text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    + Register Patient
                  </button>
                </div>
              ) : (
                directoryPag.paginatedItems.map((p, idx) => {
                  const age = computeAge(p.date_of_birth);
                  const genderLabel = p.gender
                    ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1).toLowerCase()
                    : '';
                  const mrnLabel = p.mrn || `AKH-${String(p.id).padStart(6, '0')}`;
                  const metaText = [
                    `ID: ${mrnLabel}`,
                    age !== null || genderLabel ? `${age !== null ? `${age}Y` : ''}${age !== null && genderLabel ? ', ' : ''}${genderLabel}` : p.phone || null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  const badge = getStatusBadge(resolvePatientWorkflowStatus(p.id));
                  const isSelected = selectedPatient?.id === p.id;

                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setSelectedPatient(p);
                        fetchPatientInvoice(p.id);
                      }}
                      className={`py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-primary/5 dark:bg-primary/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            AVATAR_TONES[(p.id + idx) % AVATAR_TONES.length]
                          }`}
                        >
                          {getInitials(p.first_name, p.last_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                            {p.first_name} {p.last_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {metaText}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${badge.pillClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPatient(p);
                            fetchPatientInvoice(p.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary/50 hover:text-primary text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-primary" />
                          <span>View</span>
                        </button>

                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Numbered Pagination Footer */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Showing {showingFrom}–{showingTo} of {directoryPag.totalItems} patients
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={directoryPag.page <= 1}
                  onClick={() => directoryPag.setPage(Math.max(1, directoryPag.page - 1))}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => directoryPag.setPage(num)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                      directoryPag.page === num
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={directoryPag.page >= directoryTotalPages}
                  onClick={() => directoryPag.setPage(Math.min(directoryTotalPages, directoryPag.page + 1))}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Today's Overview + Quick Actions */}
          <div className="space-y-5">
            {/* Today's Overview */}
            <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-primary" />
                  <span>Today's Overview</span>
                </h2>
                <select
                  value={overviewPeriod}
                  onChange={(e) => setOverviewPeriod(e.target.value as 'today' | 'all')}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="today">Today</option>
                  <option value="all">All Active</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 1. Total Arrivals */}
                <div
                  onClick={() => setActiveTab('arrivals')}
                  className="relative overflow-hidden rounded-2xl border border-blue-100 dark:border-blue-900/50 bg-gradient-to-br from-blue-50/90 via-white to-blue-50/40 dark:from-blue-950/30 dark:via-slate-800 dark:to-slate-800 p-4 cursor-pointer hover:shadow-sm transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                          {totalArrivalsCount}
                        </div>
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                          Total Arrivals
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end mt-1">
                    <MiniWaveSvg color="#3b82f6" />
                  </div>
                </div>

                {/* 2. Waiting for Triage */}
                <div
                  onClick={() => {
                    setQueueSubTab('triage');
                    setActiveTab('queue');
                  }}
                  className="relative overflow-hidden rounded-2xl border border-cyan-100 dark:border-cyan-900/50 bg-gradient-to-br from-cyan-50/90 via-white to-teal-50/40 dark:from-cyan-950/30 dark:via-slate-800 dark:to-slate-800 p-4 cursor-pointer hover:shadow-sm transition"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-cyan-100 dark:bg-cyan-900/60 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                        {waitingTriageCount}
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                        Waiting for Triage
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end mt-1">
                    <MiniWaveSvg color="#06b6d4" />
                  </div>
                </div>

                {/* 3. In Triage */}
                <div
                  onClick={() => setActiveTab('arrivals')}
                  className="relative overflow-hidden rounded-2xl border border-violet-100 dark:border-violet-900/50 bg-gradient-to-br from-violet-50/90 via-white to-purple-50/40 dark:from-violet-950/30 dark:via-slate-800 dark:to-slate-800 p-4 cursor-pointer hover:shadow-sm transition"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-violet-100 dark:bg-violet-900/60 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                        {inTriageCount}
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                        In Triage
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end mt-1">
                    <MiniWaveSvg color="#8b5cf6" />
                  </div>
                </div>

                {/* 4. Pending Intake Fees */}
                <div
                  onClick={() => {
                    setQueueSubTab('fees');
                    setActiveTab('queue');
                  }}
                  className="relative overflow-hidden rounded-2xl border border-amber-100 dark:border-amber-900/50 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/40 dark:from-amber-950/30 dark:via-slate-800 dark:to-slate-800 p-4 cursor-pointer hover:shadow-sm transition"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                        {pendingFeesCount}
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                        Pending Intake Fees
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end mt-1">
                    <MiniWaveSvg color="#f59e0b" />
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-xs p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <span>Quick Actions</span>
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/appointments')}
                  className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-emerald-50/90 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-100 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-center leading-tight">Book Appointment</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/queue-management')}
                  className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-cyan-50/90 hover:bg-cyan-100/80 dark:bg-cyan-950/40 dark:hover:bg-cyan-900/50 border border-cyan-100 dark:border-cyan-900/60 text-cyan-700 dark:text-cyan-300 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                    <Users className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-center leading-tight">View Queue</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQueueSubTab('fees');
                    setActiveTab('queue');
                  }}
                  className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-amber-50/90 hover:bg-amber-100/80 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 border border-amber-100 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-center leading-tight">Intake Fees</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/patients')}
                  className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-blue-50/90 hover:bg-blue-100/80 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border border-blue-100 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-center leading-tight">Full Directory</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Today's Arrivals */}
      {activeTab === 'arrivals' && (
        <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Today's Arrivals & Encounters</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Active patient visits checked in today</p>
            </div>
            <button
              type="button"
              onClick={fetchEncounters}
              className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition cursor-pointer"
              title="Refresh encounters"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-border">
            {arrivalsPag.paginatedItems.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">No arrivals recorded yet</div>
            ) : (
              arrivalsPag.paginatedItems.map((enc) => {
                const badge = getStatusBadge(enc.status);
                return (
                  <div key={enc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition">
                    <div>
                      <div className="font-semibold text-foreground text-sm">
                        {enc.first_name} {enc.last_name}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {enc.encounter_number} · {new Date(enc.created_at).toLocaleTimeString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => printOrReprintTicket(enc.patient_id, enc.id)}
                        className="px-2.5 py-1.5 bg-muted hover:bg-muted/80 text-muted-foreground rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" /> Ticket
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setWristbandPatient({
                            id: enc.patient_id,
                            first_name: enc.first_name,
                            last_name: enc.last_name,
                            created_at: enc.created_at,
                            encounterId: enc.id,
                          })
                        }
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5 text-indigo-600" /> Wristband
                      </button>
                      {String(enc.status || '').toLowerCase() === 'registered' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.post(`/encounters/${enc.id}/send-to-triage`);
                              showToast('success', `${enc.encounter_number} sent to triage!`);
                              fetchEncounters();
                            } catch (err: any) {
                              showToast('error', err.response?.data?.message || 'Failed to send to triage');
                            }
                          }}
                          className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                        >
                          <ArrowRight className="h-3.5 w-3.5" /> Send to Triage
                        </button>
                      )}
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${badge.pillClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                        {badge.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Waiting Queue (Triage Queue + Pending Intake Fees) */}
      {activeTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQueueSubTab('triage')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                queueSubTab === 'triage'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-white dark:bg-card border border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              Waiting Triage ({waitingForTriageEncounters.length})
            </button>
            <button
              type="button"
              onClick={() => setQueueSubTab('fees')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                queueSubTab === 'fees'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-white dark:bg-card border border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              Pending Intake Fees ({invoices.length})
            </button>
          </div>

          {queueSubTab === 'triage' ? (
            <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-primary" />
                  <h2 className="font-bold text-foreground">Triage Waiting Queue</h2>
                </div>
                <button
                  type="button"
                  onClick={fetchEncounters}
                  className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <div className="divide-y divide-border">
                {queuePag.paginatedItems.length === 0 ? (
                  <div className="p-10 text-center text-sm text-muted-foreground">No patients waiting in queue</div>
                ) : (
                  queuePag.paginatedItems.map((enc) => {
                    const badge = getStatusBadge(enc.status);
                    return (
                      <div key={enc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm text-foreground">
                            {enc.first_name} {enc.last_name}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {enc.encounter_number} · {new Date(enc.created_at).toLocaleTimeString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {String(enc.status || '').toLowerCase() === 'registered' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.post(`/encounters/${enc.id}/send-to-triage`);
                                  showToast('success', `${enc.encounter_number} sent to triage!`);
                                  fetchEncounters();
                                } catch (err: any) {
                                  showToast('error', err.response?.data?.message || 'Failed to send to triage');
                                }
                              }}
                              className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                            >
                              <ArrowRight className="h-3.5 w-3.5" /> Send to Triage
                            </button>
                          )}
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${badge.pillClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                            {badge.label}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-amber-500" />
                    <h2 className="font-bold text-foreground text-base">Intake & Registration Billing Hand-off</h2>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Outstanding 50 ETB card registration fees waiting for Cashier collection or CBHI exemption verification.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchInvoices}
                    className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition cursor-pointer"
                    title="Refresh invoices"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/cashier')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    <span>Full Cashier Desk</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-border">
                {feesPag.paginatedItems.length === 0 ? (
                  <div className="p-12 text-center">
                    <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-foreground">All Intake Fees Cleared</p>
                    <p className="text-xs text-muted-foreground mt-1">No pending registration or intake invoices in the queue.</p>
                  </div>
                ) : (
                  feesPag.paginatedItems.map((inv) => (
                    <div key={inv.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/50 transition">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground text-sm">
                            {inv.patient_name || `Patient #${inv.patient_id}`}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-muted text-muted-foreground">
                            Inv #{inv.id}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
                          <span>Phone: {inv.patient_phone || 'N/A'}</span>
                          <span>•</span>
                          <span>Created: {new Date(inv.created_at || inv.invoice_date || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          <span>•</span>
                          <span className="text-muted-foreground italic">{inv.notes || 'Intake Card Fee'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end md:self-auto">
                        <div className="text-right">
                          <div className="text-sm font-black text-amber-600 dark:text-amber-400">
                            {Number(inv.total_amount).toFixed(2)} ETB
                          </div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                            {inv.status}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await loadPatientById(inv.patient_id);
                              setActiveTab('directory');
                            }}
                            className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-muted-foreground rounded-lg text-xs font-semibold transition cursor-pointer"
                          >
                            Select & Triage
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/cashier?patient_id=${inv.patient_id}`)}
                            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-lg text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
                          >
                            <Banknote className="h-3 w-3" />
                            <span>Send to Cashier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => applyCbhiWaiver(inv.id)}
                            disabled={loading}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg text-xs font-semibold transition cursor-pointer"
                            title="Apply Ethiopian CBHI insurance card waiver"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Selected Patient Intake & Triage Action Modal (Triggered on row/View click or QR Scan) */}
      {selectedPatient && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-border w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Patient Intake & Triage Handoff
                </h3>
                <p className="text-xs text-muted-foreground">
                  Verify registration fee clearance, print wristband, or send patient to triage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <PatientJourneyHandoff
                currentStage="register"
                patient={{
                  id: selectedPatient.id,
                  mrn: selectedPatient.mrn || `PAT-${String(selectedPatient.id).padStart(4, '0')}`,
                  first_name: selectedPatient.first_name,
                  last_name: selectedPatient.last_name,
                  gender: selectedPatient.gender,
                  date_of_birth: selectedPatient.date_of_birth,
                  blood_type: selectedPatient.blood_type,
                  phone: selectedPatient.phone,
                  allergies: selectedPatient.allergies,
                }}
                nextActionLabel="Send Outpatient to Triage"
                nextActionDescription="Patient verified at Reception desk. Create visit and route to Triage & Vitals desk."
                onNextAction={() => createEncounterAndSendToTriage(selectedPatient.id, 'outpatient')}
                nextActionLoading={loading}
                secondaryAction={{
                  label: 'Print Wristband',
                  icon: Printer,
                  onClick: () => setWristbandPatient(selectedPatient),
                }}
              />

              {/* Registration Fee & Intake Billing Status */}
              <div className="card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                        Intake Card Fee (50 ETB)
                      </h3>
                      <p className="text-[11px] text-muted-foreground">Registration fee & cashier clearance status</p>
                    </div>
                  </div>
                  {selectedPatientInvoice ? (
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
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
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                      Free / Exempt
                    </span>
                  )}
                </div>

                {selectedPatientInvoice &&
                  selectedPatientInvoice.status !== 'paid' &&
                  !(selectedPatientInvoice.notes || '').includes('CBHI') && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border">
                      <button
                        type="button"
                        onClick={() => navigate(`/cashier?patient_id=${selectedPatient.id}`)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 rounded-xl text-xs font-semibold transition cursor-pointer"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        <span>Send to Cashier (Pay 50 ETB)</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => applyCbhiWaiver(selectedPatientInvoice.id)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-xl text-xs font-semibold transition cursor-pointer"
                        title="Verify Ethiopian CBHI insurance card and waive 50 ETB fee"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Apply CBHI Waiver</span>
                      </button>
                    </div>
                  )}
              </div>

              <div className="card p-4 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                  Create Visit by Acuity / Department:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['outpatient', 'emergency', 'inpatient'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => createEncounterAndSendToTriage(selectedPatient.id, type)}
                      disabled={loading}
                      className={`min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border font-bold text-xs transition disabled:opacity-50 cursor-pointer ${
                        type === 'emergency'
                          ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                          : type === 'inpatient'
                            ? 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/40 dark:border-purple-900 dark:text-purple-300'
                            : 'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-950/40 dark:border-teal-900 dark:text-teal-300'
                      }`}
                    >
                      <span className="capitalize">{type}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register New Patient Modal (Shared Component) */}
      <PatientRegistrationModal
        isOpen={showRegForm}
        onClose={() => setShowRegForm(false)}
        showSendToTriageOption={true}
        defaultSendToTriage={false}
        onSuccess={({ patient, pathway, sentToTriage }) => {
          let successMsg = `Patient ${patient.first_name} ${patient.last_name} registered successfully!`;
          if (pathway === 'cbhi') {
            successMsg += ' CBHI 50 ETB fee waived & authorized for Triage queue.';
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
