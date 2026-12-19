import React, { useEffect, useState } from 'react';
import { Calendar, Search, RefreshCw, ShieldAlert } from 'lucide-react';
import { opdApi } from './opdApi';
import { useToast } from '../../contexts/ToastContext';
import { TablePagination, useClientPagination } from '../../components/common/TablePagination';
import { useRoleAccess } from '../../hooks/useRoleAccess';

const OPDDoctorAvailabilityPage: React.FC = () => {
  const { showToast } = useToast();
  const { can } = useRoleAccess();
  const [doctors, setDoctors] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [toggleTarget, setToggleTarget] = useState<any>(null);
  const [toggleReason, setToggleReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAvailability = async () => {
    try {
      setLoading(true);
      const [availRes, optRes] = await Promise.all([
        opdApi.getDoctorAvailability({
          departmentId: departmentId || undefined,
          search: search || undefined,
          status: statusFilter || undefined
        }),
        opdApi.getAssignmentOptions()
      ]);
      if (availRes.data?.success) setDoctors(availRes.data.data.doctors || []);
      if (optRes.data?.success) setDepartments(optRes.data.data.departments || []);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load Doctor Availability');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAvailability();
  }, [departmentId, statusFilter]);

  const { page, setPage, limit, setLimit, totalItems, paginatedItems } = useClientPagination(doctors, 15);

  const confirmToggleAvailability = async () => {
    if (!toggleTarget) return;
    try {
      setSaving(true);
      const res = await opdApi.toggleDoctorAvailability(
        toggleTarget.id,
        !toggleTarget.is_available,
        toggleReason.trim() || undefined
      );
      if (res.data?.success) {
        showToast('success', res.data.message);
        setToggleTarget(null);
        setToggleReason('');
        await loadAvailability();
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Unable to update operational availability');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Calendar className="w-4 h-4" />
            Integrated Doctor Roster, Leave &amp; Workload Safety Monitor
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Doctor Availability</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Verify physician working schedules, approved leave status, and active caseloads before OPD assignment. Account and credential records remain protected.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAvailability}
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
            onKeyDown={(e) => e.key === 'Enter' && loadAvailability()}
            placeholder="Search doctor name, specialization, or department..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
        </div>
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Availability States</option>
          <option value="Available">Available</option>
          <option value="Busy">Busy</option>
          <option value="At Capacity">At Capacity</option>
          <option value="On Leave">On Leave</option>
          <option value="Unavailable">Unavailable</option>
        </select>
        <button
          type="button"
          onClick={loadAvailability}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
        >
          Filter
        </button>
      </div>

      {/* Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-4 font-bold">Doctor</th>
                <th className="py-3 px-4 font-bold">Department &amp; Specialization</th>
                <th className="py-3 px-4 font-bold">Working Days &amp; Hours</th>
                <th className="py-3 px-4 font-bold">Leave Status</th>
                <th className="py-3 px-4 font-bold">Availability</th>
                <th className="py-3 px-4 font-bold">Active Load / Max</th>
                <th className="py-3 px-4 font-bold text-right">Operational Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={7} className="py-10 text-center text-muted-foreground">Loading physician availability...</td></tr>
              ) : paginatedItems.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-muted-foreground">No matching physicians found.</td></tr>
              ) : (
                paginatedItems.map((doc) => {
                  const pct = doc.max_workload > 0 ? Math.min(100, Math.round((doc.current_workload / doc.max_workload) * 100)) : 0;
                  return (
                    <tr key={doc.id} className="hover:bg-muted/30">
                      <td className="py-3 px-4 font-bold text-foreground">
                        Dr. {doc.first_name} {doc.last_name}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{doc.department_name || 'Unassigned'}</div>
                        <div className="text-[11px] text-muted-foreground">{doc.specialization}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div>{doc.working_days}</div>
                        <div className="text-[11px] text-muted-foreground">{doc.working_hours}</div>
                      </td>
                      <td className="py-3 px-4">
                        {doc.approved_leave ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            On Approved Leave
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Active Schedule</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          doc.availability_label === 'Available'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : doc.availability_label === 'Busy'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          {doc.availability_label}
                        </span>
                      </td>
                      <td className="py-3 px-4 w-40">
                        <div className="flex justify-between text-[11px] font-bold mb-1">
                          <span>{doc.current_workload} pts</span>
                          <span className="text-muted-foreground">Max {doc.max_workload}</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 60 ? 'bg-amber-500' : 'bg-teal-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {can('opd_coordinator:assign') && (
                          <button
                            type="button"
                            disabled={!doc.user_active || doc.approved_leave}
                            onClick={() => setToggleTarget(doc)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              doc.is_available
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {doc.is_available ? 'Mark Unavailable' : 'Mark Available'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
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
          itemLabel="doctors"
        />
      </div>

      {/* Confirmation Dialog */}
      {toggleTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-primary" />
              <h3 className="text-base font-extrabold text-foreground">Confirm Operational Availability Change</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Change OPD assignment availability for <span className="font-bold text-foreground">Dr. {toggleTarget.first_name} {toggleTarget.last_name}</span> to{' '}
              <span className="font-bold">{toggleTarget.is_available ? 'Unavailable' : 'Available'}</span>? This action is audited.
            </p>
            <input
              type="text"
              value={toggleReason}
              onChange={(e) => setToggleReason(e.target.value)}
              placeholder="Optional reason (e.g., called to emergency theater)..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setToggleTarget(null)}
                className="px-4 py-2 rounded-xl border border-border bg-background text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmToggleAvailability}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold cursor-pointer"
              >
                {saving ? 'Updating...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OPDDoctorAvailabilityPage;
