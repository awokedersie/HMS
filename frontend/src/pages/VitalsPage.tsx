/**
 * Vitals Management & Clinical Measurement Station
 * Alem Ketema Enat Hospital Management System
 *
 * Core OPD Stage 3:
 * RECEPTION → TRIAGE → [VITALS NURSE] → OPD COORDINATOR → DEPARTMENT ASSIGNMENT → DOCTOR ASSIGNMENT → DOCTOR CONSULTATION
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Search,
  Trash2,
  X,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  QrCode,
  Stethoscope,
  Users,
  MoreVertical,
  Info,
} from 'lucide-react';
import { useRoleAccess } from '../hooks/useRoleAccess';
import { useAuth } from '../contexts/AuthContext';
import { useVitals, useDeleteVital } from '../hooks/useApi';
import api from '../services/api';
import WristbandScannerModal from '../components/WristbandScannerModal';
import offlineVitalsService from '../services/offlineVitalsService';
import { StatusToast } from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface Vital {
  id: number;
  patient_id: number;
  patient_name: string;
  nurse_name: string;
  recorded_at: string;
  temperature: number;
  blood_pressure_systolic: number;
  blood_pressure_diastolic: number;
  heart_rate: number;
  respiratory_rate: number;
  oxygen_saturation: number;
  weight: number;
  height: number;
  blood_glucose: number;
  pain_score?: number;
  bmi?: number;
  abnormal_flags?: string;
  notes: string;
}

interface VitalsQueueEncounter {
  id: number;
  encounter_number: string;
  patient_id: number;
  mrn?: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  gender?: string;
  phone?: string;
  blood_type?: string;
  allergies?: string;
  status: string;
  priority?: string;
  visit_type?: string;
  chief_complaint?: string;
  preliminary_observations?: string;
  temperature?: number;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: number;
  respiratory_rate?: number;
  oxygen_saturation?: number;
  weight?: number;
  height?: number;
  pain_score?: number;
  bmi?: number;
  abnormal_flags?: string;
  created_at: string;
}

type TrendRange = '6h' | '24h' | '7d';
type QueueFilter = 'all' | 'waiting_vitals' | 'in_triage' | 'waiting_triage' | 'emergency' | 'opd';

interface VitalsFormState {
  patient_id: string;
  temperature: string;
  blood_pressure_systolic: string;
  blood_pressure_diastolic: string;
  heart_rate: string;
  respiratory_rate: string;
  oxygen_saturation: string;
  weight: string;
  height: string;
  pain_score: string;
  blood_glucose: string;
  notes: string;
}

const EMPTY_FORM: VitalsFormState = {
  patient_id: '',
  temperature: '',
  blood_pressure_systolic: '',
  blood_pressure_diastolic: '',
  heart_rate: '',
  respiratory_rate: '',
  oxygen_saturation: '',
  weight: '',
  height: '',
  pain_score: '0',
  blood_glucose: '',
  notes: '',
};

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
];

const inp =
  'w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-primary/25 focus:border-primary focus:outline-none bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white';
const lbl = 'block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1';

const TREND_WINDOW_MS: Record<TrendRange, number> = {
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

function getInitials(firstName?: string, lastName?: string): string {
  const f = (firstName || '').trim();
  const l = (lastName || '').trim();
  if (!f && !l) return 'PT';
  return `${f[0] || ''}${l[0] || ''}`.toUpperCase();
}

function formatAgeSex(dob?: string, gender?: string): string {
  const parts: string[] = [];
  if (dob) {
    const parsed = new Date(dob).getTime();
    if (!Number.isNaN(parsed)) {
      const yrs = Math.floor((Date.now() - parsed) / (365.25 * 24 * 3600 * 1000));
      if (yrs >= 0) parts.push(`${yrs} yrs`);
    }
  }
  if (gender) {
    const g = gender.trim().toLowerCase();
    parts.push(g === 'male' ? 'M' : g === 'female' ? 'F' : gender.trim());
  }
  return parts.join(' · ') || '—';
}

function formatCheckInTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function isSameCalendarDay(iso?: string): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function getVisitTypeInfo(enc: VitalsQueueEncounter): { label: string; badgeClass: string; isEmergency: boolean } {
  const priority = String(enc.priority || '').toLowerCase();
  const visitType = String(enc.visit_type || '').toLowerCase();
  if (priority === 'emergency' || priority === 'critical' || visitType === 'emergency') {
    return {
      label: 'Emergency',
      badgeClass: 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      isEmergency: true,
    };
  }
  if (visitType === 'inpatient') {
    return {
      label: 'IPD',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
      isEmergency: false,
    };
  }
  return {
    label: 'OPD',
    badgeClass: 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    isEmergency: false,
  };
}

function getQueueStatusBadge(status?: string): {
  label: string;
  pillClass: string;
  dotClass: string;
} {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'waiting_for_vitals' || s === 'recording_vitals') {
    return {
      label: 'Waiting Vitals',
      pillClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
      dotClass: 'bg-blue-600',
    };
  }
  if (s === 'in_triage') {
    return {
      label: 'In Triage',
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      dotClass: 'bg-emerald-500',
    };
  }
  if (s === 'waiting_for_triage') {
    return {
      label: 'In Triage',
      pillClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
      dotClass: 'bg-purple-600',
    };
  }
  return {
    label: 'Checked In',
    pillClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  };
}

const VitalsPage: React.FC = () => {
  const { can } = useRoleAccess();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'queue' | 'history'>('queue');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedEncounter, setSelectedEncounter] = useState<VitalsQueueEncounter | null>(null);
  const [previewEncounter, setPreviewEncounter] = useState<VitalsQueueEncounter | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const [queueLoading, setQueueLoading] = useState(false);
  const [vitalsQueue, setVitalsQueue] = useState<VitalsQueueEncounter[]>([]);
  const [allEncounters, setAllEncounters] = useState<VitalsQueueEncounter[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [trendRange, setTrendRange] = useState<TrendRange>('24h');
  const [form, setForm] = useState<VitalsFormState>(EMPTY_FORM);

  const { data: vitalsData, isLoading: historyLoading, refetch: refetchHistory } = useVitals();
  const vitals = (vitalsData ?? []) as Vital[];
  const deleteVital = useDeleteVital();

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    fetchQueues();
  }, []);

  const fetchQueues = async () => {
    setQueueLoading(true);
    try {
      const [vitalsRes, triageAllRes] = await Promise.all([
        api.get('/encounters/vitals-queue').catch(() => null),
        api.get('/encounters/triage-queue?status=all').catch(() => null),
      ]);

      const vitalsList: VitalsQueueEncounter[] = vitalsRes?.data?.data?.encounters || [];
      const allList: VitalsQueueEncounter[] = triageAllRes?.data?.data?.encounters || [];

      // Merge awaiting vitals + active triage encounters (deduplicated) so newly sent patients appear immediately
      const map = new Map<number, VitalsQueueEncounter>();
      vitalsList.forEach((enc) => map.set(enc.id, enc));
      allList.forEach((enc) => {
        const st = String(enc.status || '').toLowerCase();
        if (['waiting_for_vitals', 'recording_vitals', 'in_triage', 'waiting_for_triage'].includes(st)) {
          if (!map.has(enc.id)) map.set(enc.id, enc);
        }
      });

      const mergedQueue = Array.from(map.values());
      setVitalsQueue(mergedQueue);
      setAllEncounters(allList.length > 0 ? allList : mergedQueue);
    } finally {
      setQueueLoading(false);
    }
  };

  // Handle URL ?patient_id=... deep-link
  useEffect(() => {
    const paramId = searchParams.get('patient_id');
    if (!paramId || vitalsQueue.length === 0) return;
    const pid = parseInt(paramId, 10);
    const match = vitalsQueue.find((e) => e.patient_id === pid);
    if (match) {
      setPreviewEncounter(match);
    }
  }, [searchParams, vitalsQueue]);

  // 4 KPI Summary counts matching screenshot
  const kpiStats = useMemo(() => {
    const pool = allEncounters.length > 0 ? allEncounters : vitalsQueue;
    const checkedInToday = pool.filter((e) => isSameCalendarDay(e.created_at)).length || pool.length;
    const waitingTriageCount = pool.filter((e) =>
      ['waiting_for_triage', 'waiting_for_vitals', 'recording_vitals'].includes(
        String(e.status || '').toLowerCase()
      )
    ).length;
    const inTriageCount = pool.filter(
      (e) => String(e.status || '').toLowerCase() === 'in_triage'
    ).length;
    const completedTodayCount =
      pool.filter((e) => {
        const st = String(e.status || '').toLowerCase();
        return (
          [
            'vitals_completed',
            'waiting_for_opd_coordinator',
            'triage_completed',
            'department_assigned',
            'doctor_assigned',
            'waiting_for_consultation',
            'waiting_for_doctor',
            'in_consultation',
            'completed',
          ].includes(st) && isSameCalendarDay(e.created_at)
        );
      }).length || vitals.filter((v) => isSameCalendarDay(v.recorded_at)).length;

    return {
      checkedInToday,
      waitingTriageCount,
      inTriageCount,
      completedTodayCount,
    };
  }, [allEncounters, vitalsQueue, vitals]);

  const filteredQueue = useMemo(() => {
    return vitalsQueue.filter((enc) => {
      const st = String(enc.status || '').toLowerCase();
      const visit = getVisitTypeInfo(enc);
      if (queueFilter === 'waiting_vitals') {
        return st === 'waiting_for_vitals' || st === 'recording_vitals';
      }
      if (queueFilter === 'in_triage') {
        return st === 'in_triage' || st === 'waiting_for_triage';
      }
      if (queueFilter === 'waiting_triage') {
        return st === 'waiting_for_triage';
      }
      if (queueFilter === 'emergency') {
        return visit.isEmergency;
      }
      if (queueFilter === 'opd') {
        return visit.label === 'OPD';
      }
      return true;
    });
  }, [vitalsQueue, queueFilter]);

  const queuePag = useClientPagination(filteredQueue, 8);

  // Trend chart data (scoped to previewed patient if any has readings, otherwise recent hospital vitals)
  const trendChartData = useMemo(() => {
    const patientReadings = previewEncounter
      ? vitals.filter((v) => v.patient_id === previewEncounter.patient_id)
      : [];
    const baseSource = patientReadings.length > 0 ? patientReadings : vitals;
    const cutoff = Date.now() - TREND_WINDOW_MS[trendRange];
    const windowed = baseSource.filter((v) => {
      const t = new Date(v.recorded_at).getTime();
      return !Number.isNaN(t) && t >= cutoff;
    });
    const finalList = (windowed.length > 0 ? windowed : baseSource)
      .slice(0, 10)
      .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());

    return finalList.map((item) => ({
      timeLabel: new Date(item.recorded_at).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      }),
      hr: item.heart_rate ?? null,
      bpSys: item.blood_pressure_systolic ?? null,
      temp: item.temperature ?? null,
    }));
  }, [vitals, previewEncounter, trendRange]);

  const liveBmi = useMemo(() => {
    const w = parseFloat(form.weight);
    const h = parseFloat(form.height);
    if (!Number.isNaN(w) && !Number.isNaN(h) && h > 0) {
      return +(w / Math.pow(h / 100, 2)).toFixed(2);
    }
    return null;
  }, [form.weight, form.height]);

  const liveAbnormalFlags = useMemo(() => {
    const flags: string[] = [];
    const sys = parseInt(form.blood_pressure_systolic, 10);
    const dia = parseInt(form.blood_pressure_diastolic, 10);
    const temp = parseFloat(form.temperature);
    const hr = parseInt(form.heart_rate, 10);
    const rr = parseInt(form.respiratory_rate, 10);
    const spo2 = parseFloat(form.oxygen_saturation);
    const pain = parseInt(form.pain_score, 10);

    if (!Number.isNaN(sys) && (sys >= 140 || sys < 90)) flags.push(`Systolic BP: ${sys} mmHg`);
    if (!Number.isNaN(dia) && (dia >= 90 || dia < 60)) flags.push(`Diastolic BP: ${dia} mmHg`);
    if (!Number.isNaN(temp) && (temp >= 38.0 || temp < 36.0)) flags.push(`Temp: ${temp}°C`);
    if (!Number.isNaN(hr) && (hr > 100 || hr < 60)) flags.push(`Pulse: ${hr} bpm`);
    if (!Number.isNaN(rr) && (rr > 20 || rr < 12)) flags.push(`RR: ${rr}/min`);
    if (!Number.isNaN(spo2) && spo2 < 95) flags.push(`SpO₂: ${spo2}%`);
    if (!Number.isNaN(pain) && pain >= 7) flags.push(`Severe Pain: ${pain}/10`);
    return flags;
  }, [form]);

  const openQueueRecord = async (enc: VitalsQueueEncounter) => {
    setSelectedEncounter(enc);
    setPreviewEncounter(enc);
    setOpenMenuId(null);
    setForm({
      patient_id: String(enc.patient_id),
      temperature: enc.temperature ? String(enc.temperature) : '',
      blood_pressure_systolic: enc.blood_pressure_systolic ? String(enc.blood_pressure_systolic) : '',
      blood_pressure_diastolic: enc.blood_pressure_diastolic ? String(enc.blood_pressure_diastolic) : '',
      heart_rate: enc.heart_rate ? String(enc.heart_rate) : '',
      respiratory_rate: enc.respiratory_rate ? String(enc.respiratory_rate) : '',
      oxygen_saturation: enc.oxygen_saturation ? String(enc.oxygen_saturation) : '',
      weight: enc.weight ? String(enc.weight) : '',
      height: enc.height ? String(enc.height) : '',
      pain_score: enc.pain_score !== undefined && enc.pain_score !== null ? String(enc.pain_score) : '0',
      blood_glucose: '',
      notes: '',
    });

    try {
      const st = String(enc.status || '').toLowerCase();
      if (st === 'waiting_for_triage') {
        await api.post(`/encounters/${enc.id}/start-triage`);
      } else if (st === 'waiting_for_vitals') {
        await api.post(`/encounters/${enc.id}/start-vitals`);
      }
    } catch {
      // Non-fatal state sync
    }

    setShowModal(true);
  };

  const handlePatientScanVerified = (result: any) => {
    setShowScannerModal(false);
    const patient = result?.patient;
    if (!patient) return;
    const match = vitalsQueue.find(
      (e) =>
        e.patient_id === patient.id ||
        (e.first_name?.toLowerCase() === patient.first_name?.toLowerCase() &&
          e.last_name?.toLowerCase() === patient.last_name?.toLowerCase())
    );
    if (match) {
      void openQueueRecord(match);
      showToast('success', `Found vitals queue encounter for ${patient.first_name} ${patient.last_name}`);
    } else {
      showToast(
        'error',
        `No active visit in queue for ${patient.first_name} ${patient.last_name} (${patient.mrn || 'ID #' + patient.id}). Have Reception start a visit first.`
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (selectedEncounter) {
        const res = await api.post(`/encounters/${selectedEncounter.id}/vitals`, {
          temperature: form.temperature ? parseFloat(form.temperature) : null,
          blood_pressure_systolic: form.blood_pressure_systolic ? parseInt(form.blood_pressure_systolic, 10) : null,
          blood_pressure_diastolic: form.blood_pressure_diastolic ? parseInt(form.blood_pressure_diastolic, 10) : null,
          heart_rate: form.heart_rate ? parseInt(form.heart_rate, 10) : null,
          respiratory_rate: form.respiratory_rate ? parseInt(form.respiratory_rate, 10) : null,
          oxygen_saturation: form.oxygen_saturation ? parseFloat(form.oxygen_saturation) : null,
          weight: form.weight ? parseFloat(form.weight) : null,
          height: form.height ? parseFloat(form.height) : null,
          pain_score: parseInt(form.pain_score, 10),
          blood_glucose: form.blood_glucose ? parseFloat(form.blood_glucose) : null,
          notes: form.notes,
        });

        showToast('success', res.data?.message || 'Vitals recorded! Patient forwarded to physician consultation queue.');
        setShowModal(false);
        fetchQueues();
        refetchHistory();
      }
    } catch (err: any) {
      if (selectedEncounter && typeof navigator !== 'undefined' && (!navigator.onLine || !err.response)) {
        try {
          await offlineVitalsService.enqueue({
            encounter_id: selectedEncounter.id,
            patient_id: selectedEncounter.patient_id,
            patient_name: `${selectedEncounter.first_name} ${selectedEncounter.last_name}`,
            patient_mrn: selectedEncounter.encounter_number || `ENC-${selectedEncounter.id}`,
            vitals: {
              temperature: form.temperature,
              blood_pressure_systolic: form.blood_pressure_systolic,
              blood_pressure_diastolic: form.blood_pressure_diastolic,
              heart_rate: form.heart_rate,
              respiratory_rate: form.respiratory_rate,
              oxygen_saturation: form.oxygen_saturation,
              weight: form.weight,
              height: form.height,
              pain_score: form.pain_score,
              blood_glucose: form.blood_glucose,
              notes: form.notes,
            },
          });
          showToast('success', 'Network offline: Vitals saved to local queue. Will sync automatically when connection restores.');
          setShowModal(false);
          return;
        } catch (enqueueErr) {
          console.error('Failed to enqueue offline vitals:', enqueueErr);
        }
      }
      showToast('error', err.response?.data?.message || 'Failed to save vitals');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this vital record?')) return;
    try {
      await deleteVital.mutateAsync(id);
      showToast('success', 'Record deleted');
    } catch (e: any) {
      showToast('error', e.response?.data?.message || 'Failed to delete');
    }
  };

  const filteredHistory = vitals.filter(
    (v) =>
      v.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
      v.nurse_name?.toLowerCase().includes(search.toLowerCase())
  );
  const vitalsPag = useClientPagination(filteredHistory, 10);
  const isPatient = user?.role === 'patient';
  const canDeleteVitals = can('vitals:delete');

  return (
    <div className="space-y-5">
      {toast && <StatusToast type={toast.type} message={toast.msg} onClose={() => setToast(null)} />}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-blue-100/80 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800 text-primary flex items-center justify-center shrink-0 shadow-2xs">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Patient Vitals &amp; Clinical Measurements
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Record and monitor vital signs and clinical measurements during triage.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shadow-2xs transition inline-flex items-center gap-2 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-primary" />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={fetchQueues}
            disabled={queueLoading}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shadow-2xs transition inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-primary ${queueLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`inline-flex items-center gap-2 pb-3 px-1 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'queue'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Awaiting Vitals Queue ({vitalsQueue.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`inline-flex items-center gap-2 pb-3 px-1 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'history'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Vitals History &amp; Records</span>
        </button>
      </div>

      {/* TAB 1: Awaiting Vitals Queue + Vitals Trend Sidebar */}
      {activeTab === 'queue' && (
        <div className="space-y-5">
          {/* 4 Pastel KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-blue-100/90 dark:border-blue-900/40 bg-gradient-to-br from-blue-50 via-sky-50/70 to-white dark:from-blue-950/30 dark:to-slate-900 p-4 shadow-2xs flex items-center gap-4">
              <div className="w-11 h-11 rounded-full bg-blue-100 dark:bg-blue-900/60 text-primary flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                  Today&apos;s Checked In
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                  {kpiStats.checkedInToday}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-100/90 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white dark:from-emerald-950/30 dark:to-slate-900 p-4 shadow-2xs flex items-center gap-4">
              <div className="w-11 h-11 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                  Waiting for Triage
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                  {kpiStats.waitingTriageCount}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-purple-100/90 dark:border-purple-900/40 bg-gradient-to-br from-purple-50 via-indigo-50/60 to-white dark:from-purple-950/30 dark:to-slate-900 p-4 shadow-2xs flex items-center gap-4">
              <div className="w-11 h-11 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-600 flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                  In Triage
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                  {kpiStats.inTriageCount}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-green-100/90 dark:border-green-900/40 bg-gradient-to-br from-green-50 via-emerald-50/60 to-white dark:from-green-950/30 dark:to-slate-900 p-4 shadow-2xs flex items-center gap-4">
              <div className="w-11 h-11 rounded-full bg-green-100 dark:bg-green-900/60 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                  Completed Today
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                  {kpiStats.completedTodayCount}
                </div>
              </div>
            </div>
          </div>

          {/* Main 2-Column Content */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Awaiting Vitals Queue Table */}
            <div className="xl:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Users className="w-5 h-5 text-primary" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Awaiting Vitals Queue ({filteredQueue.length})
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="queue-filter" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Filter by:
                  </label>
                  <select
                    id="queue-filter"
                    value={queueFilter}
                    onChange={(e) => {
                      setQueueFilter(e.target.value as QueueFilter);
                      queuePag.setPage(1);
                    }}
                    className="h-9 pl-3 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                  >
                    <option value="all">All Patients</option>
                    <option value="waiting_vitals">Waiting Vitals</option>
                    <option value="in_triage">In Triage</option>
                    <option value="emergency">Emergency</option>
                    <option value="opd">OPD</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/40">
                      {['#', 'Patient', 'Patient ID', 'Visit Type', 'Check-in Time', 'Status', 'Actions'].map((h) => (
                        <th
                          key={h}
                          className={`px-4 py-3 ${
                            h === 'Actions' ? 'text-right' : 'text-left'
                          } text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {queueLoading && filteredQueue.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                          Loading awaiting vitals queue...
                        </td>
                      </tr>
                    ) : queuePag.paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-12 text-center">
                          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            No patients waiting in queue
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Patients routed from Reception &amp; Triage will appear here automatically.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      queuePag.paginatedItems.map((enc, idx) => {
                        const rowNumber = (queuePag.page - 1) * queuePag.limit + idx + 1;
                        const mrn = enc.mrn || `PAT-${String(enc.patient_id).padStart(5, '0')}`;
                        const visitInfo = getVisitTypeInfo(enc);
                        const statusInfo = getQueueStatusBadge(enc.status);
                        const isPreviewed = previewEncounter?.id === enc.id;

                        return (
                          <tr
                            key={enc.id}
                            onClick={() => setPreviewEncounter(enc)}
                            className={`cursor-pointer transition-colors ${
                              isPreviewed
                                ? 'bg-blue-50/55 dark:bg-blue-950/20'
                                : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {rowNumber}
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                    AVATAR_TONES[(enc.patient_id + idx) % AVATAR_TONES.length]
                                  }`}
                                >
                                  {getInitials(enc.first_name, enc.last_name)}
                                </div>
                                <div>
                                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                    {enc.first_name} {enc.last_name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {formatAgeSex(enc.date_of_birth, enc.gender)}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap font-mono font-medium text-slate-700 dark:text-slate-300">
                              {mrn}
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${visitInfo.badgeClass}`}
                              >
                                {visitInfo.label}
                              </span>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                              {formatCheckInTime(enc.created_at)}
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusInfo.pillClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`} />
                                {statusInfo.label}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5 relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openQueueRecord(enc);
                                  }}
                                  className="h-8 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-bold shadow-2xs transition inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Activity className="w-3.5 h-3.5" />
                                  <span>Record Vitals</span>
                                </button>

                                <button
                                  type="button"
                                  aria-label={`More actions for ${enc.first_name} ${enc.last_name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuId((prev) => (prev === enc.id ? null : enc.id));
                                  }}
                                  className="h-8 w-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {openMenuId === enc.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-left"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPreviewEncounter(enc);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                                    >
                                      View Vitals Trend
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void openQueueRecord(enc)}
                                      className="w-full px-3 py-2 text-xs font-medium text-primary hover:bg-blue-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                                    >
                                      Open Record Form
                                    </button>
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
                page={queuePag.page}
                limit={queuePag.limit}
                totalItems={queuePag.totalItems}
                onPageChange={queuePag.setPage}
                onLimitChange={queuePag.setLimit}
                pageSizeOptions={[8, 15, 25]}
                itemLabel="patients"
                roundedFooter={false}
              />
            </div>

            {/* Right: Vitals Trend Chart + Quick Info */}
            <div className="xl:col-span-4 space-y-4">
              {/* Vitals Trend Card */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Vitals Trend
                    </h3>
                  </div>

                  <select
                    aria-label="Vitals trend timeframe"
                    value={trendRange}
                    onChange={(e) => setTrendRange(e.target.value as TrendRange)}
                    className="h-8 pl-2.5 pr-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="24h">Last 24 Hours</option>
                    <option value="6h">Last 6 Hours</option>
                    <option value="7d">Last 7 Days</option>
                  </select>
                </div>

                <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    HR
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    BP (Sys)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Temp (°C)
                  </span>
                </div>

                <div className="h-[225px]">
                  <ResponsiveContainer width="100%" height={225}>
                    <LineChart
                      data={
                        trendChartData.length > 0
                          ? trendChartData
                          : [
                              { timeLabel: '8AM', hr: null, bpSys: null, temp: null },
                              { timeLabel: '12PM', hr: null, bpSys: null, temp: null },
                              { timeLabel: '4PM', hr: null, bpSys: null, temp: null },
                              { timeLabel: '8PM', hr: null, bpSys: null, temp: null },
                            ]
                      }
                      margin={{ top: 8, right: 8, left: -20, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="timeLabel"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 150]}
                        ticks={[0, 50, 100, 150]}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="bpSys"
                        name="BP (Sys)"
                        stroke="#2563eb"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="hr"
                        name="HR (bpm)"
                        stroke="#ef4444"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="temp"
                        name="Temp (°C)"
                        stroke="#10b981"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Info Card */}
              <div className="rounded-2xl border border-blue-100 dark:border-blue-900/40 bg-gradient-to-br from-blue-50 via-sky-50/80 to-indigo-50/50 dark:from-blue-950/40 dark:to-slate-900 p-4 shadow-2xs flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Quick Info
                    </h4>
                    {previewEncounter ? (
                      <div className="mt-1 space-y-1">
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                          Viewing <strong className="text-slate-900 dark:text-white">{previewEncounter.first_name} {previewEncounter.last_name}</strong> ({previewEncounter.encounter_number}).
                          {previewEncounter.chief_complaint ? ` Complaint: ${previewEncounter.chief_complaint}.` : ''}
                        </p>
                        <button
                          type="button"
                          onClick={() => void openQueueRecord(previewEncounter)}
                          className="text-xs font-bold text-primary hover:underline cursor-pointer"
                        >
                          Record Vitals Now →
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                        Select a patient from the queue to record vital signs.
                      </p>
                    )}
                  </div>
                </div>

                <Activity className="w-10 h-10 text-blue-400/80 shrink-0" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Vitals History & Records */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {!isPatient && (
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search vitals records by patient or nurse name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Every vital measurement is saved as a separate timestamped clinical record and never overwrites prior readings.</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    {[
                      isPatient ? 'Recorded By' : 'Patient',
                      'Date/Time',
                      'Temp',
                      'BP',
                      'Pulse',
                      'SpO₂',
                      'RR',
                      'Weight / Ht',
                      'Pain',
                      'BMI',
                      ...(canDeleteVitals ? ['Actions'] : []),
                    ].map((h) => (
                      <th
                        key={h}
                        className={`px-4 py-3.5 ${
                          h === 'Actions' ? 'text-right' : 'text-left'
                        } text-xs font-bold tracking-wide select-none whitespace-nowrap`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {historyLoading ? (
                    <tr>
                      <td colSpan={canDeleteVitals ? 11 : 10} className="px-4 py-12 text-center text-muted-foreground">
                        Loading vitals...
                      </td>
                    </tr>
                  ) : filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={canDeleteVitals ? 11 : 10} className="px-4 py-12 text-center text-muted-foreground">
                        No vitals records found
                      </td>
                    </tr>
                  ) : (
                    vitalsPag.paginatedItems.map((v) => (
                      <tr key={v.id} className="hover:bg-primary/[0.03] transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="text-xs font-bold text-foreground">
                            {isPatient ? v.nurse_name || 'Staff' : v.patient_name}
                          </div>
                          {!isPatient && v.nurse_name && (
                            <div className="text-[10px] text-muted-foreground">by {v.nurse_name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(v.recorded_at).toLocaleDateString()}{' '}
                          {new Date(v.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-foreground whitespace-nowrap">
                          {v.temperature ? `${v.temperature}°C` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-foreground whitespace-nowrap">
                          {v.blood_pressure_systolic ? `${v.blood_pressure_systolic}/${v.blood_pressure_diastolic}` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-foreground whitespace-nowrap">
                          {v.heart_rate ? `${v.heart_rate} bpm` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                          {v.oxygen_saturation ? (
                            <span
                              className={`px-2 py-0.5 rounded-full ${
                                v.oxygen_saturation < 95 ? 'bg-red-100 text-red-700' : 'text-foreground'
                              }`}
                            >
                              {v.oxygen_saturation}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                          {v.respiratory_rate ? `${v.respiratory_rate}/min` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                          {v.weight ? `${v.weight}kg` : '—'} {v.height ? `/ ${v.height}cm` : ''}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-bold text-amber-600 whitespace-nowrap">
                          {v.pain_score !== undefined && v.pain_score !== null ? `${v.pain_score}/10` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-emerald-600 whitespace-nowrap">
                          {v.bmi ? `${v.bmi}` : '—'}
                        </td>
                        {canDeleteVitals && (
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                aria-label="Delete vitals record"
                                onClick={() => handleDelete(v.id)}
                                className="text-red-500 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={vitalsPag.page}
              limit={vitalsPag.limit}
              totalItems={vitalsPag.totalItems}
              onPageChange={vitalsPag.setPage}
              onLimitChange={vitalsPag.setLimit}
              itemLabel="records"
            />
          </div>
        </div>
      )}

      {/* Record New Vitals Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-200 dark:border-slate-700">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Stage 3: Vitals Assessment
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedEncounter
                    ? `Record Vitals for ${selectedEncounter.first_name} ${selectedEncounter.last_name}`
                    : 'Record Patient Vitals'}
                </h2>
                {selectedEncounter && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Encounter: {selectedEncounter.encounter_number} · Complaint: {selectedEncounter.chief_complaint || 'None'}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close vitals modal"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="modal-sys-bp" className={lbl}>Systolic BP (mmHg)</label>
                  <input
                    id="modal-sys-bp"
                    type="number"
                    value={form.blood_pressure_systolic}
                    onChange={(e) => setForm({ ...form, blood_pressure_systolic: e.target.value })}
                    className={inp}
                    placeholder="e.g. 120"
                  />
                </div>
                <div>
                  <label htmlFor="modal-dia-bp" className={lbl}>Diastolic BP (mmHg)</label>
                  <input
                    id="modal-dia-bp"
                    type="number"
                    value={form.blood_pressure_diastolic}
                    onChange={(e) => setForm({ ...form, blood_pressure_diastolic: e.target.value })}
                    className={inp}
                    placeholder="e.g. 80"
                  />
                </div>
                <div>
                  <label htmlFor="modal-hr" className={lbl}>Heart Rate (Pulse bpm)</label>
                  <input
                    id="modal-hr"
                    type="number"
                    value={form.heart_rate}
                    onChange={(e) => setForm({ ...form, heart_rate: e.target.value })}
                    className={inp}
                    placeholder="e.g. 72"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="modal-temp" className={lbl}>Temperature (°C)</label>
                  <input
                    id="modal-temp"
                    type="number"
                    step="0.1"
                    value={form.temperature}
                    onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                    className={inp}
                    placeholder="e.g. 36.8"
                  />
                </div>
                <div>
                  <label htmlFor="modal-spo2" className={lbl}>O₂ Saturation SpO₂ (%)</label>
                  <input
                    id="modal-spo2"
                    type="number"
                    step="0.1"
                    max="100"
                    value={form.oxygen_saturation}
                    onChange={(e) => setForm({ ...form, oxygen_saturation: e.target.value })}
                    className={inp}
                    placeholder="e.g. 98"
                  />
                </div>
                <div>
                  <label htmlFor="modal-rr" className={lbl}>Respiratory Rate (/min)</label>
                  <input
                    id="modal-rr"
                    type="number"
                    value={form.respiratory_rate}
                    onChange={(e) => setForm({ ...form, respiratory_rate: e.target.value })}
                    className={inp}
                    placeholder="e.g. 16"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={lbl}>Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    className={inp}
                    placeholder="e.g. 70"
                  />
                </div>
                <div>
                  <label className={lbl}>Height (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.height}
                    onChange={(e) => setForm({ ...form, height: e.target.value })}
                    className={inp}
                    placeholder="e.g. 175"
                  />
                </div>
                <div>
                  <label className={lbl}>Calculated BMI</label>
                  <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold flex items-center justify-between">
                    <span>{liveBmi ? `${liveBmi} kg/m²` : '—'}</span>
                    {liveBmi && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          liveBmi < 18.5
                            ? 'bg-amber-100 text-amber-700'
                            : liveBmi < 25
                              ? 'bg-emerald-100 text-emerald-700'
                              : liveBmi < 30
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {liveBmi < 18.5
                          ? 'Underweight'
                          : liveBmi < 25
                            ? 'Normal'
                            : liveBmi < 30
                              ? 'Overweight'
                              : 'Obese'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={lbl}>Pain Score (Visual Scale 0–10) *</label>
                  <span
                    className={`text-xs font-extrabold ${
                      parseInt(form.pain_score, 10) === 0
                        ? 'text-emerald-600'
                        : parseInt(form.pain_score, 10) <= 3
                          ? 'text-blue-600'
                          : parseInt(form.pain_score, 10) <= 6
                            ? 'text-amber-600'
                            : 'text-red-600'
                    }`}
                  >
                    {parseInt(form.pain_score, 10) === 0
                      ? '0 — No Pain'
                      : parseInt(form.pain_score, 10) <= 3
                        ? `${form.pain_score} — Mild Pain`
                        : parseInt(form.pain_score, 10) <= 6
                          ? `${form.pain_score} — Moderate Pain`
                          : `${form.pain_score} — Severe Pain`}
                  </span>
                </div>

                <div className="flex items-center gap-1 sm:gap-2">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setForm({ ...form, pain_score: String(val) })}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                        form.pain_score === String(val)
                          ? val === 0
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : val <= 3
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : val <= 6
                                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                                : 'bg-red-600 text-white border-red-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>

              {liveAbnormalFlags.length > 0 && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 rounded-2xl border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  <div>
                    <strong>Abnormal Measurements Detected:</strong>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {liveAbnormalFlags.map((flag, idx) => (
                        <span
                          key={idx}
                          className="bg-red-100 dark:bg-red-900/50 px-2 py-0.5 rounded-md font-semibold text-[11px]"
                        >
                          {flag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className={lbl}>Clinical Observations &amp; Vitals Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={2}
                  className={inp}
                  placeholder="Record any abnormal findings, patient posture, or special instructions..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-xl text-xs font-bold shadow-md transition flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
                  {submitting
                    ? 'Saving...'
                    : selectedEncounter
                      ? 'Complete Vitals & Forward to Doctor Queue'
                      : 'Save New Vitals Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient QR Scanner Modal */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Record Patient Vitals"
        />
      )}
    </div>
  );
};

export default VitalsPage;
