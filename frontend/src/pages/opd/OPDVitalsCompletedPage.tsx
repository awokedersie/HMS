import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Search, RefreshCw, UserCheck, Eye, X, HeartPulse, Clock, History
} from 'lucide-react';
import { opdApi, formatWaitDuration, formatDateTime, getPriorityBadgeClass } from './opdApi';
import { TablePagination } from '../../components/common/TablePagination';
import { useToast } from '../../contexts/ToastContext';

const OPDVitalsCompletedPage: React.FC = () => {
  const { showToast } = useToast();
  const [encounters, setEncounters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const [detailEnc, setDetailEnc] = useState<any>(null);
  const [prevVisits, setPrevVisits] = useState<any[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(false);

  const loadQueue = async (page = pagination.page, limit = pagination.limit) => {
    try {
      setLoading(true);
      const res = await opdApi.getVitalsCompletedQueue({
        search: search || undefined,
        priority: priority || undefined,
        page,
        limit
      });
      if (res.data?.success) {
        setEncounters(res.data.data.encounters || []);
        setPagination(res.data.data.pagination || { page, limit, total: 0, totalPages: 1 });
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load Vitals Completed Queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue(1, pagination.limit);
  }, [priority]);

  const openDetails = async (enc: any) => {
    setDetailEnc(enc);
    setPrevVisits([]);
    try {
      setVisitsLoading(true);
      const res = await opdApi.getPreviousVisits(enc.patient_id);
      if (res.data?.success) {
        setPrevVisits(res.data.data.visits || []);
      }
    } catch {} finally {
      setVisitsLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <ShieldCheck className="w-4 h-4" />
            Nurse Triage &amp; Vitals Completed — Ready for Department &amp; Doctor Allocation
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Vitals Completed Queue</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Routine patients who passed clinical triage and vitals screening. Clinical vitals and priorities are read-only.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadQueue(pagination.page, pagination.limit)}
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
            onKeyDown={(e) => e.key === 'Enter' && loadQueue(1, pagination.limit)}
            placeholder="Search by patient name, ID, or encounter number..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Routine Priorities</option>
          <option value="urgent">Urgent Only</option>
          <option value="normal">Normal / Routine</option>
        </select>
        <button
          type="button"
          onClick={() => loadQueue(1, pagination.limit)}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
        >
          Search
        </button>
      </div>

      {/* Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-3.5 font-bold">Patient &amp; Encounter</th>
                <th className="py-3 px-3.5 font-bold">Chief Complaint &amp; Triage</th>
                <th className="py-3 px-3.5 font-bold">Priority</th>
                <th className="py-3 px-3.5 font-bold">BP / Pulse / Temp</th>
                <th className="py-3 px-3.5 font-bold">RR / SpO₂</th>
                <th className="py-3 px-3.5 font-bold">Wt / Ht / BMI</th>
                <th className="py-3 px-3.5 font-bold">Vitals Completed</th>
                <th className="py-3 px-3.5 font-bold">Waiting</th>
                <th className="py-3 px-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">Loading vitals-completed patients...</td></tr>
              ) : encounters.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">No routine patients waiting for OPD assignment right now.</td></tr>
              ) : (
                encounters.map((enc) => (
                  <tr key={enc.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-foreground">{enc.first_name} {enc.last_name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        PID #{enc.patient_id} • {enc.encounter_number}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 max-w-[220px]">
                      <div className="font-semibold text-foreground truncate">{enc.chief_complaint || 'No complaint recorded'}</div>
                      {enc.triage_notes && (
                        <div className="text-[11px] text-muted-foreground truncate">{enc.triage_notes}</div>
                      )}
                    </td>
                    <td className="py-3 px-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${getPriorityBadgeClass(enc.triage_priority)}`}>
                        {enc.triage_priority}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="font-semibold">
                        {enc.blood_pressure_systolic && enc.blood_pressure_diastolic
                          ? `${enc.blood_pressure_systolic}/${enc.blood_pressure_diastolic} mmHg`
                          : 'BP: —'}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Pulse: {enc.heart_rate ? `${enc.heart_rate} bpm` : '—'} • Temp: {enc.temperature ? `${enc.temperature}°C` : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div>RR: {enc.respiratory_rate ? `${enc.respiratory_rate}/min` : '—'}</div>
                      <div className="text-[11px] text-muted-foreground">
                        SpO₂: {enc.oxygen_saturation ? `${enc.oxygen_saturation}%` : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div>{enc.weight ? `${enc.weight} kg` : '—'} / {enc.height ? `${enc.height} cm` : '—'}</div>
                      <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                        BMI: {enc.bmi || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 text-muted-foreground whitespace-nowrap">
                      {formatDateTime(enc.vitals_completed_at)}
                    </td>
                    <td className="py-3 px-3.5 font-bold whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 ${(enc.wait_minutes || 0) > 25 ? 'text-red-600' : 'text-foreground'}`}>
                        <Clock className="w-3 h-3" /> {formatWaitDuration(enc.wait_minutes)}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openDetails(enc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Details
                      </button>
                      <Link
                        to={`/opd/assignment?encounter_id=${enc.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-bold"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Assign
                      </Link>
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
          onPageChange={(p) => loadQueue(p, pagination.limit)}
          onLimitChange={(l) => loadQueue(1, l)}
          itemLabel="patients ready for assignment"
        />
      </div>

      {/* Patient Triage, Vitals & Previous Visits Drawer Modal (Read-Only) */}
      {detailEnc && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-teal-600" />
                <div>
                  <h3 className="text-base font-extrabold text-foreground">
                    {detailEnc.first_name} {detailEnc.last_name} — Read-Only Clinical Handoff Summary
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Encounter {detailEnc.encounter_number} • PID #{detailEnc.patient_id}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setDetailEnc(null)} className="p-1.5 rounded-lg hover:bg-muted cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-muted-foreground">Blood Pressure</div>
                  <div className="text-sm font-black mt-0.5">
                    {detailEnc.blood_pressure_systolic && detailEnc.blood_pressure_diastolic
                      ? `${detailEnc.blood_pressure_systolic}/${detailEnc.blood_pressure_diastolic} mmHg`
                      : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-muted-foreground">Temperature</div>
                  <div className="text-sm font-black mt-0.5">{detailEnc.temperature ? `${detailEnc.temperature} °C` : '—'}</div>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-muted-foreground">Pulse / Resp Rate</div>
                  <div className="text-sm font-black mt-0.5">
                    {detailEnc.heart_rate || '—'} bpm / {detailEnc.respiratory_rate || '—'} /m
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-muted-foreground">SpO₂ / BMI</div>
                  <div className="text-sm font-black mt-0.5">
                    {detailEnc.oxygen_saturation ? `${detailEnc.oxygen_saturation}%` : '—'} / {detailEnc.bmi || '—'}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
                <div>
                  <span className="font-bold text-muted-foreground uppercase text-[10px]">Chief Complaint:</span>
                  <p className="font-semibold text-foreground mt-0.5">{detailEnc.chief_complaint || 'Not specified'}</p>
                </div>
                <div>
                  <span className="font-bold text-muted-foreground uppercase text-[10px]">Nurse Triage Notes:</span>
                  <p className="text-foreground mt-0.5">{detailEnc.triage_notes || 'No preliminary observations'}</p>
                </div>
                {detailEnc.abnormal_flags && (
                  <div className="text-amber-700 dark:text-amber-300 font-bold">
                    Abnormal Vital Flags: {detailEnc.abnormal_flags}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-muted-foreground flex items-center gap-1.5 mb-2">
                  <History className="w-3.5 h-3.5" /> Previous Encounter Summary (Authorized Operational View)
                </h4>
                {visitsLoading ? (
                  <div className="text-muted-foreground py-3">Loading previous visits...</div>
                ) : prevVisits.length === 0 ? (
                  <div className="text-muted-foreground py-3">No prior encounters found.</div>
                ) : (
                  <div className="border border-border rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-muted/60 text-muted-foreground">
                          <th className="py-2 px-3 font-bold">Date</th>
                          <th className="py-2 px-3 font-bold">Encounter #</th>
                          <th className="py-2 px-3 font-bold">Department</th>
                          <th className="py-2 px-3 font-bold">Doctor</th>
                          <th className="py-2 px-3 font-bold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {prevVisits.map((v) => (
                          <tr key={v.id}>
                            <td className="py-2 px-3">{formatDateTime(v.created_at)}</td>
                            <td className="py-2 px-3 font-mono">{v.encounter_number}</td>
                            <td className="py-2 px-3">{v.department_name || '—'}</td>
                            <td className="py-2 px-3">{v.doctor_name ? `Dr. ${v.doctor_name}` : '—'}</td>
                            <td className="py-2 px-3 capitalize">{String(v.status || '').replace(/_/g, ' ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-border flex items-center justify-end gap-2 bg-muted/20">
              <button
                type="button"
                onClick={() => setDetailEnc(null)}
                className="px-4 py-2 rounded-xl border border-border bg-background text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              <Link
                to={`/opd/assignment?encounter_id=${detailEnc.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
              >
                <UserCheck className="w-4 h-4" /> Proceed to OPD Assignment
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OPDVitalsCompletedPage;
