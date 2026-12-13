import React from 'react';
import {
  Activity,
  UserPlus,
  CalendarCheck,
  FlaskConical,
  Pill,
  Wallet,
  Bed,
  ShieldCheck,
} from 'lucide-react';

export interface HospitalActivityItem {
  id: string;
  type: 'registration' | 'appointment' | 'lab' | 'prescription' | 'payment' | 'admission' | 'audit' | string;
  description: string;
  actor: string;
  status?: string;
  timestamp: string;
}

interface RecentActivitiesProps {
  activities: HospitalActivityItem[];
  loading?: boolean;
}

const getActivityMeta = (type: string) => {
  switch (type) {
    case 'registration':
      return { icon: UserPlus, color: 'text-[#123B5D] bg-[#EAF2F8] border-[#E2E8F0]' };
    case 'appointment':
      return { icon: CalendarCheck, color: 'text-[#2563EB] bg-blue-50 border-blue-200' };
    case 'lab':
      return { icon: FlaskConical, color: 'text-purple-700 bg-purple-50 border-purple-200' };
    case 'prescription':
      return { icon: Pill, color: 'text-[#0D9488] bg-[#0D9488]/10 border-[#0D9488]/20' };
    case 'payment':
      return { icon: Wallet, color: 'text-[#16A34A] bg-emerald-50 border-emerald-200' };
    case 'admission':
      return { icon: Bed, color: 'text-[#D97706] bg-amber-50 border-amber-200' };
    default:
      return { icon: ShieldCheck, color: 'text-[#123B5D] bg-[#EAF2F8] border-[#E2E8F0]' };
  }
};

export const RecentActivities: React.FC<RecentActivitiesProps> = ({
  activities,
  loading = false,
}) => {
  return (
    <div className="rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 shadow-[0_1px_3px_rgba(18,59,93,0.05)] flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-navy-800 flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-[#EAF2F8] dark:bg-navy-800 border border-[#E2E8F0] dark:border-navy-700 flex items-center justify-center text-[#123B5D] dark:text-cyan-400 shrink-0">
          <Activity className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#1E293B] dark:text-white">
            Recent Hospital Activities
          </h3>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
            Live clinical & operational timeline
          </p>
        </div>
      </div>

      {/* Timeline Body */}
      <div className="p-4 flex-1 max-h-[380px] overflow-y-auto">
        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex gap-3 items-center">
                <div className="w-8 h-8 rounded-xl bg-[#EAF2F8] dark:bg-navy-800 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 bg-[#EAF2F8] dark:bg-navy-800 rounded w-3/4" />
                  <div className="h-2.5 bg-[#F4F7FA] dark:bg-navy-950 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="py-10 text-center">
            <Activity className="w-8 h-8 text-[#94A3B8] mx-auto mb-2 opacity-60" />
            <p className="text-xs font-semibold text-[#1E293B] dark:text-white">
              No recent activities recorded
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              Clinical and billing transactions will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-[#E2E8F0] dark:before:bg-navy-800">
            {activities.map((item) => {
              const meta = getActivityMeta(item.type);
              const Icon = meta.icon;
              return (
                <div key={item.id} className="relative flex items-start gap-3">
                  <div
                    className={`relative z-10 -ml-4 w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.color} dark:bg-navy-800 dark:border-navy-700`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1E293B] dark:text-white leading-snug">
                        {item.description}
                      </p>
                      {item.status && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F4F7FA] dark:bg-navy-800 text-[#64748B] dark:text-slate-300 border border-[#E2E8F0] dark:border-navy-700 capitalize shrink-0">
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                      <span className="truncate font-medium text-[#123B5D] dark:text-cyan-300">
                        {item.actor}
                      </span>
                      <span className="font-mono text-[10px] text-[#94A3B8] shrink-0">
                        {item.timestamp
                          ? new Date(item.timestamp).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default RecentActivities;
