import React, { useEffect, useState } from 'react';
import { Building2, RefreshCw, AlertTriangle, Users, Clock, Eye, X } from 'lucide-react';
import { opdApi, formatWaitDuration, getPriorityBadgeClass } from './opdApi';
import { useToast } from '../../contexts/ToastContext';

const OPDDepartmentOverviewPage: React.FC = () => {
  const { showToast } = useToast();
  const [departments, setDepartments] = useState<any[]>([]);
  const [selectedDept, setSelectedDept] = useState<any>(null);
  const [detail, setDetail] = useState<{ doctors: any[]; queue: any[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDepartments = async () => {
    try {
      setLoading(true);
      const res = await opdApi.getDepartmentOverview();
      if (res.data?.success) {
        setDepartments(res.data.data.departments || []);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load department overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  const openDepartmentDetail = async (dept: any) => {
    setSelectedDept(dept);
    try {
      const res = await opdApi.getDepartmentOverview({ departmentId: dept.id });
      if (res.data?.success) {
        setDetail(res.data.data.detail);
      }
    } catch {}
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Building2 className="w-4 h-4" />
            Outpatient Department Capacity &amp; Bottleneck Monitor
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Department Overview</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Compare live department workloads, physician coverage, average waiting times, and active consultation queues.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDepartments}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Bottleneck Alerts Summary */}
      {departments.some((d) => d.excessive_wait_alert || d.insufficient_doctors_alert) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {departments.filter((d) => d.excessive_wait_alert).length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-start gap-3 text-xs">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-amber-900 dark:text-amber-200">Excessive Waiting Time Alert</div>
                <div className="text-amber-800 dark:text-amber-300 mt-0.5">
                  {departments.filter((d) => d.excessive_wait_alert).map((d) => `${d.name} (${d.average_waiting_minutes}m)`).join(', ')}
                </div>
              </div>
            </div>
          )}
          {departments.filter((d) => d.insufficient_doctors_alert).length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-3 text-xs">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-rose-900 dark:text-rose-200">Insufficient Doctor Availability</div>
                <div className="text-rose-800 dark:text-rose-300 mt-0.5">
                  {departments.filter((d) => d.insufficient_doctors_alert).map((d) => d.name).join(', ')}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Formatted Department Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-4 font-bold">Department</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-3 font-bold text-center">Available Doctors</th>
                <th className="py-3 px-3 font-bold text-center">Assigned</th>
                <th className="py-3 px-3 font-bold text-center">Waiting</th>
                <th className="py-3 px-3 font-bold text-center">Active Consults</th>
                <th className="py-3 px-3 font-bold text-center">Completed Today</th>
                <th className="py-3 px-3 font-bold text-center">Avg Wait</th>
                <th className="py-3 px-4 font-bold">Workload</th>
                <th className="py-3 px-4 font-bold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={10} className="py-10 text-center text-muted-foreground">Loading departments...</td></tr>
              ) : (
                departments.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-foreground">{d.name}</div>
                      {d.head_doctor_name && (
                        <div className="text-[11px] text-muted-foreground">Head: Dr. {d.head_doctor_name}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        d.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        {d.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold">
                      <span className={d.available_doctors === 0 ? 'text-rose-600' : 'text-foreground'}>
                        {d.available_doctors}/{d.total_doctors}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-semibold">{d.total_assigned_patients}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold">{d.waiting_patients}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">{d.active_consultations}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">{d.completed_consultations}</span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold">
                      <span className={d.excessive_wait_alert ? 'text-red-600' : 'text-foreground'}>
                        {formatWaitDuration(d.average_waiting_minutes)}
                      </span>
                    </td>
                    <td className="py-3 px-4 w-36">
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <span>{d.workload_percent}%</span>
                        {d.excessive_wait_alert && <span className="text-amber-600">High Wait</span>}
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full ${d.workload_percent >= 85 ? 'bg-red-500' : d.workload_percent >= 60 ? 'bg-amber-500' : 'bg-teal-500'}`}
                          style={{ width: `${d.workload_percent}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDepartmentDetail(d)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border hover:bg-muted font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Queue &amp; Doctors
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Department Detail Drawer */}
      {selectedDept && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="text-base font-extrabold text-foreground">{selectedDept.name} — Live Queue &amp; Physicians</h3>
                  <p className="text-xs text-muted-foreground">
                    {selectedDept.available_doctors} available doctors • {selectedDept.waiting_patients} waiting patients
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedDept(null)} className="p-1.5 rounded-lg hover:bg-muted cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div>
                <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-muted-foreground mb-2">Department Doctors</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(detail?.doctors || []).map((doc: any) => (
                    <div key={doc.id} className="p-3 rounded-xl border border-border bg-muted/20 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-foreground">Dr. {doc.first_name} {doc.last_name}</div>
                        <div className="text-[11px] text-muted-foreground">{doc.specialization}</div>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          doc.is_available && doc.user_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {doc.is_available && doc.user_active ? 'Available' : 'Unavailable'}
                        </span>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{doc.active_workload} active pts</div>
                      </div>
                    </div>
                  ))}
                  {(detail?.doctors || []).length === 0 && <div className="text-muted-foreground">No doctors assigned to this department.</div>}
                </div>
              </div>

              <div>
                <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-muted-foreground mb-2">Active Queue</h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-muted/60 text-muted-foreground">
                        <th className="py-2 px-3 font-bold">Encounter</th>
                        <th className="py-2 px-3 font-bold">Patient</th>
                        <th className="py-2 px-3 font-bold">Priority</th>
                        <th className="py-2 px-3 font-bold">Doctor</th>
                        <th className="py-2 px-3 font-bold">Wait</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(detail?.queue || []).map((q: any) => (
                        <tr key={q.id}>
                          <td className="py-2 px-3 font-mono">{q.encounter_number}</td>
                          <td className="py-2 px-3 font-semibold">{q.first_name} {q.last_name}</td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${getPriorityBadgeClass(q.priority)}`}>
                              {q.priority}
                            </span>
                          </td>
                          <td className="py-2 px-3">{q.doctor_name ? `Dr. ${q.doctor_name}` : '—'}</td>
                          <td className="py-2 px-3 font-bold">{formatWaitDuration(q.wait_minutes)}</td>
                        </tr>
                      ))}
                      {(detail?.queue || []).length === 0 && (
                        <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No active patients in department queue.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OPDDepartmentOverviewPage;
