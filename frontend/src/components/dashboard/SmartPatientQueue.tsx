import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Radio,
  Search,
  RefreshCw,
  ArrowRight,
  Clock,
  X,
  Eye,
} from 'lucide-react';

export interface SmartQueueRow {
  id: number | string;
  queue_token?: string;
  token_number?: number | string;
  patient_id?: number;
  patient_name?: string;
  department_name?: string;
  priority?: string;
  wait_time_minutes?: number;
  created_at?: string;
  status?: string;
  doctor_name?: string;
  consultation_room?: string;
}

interface SmartPatientQueueProps {
  queue: SmartQueueRow[];
  loading?: boolean;
  onRefresh: () => void;
}

export const SmartPatientQueue: React.FC<SmartPatientQueueProps> = ({
  queue,
  loading = false,
  onRefresh,
}) => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [selectedRow, setSelectedRow] = useState<SmartQueueRow | null>(null);

  const departments = useMemo(() => {
    const set = new Set<string>();
    queue.forEach((item) => {
      if (item.department_name) set.add(item.department_name);
    });
    return Array.from(set).sort();
  }, [queue]);

  const filteredQueue = useMemo(() => {
    return queue.filter((row) => {
      const term = search.trim().toLowerCase();
      const matchesSearch =
        !term ||
        (row.patient_name || '').toLowerCase().includes(term) ||
        (row.queue_token || '').toLowerCase().includes(term) ||
        String(row.patient_id || '').includes(term) ||
        (row.department_name || '').toLowerCase().includes(term);

      const matchesDept = !deptFilter || row.department_name === deptFilter;

      const normPriority = (row.priority || 'normal').toLowerCase();
      const matchesPriority =
        !priorityFilter ||
        (priorityFilter === 'critical' && (normPriority === 'critical' || normPriority === 'emergency')) ||
        (priorityFilter === 'urgent' && normPriority === 'urgent') ||
        (priorityFilter === 'normal' && (normPriority === 'normal' || normPriority === 'routine'));

      return matchesSearch && matchesDept && matchesPriority;
    });
  }, [queue, search, deptFilter, priorityFilter]);

  const getPriorityBadge = (priority?: string) => {
    const p = (priority || 'normal').toLowerCase();
    if (p === 'emergency' || p === 'critical') {
      return {
        label: 'CRITICAL',
        cls: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
      };
    }
    if (p === 'urgent') {
      return {
        label: 'URGENT',
        cls: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
      };
    }
    return {
      label: 'NORMAL',
      cls: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    };
  };

  const getWaitMinutes = (row: SmartQueueRow) => {
    if (typeof row.wait_time_minutes === 'number') return `${row.wait_time_minutes} min`;
    if (row.created_at) {
      const mins = Math.max(1, Math.round((Date.now() - new Date(row.created_at).getTime()) / 60000));
      return `${mins} min`;
    }
    return '—';
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 shadow-[0_1px_3px_rgba(18,59,93,0.05)] flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-navy-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0D9488]/10 border border-[#0D9488]/20 flex items-center justify-center text-[#0D9488] shrink-0">
            <Radio className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-white flex items-center gap-2">
              <span>Smart Patient Queue</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF2F8] dark:bg-navy-800 text-[#123B5D] dark:text-cyan-300 font-mono">
                {filteredQueue.length}
              </span>
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
              Reception → Billing → Triage → Vitals → OPD → Consultation
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh queue"
            className="p-2 rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-[#F4F7FA] dark:bg-navy-800 hover:bg-[#EAF2F8] text-[#123B5D] dark:text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/queue-management')}
            className="text-xs font-semibold text-[#0D9488] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-navy-800 bg-[#F4F7FA]/60 dark:bg-navy-950/40 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search token or patient..."
            className="h-9 w-full rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-white dark:bg-navy-900 pl-8 pr-3 text-xs text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-white dark:bg-navy-900 px-2.5 text-xs text-[#1E293B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
          aria-label="Filter by department"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-white dark:bg-navy-900 px-2.5 text-xs text-[#1E293B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
          aria-label="Filter by priority"
        >
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="urgent">Urgent</option>
          <option value="normal">Normal</option>
        </select>
      </div>

      {/* Responsive Table / Cards */}
      <div className="flex-1 overflow-x-auto">
        {loading ? (
          <div className="p-4 space-y-2.5 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 rounded-xl bg-[#F4F7FA] dark:bg-navy-950" />
            ))}
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <Radio className="w-8 h-8 text-[#94A3B8] mx-auto mb-2 opacity-60" />
            <p className="text-xs font-semibold text-[#1E293B] dark:text-white">
              No patients matching queue filters
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              Patients appear after reception intake & triage check-in.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F4F7FA] dark:bg-navy-950/60 border-b border-[#E2E8F0] dark:border-navy-800 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-2.5">Queue #</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5 hidden sm:table-cell">Department</th>
                <th className="px-4 py-2.5 hidden lg:table-cell">Assigned Doctor</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5 hidden md:table-cell">Wait Time</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-navy-800">
              {filteredQueue.slice(0, 8).map((row) => {
                const badge = getPriorityBadge(row.priority);
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedRow(row)}
                    className="hover:bg-[#EAF2F8]/60 dark:hover:bg-navy-800/50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-[#123B5D] dark:text-cyan-300 whitespace-nowrap">
                      {row.queue_token || `#${row.token_number || row.id}`}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1E293B] dark:text-white truncate max-w-[180px]">
                        {row.patient_name || `Patient #${row.patient_id ?? '—'}`}
                      </div>
                      <div className="text-[10px] font-mono text-[#64748B]">
                        {row.patient_id ? `MRN-${row.patient_id}` : 'Walk-in'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#64748B] dark:text-slate-300 hidden sm:table-cell truncate max-w-[160px]">
                      {row.department_name || 'OPD'}
                    </td>
                    <td className="px-4 py-3 text-[#1E293B] dark:text-slate-300 hidden lg:table-cell truncate max-w-[160px]">
                      {row.doctor_name || 'OPD Pool'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#64748B] font-mono hidden md:table-cell whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {getWaitMinutes(row)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#F4F7FA] dark:bg-navy-800 text-[#123B5D] dark:text-slate-200 border border-[#E2E8F0] dark:border-navy-700 capitalize">
                        {(row.status || 'waiting').replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Queue Details Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-700 rounded-2xl shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-navy-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                  Queue Token Details
                </span>
                <h4 className="text-base font-bold text-[#123B5D] dark:text-white font-mono">
                  {selectedRow.queue_token || `#${selectedRow.token_number || selectedRow.id}`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Patient</span>
                <span className="font-semibold text-[#1E293B] dark:text-white">
                  {selectedRow.patient_name || `Patient #${selectedRow.patient_id ?? '—'}`}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Department</span>
                <span className="font-semibold text-[#1E293B] dark:text-white">
                  {selectedRow.department_name || 'General OPD'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Priority</span>
                <span className="font-semibold capitalize text-[#1E293B] dark:text-white">
                  {selectedRow.priority || 'Normal'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Wait Time</span>
                <span className="font-mono font-semibold text-[#1E293B] dark:text-white">
                  {getWaitMinutes(selectedRow)}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Assigned Doctor</span>
                <span className="font-semibold text-[#1E293B] dark:text-white">
                  {selectedRow.doctor_name || 'OPD Assignment Pending'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[10px] uppercase font-bold">Room / Status</span>
                <span className="font-semibold capitalize text-[#1E293B] dark:text-white">
                  {(selectedRow.status || 'waiting').replace(/_/g, ' ')}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-navy-800">
              {selectedRow.patient_id && (
                <button
                  type="button"
                  onClick={() => {
                    const pid = selectedRow.patient_id;
                    setSelectedRow(null);
                    navigate(`/patients/${pid}`);
                  }}
                  className="btn-enterprise-secondary"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Patient Profile</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedRow(null);
                  navigate('/queue-management');
                }}
                className="btn-enterprise-primary"
              >
                <span>Open Queue Center</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SmartPatientQueue;
