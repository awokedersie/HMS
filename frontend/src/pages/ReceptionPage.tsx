import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowUpRight, FileText, UserPlus,
  Calendar, X, Clock, Search, Loader2, Eye,
  RefreshCw, Users, QrCode, LayoutGrid
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import api from '../services/api';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientRegistrationModal from '../components/PatientRegistrationModal';
import { getRolePatientWorkflowUrl, getRoleWorkflowLabel } from '../utils/roleWorkflowRouting';
import {
  StatisticCard,
  StatusToast
} from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';
import { getUserDisplayName } from '../utils/format';

interface Patient {
  id: number;
  mrn?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  dob?: string;
  date_of_birth?: string;
  gender?: string;
  email?: string;
  allergies?: string;
  blood_type?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  address?: string;
  insurance_number?: string;
}

interface Doctor {
  id: number;
  first_name: string;
  last_name: string;
  specialization?: string;
}

interface InvoiceSummary {
  id: number;
  patient_name?: string;
  total_amount: number;
  amount_paid: number;
  status: string;
  created_at?: string;
}

interface EncounterItem {
  id: number;
  patient_id: number;
  encounter_number?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  status: string;
  encounter_type?: string;
  created_at?: string;
}

const statusStyles: Record<string, string> = {
  registered: 'bg-slate-100 text-slate-700 border-slate-200',
  waiting_for_triage: 'bg-amber-100 text-amber-800 border-amber-200',
  in_triage: 'bg-blue-100 text-blue-800 border-blue-200',
  triage_completed: 'bg-violet-100 text-violet-800 border-violet-200',
  waiting_for_doctor: 'bg-purple-100 text-purple-800 border-purple-200',
  in_consultation: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  services_ordered: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  billing_generated: 'bg-orange-100 text-orange-800 border-orange-200',
  payment_pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  paid: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  completed: 'bg-green-100 text-green-800 border-green-200',
};

const statusLabels: Record<string, string> = {
  registered: 'Registered',
  waiting_for_triage: 'Waiting for Triage',
  in_triage: 'In Triage',
  triage_completed: 'Triage Completed',
  waiting_for_doctor: 'Waiting for Doctor',
  in_consultation: 'In Consultation',
  services_ordered: 'Services Ordered',
  billing_generated: 'Billing Generated',
  payment_pending: 'Payment Pending',
  paid: 'Paid',
  completed: 'Completed',
};

const fallbackPatients: Patient[] = [
  { id: 1, first_name: 'Samuel', last_name: 'Bekele', phone: '+251 911 123 456', gender: 'male', date_of_birth: '1990-05-14', blood_type: 'O+', email: 'samuel.bekele@example.com', allergies: 'Penicillin', emergency_contact_name: 'Martha Bekele', emergency_contact_phone: '+251 911 222 333', address: 'Addis Ababa, Bole Subcity' },
  { id: 2, first_name: 'Aster', last_name: 'Tesfaye', phone: '+251 922 456 789', gender: 'female', date_of_birth: '1985-11-20', blood_type: 'A+', email: 'aster.tesfaye@example.com', allergies: 'None', emergency_contact_name: 'Abebe Tesfaye', emergency_contact_phone: '+251 922 111 444', address: 'Addis Ababa, Kirkos' },
  { id: 3, first_name: 'Daniel', last_name: 'Abebe', phone: '+251 933 142 774', gender: 'male', date_of_birth: '1995-02-10', blood_type: 'B+', email: 'daniel.abebe@example.com', allergies: 'Latex', emergency_contact_name: 'Mariam Abebe', emergency_contact_phone: '+251 933 555 666', address: 'Addis Ababa, Lideta' },
  { id: 4, first_name: 'Selam', last_name: 'Ayalew', phone: '+251 944 228 910', gender: 'female', date_of_birth: '1998-08-30', blood_type: 'AB+', email: 'selam.ayalew@example.com', allergies: 'Dust', emergency_contact_name: 'Kebede Ayalew', emergency_contact_phone: '+251 944 777 888', address: 'Addis Ababa, Gulele' },
];

const fallbackEncounters: EncounterItem[] = [
  { id: 1, patient_id: 1, encounter_number: 'ENC-20261008-0001', first_name: 'Samuel', last_name: 'Bekele', phone: '+251 911 123 456', status: 'waiting_for_triage', encounter_type: 'outpatient', created_at: new Date().toISOString() },
  { id: 2, patient_id: 2, encounter_number: 'ENC-20261008-0002', first_name: 'Aster', last_name: 'Tesfaye', phone: '+251 922 456 789', status: 'in_triage', encounter_type: 'emergency', created_at: new Date().toISOString() },
  { id: 3, patient_id: 3, encounter_number: 'ENC-20261008-0003', first_name: 'Daniel', last_name: 'Abebe', phone: '+251 933 142 774', status: 'waiting_for_doctor', encounter_type: 'follow_up', created_at: new Date().toISOString() },
];

const fallbackInvoices: InvoiceSummary[] = [
  { id: 201, patient_name: 'Samuel Bekele', total_amount: 350, amount_paid: 120, status: 'pending', created_at: new Date().toISOString() },
  { id: 202, patient_name: 'Aster Tesfaye', total_amount: 520, amount_paid: 80, status: 'partial', created_at: new Date().toISOString() },
  { id: 203, patient_name: 'Daniel Abebe', total_amount: 285, amount_paid: 0, status: 'pending', created_at: new Date().toISOString() },
];

const formatTime = (value?: string) => {
  if (!value) return 'Today';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(date);
};

const DONUT_COLORS = ['#2553D6', '#5B82F3', '#93B0FA', '#64748B', '#10B981', '#94A3B8'];

const ReceptionPage: React.FC = () => {
  const { user } = useAuth();
  const { brandConfig, isDark } = useTheme();
  const navigate = useNavigate();
  const [patients, setPatients] = useState<Patient[]>(fallbackPatients);
  const [totalPatients, setTotalPatients] = useState<number>(fallbackPatients.length);
  const [encounters, setEncounters] = useState<EncounterItem[]>(fallbackEncounters);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>(fallbackInvoices);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const checkinsPag = useClientPagination(encounters, 5);
  const recentPatientsPag = useClientPagination(patients, 5);

  const [loading, setLoading] = useState(true);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Global Patient Search Bar state
  const [globalSearch, setGlobalSearch] = useState('');
  const debouncedGlobalSearch = useDebouncedValue(globalSearch, 220);
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);

  // Modals statecd 
  const [showRegModal, setShowRegModal] = useState(false);
  const [showApptModal, setShowApptModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);

  const handlePatientScanContinue = (result: any) => {
    setShowScannerModal(false);
    const scannedPatient = result?.patient;
    if (!scannedPatient?.id) return;
    navigate(getRolePatientWorkflowUrl(user?.role || 'receptionist', scannedPatient.id));
  };

  // Appointment form state

  const [apptForm, setApptForm] = useState({
    patientId: '', doctorId: '', appointmentDate: '', appointmentTime: '09:00', reason: 'General Consultation'
  });

  useEffect(() => {
    void fetchData();
  }, []);

  useEffect(() => {
    const q = debouncedGlobalSearch.trim();
    if (!q) {
      setSearchResults([]);
      setSearchingPatients(false);
      return;
    }

    let cancelled = false;
    const runGlobalSearch = async () => {
      setSearchingPatients(true);
      try {
        const res = await api.get(`/patients?search=${encodeURIComponent(q)}&limit=8`);
        if (!cancelled) {
          setSearchResults(res.data?.data?.patients || res.data?.patients || []);
        }
      } catch {
        if (!cancelled) {
          const lower = q.toLowerCase();
          setSearchResults(
            patients.filter(
              (p) =>
                `${p.first_name || ''} ${p.last_name || ''}`.toLowerCase().includes(lower) ||
                String(p.id).includes(lower) ||
                (p.mrn || '').toLowerCase().includes(lower) ||
                (p.phone || '').toLowerCase().includes(lower)
            )
          );
        }
      } finally {
        if (!cancelled) setSearchingPatients(false);
      }
    };

    void runGlobalSearch();
    return () => {
      cancelled = true;
    };
  }, [debouncedGlobalSearch]);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setNotice({ type, message });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [patientsRes, encountersRes, invoicesRes, doctorsRes] = await Promise.allSettled([
        api.get('/patients'),
        api.get('/encounters?limit=50'),
        api.get('/invoices'),
        api.get('/doctors'),
      ]);

      if (patientsRes.status === 'fulfilled') {
        const data = patientsRes.value.data?.data?.patients || patientsRes.value.data?.patients || [];
        const total = patientsRes.value.data?.data?.pagination?.total;
        setPatients(data.length > 0 ? data : fallbackPatients);
        setTotalPatients(typeof total === 'number' ? total : data.length);
      } else {
        setPatients(fallbackPatients);
        setTotalPatients(fallbackPatients.length);
      }

      if (encountersRes.status === 'fulfilled') {
        const data = encountersRes.value.data?.data?.encounters || [];
        setEncounters(data.length > 0 ? data : fallbackEncounters);
      } else {
        setEncounters(fallbackEncounters);
      }

      if (invoicesRes.status === 'fulfilled') {
        const data = invoicesRes.value.data?.data?.invoices || [];
        setInvoices(data.length > 0 ? data : fallbackInvoices);
      } else {
        setInvoices(fallbackInvoices);
      }

      if (doctorsRes.status === 'fulfilled') {
        const data = doctorsRes.value.data?.data?.doctors || doctorsRes.value.data?.doctors || doctorsRes.value.data || [];
        setDoctors(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Failed to load reception desk data:', error);
      showNotice('error', 'Error syncing with backend. Showing current desk session data.');
    } finally {
      setLoading(false);
    }
  };

  // ── Book Appointment Handler ────────────────────────────────────────────────
  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptForm.patientId || !apptForm.doctorId || !apptForm.appointmentDate) {
      showNotice('error', 'Please fill in Patient, Doctor, and Appointment Date');
      return;
    }
    setActionBusy('appointment');
    try {
      const fullDateTime = `${apptForm.appointmentDate}T${apptForm.appointmentTime}:00Z`;
      await api.post('/appointments', {
        patientId: Number(apptForm.patientId),
        doctorId: Number(apptForm.doctorId),
        appointmentDate: fullDateTime,
        reason: apptForm.reason
      });

      showNotice('success', 'Appointment booked successfully!');
      setShowApptModal(false);
      setApptForm({ patientId: '', doctorId: '', appointmentDate: '', appointmentTime: '09:00', reason: 'General Consultation' });
      await fetchData();
    } catch (err: any) {
      console.error('Failed to book appointment:', err);
      showNotice('error', err.response?.data?.message || 'Failed to schedule appointment');
    } finally {
      setActionBusy(null);
    }
  };

  // Chart aggregations (normalized so all encounters are accounted for)
  const normalizeStatus = (status?: string) => (status || '').trim().toLowerCase();

  const waitingStatuses = new Set(['registered', 'waiting_for_triage']);
  const triageVitalsStatuses = new Set([
    'in_triage', 'triage_completed', 'waiting_for_vitals', 'recording_vitals', 'vitals_completed'
  ]);
  const doctorConsultStatuses = new Set([
    'waiting_for_opd_coordinator', 'department_assigned', 'doctor_assigned',
    'waiting_for_consultation', 'waiting_for_doctor', 'in_consultation', 'pending_investigation'
  ]);
  const billingStatuses = new Set(['services_ordered', 'billing_generated', 'payment_pending']);
  const completedStatuses = new Set(['completed', 'paid', 'discharged', 'referred', 'follow_up_required']);

  const waitingCount = encounters.filter(e => waitingStatuses.has(normalizeStatus(e.status))).length;
  const inTriageCount = encounters.filter(e => triageVitalsStatuses.has(normalizeStatus(e.status))).length;
  const pendingInvoices = invoices.filter(i => i.status === 'pending' || i.status === 'partial');

  const statusDistribution = useMemo(() => {
    const counts = {
      waitingTriage: 0,
      inTriage: 0,
      waitingDoctor: 0,
      billing: 0,
      completed: 0,
      other: 0,
    };

    encounters.forEach(e => {
      const s = normalizeStatus(e.status);
      if (waitingStatuses.has(s)) counts.waitingTriage += 1;
      else if (triageVitalsStatuses.has(s)) counts.inTriage += 1;
      else if (doctorConsultStatuses.has(s)) counts.waitingDoctor += 1;
      else if (billingStatuses.has(s)) counts.billing += 1;
      else if (completedStatuses.has(s)) counts.completed += 1;
      else counts.other += 1;
    });

    const groups = [
      { name: 'Waiting Triage', value: counts.waitingTriage },
      { name: 'In Triage & Vitals', value: counts.inTriage },
      { name: 'Doctor / Consult', value: counts.waitingDoctor },
      { name: 'Billing', value: counts.billing },
      { name: 'Completed', value: counts.completed },
      { name: 'Other', value: counts.other },
    ];
    return groups.filter(g => g.value > 0);
  }, [encounters]);

  const encounterTypeChart = useMemo(() => {
    const counts: Record<string, number> = {
      Outpatient: 0,
      Emergency: 0,
      Inpatient: 0,
      'Follow-up': 0,
    };
    encounters.forEach(e => {
      const t = (e.encounter_type || 'outpatient').toLowerCase();
      if (t.includes('emerg')) counts.Emergency += 1;
      else if (t.includes('inpat')) counts.Inpatient += 1;
      else if (t.includes('follow')) counts['Follow-up'] += 1;
      else counts.Outpatient += 1;
    });
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [encounters]);

  const primaryColor = brandConfig.chartColors[0];
  const gridStroke = isDark ? '#334155' : '#e5ebf3';
  const axisTickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f1d38' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
    borderRadius: '12px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Toast Alert */}
      {notice && (
        <StatusToast
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      {/* ── Welcome & Header Row ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-tight">
              Welcome, {getUserDisplayName(user)}
            </h1>
            <p className="text-xs text-muted-foreground">Reception Overview</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-9 px-3 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary border border-primary/25 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            <span>Scan QR</span>
          </button>

          <button
            onClick={() => setShowRegModal(true)}
            className="h-9 px-3.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            <span>Register Patient</span>
          </button>

          <button
            onClick={() => setShowApptModal(true)}
            className="h-9 px-3 rounded-xl bg-card hover:bg-secondary border border-border text-foreground text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="h-4 w-4 text-primary" />
            <span>Book Appt</span>
          </button>

          <button
            onClick={() => void fetchData()}
            disabled={loading}
            className="h-9 w-9 rounded-xl bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground transition flex items-center justify-center cursor-pointer"
            title="Refresh Reception Dashboard"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Global Patient Search Bar ── */}
      <div className="relative rounded-2xl bg-card border border-border p-3.5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Global Patient Search — find any patient by name, MRN / ID, or phone number..."
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {searchingPatients ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            ) : globalSearch ? (
              <button
                type="button"
                onClick={() => {
                  setGlobalSearch('');
                  setSearchResults([]);
                }}
                aria-label="Clear patient search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
          <Link
            to={globalSearch.trim() ? `/patients?search=${encodeURIComponent(globalSearch.trim())}` : '/patients'}
            className="h-10 px-4 rounded-xl border border-border bg-secondary/50 hover:bg-secondary text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1.5 shrink-0 transition"
          >
            <Users className="w-3.5 h-3.5 text-primary" />
            <span>Open Full Directory</span>
          </Link>
        </div>

        {globalSearch.trim() && (
          <div className="mt-3 pt-3 border-t border-border">
            {searchingPatients && searchResults.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2 px-1">Searching patients...</p>
            ) : searchResults.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 py-2 px-1">
                <span className="text-xs text-muted-foreground">
                  No matching patient found for &ldquo;{globalSearch.trim()}&rdquo;.
                </span>
                <button
                  type="button"
                  onClick={() => setShowRegModal(true)}
                  className="text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  + Register New Patient
                </button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {searchResults.map((p) => (
                  <div
                    key={p.id}
                    className="py-2.5 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground truncate">
                        {p.first_name} {p.last_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.mrn || `ID #${p.id}`} · {p.phone || 'No phone'}
                        {p.blood_type ? ` · ${p.blood_type}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/reception-workflow?patient_id=${p.id}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open Intake</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setApptForm((prev) => ({ ...prev, patientId: String(p.id) }));
                          setShowApptModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        <span>Book Appt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/patients/${p.id}`)}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        <span>Profile</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── 4 KPI Cards Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatisticCard
          title="Registered Patients"
          value={totalPatients}
          icon={Users}
          variant="blue"
          subtitle="Total patient directory"
          onClick={() => navigate('/patients')}
        />
        <StatisticCard
          title="Waiting for Triage"
          value={waitingCount}
          icon={Clock}
          variant="blue"
          subtitle="Intake queue"
          onClick={() => navigate('/reception-workflow')}
        />
        <StatisticCard
          title="Active in Triage"
          value={inTriageCount}
          icon={Activity}
          variant="blue"
          subtitle="Nurse assessment"
          onClick={() => navigate('/queue-management')}
        />
        <StatisticCard
          title="Pending Intake Fees"
          value={pendingInvoices.length}
          icon={FileText}
          variant="blue"
          subtitle="Awaiting settlement"
        />
      </div>

      {/* ── Visual Charts Row (Matching Reference Dashboard) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (5 cols): Queue & Encounter Status Donut */}
        <div className="lg:col-span-5 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Queue Distribution</h3>
            <Link
              to="/reception-workflow"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <span>Manage</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading || statusDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-muted-foreground text-xs">
              {loading ? 'Loading queue chart...' : 'No encounter data available'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 my-auto py-2">
              <div className="sm:col-span-7 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {statusDistribution.map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-5 space-y-3">
                <div>
                  <span className="block text-xs font-medium text-muted-foreground">Total Encounters</span>
                  <span className="block text-xl font-extrabold text-foreground mt-0.5">
                    {encounters.length.toLocaleString()}
                  </span>
                </div>
                <div className="space-y-2">
                  {statusDistribution.map((item, idx) => (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        />
                        <span className="text-muted-foreground truncate">{item.name}</span>
                      </div>
                      <span className="font-semibold text-foreground tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right (7 cols): Encounters by Visit Type Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <h3 className="text-base font-bold text-foreground tracking-tight">Intake by Visit Type</h3>
              <p className="text-xs text-muted-foreground">Outpatient, emergency, inpatient, and follow-up check-ins</p>
            </div>
            <div className="text-right">
              <span className="block text-[11px] font-medium text-muted-foreground">Total Visits</span>
              <span className="block text-lg font-extrabold text-foreground leading-tight">
                {encounters.length.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="h-56 w-full pt-2">
            {loading ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
                Loading intake breakdown...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={encounterTypeChart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barSize={44}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.7} vertical={false} />
                  <XAxis dataKey="type" tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(37,83,214,0.05)' }} />
                  <Bar dataKey="count" name="Encounters" fill={primaryColor} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* ── Compact Recent Overview (Max 5 Rows Each) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Recent Check-ins</h3>
            <Link to="/reception-workflow" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              <span>Open Queue</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Type</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {checkinsPag.paginatedItems.map(item => (
                    <tr key={item.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3 font-semibold text-foreground truncate max-w-[160px]">
                        {item.first_name || 'Patient'} {item.last_name || `#${item.patient_id}`}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground capitalize">{item.encounter_type || 'outpatient'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusStyles[normalizeStatus(item.status)] || 'bg-secondary text-foreground border-border'}`}>
                          {statusLabels[normalizeStatus(item.status)] || item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">{formatTime(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={checkinsPag.page}
              limit={checkinsPag.limit}
              totalItems={checkinsPag.totalItems}
              onPageChange={checkinsPag.setPage}
              onLimitChange={checkinsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="encounters"
              roundedFooter={false}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Recent Patients</h3>
            <Link to="/patients" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              <span>Full Directory</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Phone</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Blood</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {recentPatientsPag.paginatedItems.map(p => (
                    <tr key={p.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3 font-semibold text-foreground truncate max-w-[160px]">
                        {p.first_name} {p.last_name}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground font-mono">{p.phone || 'N/A'}</td>
                      <td className="px-4 py-3 font-bold text-primary">{p.blood_type || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={recentPatientsPag.page}
              limit={recentPatientsPag.limit}
              totalItems={recentPatientsPag.totalItems}
              onPageChange={recentPatientsPag.setPage}
              onLimitChange={recentPatientsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="patients"
              roundedFooter={false}
            />
          </div>
        </div>
      </div>

      {/* ── MODAL 1: REGISTER NEW PATIENT (SHARED COMPONENT) ──────────────────── */}
      <PatientRegistrationModal
        isOpen={showRegModal}
        onClose={() => setShowRegModal(false)}
        showSendToTriageOption={true}
        defaultSendToTriage={true}
        onSuccess={async ({ patient, sentToTriage }) => {
          const fullName = `${patient.first_name || ''} ${patient.last_name || ''}`.trim();
          const encMessage = sentToTriage ? ' Patient sent to triage!' : '';
          showNotice('success', `Patient ${fullName} registered successfully!${encMessage}`);
          setShowRegModal(false);
          await fetchData();
        }}
      />

      {/* ── MODAL 2: BOOK APPOINTMENT ─────────────────────────────────────────── */}
      {showApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="h-5 w-5 text-teal-600" />
                Book Doctor Appointment
              </h3>
              <button onClick={() => setShowApptModal(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>

            <form onSubmit={handleBookAppointment} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Patient *</label>
                <select
                  required
                  value={apptForm.patientId}
                  onChange={e => setApptForm({ ...apptForm, patientId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900"
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      #{p.id} - {p.first_name} {p.last_name} ({p.phone || 'No phone'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Doctor *</label>
                <select
                  required
                  value={apptForm.doctorId}
                  onChange={e => setApptForm({ ...apptForm, doctorId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900"
                >
                  <option value="">-- Choose Doctor --</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.first_name} {d.last_name} ({d.specialization || 'General'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Date *</label>
                  <input
                    type="date" required
                    value={apptForm.appointmentDate}
                    onChange={e => setApptForm({ ...apptForm, appointmentDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Time</label>
                  <input
                    type="time"
                    value={apptForm.appointmentTime}
                    onChange={e => setApptForm({ ...apptForm, appointmentTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason / Notes</label>
                <input
                  type="text"
                  value={apptForm.reason}
                  onChange={e => setApptForm({ ...apptForm, reason: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900"
                  placeholder="e.g. Routine Checkup, Follow-up, Fever"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowApptModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === 'appointment'}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  {actionBusy === 'appointment' ? 'Booking...' : 'Confirm Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Patient QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onContinue={handlePatientScanContinue}
          continueLabel={`Open in ${getRoleWorkflowLabel(user?.role || 'receptionist')}`}
        />
      )}
    </div>
  );
};

export default ReceptionPage;
