import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend
} from 'recharts';
import { BarChart2, Clock, RefreshCw, Users, Building2, Stethoscope } from 'lucide-react';
import { opdApi } from './opdApi';
import { useToast } from '../../contexts/ToastContext';

const OPDOperationalAnalyticsPage: React.FC = () => {
  const { showToast } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const [anRes, optRes] = await Promise.all([
        opdApi.getAnalytics({ startDate, endDate, departmentId: departmentId || undefined }),
        departments.length === 0 ? opdApi.getAssignmentOptions() : Promise.resolve(null)
      ]);
      if (anRes.data?.success) setAnalytics(anRes.data.data);
      if (optRes?.data?.success) setDepartments(optRes.data.data.departments || []);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load OPD Operational Analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [startDate, endDate, departmentId]);

  const flow = analytics?.patientFlow || {};
  const waits = analytics?.waitingTimeAnalytics || {};
  const deptAnalytics = analytics?.departmentAnalytics || [];
  const docAnalytics = analytics?.doctorWorkloadAnalytics || [];

  const waitCards = [
    { label: 'Reception -> Triage', value: waits.receptionToTriageMin ?? 0, def: waits.definitions?.receptionToTriageMin },
    { label: 'Triage Processing', value: waits.triageProcessingMin ?? 0, def: waits.definitions?.triageProcessingMin },
    { label: 'Vitals Completion', value: waits.vitalsCompletionMin ?? 0, def: waits.definitions?.vitalsCompletionMin },
    { label: 'Vitals -> Assignment', value: waits.vitalsToAssignmentMin ?? 0, def: waits.definitions?.vitalsToAssignmentMin },
    { label: 'Assignment -> Consultation', value: waits.assignmentToConsultationMin ?? 0, def: waits.definitions?.assignmentToConsultationMin },
    { label: 'Total OPD Journey', value: waits.totalOpdJourneyMin ?? 0, def: waits.definitions?.totalOpdJourneyMin },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <BarChart2 className="w-4 h-4" />
            Live PostgreSQL Flow, Waiting-Time &amp; Capacity Analytics
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Operational Analytics</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Every metric below is computed strictly from encounter, triage, vitals, assignment, and consultation timestamps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border bg-background text-foreground"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border bg-background text-foreground"
          />
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button
            type="button"
            onClick={loadAnalytics}
            className="p-2 rounded-xl border border-border bg-background hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Patient Flow KPIs */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          <Users className="w-4 h-4 text-primary" /> Patient Flow Analytics
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          {[
            { label: 'Daily Today', val: flow.total_daily_patients ?? 0 },
            { label: 'Period Total', val: flow.total_patients ?? 0 },
            { label: 'New Patients', val: flow.new_patients ?? 0 },
            { label: 'Returning', val: flow.returning_patients ?? 0 },
            { label: 'Walk-in', val: flow.walk_in_patients ?? 0 },
            { label: 'Appointment', val: flow.appointment_patients ?? 0 },
            { label: 'Completed', val: flow.completed_encounters ?? 0 },
          ].map((k) => (
            <div key={k.label} className="bg-card border border-border rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] font-semibold text-muted-foreground">{k.label}</div>
              <div className="text-2xl font-black text-foreground mt-1 tabular-nums">{k.val}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Waiting-Time Analytics */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          <Clock className="w-4 h-4 text-teal-600" /> Waiting-Time Analytics (Minutes)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {waitCards.map((wc) => (
            <div key={wc.label} className="bg-card border border-border rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-foreground">{wc.label}</span>
                <span className="text-lg font-black text-primary tabular-nums">{wc.value} min</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{wc.def}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Charts: Daily Trend & Department Volume */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-extrabold text-foreground mb-4">Daily Patient Volume vs Completed Encounters</h3>
          <div className="h-72">
            {(flow.dailyTrend || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">No encounter trend data in range.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={flow.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="total" name="Total Encounters" stroke="#2563eb" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke="#0d9488" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-extrabold text-foreground mb-4 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" /> Department Patient Volume &amp; Completed Consultations
          </h3>
          <div className="h-72">
            {deptAnalytics.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">No department volume data in range.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptAnalytics.slice(0, 8)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="patient_volume" name="Volume" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed_consultations" name="Completed" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Doctor Workload Analytics Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Stethoscope className="w-4 h-4 text-primary" />
          <h3 className="text-base font-extrabold text-foreground">Doctor Workload Analytics</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-4 font-bold">Doctor</th>
                <th className="py-3 px-4 font-bold">Department</th>
                <th className="py-3 px-4 font-bold text-center">Assigned (Period)</th>
                <th className="py-3 px-4 font-bold text-center">Currently Waiting</th>
                <th className="py-3 px-4 font-bold text-center">Current Active Load</th>
                <th className="py-3 px-4 font-bold text-center">Completed Consults</th>
                <th className="py-3 px-4 font-bold text-center">Avg Wait (min)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docAnalytics.map((doc: any) => (
                <tr key={doc.id} className="hover:bg-muted/30">
                  <td className="py-2.5 px-4 font-bold text-foreground">Dr. {doc.doctor_name}</td>
                  <td className="py-2.5 px-4 text-muted-foreground">{doc.department_name || '—'}</td>
                  <td className="py-2.5 px-4 text-center font-semibold">{doc.assigned_patients}</td>
                  <td className="py-2.5 px-4 text-center">{doc.waiting_patients}</td>
                  <td className="py-2.5 px-4 text-center font-bold text-primary">{doc.current_workload}</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">{doc.completed_consultations}</td>
                  <td className="py-2.5 px-4 text-center font-semibold">{doc.avg_wait_minutes} min</td>
                </tr>
              ))}
              {docAnalytics.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">No doctor analytics in selected period.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default OPDOperationalAnalyticsPage;
