import React, { useMemo, useState } from 'react';
import { Eye, Lock, Search, Stethoscope, UserPlus, X } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { TablePagination, useClientPagination } from '../common/TablePagination';

export interface VisitHistoryEntry {
  id: number;
  encounter_number: string;
  patient_id: number;
  patient_name?: string;
  patient_mrn?: string;
  visit_date: string;
  visit_type: string;
  department_name: string;
  doctor_name?: string | null;
  doctor_restricted?: boolean;
  status: string;
}

export interface VisitPatientSummary {
  id: number;
  mrn?: string;
  first_name: string;
  last_name: string;
  phone?: string;
}

export interface VisitEncounterSummary {
  id: number;
  encounter_number: string;
  patient_id: number;
  first_name?: string;
  last_name?: string;
  encounter_type?: string;
  department_name?: string;
  doctor_name?: string | null;
  status: string;
  created_at: string;
}

export const formatVisitDate = (isoDate?: string): string => {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const formatVisitTime = (isoDate?: string): string => {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};

export const formatVisitType = (rawType?: string): string => {
  const t = String(rawType || 'outpatient').toLowerCase().trim();
  if (t === 'follow_up' || t === 'followup' || t === 'follow-up') return 'Follow-up';
  if (t === 'emergency') return 'Emergency';
  if (t === 'inpatient') return 'Inpatient';
  return 'Outpatient';
};

export const getVisitHistoryStatusBadge = (rawStatus?: string) => {
  const s = String(rawStatus || '').toLowerCase().trim();
  if (s === 'completed' || s === 'discharged' || s === 'paid') {
    return {
      label: 'Completed',
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
      dotClass: 'bg-emerald-500'
    };
  }
  if (s === 'cancelled' || s === 'no_show') {
    return {
      label: s === 'no_show' ? 'No Show' : 'Cancelled',
      pillClass: 'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
      dotClass: 'bg-red-500'
    };
  }
  if (s === 'waiting_for_triage') {
    return {
      label: 'Waiting Triage',
      pillClass: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
      dotClass: 'bg-blue-600'
    };
  }
  if (s === 'in_triage' || s === 'waiting_for_vitals' || s === 'recording_vitals') {
    return {
      label: 'In Triage',
      pillClass: 'bg-cyan-50 text-cyan-700 border-cyan-200/80 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800',
      dotClass: 'bg-cyan-600'
    };
  }
  if (
    s === 'vitals_completed' ||
    s === 'triage_completed' ||
    s === 'waiting_for_opd_coordinator' ||
    s === 'department_assigned' ||
    s === 'doctor_assigned' ||
    s === 'waiting_for_consultation' ||
    s === 'waiting_for_doctor'
  ) {
    return {
      label: 'Waiting Doctor',
      pillClass: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
      dotClass: 'bg-purple-600'
    };
  }
  if (s === 'in_consultation' || s === 'pending_investigation') {
    return {
      label: 'In Consultation',
      pillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
      dotClass: 'bg-indigo-600'
    };
  }
  if (s === 'billing_generated' || s === 'payment_pending' || s === 'services_ordered') {
    return {
      label: 'Billing',
      pillClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
      dotClass: 'bg-amber-500'
    };
  }
  return {
    label: 'Registered',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-500'
  };
};

interface VisitHistoryPanelProps {
  patients: VisitPatientSummary[];
  encounters: VisitEncounterSummary[];
  onStartCheckIn?: (patient: VisitPatientSummary) => void;
}

const VisitHistoryPanel: React.FC<VisitHistoryPanelProps> = ({
  patients,
  encounters,
  onStartCheckIn,
}) => {
  const { user } = useAuth();
  const canViewDoctor = String(user?.role || '').toLowerCase() !== 'cashier';

  const [historyPatient, setHistoryPatient] = useState<VisitPatientSummary | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [patientVisitHistory, setPatientVisitHistory] = useState<VisitHistoryEntry[]>([]);
  const [loadingVisitHistory, setLoadingVisitHistory] = useState(false);
  const [viewingVisit, setViewingVisit] = useState<VisitHistoryEntry | null>(null);

  const patientMrnLookup = useMemo(() => {
    const map = new Map<number, string>();
    patients.forEach((p) => {
      map.set(p.id, p.mrn || `PAT-${String(p.id).padStart(4, '0')}`);
    });
    return map;
  }, [patients]);

  const fetchPatientVisitHistory = async (patientId: number) => {
    setLoadingVisitHistory(true);
    try {
      const res = await api.get(`/encounters/patient/${patientId}/visit-history`);
      const list = res.data?.data?.visits || [];
      setPatientVisitHistory(Array.isArray(list) ? list : []);
    } catch {
      setPatientVisitHistory([]);
    } finally {
      setLoadingVisitHistory(false);
    }
  };

  const historyFilterMatches = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return [];
    return patients
      .filter((p) => {
        const name = `${p.first_name} ${p.last_name}`.toLowerCase();
        const mrn = (p.mrn || `PAT-${String(p.id).padStart(4, '0')}`).toLowerCase();
        return name.includes(q) || mrn.includes(q) || String(p.id).includes(q) || (p.phone || '').toLowerCase().includes(q);
      })
      .slice(0, 6);
  }, [patients, historySearch]);

  const generalVisitRows: VisitHistoryEntry[] = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return encounters
      .filter((enc) => {
        if (!q) return true;
        const fullName = `${enc.first_name || ''} ${enc.last_name || ''}`.toLowerCase();
        const patMrn = (patientMrnLookup.get(enc.patient_id) || `PAT-${String(enc.patient_id).padStart(4, '0')}`).toLowerCase();
        return (
          fullName.includes(q) ||
          patMrn.includes(q) ||
          (enc.encounter_number || '').toLowerCase().includes(q) ||
          String(enc.patient_id).includes(q) ||
          (enc.department_name || '').toLowerCase().includes(q)
        );
      })
      .map((enc) => ({
        id: enc.id,
        encounter_number: enc.encounter_number || `ENC-${String(enc.id).padStart(4, '0')}`,
        patient_id: enc.patient_id,
        patient_name: `${enc.first_name || ''} ${enc.last_name || ''}`.trim() || `Patient #${enc.patient_id}`,
        patient_mrn: patientMrnLookup.get(enc.patient_id) || `PAT-${String(enc.patient_id).padStart(4, '0')}`,
        visit_date: enc.created_at,
        visit_type: enc.encounter_type || 'outpatient',
        department_name: enc.department_name || 'General OPD',
        doctor_name: canViewDoctor ? (enc.doctor_name || null) : null,
        doctor_restricted: !canViewDoctor,
        status: enc.status,
      }));
  }, [encounters, historySearch, patientMrnLookup, canViewDoctor]);

  const activeRows: VisitHistoryEntry[] = useMemo(() => {
    if (!historyPatient) return generalVisitRows;
    return patientVisitHistory.map((v) => ({
      ...v,
      encounter_number: v.encounter_number || `ENC-${String(v.id).padStart(4, '0')}`,
      patient_name: v.patient_name || `${historyPatient.first_name} ${historyPatient.last_name}`.trim(),
      patient_mrn: v.patient_mrn || historyPatient.mrn || `PAT-${String(v.patient_id).padStart(4, '0')}`,
    }));
  }, [historyPatient, patientVisitHistory, generalVisitRows]);

  const historyPag = useClientPagination(activeRows, 10);

  const getInitials = (first?: string, last?: string) =>
    `${(first || 'P')[0] || 'P'}${(last || '')[0] || ''}`.toUpperCase();

  const selectPatientHistory = (patientId: number, fallbackName?: string) => {
    const matched = patients.find((p) => p.id === patientId);
    if (matched) {
      setHistoryPatient(matched);
      setHistorySearch(`${matched.first_name} ${matched.last_name}`);
    } else {
      setHistoryPatient({
        id: patientId,
        first_name: fallbackName || `Patient #${patientId}`,
        last_name: '',
      });
    }
    fetchPatientVisitHistory(patientId);
  };

  return (
    <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-xs overflow-hidden space-y-4 p-5">
      {/* Returning Patient Search & Filter */}
      <div className="relative">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => {
              setHistorySearch(e.target.value);
              if (!e.target.value.trim() && historyPatient) {
                setHistoryPatient(null);
              }
            }}
            placeholder="Search by Encounter ID, patient name, Patient ID, phone, or department..."
            className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
          {historySearch && (
            <button
              type="button"
              onClick={() => {
                setHistorySearch('');
                setHistoryPatient(null);
              }}
              aria-label="Clear visit history search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {!historyPatient && historyFilterMatches.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500">Filter by patient:</span>
            {historyFilterMatches.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPatientHistory(p.id, `${p.first_name} ${p.last_name}`)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-primary text-[11px] font-semibold border border-blue-200/80 dark:border-blue-800 transition cursor-pointer"
              >
                <span>{p.first_name} {p.last_name}</span>
                <span className="opacity-70 font-mono">{p.mrn || `PAT-${String(p.id).padStart(4, '0')}`}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {historyPatient && (
        <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 text-primary font-bold flex items-center justify-center">
              {getInitials(historyPatient.first_name, historyPatient.last_name)}
            </div>
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                {historyPatient.first_name} {historyPatient.last_name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {historyPatient.mrn || `PAT-${String(historyPatient.id).padStart(4, '0')}`}
                {historyPatient.phone ? ` · ${historyPatient.phone}` : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHistoryPatient(null);
                setHistorySearch('');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-border bg-white hover:bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              Show All Patients
            </button>
            {onStartCheckIn && (
              <button
                type="button"
                onClick={() => onStartCheckIn(historyPatient)}
                className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition cursor-pointer"
              >
                New Visit / Check-in
              </button>
            )}
          </div>
        </div>
      )}

      {/* Formatted Visit History Table */}
      <div className="rounded-xl border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Encounter ID</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Visit Date</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Visit Type</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Department</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Assigned Doctor</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loadingVisitHistory && historyPatient ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading visit history...
                  </td>
                </tr>
              ) : historyPag.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No previous hospital visits recorded.
                  </td>
                </tr>
              ) : (
                historyPag.paginatedItems.map((visit) => {
                  const badge = getVisitHistoryStatusBadge(visit.status);
                  const visitTime = formatVisitTime(visit.visit_date);
                  const restrictedDoctor = visit.doctor_restricted ?? !canViewDoctor;
                  return (
                    <tr
                      key={visit.id}
                      onClick={() => setViewingVisit(visit)}
                      className="hover:bg-primary/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 whitespace-nowrap font-mono font-bold text-primary">
                        {visit.encounter_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-foreground">
                          {visit.patient_name || `Patient #${visit.patient_id}`}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {visit.patient_mrn || `PAT-${String(visit.patient_id).padStart(4, '0')}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-foreground">{formatVisitDate(visit.visit_date)}</div>
                        {visitTime && <div className="text-[11px] text-muted-foreground">{visitTime}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-foreground font-medium">
                        {formatVisitType(visit.visit_type)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                        {visit.department_name || 'General OPD'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {restrictedDoctor ? (
                          <span
                            title="Doctor assignment restricted for non-clinical reception roles"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium"
                          >
                            <Lock className="w-3 h-3" />
                            Restricted
                          </span>
                        ) : visit.doctor_name ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Stethoscope className="w-3.5 h-3.5 text-primary shrink-0" />
                            Dr. {visit.doctor_name}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.pillClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingVisit(visit);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 text-xs font-semibold text-primary transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={historyPag.page}
          limit={historyPag.limit}
          totalItems={historyPag.totalItems}
          onPageChange={historyPag.setPage}
          onLimitChange={historyPag.setLimit}
          itemLabel="visits"
          roundedFooter={false}
        />
      </div>

      {/* Role-Safe Visit Summary Modal */}
      {viewingVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">Hospital Visit Record</h3>
                <p className="text-xs font-mono text-primary mt-0.5">{viewingVisit.encounter_number}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingVisit(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                aria-label="Close visit details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-border">
                <div>
                  <span className="text-[11px] text-muted-foreground block">Patient</span>
                  <span className="font-bold text-foreground">{viewingVisit.patient_name}</span>
                  <span className="block font-mono text-[11px] text-muted-foreground">{viewingVisit.patient_mrn}</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Visit Date & Time</span>
                  <span className="font-semibold text-foreground">{formatVisitDate(viewingVisit.visit_date)}</span>
                  <span className="block text-[11px] text-muted-foreground">{formatVisitTime(viewingVisit.visit_date)}</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Visit Type</span>
                  <span className="font-semibold text-foreground">{formatVisitType(viewingVisit.visit_type)}</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Department</span>
                  <span className="font-semibold text-foreground">{viewingVisit.department_name || 'General OPD'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Assigned Doctor</span>
                  {viewingVisit.doctor_restricted ?? !canViewDoctor ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground italic">
                      <Lock className="w-3 h-3" /> Restricted by role
                    </span>
                  ) : (
                    <span className="font-semibold text-foreground">
                      {viewingVisit.doctor_name ? `Dr. ${viewingVisit.doctor_name}` : 'Unassigned'}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Status</span>
                  {(() => {
                    const badge = getVisitHistoryStatusBadge(viewingVisit.status);
                    return (
                      <span className={`mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.pillClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                        {badge.label}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground italic">
                Administrative encounter summary only — clinical notes and diagnoses remain restricted to authorized clinicians.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    const pid = viewingVisit.patient_id;
                    const pname = viewingVisit.patient_name;
                    setViewingVisit(null);
                    selectPatientHistory(pid, pname);
                  }}
                  className="px-3 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  All Visits for Patient
                </button>
                {onStartCheckIn && (
                  <button
                    type="button"
                    onClick={() => {
                      const matched = patients.find((p) => p.id === viewingVisit.patient_id);
                      setViewingVisit(null);
                      onStartCheckIn(
                        matched || {
                          id: viewingVisit.patient_id,
                          first_name: viewingVisit.patient_name || 'Patient',
                          last_name: '',
                        }
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    New Visit / Check-in
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VisitHistoryPanel;
