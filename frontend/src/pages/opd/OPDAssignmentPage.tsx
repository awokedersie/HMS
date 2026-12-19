import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  UserCheck, RefreshCw, AlertCircle, CheckCircle2, Building2, Stethoscope,
  ShieldAlert, ArrowRightLeft, HeartPulse, Clock
} from 'lucide-react';
import { opdApi, formatWaitDuration, getPriorityBadgeClass } from './opdApi';
import { useToast } from '../../contexts/ToastContext';
import { useRoleAccess } from '../../hooks/useRoleAccess';

const OPDAssignmentPage: React.FC = () => {
  const { showToast } = useToast();
  const { can } = useRoleAccess();
  const [searchParams] = useSearchParams();
  const initialEncounterId = searchParams.get('encounter_id');

  const [mode, setMode] = useState<'assign' | 'reassign'>('assign');
  const [readyQueue, setReadyQueue] = useState<any[]>([]);
  const [activeAssignedQueue, setActiveAssignedQueue] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [allDoctors, setAllDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedEnc, setSelectedEnc] = useState<any>(null);
  const [departmentId, setDepartmentId] = useState<string>('');
  const [doctorId, setDoctorId] = useState<string>('');
  const [priority, setPriority] = useState<string>('normal');
  const [reason, setReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [overrideDeptException, setOverrideDeptException] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadWorkspace = async () => {
    try {
      setLoading(true);
      const [vitalsRes, smartRes, optsRes] = await Promise.all([
        opdApi.getVitalsCompletedQueue({ page: 1, limit: 50 }),
        opdApi.getSmartQueue({ page: 1, limit: 50, sort: 'arrival_desc' }),
        opdApi.getAssignmentOptions({ encounterId: selectedEnc?.id || undefined })
      ]);

      const ready = vitalsRes.data?.data?.encounters || [];
      const active = (smartRes.data?.data?.encounters || []).filter((e: any) =>
        ['WAITING_FOR_CONSULTATION', 'WAITING_FOR_DOCTOR', 'DEPARTMENT_ASSIGNED', 'DOCTOR_ASSIGNED', 'IN_CONSULTATION'].includes(e.status_code)
      );

      setReadyQueue(ready);
      setActiveAssignedQueue(active);
      setDepartments(optsRes.data?.data?.departments || []);
      setAllDoctors(optsRes.data?.data?.allDoctors || []);

      if (initialEncounterId && !selectedEnc) {
        const matchReady = ready.find((r: any) => String(r.id) === String(initialEncounterId));
        if (matchReady) {
          setMode('assign');
          selectEncounter(matchReady, 'assign');
        } else {
          const matchActive = active.find((r: any) => String(r.id) === String(initialEncounterId));
          if (matchActive) {
            setMode('reassign');
            selectEncounter(matchActive, 'reassign');
          }
        }
      } else if (!selectedEnc && ready.length > 0 && mode === 'assign') {
        selectEncounter(ready[0], 'assign');
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to load OPD Assignment workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const selectEncounter = (enc: any, targetMode = mode) => {
    setSelectedEnc(enc);
    setPriority((enc.triage_priority || 'normal').toLowerCase());
    setDoctorId('');
    setReason('');
    setNotes('');
    setOverrideDeptException(false);
    if (targetMode === 'reassign' && enc.assigned_department_id) {
      setDepartmentId(String(enc.assigned_department_id));
    } else if (enc.current_department_id) {
      setDepartmentId(String(enc.current_department_id));
    } else {
      setDepartmentId('');
    }
  };

  const filteredDoctors = useMemo(() => {
    if (!departmentId) return allDoctors;
    if (overrideDeptException) return allDoctors;
    return allDoctors.filter((d) => String(d.department_id) === String(departmentId));
  }, [allDoctors, departmentId, overrideDeptException]);

  const selectedDoctor = useMemo(
    () => allDoctors.find((d) => String(d.id) === String(doctorId)) || null,
    [allDoctors, doctorId]
  );

  const selectedDepartment = useMemo(
    () => departments.find((d) => String(d.id) === String(departmentId)) || null,
    [departments, departmentId]
  );

  const isDoctorSelectable = (doc: any) => {
    if (!doc.user_active || !doc.is_available || doc.is_on_leave) return false;
    if (doc.active_workload >= doc.max_active_patients) return false;
    if (!overrideDeptException && departmentId && String(doc.department_id) !== String(departmentId)) return false;
    return true;
  };

  const handleValidateBeforeConfirm = () => {
    if (!selectedEnc) return showToast('warning', 'Please select a patient first.');
    if (!departmentId) return showToast('warning', 'Step 6: Please select a destination department.');
    if (!doctorId) return showToast('warning', 'Step 10: Please select an eligible doctor.');
    if (mode === 'reassign' && reason.trim().length < 3) {
      return showToast('warning', 'Reassignment reason is required.');
    }
    if (overrideDeptException && reason.trim().length < 3) {
      return showToast('warning', 'Exception reason is required for cross-department assignment.');
    }
    setConfirmOpen(true);
  };

  const handleSubmitAssignment = async () => {
    if (!selectedEnc || !departmentId || !doctorId) return;
    try {
      setSubmitting(true);
      const payload = {
        encounter_id: selectedEnc.id,
        department_id: parseInt(departmentId, 10),
        doctor_id: parseInt(doctorId, 10),
        priority,
        reason: reason.trim() || undefined,
        notes: notes.trim() || undefined,
        override_department_exception: overrideDeptException
      };

      const res = mode === 'reassign'
        ? await opdApi.reassignPatient({ ...payload, reason: reason.trim() })
        : await opdApi.assignPatient(payload);

      if (res.data?.success) {
        showToast('success', res.data.message || 'Patient assigned successfully.');
        setConfirmOpen(false);
        setSelectedEnc(null);
        setDoctorId('');
        setReason('');
        setNotes('');
        await loadWorkspace();
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Assignment failed');
    } finally {
      setSubmitting(false);
    }
  };

  const listToShow = mode === 'assign' ? readyQueue : activeAssignedQueue;

  return (
    <div className="p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <UserCheck className="w-4 h-4" />
            Step-by-Step Clinical Dispatch &amp; Safe Reassignment
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">OPD Assignment Queue</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Assign post-vitals routine patients to departments and available doctors with automated workload &amp; leave safeguards.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('assign');
                setSelectedEnc(readyQueue[0] || null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'assign' ? 'bg-primary text-primary-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Ready Queue ({readyQueue.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reassign');
                setSelectedEnc(activeAssignedQueue[0] || null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                mode === 'reassign' ? 'bg-primary text-primary-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Reassign Active ({activeAssignedQueue.length})
            </button>
          </div>
          <button
            type="button"
            onClick={loadWorkspace}
            className="p-2.5 rounded-xl border border-border bg-background hover:bg-muted cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Worklist: Step 1 Select Patient */}
        <div className="xl:col-span-4 bg-card border border-border rounded-2xl shadow-xs flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border bg-muted/30 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              1. Select Patient ({listToShow.length})
            </span>
            <span className="text-[11px] text-muted-foreground">
              {mode === 'assign' ? 'Vitals Completed' : 'Currently Assigned'}
            </span>
          </div>

          <div className="divide-y divide-border max-h-[680px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-muted-foreground">Loading patient queue...</div>
            ) : listToShow.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                {mode === 'assign'
                  ? 'No routine patients waiting for initial assignment.'
                  : 'No active doctor-assigned encounters available to reassign.'}
              </div>
            ) : (
              listToShow.map((enc) => {
                const isSelected = selectedEnc?.id === enc.id;
                return (
                  <button
                    key={enc.id}
                    type="button"
                    onClick={() => selectEncounter(enc, mode)}
                    className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-primary/10 border-l-4 border-l-primary'
                        : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-foreground">{enc.first_name} {enc.last_name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${getPriorityBadgeClass(enc.triage_priority)}`}>
                        {enc.triage_priority || 'normal'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1">
                      <span className="font-mono">{enc.encounter_number}</span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="w-3 h-3" /> {formatWaitDuration(enc.wait_minutes ?? enc.waiting_duration_minutes)}
                      </span>
                    </div>
                    {mode === 'assign' && enc.chief_complaint && (
                      <div className="text-[11px] text-foreground/80 truncate mt-1">
                        {enc.chief_complaint}
                      </div>
                    )}
                    {mode === 'reassign' && (
                      <div className="text-[11px] text-sky-700 dark:text-sky-400 font-semibold mt-1">
                        {enc.assigned_department_name} • {enc.assigned_doctor_name ? `Dr. ${enc.assigned_doctor_name}` : 'Unassigned'}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Assignment Panel */}
        <div className="xl:col-span-8 space-y-5">
          {!selectedEnc ? (
            <div className="bg-card border border-border rounded-2xl p-12 text-center text-sm text-muted-foreground">
              Select a patient from the queue on the left to review triage, vitals, and assign a department and physician.
            </div>
          ) : (
            <>
              {/* Steps 2-5: Read-Only Patient, Complaint, Triage, Vitals Review */}
              <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-teal-600">
                      Steps 2–5 • Read-Only Clinical Handoff Review
                    </div>
                    <h2 className="text-lg font-extrabold text-foreground mt-0.5">
                      {selectedEnc.first_name} {selectedEnc.last_name}{' '}
                      <span className="text-xs font-mono text-muted-foreground">({selectedEnc.encounter_number})</span>
                    </h2>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border capitalize ${getPriorityBadgeClass(selectedEnc.triage_priority)}`}>
                    Triage Priority: {selectedEnc.triage_priority || 'normal'}
                  </span>
                </div>

                {mode === 'assign' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 rounded-xl bg-muted/30 border border-border space-y-1.5">
                      <div className="font-bold text-muted-foreground uppercase text-[10px]">Chief Complaint &amp; Triage Notes</div>
                      <div className="font-semibold text-foreground">{selectedEnc.chief_complaint || 'Not specified'}</div>
                      <div className="text-muted-foreground">{selectedEnc.triage_notes || 'No preliminary observations'}</div>
                      {selectedEnc.allergies && (
                        <div className="text-red-600 font-bold">Allergies: {selectedEnc.allergies}</div>
                      )}
                    </div>
                    <div className="p-3.5 rounded-xl bg-muted/30 border border-border">
                      <div className="font-bold text-muted-foreground uppercase text-[10px] flex items-center gap-1 mb-2">
                        <HeartPulse className="w-3.5 h-3.5 text-teal-600" /> Verified Vital Signs
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <span className="text-muted-foreground">BP:</span>{' '}
                          <span className="font-bold">
                            {selectedEnc.blood_pressure_systolic ? `${selectedEnc.blood_pressure_systolic}/${selectedEnc.blood_pressure_diastolic}` : '—'}
                          </span>
                        </div>
                        <div><span className="text-muted-foreground">Temp:</span> <span className="font-bold">{selectedEnc.temperature ? `${selectedEnc.temperature}°C` : '—'}</span></div>
                        <div><span className="text-muted-foreground">Pulse:</span> <span className="font-bold">{selectedEnc.heart_rate || '—'} bpm</span></div>
                        <div><span className="text-muted-foreground">RR:</span> <span className="font-bold">{selectedEnc.respiratory_rate || '—'}/m</span></div>
                        <div><span className="text-muted-foreground">SpO₂:</span> <span className="font-bold">{selectedEnc.oxygen_saturation ? `${selectedEnc.oxygen_saturation}%` : '—'}</span></div>
                        <div><span className="text-muted-foreground">BMI:</span> <span className="font-bold">{selectedEnc.bmi || '—'}</span></div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sky-900 dark:text-sky-200">Current Assignment:</span>{' '}
                      {selectedEnc.assigned_department_name || 'Unassigned'} —{' '}
                      {selectedEnc.assigned_doctor_name ? `Dr. ${selectedEnc.assigned_doctor_name}` : 'None'}
                    </div>
                    <span className="font-semibold text-sky-700 dark:text-sky-300">
                      Status: {selectedEnc.current_workflow_stage}
                    </span>
                  </div>
                )}
              </div>

              {/* Steps 6-11: Department, Doctor Selection & Validation */}
              <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-foreground mb-1.5 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-primary" /> Step 6: Select Outpatient Department *
                    </label>
                    <select
                      value={departmentId}
                      onChange={(e) => {
                        setDepartmentId(e.target.value);
                        setDoctorId('');
                      }}
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-border bg-background text-foreground font-semibold"
                    >
                      <option value="">-- Choose Department --</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id} disabled={d.is_active === false}>
                          {d.name} ({d.available_doctors} avail doctors{d.is_active === false ? ' - Inactive' : ''})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-foreground mb-1.5">
                      Assignment Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-border bg-background text-foreground font-semibold"
                    >
                      <option value="normal">Routine / Normal</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Steps 7-10: Department Doctors + Availability + Workload */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                      <Stethoscope className="w-3.5 h-3.5 text-primary" />
                      Steps 7–10: Select Eligible Doctor {departmentId ? '' : '(Select a department first)'}
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overrideDeptException}
                        onChange={(e) => setOverrideDeptException(e.target.checked)}
                        className="rounded border-border"
                      />
                      Authorized Cross-Department Exception
                    </label>
                  </div>

                  {!departmentId ? (
                    <div className="p-4 rounded-xl border border-dashed border-border text-xs text-muted-foreground text-center">
                      Select an outpatient department above to inspect eligible physicians, working hours, and live patient workload.
                    </div>
                  ) : filteredDoctors.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 text-xs text-amber-800 text-center">
                      No doctors registered under this department. Enable Cross-Department Exception with a clinical reason if coverage is required.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                      {filteredDoctors.map((doc) => {
                        const selectable = isDoctorSelectable(doc);
                        const chosen = String(doc.id) === String(doctorId);
                        const pct = doc.max_active_patients > 0
                          ? Math.min(100, Math.round((doc.active_workload / doc.max_active_patients) * 100))
                          : 0;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            disabled={!selectable}
                            onClick={() => setDoctorId(String(doc.id))}
                            className={`text-left p-3 rounded-xl border transition ${
                              !selectable
                                ? 'opacity-60 bg-muted/40 border-border cursor-not-allowed'
                                : chosen
                                ? 'border-primary bg-primary/10 ring-2 ring-primary/25 cursor-pointer'
                                : 'border-border bg-background hover:border-primary/50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-xs text-foreground">
                                  Dr. {doc.first_name} {doc.last_name}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {doc.specialization} • {doc.department_name}
                                </div>
                              </div>
                              {selectable ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Available
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  {doc.is_on_leave ? 'On Leave' : !doc.user_active ? 'Inactive' : !doc.is_available ? 'Unavailable' : 'Full'}
                                </span>
                              )}
                            </div>

                            <div className="mt-2 space-y-1">
                              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                <span>
                                  Shift: {doc.start_time && doc.end_time ? `${String(doc.start_time).slice(0, 5)}-${String(doc.end_time).slice(0, 5)}` : 'Standard OPD'}
                                </span>
                                <span className="font-bold text-foreground">
                                  Load: {doc.active_workload}/{doc.max_active_patients}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 60 ? 'bg-amber-500' : 'bg-teal-500'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Reason & Notes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Assignment / Reassignment Reason {(mode === 'reassign' || overrideDeptException) ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={mode === 'reassign' ? 'e.g., Doctor shift ended / workload balancing...' : 'e.g., Matched complaint to Internal Medicine'}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">Operational Notes</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Handover instructions for consultation room..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-teal-600" />
                    Logged immutably to Assignment Audit &amp; Security Audit Trail.
                  </div>
                  {can('opd_coordinator:assign') && (
                    <button
                      type="button"
                      onClick={handleValidateBeforeConfirm}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {mode === 'reassign' ? 'Confirm Reassignment' : 'Assign Patient to Doctor'}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirmation Dialog */}
      {confirmOpen && selectedEnc && selectedDoctor && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  {mode === 'reassign' ? 'Confirm Patient Reassignment' : 'Confirm OPD Doctor Assignment'}
                </h3>
                <p className="text-xs text-muted-foreground">This action updates the doctor consultation queue immediately.</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs space-y-1.5">
              <div><span className="text-muted-foreground">Patient:</span> <span className="font-bold">{selectedEnc.first_name} {selectedEnc.last_name} ({selectedEnc.encounter_number})</span></div>
              <div><span className="text-muted-foreground">Department:</span> <span className="font-bold">{selectedDepartment?.name}</span></div>
              <div><span className="text-muted-foreground">Assigned Doctor:</span> <span className="font-bold">Dr. {selectedDoctor.first_name} {selectedDoctor.last_name}</span></div>
              <div><span className="text-muted-foreground">Priority:</span> <span className="font-bold capitalize">{priority}</span></div>
              {reason && <div><span className="text-muted-foreground">Reason:</span> <span className="font-semibold">{reason}</span></div>}
            </div>

            {overrideDeptException && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /> Cross-department exception enabled and audited.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-border bg-background text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitAssignment}
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Processing...' : 'Confirm & Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OPDAssignmentPage;
