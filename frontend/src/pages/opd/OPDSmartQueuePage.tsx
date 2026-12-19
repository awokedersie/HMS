import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity, Search, RefreshCw, Eye, ArrowRight, Clock, X, ShieldCheck
} from 'lucide-react';
import { opdApi, formatWaitDuration, formatDateTime, getPriorityBadgeClass, getStageBadgeClass } from './opdApi';
import { TablePagination } from '../../components/common/TablePagination';
import { useToast } from '../../contexts/ToastContext';

const OPDSmartQueuePage: React.FC = () => {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [encounters, setEncounters] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [startDate, setStartDate] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [priority, setPriority] = useState(searchParams.get('priority') || '');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('arrival_desc');

  const [selectedJourney, setSelectedJourney] = useState<any>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);

  const loadFilters = async () => {
    try {
      const res = await opdApi.getAssignmentOptions();
      if (res.data?.success) {
        setDepartments(res.data.data.departments || []);
        setDoctors(res.data.data.allDoctors || []);
      }
    } catch {}
  };

  const loadQueue = async (page = pagination.page, limit = pagination.limit) => {
    try {
      setLoading(true);
      const res = await opdApi.getSmartQueue({
        search: search || undefined,
        startDate: startDate || undefined,
        endDate: startDate || undefined,
        departmentId: departmentId || undefined,
        doctorId: doctorId || undefined,
        priority: priority || undefined,
        status: status || undefined,
        sort,
        page,
        limit
      });
      if (res.data?.success) {
        setEncounters(res.data.data.encounters || []);
        setPagination(res.data.data.pagination || { page, limit, total: 0, totalPages: 1 });
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load Smart Patient Queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFilters();
  }, []);

  useEffect(() => {
    loadQueue(1, pagination.limit);
  }, [departmentId, doctorId, priority, status, sort, startDate]);

  const openJourney = async (encounterId: number) => {
    try {
      setJourneyLoading(true);
      const res = await opdApi.getEncounterJourney(encounterId);
      if (res.data?.success) {
        setSelectedJourney(res.data.data);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load patient journey');
    } finally {
      setJourneyLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Activity className="w-4 h-4" />
            End-to-End Operational Monitor (Read-Only Clinical Safety)
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Smart Patient Queue</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track complete patient journey from registration and triage through doctor consultation and discharge.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadQueue(pagination.page, pagination.limit)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Queue
        </button>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadQueue(1, pagination.limit)}
            placeholder="Search patient name, ID, or encounter #..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          title="Filter by arrival date"
        />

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

        <select
          value={doctorId}
          onChange={(e) => setDoctorId(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Doctors</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>Dr. {d.first_name} {d.last_name}</option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
        >
          <option value="">All Priorities</option>
          <option value="normal">Routine / Normal</option>
          <option value="urgent">Urgent</option>
          <option value="emergency">Emergency</option>
        </select>

        <div className="flex gap-2">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="flex-1 px-2.5 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="arrival_desc">Newest Arrival</option>
            <option value="arrival_asc">Oldest Arrival</option>
            <option value="wait_desc">Longest Wait</option>
            <option value="wait_asc">Shortest Wait</option>
          </select>
          <button
            type="button"
            onClick={() => loadQueue(1, pagination.limit)}
            className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
          >
            Go
          </button>
        </div>
      </div>

      {/* Status quick filter chips */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {[
          { label: 'All Stages', value: '' },
          { label: 'Waiting Triage', value: 'WAITING_FOR_TRIAGE' },
          { label: 'Waiting Vitals', value: 'WAITING_FOR_VITALS' },
          { label: 'Ready for OPD Assign', value: 'WAITING_FOR_OPD_COORDINATOR' },
          { label: 'Waiting Consultation', value: 'WAITING_FOR_CONSULTATION' },
          { label: 'In Consultation', value: 'IN_CONSULTATION' },
          { label: 'Completed', value: 'COMPLETED' }
        ].map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => setStatus(chip.value)}
            className={`px-3 py-1.5 rounded-full font-bold border transition cursor-pointer ${
              status === chip.value
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Formatted Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-3.5 font-bold">Patient ID</th>
                <th className="py-3 px-3.5 font-bold">Patient Name</th>
                <th className="py-3 px-3.5 font-bold">Encounter #</th>
                <th className="py-3 px-3.5 font-bold">Arrival</th>
                <th className="py-3 px-3.5 font-bold">Source</th>
                <th className="py-3 px-3.5 font-bold">Priority</th>
                <th className="py-3 px-3.5 font-bold">Triage / Vitals</th>
                <th className="py-3 px-3.5 font-bold">Department & Doctor</th>
                <th className="py-3 px-3.5 font-bold">Consultation / Stage</th>
                <th className="py-3 px-3.5 font-bold">Wait</th>
                <th className="py-3 px-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={11} className="py-10 text-center text-muted-foreground">Loading queue...</td></tr>
              ) : encounters.length === 0 ? (
                <tr><td colSpan={11} className="py-10 text-center text-muted-foreground">No matching encounters found.</td></tr>
              ) : (
                encounters.map((enc) => (
                  <tr key={enc.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-3.5 font-mono text-muted-foreground">#{enc.patient_id}</td>
                    <td className="py-3 px-3.5 font-bold text-foreground whitespace-nowrap">
                      {enc.first_name} {enc.last_name}
                    </td>
                    <td className="py-3 px-3.5 font-mono font-semibold">{enc.encounter_number}</td>
                    <td className="py-3 px-3.5 text-muted-foreground whitespace-nowrap">{formatDateTime(enc.arrival_time)}</td>
                    <td className="py-3 px-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        enc.visit_source === 'appointment'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}>
                        {enc.visit_source === 'appointment' ? 'Appointment' : 'Walk-in'}
                      </span>
                    </td>
                    <td className="py-3 px-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize border ${getPriorityBadgeClass(enc.triage_priority)}`}>
                        {enc.triage_priority}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="text-[11px]">Triage: <span className="font-semibold">{enc.triage_status}</span></div>
                      <div className="text-[11px] text-muted-foreground">Vitals: <span className="font-semibold">{enc.vitals_status}</span></div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-foreground">{enc.assigned_department_name || 'Unassigned'}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {enc.assigned_doctor_name ? `Dr. ${enc.assigned_doctor_name}` : 'No Doctor Assigned'}
                      </div>
                    </td>
                    <td className="py-3 px-3.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStageBadgeClass(enc.status)}`}>
                        {enc.current_workflow_stage}
                      </span>
                      <div className="text-[10px] text-muted-foreground mt-0.5 capitalize">
                        Consult: {String(enc.consultation_status || 'pending').replace('_', ' ')}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 font-bold whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-muted-foreground" />
                        {formatWaitDuration(enc.waiting_duration_minutes)}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openJourney(enc.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-muted font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Journey
                      </button>
                      {['WAITING_FOR_OPD_COORDINATOR', 'VITALS_COMPLETED', 'TRIAGE_COMPLETED'].includes(enc.status_code) && (
                        <Link
                          to={`/opd/assignment?encounter_id=${enc.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-primary-foreground font-bold hover:bg-primary/90"
                        >
                          Assign <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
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
          itemLabel="encounters"
        />
      </div>

      {/* Journey & Assignment History Modal */}
      {(selectedJourney || journeyLoading) && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <h3 className="text-base font-extrabold text-foreground">Patient Journey & Assignment History</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJourney(null)}
                className="p-1.5 rounded-lg hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {journeyLoading ? (
                <div className="py-10 text-center text-muted-foreground">Loading patient journey...</div>
              ) : selectedJourney && (
                <>
                  <div className="p-3.5 rounded-xl bg-muted/40 border border-border grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <div className="text-muted-foreground">Patient</div>
                      <div className="font-bold text-foreground">{selectedJourney.encounter.first_name} {selectedJourney.encounter.last_name}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Encounter #</div>
                      <div className="font-mono font-bold">{selectedJourney.encounter.encounter_number}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Stage</div>
                      <div className="font-bold text-primary">{selectedJourney.encounter.current_workflow_stage}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Assigned To</div>
                      <div className="font-bold">{selectedJourney.encounter.assigned_doctor_name ? `Dr. ${selectedJourney.encounter.assigned_doctor_name}` : 'Unassigned'}</div>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-muted-foreground mb-2">
                      Workflow Status Timeline
                    </h4>
                    <div className="space-y-2 border-l-2 border-primary/30 pl-4">
                      {(selectedJourney.workflowHistory || []).map((w: any) => (
                        <div key={w.id} className="bg-muted/20 border border-border rounded-xl p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-foreground">{w.from_status || 'START'} → {w.to_status}</span>
                            <span className="text-[11px] text-muted-foreground">{formatDateTime(w.created_at)}</span>
                          </div>
                          {w.notes && <div className="text-muted-foreground mt-0.5">{w.notes}</div>}
                          {w.changed_by_name && <div className="text-[10px] text-muted-foreground mt-0.5">By: {w.changed_by_name} ({w.changed_by_role})</div>}
                        </div>
                      ))}
                      {(selectedJourney.workflowHistory || []).length === 0 && (
                        <div className="text-muted-foreground">No status transitions logged.</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-muted-foreground mb-2">
                      OPD Assignment & Reassignment Audit
                    </h4>
                    <div className="space-y-2">
                      {(selectedJourney.assignmentHistory || []).map((ah: any) => (
                        <div key={ah.id} className="p-3 rounded-xl border border-border bg-card">
                          <div className="flex items-center justify-between">
                            <span className="font-bold capitalize text-primary">{ah.action}</span>
                            <span className="text-muted-foreground">{formatDateTime(ah.performed_at)}</span>
                          </div>
                          <div className="mt-1">
                            To <span className="font-semibold">{ah.to_department_name}</span> / Dr. {ah.to_doctor_name}
                            {ah.from_doctor_name ? ` (from Dr. ${ah.from_doctor_name})` : ''}
                          </div>
                          {ah.reason && <div className="text-muted-foreground mt-0.5">Reason: {ah.reason}</div>}
                        </div>
                      ))}
                      {(selectedJourney.assignmentHistory || []).length === 0 && (
                        <div className="text-muted-foreground">No assignment history recorded for this encounter yet.</div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OPDSmartQueuePage;
