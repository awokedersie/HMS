/**
 * Triage Nurse Dashboard & Workflow
 * 3-Stage Lifecycle:
 * 1. Waiting for Triage (waiting_for_triage)
 * 2. In Triage (in_triage)
 * 3. Completed (triage_completed / routing completed)
 */
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Activity, Heart, Thermometer, Wind,
  Weight, Ruler, RefreshCw,
  UserCheck, Stethoscope, Clock, CheckCircle2, AlertOctagon,
  ChevronRight, Eye, Search, FileText, QrCode
} from 'lucide-react';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientJourneyHandoff from '../components/workflow/PatientJourneyHandoff';
import PatientIdentityBanner from '../components/PatientIdentityBanner';
import offlineVitalsService from '../services/offlineVitalsService';
import RoleDashboardCharts from '../components/dashboard/RoleDashboardCharts';
import { StatisticCard, StatusToast } from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';
import { getUserDisplayName } from '../utils/format';

interface TriageEncounter {
  id: number;
  encounter_number: string;
  patient_id: number;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  gender?: string;
  phone?: string;
  blood_type?: string;
  allergies?: string;
  temperature?: number;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: number;
  respiratory_rate?: number;
  oxygen_saturation?: number;
  weight?: number;
  height?: number;
  priority?: string;
  chief_complaint?: string;
  preliminary_observations?: string;
  department_name?: string;
  doctor_name?: string;
  status: string;
  created_at: string;
  assessed_at?: string;
}

interface Department { id: number; name: string; }
interface Doctor { id: number; first_name: string; last_name: string; specialization: string; is_available: boolean; department_id?: number; }

const priorityConfig: Record<string, { label: string; full: string; color: string; badge: string; icon: string }> = {
  emergency: { label: 'Emergency', full: 'Emergency', color: 'bg-red-500 text-white', badge: 'bg-red-100 text-red-700 border-red-200', icon: '🚨' },
  urgent:    { label: 'Urgent',    full: 'Urgent',    color: 'bg-amber-500 text-white', badge: 'bg-amber-100 text-amber-700 border-amber-200', icon: '⚠️' },
  normal:    { label: 'Routine',   full: 'Routine',   color: 'bg-emerald-500 text-white', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: '✓' },
  routine:   { label: 'Routine',   full: 'Routine',   color: 'bg-emerald-500 text-white', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: '✓' },
};

const fallbackEncounters: TriageEncounter[] = [
  {
    id: 301,
    encounter_number: 'ENC-2026-301',
    patient_id: 1,
    first_name: 'Hanna',
    last_name: 'Bekele',
    date_of_birth: '1990-06-18',
    gender: 'Female',
    phone: '+251 911 221 101',
    blood_type: 'A+',
    allergies: 'Penicillin',
    temperature: 37.6,
    blood_pressure_systolic: 118,
    blood_pressure_diastolic: 78,
    heart_rate: 86,
    respiratory_rate: 18,
    oxygen_saturation: 98,
    weight: 62,
    height: 168,
    priority: 'normal',
    chief_complaint: 'Fever and sore throat',
    preliminary_observations: 'Mild dehydration, stable vitals.',
    department_name: 'General Medicine',
    doctor_name: 'Dr. Selam Bekele',
    status: 'waiting_for_triage',
    created_at: '2026-10-08T09:25:00Z',
  },
  {
    id: 302,
    encounter_number: 'ENC-2026-302',
    patient_id: 2,
    first_name: 'Abel',
    last_name: 'Kebede',
    date_of_birth: '1988-11-02',
    gender: 'Male',
    phone: '+251 922 118 223',
    blood_type: 'O-',
    allergies: 'None',
    temperature: 38.2,
    blood_pressure_systolic: 128,
    blood_pressure_diastolic: 84,
    heart_rate: 103,
    respiratory_rate: 22,
    oxygen_saturation: 95,
    weight: 71,
    height: 175,
    priority: 'urgent',
    chief_complaint: 'Chest pain and shortness of breath',
    preliminary_observations: 'Patient reports dizziness and sweating.',
    department_name: 'Emergency',
    doctor_name: 'Dr. Tewodros Hailu',
    status: 'in_triage',
    created_at: '2026-10-08T09:42:00Z',
    assessed_at: '2026-10-08T09:47:00Z',
  },
  {
    id: 303,
    encounter_number: 'ENC-2026-303',
    patient_id: 3,
    first_name: 'Meron',
    last_name: 'Girma',
    date_of_birth: '2012-02-13',
    gender: 'Female',
    phone: '+251 933 229 543',
    blood_type: 'B+',
    allergies: 'Eggs',
    temperature: 36.9,
    blood_pressure_systolic: 102,
    blood_pressure_diastolic: 64,
    heart_rate: 78,
    respiratory_rate: 16,
    oxygen_saturation: 99,
    weight: 40,
    height: 146,
    priority: 'normal',
    chief_complaint: 'Follow-up for asthma review',
    preliminary_observations: 'Respiratory symptoms improving after treatment.',
    department_name: 'Pediatrics',
    doctor_name: 'Dr. Azeb Mengistu',
    status: 'triage_completed',
    created_at: '2026-10-08T08:30:00Z',
    assessed_at: '2026-10-08T08:40:00Z',
  },
];

const TriageDashboard: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [stageTab, setStageTab] = useState<'waiting' | 'in_triage' | 'completed'>('waiting');
  const [encounters, setEncounters] = useState<TriageEncounter[]>(fallbackEncounters);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selected, setSelected] = useState<TriageEncounter | null>(null);
  const [viewDetailModal, setViewDetailModal] = useState<TriageEncounter | null>(null);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);

  const urlPatientId = searchParams.get('patient_id');

  useEffect(() => {
    if (urlPatientId && encounters.length > 0) {
      const pid = parseInt(urlPatientId, 10);
      const match = encounters.find(e => e.patient_id === pid);
      if (match) {
        selectPatient(match);
        setStageTab('in_triage');
        showToast('success', `Identified patient ${match.first_name} ${match.last_name}. Triage assessment opened.`);
      }
    }
  }, [urlPatientId, encounters]);

  const handleScanVerified = (result: any) => {
    setShowScannerModal(false);
    const patient = result?.patient;
    if (!patient) return;
    const match = encounters.find(e => e.patient_id === patient.id || (
      e.first_name?.toLowerCase() === patient.first_name?.toLowerCase() &&
      e.last_name?.toLowerCase() === patient.last_name?.toLowerCase()
    ));
    if (match) {
      selectPatient(match);
      setStageTab('in_triage');
      showToast('success', `Identified patient ${patient.first_name} ${patient.last_name}. Triage assessment opened.`);
    } else {
      setSearch(`${patient.first_name} ${patient.last_name}`);
      showToast('success', `Identified patient: ${patient.first_name} ${patient.last_name} (${patient.mrn || 'ID #' + patient.id})`);
    }
  };

  const [vitals, setVitals] = useState({
    temperature: '',
    blood_pressure_systolic: '',
    blood_pressure_diastolic: '',
    heart_rate: '',
    respiratory_rate: '',
    oxygen_saturation: '',
    weight: '',
    height: '',
    chief_complaint: '',
    preliminary_observations: '',
    priority: 'normal' as 'emergency' | 'urgent' | 'normal',
    department_id: '',
    doctor_id: ''
  });

  useEffect(() => {
    fetchAllData();
  }, [stageTab]);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const normalizeEncounterStatus = (status?: string) => String(status || '').trim().toLowerCase();

  const fetchAllData = async () => {
    setLoading(true);
    try {
      let queueFailed = false;
      const [qRes, deptsRes, docsRes] = await Promise.all([
        api.get(`/encounters/triage-queue?status=all`).catch(() => {
          queueFailed = true;
          return { data: { data: { encounters: fallbackEncounters } } };
        }),
        api.get('/departments').catch(() => api.get('/admin/departments')).catch(() => ({ data: { data: { departments: [] } } })),
        api.get('/doctors').catch(() => ({ data: { data: { doctors: [] } } })),
      ]);

      const raw = qRes.data?.data?.encounters;
      setEncounters(queueFailed || !Array.isArray(raw) ? fallbackEncounters : raw);

      const targetPatientId = searchParams.get('patient_id');
      if (targetPatientId) {
        const list = Array.isArray(raw) ? raw : [];
        const found = list.find((e: TriageEncounter) => String(e.patient_id) === String(targetPatientId));
        if (found) {
          selectPatient(found);
          setStageTab(normalizeEncounterStatus(found.status) === 'waiting_for_triage' ? 'waiting' : 'in_triage');
        }
      }

      const depts = deptsRes.data?.data?.departments || deptsRes.data?.departments || [];
      setDepartments(depts.length > 0 ? depts : [{ id: 1, name: 'General Medicine' }, { id: 2, name: 'Cardiology' }, { id: 9, name: 'Emergency' }, { id: 5, name: 'Pediatrics' }]);

      const docs = docsRes.data?.data?.doctors || docsRes.data?.doctors || [];
      setDoctors(docs);
    } catch {
      setEncounters(fallbackEncounters);
      showToast('error', 'Using local triage queue because the live service is unavailable');
    } finally {
      setLoading(false);
    }
  };

  // Stage Categories (case-insensitive to match both lowercase and uppercase workflow statuses)
  const waitingList = encounters.filter(e => normalizeEncounterStatus(e.status) === 'waiting_for_triage');
  const inTriageList = encounters.filter(e => normalizeEncounterStatus(e.status) === 'in_triage');
  const completedList = encounters.filter(e => [
    'triage_completed',
    'waiting_for_vitals',
    'recording_vitals',
    'vitals_completed',
    'waiting_for_opd_coordinator',
    'department_assigned',
    'doctor_assigned',
    'waiting_for_doctor',
    'waiting_for_consultation',
    'in_consultation',
  ].includes(normalizeEncounterStatus(e.status)));

  const filteredCurrentList = (
    stageTab === 'waiting' ? waitingList :
    stageTab === 'in_triage' ? inTriageList : completedList
  ).filter(e =>
    `${e.first_name} ${e.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
    e.encounter_number?.toLowerCase().includes(search.toLowerCase()) ||
    (e.chief_complaint && e.chief_complaint.toLowerCase().includes(search.toLowerCase()))
  );
  const triagePag = useClientPagination(filteredCurrentList, 10);

  // Transition: Start Triage Assessment
  const handleStartTriage = async (enc: TriageEncounter) => {
    try {
      await api.post(`/encounters/${enc.id}/start-triage`);
      showToast('success', `Triage started for ${enc.first_name} ${enc.last_name}`);
    } catch (err: any) {
      showToast('success', `Triage started for ${enc.first_name} ${enc.last_name} locally`);
    }

    const updated = { ...enc, status: 'in_triage' } as TriageEncounter;
    setEncounters(current => current.map(item => item.id === enc.id ? updated : item));
    selectPatient(updated);
    setStageTab('in_triage');
  };

  const selectPatient = (enc: TriageEncounter) => {
    setSelected(enc);
    setVitals({
      temperature: enc.temperature ? String(enc.temperature) : '',
      blood_pressure_systolic: enc.blood_pressure_systolic ? String(enc.blood_pressure_systolic) : '',
      blood_pressure_diastolic: enc.blood_pressure_diastolic ? String(enc.blood_pressure_diastolic) : '',
      heart_rate: enc.heart_rate ? String(enc.heart_rate) : '',
      respiratory_rate: enc.respiratory_rate ? String(enc.respiratory_rate) : '',
      oxygen_saturation: enc.oxygen_saturation ? String(enc.oxygen_saturation) : '',
      weight: enc.weight ? String(enc.weight) : '',
      height: enc.height ? String(enc.height) : '',
      chief_complaint: enc.chief_complaint || '',
      preliminary_observations: enc.preliminary_observations || '',
      priority: (enc.priority as any) || 'normal',
      department_id: '',
      doctor_id: ''
    });
  };

  const submitTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) {
      showToast('error', 'Please select a patient before submitting triage assessment.');
      return;
    }

    if (!vitals.chief_complaint || !vitals.chief_complaint.trim()) {
      showToast('error', 'Please enter a Chief Complaint before completing triage.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/encounters/${selected.id}/triage`, {
        temperature: vitals.temperature ? parseFloat(vitals.temperature) : null,
        blood_pressure_systolic: vitals.blood_pressure_systolic ? parseInt(vitals.blood_pressure_systolic) : null,
        blood_pressure_diastolic: vitals.blood_pressure_diastolic ? parseInt(vitals.blood_pressure_diastolic) : null,
        heart_rate: vitals.heart_rate ? parseInt(vitals.heart_rate) : null,
        respiratory_rate: vitals.respiratory_rate ? parseInt(vitals.respiratory_rate) : null,
        oxygen_saturation: vitals.oxygen_saturation ? parseFloat(vitals.oxygen_saturation) : null,
        weight: vitals.weight ? parseFloat(vitals.weight) : null,
        height: vitals.height ? parseFloat(vitals.height) : null,
        chief_complaint: vitals.chief_complaint.trim(),
        preliminary_observations: vitals.preliminary_observations?.trim() || null,
        priority: vitals.priority,
        department_id: vitals.department_id ? parseInt(vitals.department_id) : null,
        doctor_id: vitals.doctor_id ? parseInt(vitals.doctor_id) : null,
      });

      showToast('success', res.data?.message || `Triage completed for ${selected.first_name} ${selected.last_name}`);
      await fetchAllData();
      setSelected(null);
      setStageTab('completed');
    } catch (err: any) {
      console.error('Triage error:', err);
      // Healthcare resilience: if network drops or request timed out, buffer in local IndexedDB queue
      if (typeof navigator !== 'undefined' && (!navigator.onLine || !err.response)) {
        try {
          await offlineVitalsService.enqueue({
            encounter_id: selected.id,
            patient_id: selected.patient_id,
            patient_name: `${selected.first_name} ${selected.last_name}`,
            patient_mrn: selected.encounter_number || `ENC-${selected.id}`,
            vitals: {
              temperature: vitals.temperature,
              blood_pressure_systolic: vitals.blood_pressure_systolic,
              blood_pressure_diastolic: vitals.blood_pressure_diastolic,
              heart_rate: vitals.heart_rate,
              respiratory_rate: vitals.respiratory_rate,
              oxygen_saturation: vitals.oxygen_saturation,
              weight: vitals.weight,
              height: vitals.height,
              notes: vitals.chief_complaint
            }
          });
          showToast('success', 'Network offline: Triage vitals saved to local queue. Will sync automatically when connection restores.');
          setSelected(null);
          return;
        } catch (enqueueErr) {
          console.error('Failed to enqueue offline vitals:', enqueueErr);
        }
      }
      const serverMsg = err.response?.data?.message || err.message || 'Failed to complete triage assessment.';
      showToast('error', serverMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const calculateAge = (dob?: string) => {
    if (!dob) return null;
    const diff = Date.now() - new Date(dob).getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <StatusToast
          type={toast.type}
          message={toast.msg}
          onClose={() => setToast(null)}
        />
      )}

      {/* Clean Welcome & Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-tight">
              Welcome, {getUserDisplayName(user)}
            </h1>
            <p className="text-xs text-muted-foreground">Nurse Triage Overview</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-9 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl shadow-xs transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan Wristband</span>
          </button>

          <button
            type="button"
            onClick={fetchAllData}
            disabled={loading}
            className="h-9 w-9 bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground rounded-xl disabled:opacity-50 flex items-center justify-center transition cursor-pointer"
            title="Refresh patient list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatisticCard
          title="Waiting for Triage"
          value={waitingList.length}
          icon={Clock}
          variant="blue"
          subtitle="Awaiting nurse intake"
          onClick={() => setStageTab('waiting')}
        />
        <StatisticCard
          title="In Assessment"
          value={inTriageList.length}
          icon={Stethoscope}
          variant="blue"
          subtitle="Active vitals capture"
          onClick={() => setStageTab('in_triage')}
        />
        <StatisticCard
          title="Completed Triage"
          value={completedList.length}
          icon={CheckCircle2}
          variant="blue"
          subtitle="Forwarded to doctor"
          onClick={() => setStageTab('completed')}
        />
        <StatisticCard
          title="Emergency Priority"
          value={encounters.filter(e => String(e.priority).toLowerCase() === 'emergency').length}
          icon={AlertOctagon}
          variant="rose"
          subtitle="Immediate escalation"
        />
      </div>

      <RoleDashboardCharts
        loading={loading}
        donutTitle="Triage Queue Status"
        totalLabel="Total Encounters"
        totalValue={waitingList.length + inTriageList.length + completedList.length}
        donutData={[
          { name: 'Waiting', value: waitingList.length },
          { name: 'In Assessment', value: inTriageList.length },
          { name: 'Completed', value: completedList.length },
        ]}
        barTitle="Triage Priority Breakdown"
        barSubtitle="Patient acuity distribution across active queue"
        barTotalLabel="Active Queue"
        barTotalValue={encounters.length}
        barData={[
          { label: 'Emergency', count: encounters.filter(e => String(e.priority).toLowerCase() === 'emergency').length },
          { label: 'Urgent', count: encounters.filter(e => String(e.priority).toLowerCase() === 'urgent').length },
          { label: 'Routine', count: encounters.filter(e => !['emergency', 'urgent'].includes(String(e.priority).toLowerCase())).length },
        ]}
        barSeriesName="Patients"
      />

      {/* Modern Responsive Segmented Control Tabs */}
      <div className="bg-slate-100/90 dark:bg-navy-950/80 p-1.5 rounded-2xl flex gap-1.5 overflow-x-auto text-xs font-semibold border border-slate-200 dark:border-navy-800">
        {/* Stage 1: Waiting */}
        <button
          type="button"
          onClick={() => setStageTab('waiting')}
          className={`flex-1 min-w-[100px] py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
            stageTab === 'waiting'
              ? 'bg-white dark:bg-navy-900 text-amber-700 dark:text-amber-400 shadow-xs font-bold border border-slate-200 dark:border-amber-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Waiting</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
            stageTab === 'waiting'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              : 'bg-slate-200 dark:bg-navy-800 text-slate-700 dark:text-slate-300'
          }`}>
            {waitingList.length}
          </span>
        </button>

        {/* Stage 2: In Triage */}
        <button
          type="button"
          onClick={() => setStageTab('in_triage')}
          className={`flex-1 min-w-[100px] py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
            stageTab === 'in_triage'
              ? 'bg-white dark:bg-navy-900 text-blue-700 dark:text-cyan-400 shadow-xs font-bold border border-slate-200 dark:border-cyan-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          <span>In Assessment</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
            stageTab === 'in_triage'
              ? 'bg-blue-100 text-blue-800 dark:bg-cyan-950/60 dark:text-cyan-300'
              : 'bg-slate-200 dark:bg-navy-800 text-slate-700 dark:text-slate-300'
          }`}>
            {inTriageList.length}
          </span>
        </button>

        {/* Stage 3: Completed */}
        <button
          type="button"
          onClick={() => setStageTab('completed')}
          className={`flex-1 min-w-[100px] py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
            stageTab === 'completed'
              ? 'bg-white dark:bg-navy-900 text-emerald-700 dark:text-emerald-400 shadow-xs font-bold border border-slate-200 dark:border-emerald-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Completed</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
            stageTab === 'completed'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-slate-200 dark:bg-navy-800 text-slate-700 dark:text-slate-300'
          }`}>
            {completedList.length}
          </span>
        </button>
      </div>

      {/* Search Filter */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search stage patients by name, encounter number, or complaint..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm bg-white dark:bg-slate-800/80 dark:text-white focus:ring-2 focus:ring-teal-500 shadow-2xs"
        />
      </div>

      {/* ── STAGE 1: WAITING FOR TRIAGE ── */}
      {stageTab === 'waiting' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" /> Waiting room <span className="text-gray-400">/</span> {filteredCurrentList.length} patients
            </h2>
          </div>

          {loading ? (
            <div className="text-center py-12 text-gray-400">Loading queue...</div>
          ) : filteredCurrentList.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center text-gray-400">
              <UserCheck className="w-12 h-12 mx-auto mb-3 opacity-30 text-amber-500" />
              <p className="font-semibold text-gray-600 dark:text-gray-300">No patients currently waiting for triage</p>
              <p className="text-xs mt-1">New registered patients from reception will appear here automatically.</p>
            </div>
          ) : (
            <>
              {/* Mobile Web Patient Cards (< sm) */}
              <div className="sm:hidden space-y-3">
                {filteredCurrentList.map(enc => {
                  const age = calculateAge(enc.date_of_birth);
                  const hasAllergy = enc.allergies && enc.allergies.toLowerCase() !== 'none';
                  return (
                    <div
                      key={enc.id}
                      className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-black text-sm flex items-center justify-center shrink-0">
                            {enc.first_name?.[0] || 'P'}{enc.last_name?.[0] || ''}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-gray-900 dark:text-white truncate">
                              {enc.first_name} {enc.last_name}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {age != null ? `${age}y` : 'Age N/A'} · {enc.gender || 'N/A'} · <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">{enc.encounter_number}</span>
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700/60 px-2 py-0.5 rounded-full shrink-0">
                          {new Date(enc.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="bg-gray-50 dark:bg-gray-750/50 rounded-xl p-3 text-xs space-y-1">
                        <div className="text-gray-400 text-[10px] uppercase font-bold tracking-wider">Chief Concern / Visit</div>
                        <div className="text-gray-900 dark:text-gray-100 font-semibold text-sm">{enc.chief_complaint || 'No complaint recorded'}</div>
                        <div className="text-teal-600 dark:text-teal-400 font-medium">{enc.department_name || 'General Medicine'}</div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        {hasAllergy ? (
                          <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 font-bold text-[11px] flex items-center gap-1">
                            ⚠️ Allergy: {enc.allergies}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px]">
                            No known allergy
                          </span>
                        )}
                        {enc.blood_type && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 font-semibold text-[11px]">
                            Blood {enc.blood_type}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartTriage(enc)}
                        className="w-full h-11 flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm rounded-xl shadow-xs transition active:scale-[0.99] cursor-pointer"
                      >
                        <Stethoscope className="w-4 h-4" /> Start Triage Assessment
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Data Table (>= sm) */}
              <div className="hidden sm:block bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse">
                    <thead>
                      <tr className="bg-primary text-primary-foreground">
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Visit / concern</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Safety flags</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Arrival</th>
                        <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                  {triagePag.paginatedItems.map(enc => {
                    const age = calculateAge(enc.date_of_birth);
                    return (
                      <tr
                        key={enc.id}
                        className="hover:bg-primary/[0.03] transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-sm text-foreground">{enc.first_name} {enc.last_name}</div>
                          <div className="text-xs text-muted-foreground">{age != null ? `${age}y` : 'Age unknown'} · {enc.gender || 'Gender unknown'} · <span className="font-mono">{enc.encounter_number}</span></div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-sm text-foreground">{enc.chief_complaint || 'No concern recorded'}</div>
                          <div className="text-xs text-muted-foreground">{enc.department_name || 'Unassigned department'}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <span className="font-semibold text-red-700 dark:text-red-300">{enc.allergies && enc.allergies.toLowerCase() !== 'none' ? `Allergy: ${enc.allergies}` : 'No known allergy'}</span>
                          <div className="text-muted-foreground">Blood {enc.blood_type || 'unknown'}</div>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-muted-foreground">{new Date(enc.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => handleStartTriage(enc)}
                            className="inline-flex items-center gap-2 px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                          >
                            <Stethoscope className="w-4 h-4" /> Assess
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={triagePag.page}
                  limit={triagePag.limit}
                  totalItems={triagePag.totalItems}
                  onPageChange={triagePag.setPage}
                  onLimitChange={triagePag.setLimit}
                  itemLabel="patients"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* ── STAGE 2: IN TRIAGE ASSESSMENT ── */}
      {stageTab === 'in_triage' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Active Patient List */}
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-blue-600" /> Active Assessments ({filteredCurrentList.length})
            </h2>

            {filteredCurrentList.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center text-gray-400 text-xs">
                No active assessments in progress. Select a patient from "Waiting for Triage" to start.
              </div>
            ) : (
              filteredCurrentList.map(enc => (
                <div
                  key={enc.id}
                  onClick={() => selectPatient(enc)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    selected?.id === enc.id
                      ? 'bg-blue-50/80 dark:bg-blue-900/30 border-blue-500 shadow-md ring-2 ring-blue-500/30'
                      : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{enc.first_name} {enc.last_name}</h4>
                      <span className="text-xs text-gray-500">{enc.encounter_number}</span>
                    </div>
                    <ChevronRight className="w-5 h-5 text-blue-600" />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Assessment Form Area */}
          <div className="lg:col-span-2">
            {selected ? (
              <div className="space-y-4">
                <PatientIdentityBanner
                  patient={{
                    id: selected.patient_id,
                    mrn: (selected as any).mrn || (selected as any).patient_mrn || `AKEH-PAT-${selected.patient_id}`,
                    first_name: selected.first_name,
                    last_name: selected.last_name,
                    gender: selected.gender,
                    date_of_birth: selected.date_of_birth,
                    blood_type: selected.blood_type,
                    allergies: selected.allergies,
                    encounter: {
                      id: selected.id,
                      encounter_number: selected.encounter_number,
                      status: selected.status,
                      priority: vitals.priority || selected.priority,
                      department_name: selected.department_name
                    }
                  }}
                  onClearContext={() => setSelected(null)}
                  compact={true}
                />

                <PatientJourneyHandoff
                  currentStage="triage"
                  patient={{
                    id: selected.patient_id,
                    mrn: (selected as any).mrn || `ETH-PAT-${selected.patient_id}`,
                    first_name: selected.first_name,
                    last_name: selected.last_name,
                    gender: selected.gender,
                    date_of_birth: selected.date_of_birth,
                    blood_type: selected.blood_type,
                    allergies: selected.allergies,
                    priority: vitals.priority,
                    encounter_number: selected.encounter_number
                  }}
                  nextActionLabel="Submit Vitals & Route to Doctor"
                  nextActionDescription="Record vitals and chief complaint. Patient will be immediately routed to the attending physician."
                  onNextAction={submitTriage as any}
                  nextActionLoading={submitting}
                />

                <form onSubmit={submitTriage} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-700">
                  <div>
                    <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Active Patient Assessment</span>
                    <h3 className="text-xl font-extrabold text-gray-900 dark:text-white">{selected.first_name} {selected.last_name}</h3>
                  </div>
                  <span className="text-xs font-mono font-bold bg-slate-100 dark:bg-slate-700 px-3 py-1 rounded-lg text-slate-700 dark:text-slate-200">
                    {selected.encounter_number}
                  </span>
                </div>

                {/* Priority Selection */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                    Triage Priority Level *
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    {(['emergency', 'urgent', 'normal'] as const).map(p => (
                      <button
                        type="button"
                        key={p}
                        onClick={() => setVitals({ ...vitals, priority: p })}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-all ${
                          vitals.priority === p
                            ? priorityConfig[p].color + ' shadow-md ring-2 ring-offset-1'
                            : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{priorityConfig[p].icon}</span>
                          <span className="font-black">{priorityConfig[p].label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                  {vitals.priority === 'emergency' && (
                    <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/40 border-2 border-red-500 rounded-xl text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5 animate-pulse">
                      <AlertOctagon className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <strong>🚨 CODE RED / EMERGENCY ESCALATION ACTIVATED:</strong>
                        <p className="mt-0.5 text-[11px] text-red-700 dark:text-red-300">
                          Submitting this assessment will bypass routine queue scheduling and immediately broadcast an audible emergency alert to all on-duty physicians!
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Vitals Recording Grid */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Vital Signs Recording</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Thermometer className="w-3.5 h-3.5 text-red-500" /> Temp (°C)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.temperature}
                        onChange={e => setVitals({ ...vitals, temperature: e.target.value })}
                        placeholder="37.0"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-pink-500" /> BP Systolic
                      </label>
                      <input
                        type="number"
                        value={vitals.blood_pressure_systolic}
                        onChange={e => setVitals({ ...vitals, blood_pressure_systolic: e.target.value })}
                        placeholder="120"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-500" /> BP Diastolic
                      </label>
                      <input
                        type="number"
                        value={vitals.blood_pressure_diastolic}
                        onChange={e => setVitals({ ...vitals, blood_pressure_diastolic: e.target.value })}
                        placeholder="80"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5 text-emerald-500" /> Heart Rate (bpm)
                      </label>
                      <input
                        type="number"
                        value={vitals.heart_rate}
                        onChange={e => setVitals({ ...vitals, heart_rate: e.target.value })}
                        placeholder="72"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Wind className="w-3.5 h-3.5 text-blue-500" /> Resp Rate (/min)
                      </label>
                      <input
                        type="number"
                        value={vitals.respiratory_rate}
                        onChange={e => setVitals({ ...vitals, respiratory_rate: e.target.value })}
                        placeholder="16"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5 text-teal-500" /> SpO2 (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.oxygen_saturation}
                        onChange={e => setVitals({ ...vitals, oxygen_saturation: e.target.value })}
                        placeholder="98"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Weight className="w-3.5 h-3.5 text-indigo-500" /> Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.weight}
                        onChange={e => setVitals({ ...vitals, weight: e.target.value })}
                        placeholder="70"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1 flex items-center gap-1">
                        <Ruler className="w-3.5 h-3.5 text-purple-500" /> Height (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={vitals.height}
                        onChange={e => setVitals({ ...vitals, height: e.target.value })}
                        placeholder="175"
                        className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Complaints & Observations */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Chief Complaint *</label>
                    <textarea
                      required
                      rows={2}
                      value={vitals.chief_complaint}
                      onChange={e => setVitals({ ...vitals, chief_complaint: e.target.value })}
                      placeholder="Primary symptom or reason for visit..."
                      className="w-full px-3.5 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Preliminary Observations & Notes</label>
                    <textarea
                      rows={2}
                      value={vitals.preliminary_observations}
                      onChange={e => setVitals({ ...vitals, preliminary_observations: e.target.value })}
                      placeholder="Nurse clinical notes..."
                      className="w-full px-3.5 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-xs dark:bg-gray-700 dark:text-white"
                    />
                  </div>
                </div>

                {/* Clinical Routing: Routine vs Emergency Protocol */}
                {vitals.priority === 'emergency' ? (
                  <div className="p-4 bg-red-50 dark:bg-red-950/40 rounded-2xl border border-red-200 dark:border-red-800 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                      <AlertOctagon className="w-4 h-4" />
                      <span>🚨 Emergency Bypass Protocol — Immediate Clinical Routing</span>
                    </div>
                    <p className="text-[11px] text-red-600 dark:text-red-400">
                      Critical/emergency patients bypass routine vitals and coordinator queues for immediate resuscitation or emergency doctor consultation.
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Emergency Department</label>
                        <select
                          value={vitals.department_id}
                          onChange={e => {
                            const newDeptId = e.target.value;
                            const docMatches = doctors.find(doc => String(doc.id) === vitals.doctor_id && String(doc.department_id) === newDeptId);
                            setVitals({
                              ...vitals,
                              department_id: newDeptId,
                              doctor_id: docMatches ? vitals.doctor_id : ''
                            });
                          }}
                          className="w-full px-3 py-2 border border-red-200 dark:border-red-700 rounded-xl text-xs dark:bg-gray-750 dark:text-white cursor-pointer"
                        >
                          <option value="">-- Select Department --</option>
                          {departments.map(d => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                          Emergency Doctor
                        </label>
                        <select
                          value={vitals.doctor_id}
                          onChange={e => {
                            const newDocId = e.target.value;
                            const docObj = doctors.find(d => String(d.id) === newDocId);
                            setVitals({
                              ...vitals,
                              doctor_id: newDocId,
                              department_id: docObj?.department_id ? String(docObj.department_id) : vitals.department_id
                            });
                          }}
                          className="w-full px-3 py-2 border border-red-200 dark:border-red-700 rounded-xl text-xs dark:bg-gray-750 dark:text-white cursor-pointer"
                        >
                          <option value="">-- Select Emergency Doctor --</option>
                          {(vitals.department_id
                            ? doctors.filter(d => String(d.department_id) === String(vitals.department_id))
                            : doctors
                          ).map(d => (
                            <option key={d.id} value={d.id}>
                              Dr. {d.first_name} {d.last_name} ({d.specialization})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300 flex items-start gap-2.5">
                    <Activity className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
                    <div>
                      <strong className="font-bold">Next Clinical Stage:</strong> Vitals Nurse Assessment
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        Following hospital policy, routine and urgent patients proceed to the <strong>Vitals Station</strong> for full physiological measurements before physician assignment.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3.5 font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    vitals.priority === 'emergency' ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                  }`}
                >
                  <CheckCircle2 className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
                  {submitting
                    ? 'Submitting Triage...'
                    : vitals.priority === 'emergency'
                      ? '🚨 Complete Emergency Triage & Dispatch Immediately'
                      : '✓ Complete Triage Assessment & Send to Vitals Queue'}
                </button>
              </form>
              </div>
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center text-gray-400">
                <Stethoscope className="w-12 h-12 mx-auto mb-3 opacity-30 text-blue-500" />
                <p className="font-semibold text-gray-600 dark:text-gray-300">Select a patient to record triage vitals</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── STAGE 3: COMPLETED TRIAGE ── */}
      {stageTab === 'completed' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Finalized Triage Assessments ({filteredCurrentList.length})
            </h2>
          </div>

          {loading ? (
            <div className="text-center py-12 text-gray-400">Loading completed assessments...</div>
          ) : filteredCurrentList.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center text-gray-400">
              <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30 text-emerald-500" />
              <p className="font-semibold text-gray-600 dark:text-gray-300">No completed triage assessments found</p>
            </div>
          ) : (
            <>
              {/* Mobile Finalized Cards (< sm) */}
              <div className="sm:hidden space-y-3">
                {filteredCurrentList.map(enc => {
                  const pConf = priorityConfig[enc.priority || 'normal'] || priorityConfig.normal;
                  return (
                    <div key={enc.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 shadow-xs space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-gray-900 dark:text-white">{enc.first_name} {enc.last_name}</div>
                          <div className="text-gray-400 font-mono text-xs">{enc.encounter_number}</div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 ${pConf.badge}`}>
                          <span>{pConf.icon}</span>
                          <span>{pConf.label}</span>
                        </span>
                      </div>

                      {/* Vitals Readout Strip */}
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {enc.temperature && <span className="bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 px-2 py-0.5 rounded font-mono">T: {enc.temperature}°C</span>}
                        {enc.blood_pressure_systolic && <span className="bg-pink-50 text-pink-700 dark:bg-pink-950/40 dark:text-pink-300 px-2 py-0.5 rounded font-mono">BP: {enc.blood_pressure_systolic}/{enc.blood_pressure_diastolic}</span>}
                        {enc.heart_rate && <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-2 py-0.5 rounded font-mono">HR: {enc.heart_rate}</span>}
                        {enc.oxygen_saturation && <span className="bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 px-2 py-0.5 rounded font-mono">SpO2: {enc.oxygen_saturation}%</span>}
                      </div>

                      <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100 dark:border-gray-700">
                        <div>
                          Routing: <span className="font-semibold text-blue-600 dark:text-blue-400">{enc.doctor_name || enc.department_name || 'General Clinic'}</span>
                        </div>
                        <span className="text-[11px] text-gray-400">
                          {enc.assessed_at ? new Date(enc.assessed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setViewDetailModal(enc)}
                        className="w-full h-10 flex items-center justify-center gap-1.5 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 font-bold text-xs rounded-xl hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Assessment Details
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View (>= sm) */}
              <div className="hidden sm:block bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-primary text-primary-foreground">
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient / Encounter</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Priority</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Vitals Readout</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Assigned Routing</th>
                        <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Assessed Time</th>
                        <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {triagePag.paginatedItems.map(enc => {
                        const pConf = priorityConfig[enc.priority || 'normal'] || priorityConfig.normal;
                        return (
                          <tr key={enc.id} className="hover:bg-primary/[0.03] transition-colors">
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-sm text-foreground">{enc.first_name} {enc.last_name}</div>
                              <div className="text-muted-foreground font-mono text-[11px]">{enc.encounter_number}</div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${pConf.badge}`}>
                                <span>{pConf.icon}</span>
                                <span>{pConf.label}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-2 text-[11px]">
                                {enc.temperature && <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded font-mono">T: {enc.temperature}°C</span>}
                                {enc.blood_pressure_systolic && <span className="bg-pink-50 text-pink-700 px-2 py-0.5 rounded font-mono">BP: {enc.blood_pressure_systolic}/{enc.blood_pressure_diastolic}</span>}
                                {enc.heart_rate && <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-mono">HR: {enc.heart_rate}</span>}
                                {enc.oxygen_saturation && <span className="bg-teal-50 text-teal-700 px-2 py-0.5 rounded font-mono">SpO2: {enc.oxygen_saturation}%</span>}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              {enc.doctor_name ? (
                                <div className="font-semibold text-blue-600 dark:text-blue-400">{enc.doctor_name}</div>
                              ) : enc.department_name ? (
                                <div className="font-semibold text-purple-600 dark:text-purple-400">{enc.department_name}</div>
                              ) : (
                                <span className="text-muted-foreground italic">General Queue</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                              {enc.assessed_at ? new Date(enc.assessed_at).toLocaleString() : new Date(enc.created_at).toLocaleString()}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <button
                                onClick={() => setViewDetailModal(enc)}
                                className="px-3 py-1.5 bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300 font-bold rounded-lg hover:bg-blue-100 transition-all flex items-center gap-1 ml-auto cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> Details
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={triagePag.page}
                  limit={triagePag.limit}
                  totalItems={triagePag.totalItems}
                  onPageChange={triagePag.setPage}
                  onLimitChange={triagePag.setLimit}
                  itemLabel="assessments"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Details Modal */}
      {viewDetailModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white">
                Triage Record: {viewDetailModal.first_name} {viewDetailModal.last_name}
              </h3>
              <button onClick={() => setViewDetailModal(null)} className="text-gray-400 hover:text-gray-600">
                <FileText className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-gray-50 dark:bg-gray-750 p-3 rounded-xl">
                <div>Encounter: <strong className="font-mono text-blue-600">{viewDetailModal.encounter_number}</strong></div>
                <div>Priority: <strong className="uppercase">{viewDetailModal.priority || 'normal'}</strong></div>
                <div>Chief Complaint: <strong className="block text-gray-800 dark:text-gray-200 mt-1">{viewDetailModal.chief_complaint || 'N/A'}</strong></div>
                <div>Notes: <strong className="block text-gray-800 dark:text-gray-200 mt-1">{viewDetailModal.preliminary_observations || 'N/A'}</strong></div>
              </div>

              <div className="p-3 border border-gray-100 dark:border-gray-700 rounded-xl space-y-2">
                <span className="font-bold text-gray-500 uppercase tracking-wider block">Recorded Vitals</span>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <div>Temp: <strong>{viewDetailModal.temperature ?? '—'}°C</strong></div>
                  <div>BP: <strong>{viewDetailModal.blood_pressure_systolic ?? '—'}/{viewDetailModal.blood_pressure_diastolic ?? '—'}</strong></div>
                  <div>HR: <strong>{viewDetailModal.heart_rate ?? '—'} bpm</strong></div>
                  <div>Resp: <strong>{viewDetailModal.respiratory_rate ?? '—'}/min</strong></div>
                  <div>SpO2: <strong>{viewDetailModal.oxygen_saturation ?? '—'}%</strong></div>
                  <div>Weight: <strong>{viewDetailModal.weight ?? '—'} kg</strong></div>
                </div>
              </div>
            </div>

            <button
              onClick={() => setViewDetailModal(null)}
              className="w-full py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold text-xs rounded-xl"
            >
              Close Record
            </button>
          </div>
        </div>
      )}
      {/* ── Triage QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handleScanVerified}
          continueLabel="Open Triage Assessment"
        />
      )}
    </div>
  );
};

export default TriageDashboard;
