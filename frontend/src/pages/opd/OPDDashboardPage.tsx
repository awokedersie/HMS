import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, Users, Clock, UserCheck, Stethoscope, Building2,
  AlertTriangle, CheckCircle2, RefreshCw, ArrowRight, ShieldCheck,
  UserX, HeartPulse, History
} from 'lucide-react';
import { opdApi, formatWaitDuration, formatDateTime, getPriorityBadgeClass, getStageBadgeClass } from './opdApi';
import { useToast } from '../../contexts/ToastContext';

const OPDDashboardPage: React.FC = () => {
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      const res = await opdApi.getDashboard();
      if (res.data?.success) {
        setData(res.data.data);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load OPD Dashboard metrics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(() => loadDashboard(true), 30000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="h-24 rounded-2xl bg-card border border-border animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const s = data?.summary || {};
  const live = data?.liveQueueOverview || { waitingPatients: [], assignedPatients: [], delayedPatients: [], emergencyAlerts: [] };
  const docSum = data?.doctorAvailabilitySummary || { available: 0, busy: 0, onLeave: 0, unavailable: 0, doctors: [] };
  const depts = data?.departmentPerformance || [];
  const recent = data?.recentActivity || { assignments: [], auditEvents: [] };

  const kpiCards = [
    { label: 'Total Patients Today', value: s.totalPatientsToday ?? 0, icon: Users, tone: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50' },
    { label: 'Waiting Triage', value: s.waitingTriage ?? 0, icon: Clock, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
    { label: 'In Triage', value: s.inTriage ?? 0, icon: Activity, tone: 'text-orange-600 bg-orange-50 dark:bg-orange-950/50' },
    { label: 'Waiting Vitals', value: s.waitingVitals ?? 0, icon: HeartPulse, tone: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50' },
    { label: 'Vitals Completed', value: s.vitalsCompleted ?? 0, icon: ShieldCheck, tone: 'text-teal-600 bg-teal-50 dark:bg-teal-950/50' },
    { label: 'Waiting Assignment', value: s.waitingAssignment ?? 0, icon: UserCheck, tone: 'text-primary bg-primary/10', highlight: (s.waitingAssignment || 0) > 0 },
    { label: 'Assigned to Doctors', value: s.assignedToDoctors ?? 0, icon: Stethoscope, tone: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
    { label: 'Waiting Consultation', value: s.waitingConsultation ?? 0, icon: Clock, tone: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50' },
    { label: 'In Consultation', value: s.inConsultation ?? 0, icon: Activity, tone: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50' },
    { label: 'Completed Today', value: s.completedConsultations ?? 0, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
    { label: 'Follow-up Required', value: s.followUpRequired ?? 0, icon: History, tone: 'text-slate-600 bg-slate-100 dark:bg-slate-800' },
    { label: 'Emergency Attention', value: s.emergencyPatients ?? 0, icon: AlertTriangle, tone: 'text-red-600 bg-red-50 dark:bg-red-950/50', danger: (s.emergencyPatients || 0) > 0 },
    { label: 'Available Doctors', value: s.availableDoctors ?? 0, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
    { label: 'Busy Doctors', value: s.busyDoctors ?? 0, icon: Stethoscope, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
    { label: 'Unavailable Doctors', value: (s.unavailableDoctors ?? 0) + (s.onLeaveDoctors ?? 0), icon: UserX, tone: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50' },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Top Operational Header */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Activity className="w-4 h-4" />
            OPD Coordinator Command Center
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground mt-1">
            Outpatient Department Operational Overview
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Real-time patient flow, post-vitals assignment readiness, department load, and physician availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/opd/vitals-completed"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition"
          >
            <ShieldCheck className="w-4 h-4" />
            Vitals Completed ({s.vitalsCompleted ?? 0})
          </Link>
          <Link
            to="/opd/assignment"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition"
          >
            <UserCheck className="w-4 h-4" />
            Assign Patients ({s.waitingAssignment ?? 0})
          </Link>
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Emergency Awareness Banner (Preserves emergency fast-track; operational visibility only) */}
      {(live.emergencyAlerts.length > 0 || (s.emergencyPatients || 0) > 0) && (
        <div className="bg-red-50/90 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-red-900 dark:text-red-200">
                Active Emergency Priority Cases ({s.emergencyPatients ?? live.emergencyAlerts.length})
              </h3>
              <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
                Emergency patients bypass routine OPD queues and upfront payment rules directly to immediate clinical care. Monitor alerts below without delaying care.
              </p>
            </div>
          </div>
          <Link
            to="/opd/smart-queue?priority=emergency"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0"
          >
            View Emergency Flow <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Section A: Today's OPD Overview (15 Real Metrics) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-muted-foreground">
            Today&apos;s OPD Overview
          </h2>
          <Link to="/opd/smart-queue" className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1">
            Full Smart Queue <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`bg-card border rounded-2xl p-4 shadow-2xs transition ${
                  item.danger
                    ? 'border-red-300 dark:border-red-900'
                    : item.highlight
                    ? 'border-teal-300 dark:border-teal-800'
                    : 'border-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground leading-tight">{item.label}</span>
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.tone}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <div className="text-2xl font-black text-foreground mt-2 tabular-nums">{item.value}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section B & C: Live Queue Overview + Doctor Availability Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Live Queue Overview */}
        <div className="xl:col-span-2 bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-foreground">Live Queue Overview</h2>
              <p className="text-xs text-muted-foreground">
                Waiting, assigned, and delayed patients prioritized by clinical triage urgency.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-bold border border-amber-200">
                Delayed: {live.delayedPatients.length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200">
                Waiting: {live.waitingPatients.length}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="py-2.5 px-4 font-bold">Encounter</th>
                  <th className="py-2.5 px-4 font-bold">Patient</th>
                  <th className="py-2.5 px-4 font-bold">Priority</th>
                  <th className="py-2.5 px-4 font-bold">Stage</th>
                  <th className="py-2.5 px-4 font-bold">Department</th>
                  <th className="py-2.5 px-4 font-bold">Wait</th>
                  <th className="py-2.5 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {live.waitingPatients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      No patients currently waiting in OPD queue.
                    </td>
                  </tr>
                ) : (
                  live.waitingPatients.slice(0, 8).map((row: any) => {
                    const readyAssign = ['WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED'].includes(
                      String(row.status || '').toUpperCase()
                    );
                    return (
                      <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-foreground">{row.encounter_number}</td>
                        <td className="py-3 px-4 font-semibold text-foreground">
                          {row.first_name} {row.last_name}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border capitalize ${getPriorityBadgeClass(row.priority)}`}>
                            {row.priority || 'normal'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStageBadgeClass(row.status)}`}>
                            {String(row.status || '').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">{row.department_name || 'Unassigned'}</td>
                        <td className="py-3 px-4 font-semibold">
                          <span className={(row.wait_minutes || 0) > 30 ? 'text-red-600' : 'text-foreground'}>
                            {formatWaitDuration(row.wait_minutes)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {readyAssign ? (
                            <Link
                              to={`/opd/assignment?encounter_id=${row.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-primary-foreground font-bold hover:bg-primary/90"
                            >
                              Assign
                            </Link>
                          ) : (
                            <Link
                              to={`/opd/smart-queue?search=${encodeURIComponent(row.encounter_number)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-muted font-semibold"
                            >
                              Monitor
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Doctor Availability Summary */}
        <div className="bg-card border border-border rounded-2xl shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-foreground">Doctor Availability</h2>
              <p className="text-xs text-muted-foreground">Live OPD duty & active patient loads</p>
            </div>
            <Link to="/opd/doctor-availability" className="text-xs font-bold text-primary hover:underline">
              View All
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-2 p-4 border-b border-border bg-muted/20 text-center">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
              <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">{docSum.available}</div>
              <div className="text-[10px] font-bold text-emerald-700/80 uppercase">Avail</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40">
              <div className="text-lg font-black text-amber-700 dark:text-amber-300">{docSum.busy}</div>
              <div className="text-[10px] font-bold text-amber-700/80 uppercase">Busy</div>
            </div>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/40">
              <div className="text-lg font-black text-purple-700 dark:text-purple-300">{docSum.onLeave}</div>
              <div className="text-[10px] font-bold text-purple-700/80 uppercase">Leave</div>
            </div>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40">
              <div className="text-lg font-black text-rose-700 dark:text-rose-300">{docSum.unavailable}</div>
              <div className="text-[10px] font-bold text-rose-700/80 uppercase">Off</div>
            </div>
          </div>
          <div className="divide-y divide-border overflow-y-auto max-h-72">
            {docSum.doctors.slice(0, 8).map((doc: any) => (
              <div key={doc.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-foreground truncate">Dr. {doc.first_name} {doc.last_name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{doc.department_name || doc.specialization}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-foreground">{doc.active_workload}/{doc.max_active_patients} pts</div>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                    doc.availability_status === 'available'
                      ? 'bg-emerald-50 text-emerald-700'
                      : doc.availability_status === 'busy'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}>
                    {String(doc.availability_status || '').replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section D & E: Department Performance + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Department Performance */}
        <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h2 className="text-base font-extrabold text-foreground">Department Performance</h2>
            </div>
            <Link to="/opd/departments" className="text-xs font-bold text-primary hover:underline">
              Department Overview
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/60 text-muted-foreground border-b border-border">
                  <th className="py-2.5 px-4 font-bold">Department</th>
                  <th className="py-2.5 px-3 font-bold text-center">Doctors</th>
                  <th className="py-2.5 px-3 font-bold text-center">Today</th>
                  <th className="py-2.5 px-3 font-bold text-center">Waiting</th>
                  <th className="py-2.5 px-3 font-bold text-center">In Consult</th>
                  <th className="py-2.5 px-3 font-bold text-center">Done</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {depts.slice(0, 8).map((dept: any) => (
                  <tr key={dept.id} className="hover:bg-muted/30">
                    <td className="py-2.5 px-4 font-bold text-foreground">{dept.name}</td>
                    <td className="py-2.5 px-3 text-center font-semibold">{dept.available_doctors}</td>
                    <td className="py-2.5 px-3 text-center font-semibold">{dept.patient_volume_today}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold">{dept.waiting_patients}</span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">{dept.active_consultations}</span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">{dept.completed_today}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <h2 className="text-base font-extrabold text-foreground">Recent Assignment & Operational Activity</h2>
            </div>
            <Link to="/opd/assignment-audit" className="text-xs font-bold text-primary hover:underline">
              Full Audit Log
            </Link>
          </div>
          <div className="divide-y divide-border max-h-80 overflow-y-auto">
            {recent.assignments.length === 0 && recent.auditEvents.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No assignment actions recorded yet.
              </div>
            ) : (
              recent.assignments.map((a: any) => (
                <div key={`assign-${a.id}`} className="px-5 py-3 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-foreground">
                      <span className="capitalize">{a.action}</span>: {a.patient_name} ({a.encounter_number})
                    </div>
                    <div className="text-muted-foreground mt-0.5">
                      Routed to <span className="font-semibold text-foreground">{a.to_department_name}</span> — Dr. {a.to_doctor_name}
                      {a.reason ? ` • "${a.reason}"` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-muted-foreground">
                    <div>{formatDateTime(a.performed_at)}</div>
                    <div>by {a.performed_by_name}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OPDDashboardPage;
