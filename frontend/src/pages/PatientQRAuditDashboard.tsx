import React, { useEffect, useState } from 'react';
import {
  ShieldCheck, AlertTriangle, ShieldAlert, RefreshCw,
  Search, CheckCircle2, XCircle, Clock, Building
} from 'lucide-react';
import api from '../services/api';

interface MismatchReport {
  id: number;
  scanned_patient_id?: number;
  patient_name?: string;
  mrn?: string;
  department?: string;
  mismatch_details: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  reporter_name?: string;
  resolver_name?: string | null;
  resolution_notes?: string | null;
  created_at: string;
}

interface AuditStats {
  total_scans: number;
  successful_scans: number;
  rejected_scans: number;
  unique_patients_scanned: number;
  total_verifications: number;
  verifications_today?: number;
  total_mismatches: number;
  pending_mismatches?: number;
  active_identities?: number;
  revoked_identities?: number;
  replaced_identities?: number;
  total_wristbands_printed?: number;
  scans_today: number;
  scans_by_department?: Record<string, number>;
  rejections_by_reason?: Record<string, number>;
  mismatch_reports?: MismatchReport[];
}

interface AuditEvent {
  id: number;
  patient_id?: number;
  patient_name?: string | null;
  mrn?: string | null;
  action: string;
  outcome?: string | null;
  status: 'success' | 'rejected' | 'failed';
  department?: string | null;
  user_name?: string | null;
  rejection_reason?: string | null;
  ip_address?: string | null;
  device_id?: string | null;
  created_at: string;
}

const PatientQRAuditDashboard: React.FC = () => {
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'success' | 'rejected'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  const fetchAuditData = async () => {
    try {
      setApiError('');
      const params: Record<string, string | number> = { limit: 100 };
      if (filterStatus !== 'all') params.status = filterStatus;
      if (searchTerm.trim()) params.q = searchTerm.trim();

      const [statsRes, eventsRes] = await Promise.all([
        api.get('/patients/qr/audit-stats'),
        api.get('/patients/qr/audit-events', { params })
      ]);

      if (statsRes.data?.data) {
        setStats(statsRes.data.data);
      }
      if (eventsRes.data?.data?.events) {
        setEvents(eventsRes.data.data.events);
      }
    } catch (err: any) {
      console.error('Unable to load QR audit records:', err);
      setApiError(err.response?.data?.message || 'Unable to load real-time QR audit records from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAuditData();
  }, [filterStatus, searchTerm]);

  // 15-second polling if autoRefresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchAuditData();
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, filterStatus, searchTerm]);

  const handleResolveMismatch = async (reportId: number, nextStatus: 'investigating' | 'resolved') => {
    setResolvingId(reportId);
    try {
      await api.post(`/patients/qr/mismatches/${reportId}/resolve`, {
        status: nextStatus,
        resolution_notes: nextStatus === 'resolved'
          ? 'Reviewed and verified via QR Audit Dashboard'
          : 'Under clinical safety investigation'
      });
      await fetchAuditData();
    } catch (err: any) {
      setApiError(err.response?.data?.message || 'Failed to update mismatch report status.');
    } finally {
      setResolvingId(null);
    }
  };

  const filteredEvents = events;
  const deptEntries = Object.entries(stats?.scans_by_department || {});
  const maxDeptCount = deptEntries.length > 0 ? Math.max(...deptEntries.map(([, c]) => Number(c))) : 0;
  const rejectionEntries = Object.entries(stats?.rejections_by_reason || {});

  const successRate = stats && stats.total_scans > 0
    ? Math.round((stats.successful_scans / stats.total_scans) * 100)
    : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Header Banner */}
      <div className="bg-[#123B5D] text-white p-6 sm:p-8 rounded-2xl shadow-sm border border-[#173E5B] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-400 text-xs font-black uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Hospital Clinical Safety &amp; Cryptographic Governance
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1">
            Patient QR Identity Audit &amp; Safety Monitor
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm max-w-2xl mt-1 leading-relaxed">
            Real-time compliance monitoring for two-identifier patient verification, cryptographic wristband authentication, hardware scanners, and identity mismatch incidents across all hospital wards.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
              autoRefresh
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{autoRefresh ? 'Live Stream: 15s' : 'Live Stream: Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setLoading(true); void fetchAuditData(); }}
            disabled={loading}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-black rounded-xl shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {/* Scans Today */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Scans Today</span>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {stats ? stats.scans_today : '—'}
          </div>
          <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
            {stats ? `${stats.total_scans} total scans recorded` : 'Loading telemetry...'}
          </span>
        </div>

        {/* Success Rate */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Scan Auth Rate</span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
            {successRate !== null ? `${successRate}%` : '—'}
          </div>
          <span className="text-[11px] text-slate-400 font-medium">
            {stats?.successful_scans ?? 0} verified scans ({stats?.unique_patients_scanned ?? 0} patients)
          </span>
        </div>

        {/* Rejections */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Rejections</span>
          <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
            {stats?.rejected_scans ?? 0}
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">Revoked / Expired / Invalid</span>
        </div>

        {/* Two-Identifier Verifications */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">2-ID Verifications</span>
          <div className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400">
            {stats?.total_verifications ?? 0}
          </div>
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
            {stats?.verifications_today ?? 0} confirmed today
          </span>
        </div>

        {/* Identity Mismatches */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-rose-300 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 shadow-sm space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Mismatch Incidents
          </span>
          <div className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400">
            {stats?.total_mismatches ?? 0}
          </div>
          <span className="text-[11px] text-rose-700 dark:text-rose-300 font-bold">
            {stats?.pending_mismatches ?? 0} pending review
          </span>
        </div>
      </div>

      {/* Live PostgreSQL Registry Telemetry Strip */}
      {apiError && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
          <span>{apiError}</span>
          <button type="button" onClick={() => void fetchAuditData()} className="underline font-bold shrink-0">Retry</button>
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <span className="text-slate-400 font-semibold block">Active QR Identities</span>
            <span className="text-base font-black text-slate-900 dark:text-white">{stats.active_identities ?? 0}</span>
          </div>
          <div>
            <span className="text-slate-400 font-semibold block">Revoked / Replaced</span>
            <span className="text-base font-black text-slate-900 dark:text-white">
              {(stats.revoked_identities ?? 0) + (stats.replaced_identities ?? 0)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 font-semibold block">Wristbands Printed</span>
            <span className="text-base font-black text-slate-900 dark:text-white">{stats.total_wristbands_printed ?? 0}</span>
          </div>
          <div>
            <span className="text-slate-400 font-semibold block">Audit Log Entries</span>
            <span className="text-base font-black text-slate-900 dark:text-white">{stats.total_scans + (stats.rejected_scans >= 0 ? 0 : 0)} scans / {stats.scans_by_department ? Object.keys(stats.scans_by_department).length : 0} depts</span>
          </div>
        </div>
      )}

      {/* Breakdowns: Department Usage & Rejection Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Scans By Department */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Building className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Scans by Clinical Department
            </h3>
            <span className="text-xs text-slate-400 font-bold">Live DB Activity</span>
          </div>

          {deptEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No department QR scans recorded yet in PostgreSQL.
            </div>
          ) : (
            <div className="space-y-3">
              {deptEntries.map(([dept, count]) => {
                const pct = maxDeptCount > 0 ? Math.round((Number(count) / maxDeptCount) * 100) : 0;
                return (
                  <div key={dept} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>{dept}</span>
                      <span className="font-mono">{count} scans</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rejection Diagnostics */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              Rejection Analysis &amp; Security Blocks
            </h3>
            <span className="text-xs text-slate-400 font-bold">Enforcement Details</span>
          </div>

          {rejectionEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Zero rejected or suspicious QR scan attempts recorded.
            </div>
          ) : (
            <div className="space-y-3">
              {rejectionEntries.map(([reason, count]) => (
                <div key={reason} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{reason}</span>
                  <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 shrink-0">
                    {count} blocked
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mismatch Reports Triage Table (from patient_qr_mismatch_reports) */}
      {stats?.mismatch_reports && stats.mismatch_reports.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900/50 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-rose-100 dark:border-rose-900/40 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
            <h3 className="text-sm font-black text-rose-900 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Identity Mismatch Safety Escalations ({stats.mismatch_reports.length})
            </h3>
            <span className="text-xs font-bold text-rose-600 dark:text-rose-300">
              {stats.pending_mismatches ?? 0} pending action
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.mismatch_reports.map((rep) => (
              <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-white">{rep.patient_name}</span>
                    <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">{rep.mrn}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {rep.department || 'Clinical'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      rep.status === 'resolved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : rep.status === 'investigating'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {rep.status}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{rep.mismatch_details}</p>
                  <p className="text-[11px] text-slate-400">
                    Reported by {rep.reporter_name} • {new Date(rep.created_at).toLocaleString()}
                    {rep.resolver_name ? ` • Resolved by ${rep.resolver_name}` : ''}
                  </p>
                </div>
                {rep.status !== 'resolved' && rep.status !== 'dismissed' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {rep.status === 'pending' && (
                      <button
                        type="button"
                        disabled={resolvingId === rep.id}
                        onClick={() => void handleResolveMismatch(rep.id, 'investigating')}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 font-bold hover:bg-amber-50 disabled:opacity-50"
                      >
                        Investigate
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={resolvingId === rep.id}
                      onClick={() => void handleResolveMismatch(rep.id, 'resolved')}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold disabled:opacity-50"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Audited Access Logs Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Table Controls Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Live QR Access Audit Trail
            </h3>
            <span className="text-xs font-bold text-slate-400 font-mono">
              ({filteredEvents.length} events)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter buttons */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1">
              {(['all', 'success', 'rejected'] as const).map(status => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition ${
                    filterStatus === status
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search MRN, staff, department..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        {/* Table Body */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-black uppercase text-[10px] tracking-wider border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Patient &amp; MRN</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Audited Action</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Issuing Staff / Device</th>
                <th className="py-3 px-4">Diagnostic / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                    No matching QR identity audit records found.
                  </td>
                </tr>
              ) : (
                filteredEvents.map(evt => (
                  <tr key={evt.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/40 transition">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(evt.created_at).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{evt.patient_name || 'Unlinked Token / Probe'}</div>
                      <div className="font-mono text-[10px] text-teal-600 dark:text-teal-400">{evt.mrn || '—'}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                      {evt.department || 'Registration / Registry'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] capitalize">
                      {evt.action.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4">
                      {evt.status === 'success' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          <CheckCircle2 className="w-3 h-3" /> Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                          <XCircle className="w-3 h-3" /> Rejected
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      <div>{evt.user_name || 'Hospital System'}</div>
                      {evt.device_id && <div className="text-[10px] font-mono text-slate-400">Dev: {evt.device_id}</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                      {evt.rejection_reason || (evt.action === 'issued' ? 'Cryptographic v1 token issued' : evt.action === 'retrieved' ? 'Active ID card retrieved' : 'Cryptographic verification passed')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default PatientQRAuditDashboard;
