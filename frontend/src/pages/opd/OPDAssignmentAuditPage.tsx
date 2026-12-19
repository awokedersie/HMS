import React, { useEffect, useState } from 'react';
import { Shield, Search, Download, RefreshCw, Lock } from 'lucide-react';
import { opdApi, formatDateTime, downloadAuthorizedExport } from './opdApi';
import { TablePagination } from '../../components/common/TablePagination';
import { useToast } from '../../contexts/ToastContext';

const OPDAssignmentAuditPage: React.FC = () => {
  const { showToast } = useToast();
  const [records, setRecords] = useState<any[]>([]);
  const [securityEvents, setSecurityEvents] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [actionType, setActionType] = useState('');

  const loadFilters = async () => {
    try {
      const res = await opdApi.getAssignmentOptions();
      if (res.data?.success) {
        setDepartments(res.data.data.departments || []);
        setDoctors(res.data.data.allDoctors || []);
      }
    } catch {}
  };

  const loadAudit = async (page = pagination.page, limit = pagination.limit) => {
    try {
      setLoading(true);
      const res = await opdApi.getAssignmentAudit({
        search: search || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        departmentId: departmentId || undefined,
        doctorId: doctorId || undefined,
        actionType: actionType || undefined,
        page,
        limit
      });
      if (res.data?.success) {
        setRecords(res.data.data.records || []);
        setSecurityEvents(res.data.data.securityAuditEvents || []);
        setPagination(res.data.data.pagination || { page, limit, total: 0, totalPages: 1 });
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load assignment audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFilters();
  }, []);

  useEffect(() => {
    loadAudit(1, pagination.limit);
  }, [startDate, endDate, departmentId, doctorId, actionType]);

  const handleExport = async () => {
    try {
      await downloadAuthorizedExport(
        '/opd-coordinator/assignment-audit/export',
        {},
        `akeh-opd-assignment-audit-${new Date().toISOString().slice(0, 10)}.csv`
      );
      showToast('success', 'Assignment audit CSV downloaded');
    } catch {
      showToast('error', 'Failed to export assignment audit');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Shield className="w-4 h-4" />
            Immutable Operational &amp; Security Audit Trail
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Assignment Audit</h1>
          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-600" />
            Read-only audit log of all patient department/doctor assignments, reassignments, and OPD Coordinator operational events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
          <button
            type="button"
            onClick={() => loadAudit(pagination.page, pagination.limit)}
            className="p-2 rounded-xl border border-border bg-background hover:bg-muted cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadAudit(1, pagination.limit)}
            placeholder="Search patient, ID, encounter #, or reason..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
        </div>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          title="Start Date"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          title="End Date"
        />
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select
          value={doctorId}
          onChange={(e) => setDoctorId(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Doctors</option>
          {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.first_name} {d.last_name}</option>)}
        </select>
        <div className="flex gap-2">
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="flex-1 px-2.5 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Actions</option>
            <option value="assigned">Assigned</option>
            <option value="reassigned">Reassigned</option>
          </select>
          <button
            type="button"
            onClick={() => loadAudit(1, pagination.limit)}
            className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
          >
            Go
          </button>
        </div>
      </div>

      {/* Assignment History Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-3.5 font-bold">Date &amp; Time</th>
                <th className="py-3 px-3.5 font-bold">Patient (ID)</th>
                <th className="py-3 px-3.5 font-bold">Encounter #</th>
                <th className="py-3 px-3.5 font-bold">Action</th>
                <th className="py-3 px-3.5 font-bold">Previous Dept / Doctor</th>
                <th className="py-3 px-3.5 font-bold">New Dept / Doctor</th>
                <th className="py-3 px-3.5 font-bold">Reason</th>
                <th className="py-3 px-3.5 font-bold">Assigned By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">Loading audit history...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">No assignment audit entries found.</td></tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3.5 whitespace-nowrap text-muted-foreground">{formatDateTime(r.performed_at)}</td>
                    <td className="py-3 px-3.5 font-bold text-foreground">
                      {r.patient_name} <span className="font-mono text-muted-foreground font-normal">(#{r.patient_id})</span>
                    </td>
                    <td className="py-3 px-3.5 font-mono">{r.encounter_number}</td>
                    <td className="py-3 px-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        r.action === 'reassigned'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-teal-50 text-teal-700 border-teal-200'
                      }`}>
                        {r.action}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-muted-foreground">
                      <div>{r.from_department_name || '—'}</div>
                      <div className="text-[11px]">{r.from_doctor_name ? `Dr. ${r.from_doctor_name}` : '—'}</div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-foreground">{r.to_department_name || '—'}</div>
                      <div className="text-[11px] text-primary font-semibold">
                        {r.to_doctor_name ? `Dr. ${r.to_doctor_name}` : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 max-w-[200px] text-muted-foreground">{r.reason || '—'}</td>
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-foreground">{r.assigned_by_name}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">{r.assigned_by_role || ''}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={pagination.page}
          limit={pagination.limit}
          totalItems={pagination.total}
          onPageChange={(p) => loadAudit(p, pagination.limit)}
          onLimitChange={(l) => loadAudit(1, l)}
          itemLabel="audit records"
        />
      </div>

      {/* Integrated OPD Security Audit Logs */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-foreground">Integrated OPD Security Audit Events</h2>
          <span className="text-[11px] text-muted-foreground">Latest 25 immutable events (`opd_audit_logs`)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 text-muted-foreground border-b border-border">
                <th className="py-2.5 px-4 font-bold">Timestamp</th>
                <th className="py-2.5 px-4 font-bold">Actor</th>
                <th className="py-2.5 px-4 font-bold">Action</th>
                <th className="py-2.5 px-4 font-bold">Entity</th>
                <th className="py-2.5 px-4 font-bold">Reason</th>
                <th className="py-2.5 px-4 font-bold">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {securityEvents.map((ev) => (
                <tr key={ev.id} className="hover:bg-muted/20">
                  <td className="py-2.5 px-4 whitespace-nowrap text-muted-foreground">{formatDateTime(ev.created_at)}</td>
                  <td className="py-2.5 px-4 font-semibold">{ev.actor_name}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] font-bold text-primary">{ev.action}</td>
                  <td className="py-2.5 px-4 font-mono">{ev.entity_type} #{ev.entity_id}</td>
                  <td className="py-2.5 px-4 text-muted-foreground">{ev.reason || '—'}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground">{ev.ip_address || '—'}</td>
                </tr>
              ))}
              {securityEvents.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No OPD security events recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default OPDAssignmentAuditPage;
