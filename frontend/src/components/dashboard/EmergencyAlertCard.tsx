import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, Eye, Siren, ArrowRight, ShieldCheck } from 'lucide-react';

export interface EmergencyAlertItem {
  id: number | string;
  patient_id?: number;
  encounter_id?: number;
  encounter_number?: string;
  first_name?: string;
  last_name?: string;
  patient_name?: string;
  severity?: string;
  priority?: string;
  status?: string;
  department_name?: string;
  chief_complaint?: string;
  created_at?: string;
}

interface EmergencyAlertCardProps {
  alerts: EmergencyAlertItem[];
  loading?: boolean;
  canViewPatientDetails?: boolean;
}

export const EmergencyAlertCard: React.FC<EmergencyAlertCardProps> = ({
  alerts,
  loading = false,
  canViewPatientDetails = true,
}) => {
  const navigate = useNavigate();

  const getSeverityBadge = (item: EmergencyAlertItem) => {
    const raw = (item.severity || item.priority || 'critical').toLowerCase();
    if (raw === 'critical' || raw === 'emergency' || raw === 'high') {
      return {
        label: 'CRITICAL',
        pill: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
        dot: 'bg-[#DC2626]',
      };
    }
    if (raw === 'urgent' || raw === 'medium') {
      return {
        label: 'URGENT',
        pill: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        dot: 'bg-[#F59E0B]',
      };
    }
    return {
      label: 'NORMAL',
      pill: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      dot: 'bg-[#16A34A]',
    };
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 shadow-[0_1px_3px_rgba(18,59,93,0.05)] flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-navy-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 flex items-center justify-center text-[#DC2626] shrink-0">
            <Siren className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-white flex items-center gap-2">
              <span>Emergency Alerts</span>
              {alerts.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DC2626] text-white">
                  {alerts.length}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Active critical & urgent care notifications
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/triage')}
          className="text-xs font-semibold text-[#0D9488] hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 space-y-2.5">
        {loading ? (
          <div className="space-y-2.5 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-[#F4F7FA] dark:bg-navy-950" />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <div className="py-8 text-center">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#16A34A] flex items-center justify-center mx-auto mb-2">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-[#1E293B] dark:text-white">
              No Active Emergency Alerts
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              All emergency & triage escalations are currently cleared.
            </p>
          </div>
        ) : (
          alerts.slice(0, 5).map((alert) => {
            const sev = getSeverityBadge(alert);
            const displayName = canViewPatientDetails
              ? alert.patient_name ||
                `${alert.first_name || ''} ${alert.last_name || ''}`.trim() ||
                `Patient #${alert.patient_id ?? '—'}`
              : `Case #${alert.encounter_number || alert.id}`;

            return (
              <div
                key={alert.id}
                className="p-3 rounded-xl bg-[#F4F7FA] dark:bg-navy-950/70 border border-[#E2E8F0] dark:border-navy-800 hover:border-[#DC2626]/40 transition space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${sev.pill}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${sev.dot}`} />
                        {sev.label}
                      </span>
                      <span className="text-xs font-bold text-[#1E293B] dark:text-white truncate">
                        {displayName}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 line-clamp-1">
                      {alert.chief_complaint || alert.department_name || 'Emergency triage escalation'}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-700 text-[#123B5D] dark:text-slate-300 shrink-0">
                    {(alert.status || 'active').replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0] dark:border-navy-800 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400 font-mono">
                    <Clock className="w-3 h-3" />
                    {alert.created_at
                      ? new Date(alert.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Active'}
                  </span>
                  <div className="flex items-center gap-2">
                    {canViewPatientDetails && alert.patient_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/patients/${alert.patient_id}`)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Patient</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/triage')}
                      className="inline-flex items-center gap-1 font-semibold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      <span>Emergency Dept</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Quick Link */}
      <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-navy-800 bg-[#F4F7FA]/70 dark:bg-navy-950/40 rounded-b-2xl">
        <button
          type="button"
          onClick={() => navigate('/triage')}
          className="w-full py-2 rounded-xl bg-white dark:bg-navy-900 hover:bg-[#EAF2F8] dark:hover:bg-navy-800 border border-[#E2E8F0] dark:border-navy-700 text-xs font-semibold text-[#123B5D] dark:text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Siren className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>Open Emergency & Triage Desk</span>
        </button>
      </div>
    </div>
  );
};

export default EmergencyAlertCard;
