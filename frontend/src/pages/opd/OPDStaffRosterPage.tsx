import React, { useEffect, useState } from 'react';
import { Clock, RefreshCw, AlertTriangle, Users, Building2 } from 'lucide-react';
import { opdApi } from './opdApi';
import { useToast } from '../../contexts/ToastContext';
import { TablePagination, useClientPagination } from '../../components/common/TablePagination';

const OPDStaffRosterPage: React.FC = () => {
  const { showToast } = useToast();
  const [view, setView] = useState<'daily' | 'weekly'>('daily');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<any[]>([]);

  const [roster, setRoster] = useState<any[]>([]);
  const [coverage, setCoverage] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [shortages, setShortages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRoster = async () => {
    try {
      setLoading(true);
      const [rosterRes, optRes] = await Promise.all([
        opdApi.getStaffRoster({ view, date, departmentId: departmentId || undefined }),
        departments.length === 0 ? opdApi.getAssignmentOptions() : Promise.resolve(null)
      ]);
      if (rosterRes.data?.success) {
        const d = rosterRes.data.data;
        setRoster(d.roster || []);
        setCoverage(d.departmentCoverage || []);
        setConflicts(d.conflictAlerts || []);
        setShortages(d.shortageAlerts || []);
      }
      if (optRes?.data?.success) {
        setDepartments(optRes.data.data.departments || []);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load staff roster');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [view, date, departmentId]);

  const { page, setPage, limit, setLimit, totalItems, paginatedItems } = useClientPagination(roster, 15);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Clock className="w-4 h-4" />
            Daily &amp; Weekly OPD Staffing and Coverage Monitor
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Staff Shifts &amp; Roster</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track assigned staff shifts, attendance/duty status, approved leave, shift conflicts, and department coverage gaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setView('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${view === 'daily' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
            >
              Daily Roster
            </button>
            <button
              type="button"
              onClick={() => setView('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${view === 'weekly' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
            >
              Weekly Roster
            </button>
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button
            type="button"
            onClick={loadRoster}
            className="p-2 rounded-xl border border-border bg-background hover:bg-muted cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Conflict & Shortage Alerts */}
      {(conflicts.length > 0 || shortages.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {conflicts.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5 text-xs">
              <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Shift Conflict Alerts ({conflicts.length})
              </div>
              {conflicts.map((c, i) => (
                <div key={i} className="text-amber-800 dark:text-amber-300">• {c.message}</div>
              ))}
            </div>
          )}
          {shortages.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-1.5 text-xs">
              <div className="font-extrabold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-rose-600" /> Department Coverage / Shortage Alerts ({shortages.length})
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1">
                {shortages.map((s, i) => (
                  <div key={i} className="text-rose-800 dark:text-rose-300">• {s.message}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Department Coverage Cards */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-3">
          <Building2 className="w-4 h-4 text-primary" /> Department Doctor &amp; Nurse Coverage Overview
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {coverage.map((c) => (
            <div key={c.department_id} className="p-3 rounded-xl border border-border bg-muted/20 text-xs">
              <div className="font-bold text-foreground truncate">{c.department_name}</div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Avail Doctors:</span>
                <span className={`font-extrabold ${c.available_doctors === 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {c.available_doctors}/{c.total_doctors}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Nurses:</span>
                <span className="font-bold">{c.total_nurses}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Shifts Logged:</span>
                <span className="font-bold">{c.scheduled_shifts_today}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Shift Roster Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-4 font-bold">Date</th>
                <th className="py-3 px-4 font-bold">Staff Name</th>
                <th className="py-3 px-4 font-bold">Role</th>
                <th className="py-3 px-4 font-bold">Department</th>
                <th className="py-3 px-4 font-bold">Assigned Shift</th>
                <th className="py-3 px-4 font-bold">Hours</th>
                <th className="py-3 px-4 font-bold">Duty / Attendance</th>
                <th className="py-3 px-4 font-bold">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">Loading shifts...</td></tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    No explicit shift records logged for {date} ({view} view). Department doctor availability remains tracked above.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4 font-mono">{String(row.shift_date).slice(0, 10)}</td>
                    <td className="py-3 px-4 font-bold text-foreground">{row.staff_name}</td>
                    <td className="py-3 px-4 capitalize">{String(row.staff_role || '').replace('_', ' ')}</td>
                    <td className="py-3 px-4">{row.department_name || 'General'}</td>
                    <td className="py-3 px-4 capitalize">{row.shift_type || 'Standard'}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {String(row.start_time || '').slice(0, 5)} – {String(row.end_time || '').slice(0, 5)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
                        row.approved_leave
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : row.is_on_duty
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}>
                        {row.approved_leave ? 'Approved Leave' : row.is_on_duty ? 'On Duty' : row.status || 'Scheduled'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={row.is_available && !row.approved_leave ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {row.is_available && !row.approved_leave ? 'Available' : 'Unavailable'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          limit={limit}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="shift entries"
        />
      </div>
    </div>
  );
};

export default OPDStaffRosterPage;
