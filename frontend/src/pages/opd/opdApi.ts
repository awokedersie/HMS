import api from '../../services/api';

export const opdApi = {
  getDashboard: () => api.get('/opd-coordinator/dashboard'),
  getSmartQueue: (params: Record<string, any>) => api.get('/opd-coordinator/smart-queue', { params }),
  getEncounterJourney: (encounterId: number) => api.get(`/opd-coordinator/smart-queue/${encounterId}/journey`),
  getVitalsCompletedQueue: (params: Record<string, any>) => api.get('/opd-coordinator/vitals-completed-queue', { params }),
  getPreviousVisits: (patientId: number) => api.get(`/opd-coordinator/patient/${patientId}/previous-visits`),
  getAssignmentOptions: (params?: { departmentId?: number | string; encounterId?: number | string }) =>
    api.get('/opd-coordinator/assignment-options', { params }),
  assignPatient: (payload: {
    encounter_id: number;
    department_id: number;
    doctor_id: number;
    priority?: string;
    reason?: string;
    notes?: string;
    override_department_exception?: boolean;
  }) => api.post('/opd-coordinator/assign', payload),
  reassignPatient: (payload: {
    encounter_id: number;
    department_id: number;
    doctor_id: number;
    priority?: string;
    reason: string;
    notes?: string;
    override_department_exception?: boolean;
  }) => api.post('/opd-coordinator/reassign', payload),
  getDoctorQueues: (params?: Record<string, any>) => api.get('/opd-coordinator/doctor-queues', { params }),
  getDepartmentOverview: (params?: Record<string, any>) => api.get('/opd-coordinator/department-overview', { params }),
  getDoctorAvailability: (params?: Record<string, any>) => api.get('/opd-coordinator/doctor-availability', { params }),
  toggleDoctorAvailability: (doctorId: number, is_available: boolean, reason?: string) =>
    api.patch(`/opd-coordinator/doctor-availability/${doctorId}`, { is_available, reason }),
  getStaffRoster: (params: Record<string, any>) => api.get('/opd-coordinator/staff-roster', { params }),
  getAnalytics: (params: Record<string, any>) => api.get('/opd-coordinator/analytics', { params }),
  getReports: (params: Record<string, any>) => api.get('/opd-coordinator/reports', { params }),
  getAssignmentAudit: (params: Record<string, any>) => api.get('/opd-coordinator/assignment-audit', { params }),
};

export function formatWaitDuration(minutes?: number | null): string {
  const m = Math.max(0, Number(minutes || 0));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getPriorityBadgeClass(priority?: string | null): string {
  switch (String(priority || 'normal').toLowerCase()) {
    case 'emergency':
    case 'critical':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900';
    case 'urgent':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900';
    default:
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900';
  }
}

export function getStageBadgeClass(status?: string | null): string {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED' || s === 'DISCHARGED' || s === 'PAID') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900';
  }
  if (s === 'IN_CONSULTATION') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900';
  }
  if (s === 'WAITING_FOR_OPD_COORDINATOR' || s === 'VITALS_COMPLETED' || s === 'TRIAGE_COMPLETED') {
    return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900';
  }
  if (s === 'WAITING_FOR_CONSULTATION' || s === 'WAITING_FOR_DOCTOR' || s === 'DEPARTMENT_ASSIGNED' || s === 'DOCTOR_ASSIGNED') {
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900';
  }
  if (s === 'CANCELLED') {
    return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400';
  }
  return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900';
}

export function downloadAuthorizedExport(path: string, params: Record<string, any>, fallbackName: string) {
  return api.get(path, { params, responseType: 'blob' }).then((res) => {
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fallbackName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  });
}
