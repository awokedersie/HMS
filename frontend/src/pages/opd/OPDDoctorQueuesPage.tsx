import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Stethoscope, Search, RefreshCw, AlertTriangle, Clock, ChevronDown, ChevronUp, ArrowRightLeft
} from 'lucide-react';
import { opdApi, formatWaitDuration, getPriorityBadgeClass, getStageBadgeClass } from './opdApi';
import { useToast } from '../../contexts/ToastContext';

const OPDDoctorQueuesPage: React.FC = () => {
  const { showToast } = useToast();
  const [doctorQueues, setDoctorQueues] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedDocId, setExpandedDocId] = useState<number | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [qRes, optRes] = await Promise.all([
        opdApi.getDoctorQueues({ departmentId: departmentId || undefined, search: search || undefined }),
        opdApi.getAssignmentOptions()
      ]);
      if (qRes.data?.success) {
        const list = qRes.data.data.doctorQueues || [];
        setDoctorQueues(list);
        if (list.length > 0 && expandedDocId === null) {
          const busy = list.find((d: any) => d.assigned_patients > 0);
          if (busy) setExpandedDocId(busy.id);
        }
      }
      if (optRes.data?.success) {
        setDepartments(optRes.data.data.departments || []);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load Active Doctor Queues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [departmentId]);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Stethoscope className="w-4 h-4" />
            Live Physician Queue &amp; Call Status Monitor
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Active Doctor Queue &amp; Calls</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor physician consultation queues, waiting durations, call tokens, and overload alerts. Clinical notes remain restricted to doctors.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Filter by doctor name, department, or specialization..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
        </div>
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
        >
          Apply
        </button>
      </div>

      {/* Doctor Cards / Queue Drill-Down */}
      {loading ? (
        <div className="p-10 text-center text-xs text-muted-foreground bg-card border border-border rounded-2xl">Loading doctor queues...</div>
      ) : doctorQueues.length === 0 ? (
        <div className="p-10 text-center text-xs text-muted-foreground bg-card border border-border rounded-2xl">No doctors match your filter.</div>
      ) : (
        <div className="space-y-4">
          {doctorQueues.map((doc) => {
            const isOpen = expandedDocId === doc.id;
            return (
              <div key={doc.id} className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                <div
                  onClick={() => setExpandedDocId(isOpen ? null : doc.id)}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-muted/20 transition"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                      doc.unavailable ? 'bg-rose-100 text-rose-700' : doc.overloaded ? 'bg-amber-100 text-amber-800' : 'bg-primary/10 text-primary'
                    }`}>
                      {doc.first_name?.[0]}{doc.last_name?.[0]}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-foreground">Dr. {doc.first_name} {doc.last_name}</h3>
                        {doc.unavailable && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {doc.is_on_leave ? 'On Leave' : 'Unavailable'}
                          </span>
                        )}
                        {doc.overloaded && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Overloaded
                          </span>
                        )}
                        {doc.delayed_patients > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            {doc.delayed_patients} Delayed
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {doc.department_name || 'General'} • {doc.specialization} •{' '}
                        {doc.start_time && doc.end_time ? `Shift ${String(doc.start_time).slice(0, 5)}-${String(doc.end_time).slice(0, 5)}` : 'Standard OPD Hours'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="text-center px-2.5">
                      <div className="font-black text-base text-foreground">{doc.assigned_patients}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">Active</div>
                    </div>
                    <div className="text-center px-2.5">
                      <div className="font-black text-base text-sky-600">{doc.waiting_patients}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">Waiting</div>
                    </div>
                    <div className="text-center px-2.5">
                      <div className="font-black text-base text-indigo-600">{doc.in_consultation_patients}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">In Consult</div>
                    </div>
                    <div className="text-center px-2.5">
                      <div className="font-black text-base text-emerald-600">{doc.completed_consultations}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">Done Today</div>
                    </div>
                    <div className="w-28">
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <span>Load</span>
                        <span>{doc.assigned_patients}/{doc.max_active_patients}</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full ${doc.workload_percent >= 90 ? 'bg-red-500' : doc.workload_percent >= 60 ? 'bg-amber-500' : 'bg-teal-500'}`}
                          style={{ width: `${doc.workload_percent}%` }}
                        />
                      </div>
                    </div>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-border bg-muted/10 overflow-x-auto">
                    {doc.active_queue.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted-foreground">
                        No patients currently waiting or in consultation for Dr. {doc.first_name} {doc.last_name}.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-muted/60 text-muted-foreground border-b border-border">
                            <th className="py-2.5 px-4 font-bold">Queue Token</th>
                            <th className="py-2.5 px-4 font-bold">Encounter #</th>
                            <th className="py-2.5 px-4 font-bold">Patient</th>
                            <th className="py-2.5 px-4 font-bold">Priority</th>
                            <th className="py-2.5 px-4 font-bold">Consultation Status</th>
                            <th className="py-2.5 px-4 font-bold">Call Status</th>
                            <th className="py-2.5 px-4 font-bold">Wait Time</th>
                            <th className="py-2.5 px-4 font-bold text-right">Operational Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {doc.active_queue.map((pt: any) => (
                            <tr key={pt.encounter_id} className="hover:bg-muted/30">
                              <td className="py-2.5 px-4 font-mono font-bold text-primary">{pt.queue_token || '—'}</td>
                              <td className="py-2.5 px-4 font-mono">{pt.encounter_number}</td>
                              <td className="py-2.5 px-4 font-bold text-foreground">{pt.first_name} {pt.last_name}</td>
                              <td className="py-2.5 px-4">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${getPriorityBadgeClass(pt.priority)}`}>
                                  {pt.priority}
                                </span>
                              </td>
                              <td className="py-2.5 px-4">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStageBadgeClass(pt.status)}`}>
                                  {String(pt.status || '').replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 capitalize">
                                {pt.call_status || 'waiting'} {pt.consultation_room ? `(${pt.consultation_room})` : ''}
                              </td>
                              <td className="py-2.5 px-4 font-semibold">
                                <span className={`inline-flex items-center gap-1 ${(pt.wait_minutes || 0) > 30 ? 'text-red-600' : ''}`}>
                                  <Clock className="w-3 h-3" /> {formatWaitDuration(pt.wait_minutes)}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <Link
                                  to={`/opd/assignment?encounter_id=${pt.encounter_id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-muted font-semibold"
                                >
                                  <ArrowRightLeft className="w-3 h-3" /> Reassign
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OPDDoctorQueuesPage;
