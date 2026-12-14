import React, { useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  X,
  RefreshCw,
  Search
} from 'lucide-react';

/* ─── 1. DashboardHeader ─────────────────────────────────────────────────── */
interface DashboardHeaderProps {
  title: string;
  amharicTitle?: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ElementType;
  actions?: React.ReactNode;
  showLiveClock?: boolean;
}

const formatAddisDateTime = (now: Date) => {
  try {
    const dateStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Addis_Ababa',
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(now);
    const timeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Addis_Ababa',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now);
    return { dateStr, timeStr };
  } catch {
    return {
      dateStr: now.toDateString(),
      timeStr: now.toLocaleTimeString(),
    };
  }
};

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  title,
  amharicTitle,
  subtitle,
  badge,
  icon: Icon,
  actions,
  showLiveClock = false,
}) => {
  const { language } = useLanguage();
  const [now, setNow] = React.useState<Date>(() => new Date());

  React.useEffect(() => {
    if (!showLiveClock) return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [showLiveClock]);

  const { dateStr, timeStr } = showLiveClock ? formatAddisDateTime(now) : { dateStr: '', timeStr: '' };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-[#E2E8F0] dark:border-navy-800/80 transition-colors">
      <div className="flex items-start sm:items-center gap-3 sm:gap-3.5 min-w-0">
        {Icon && (
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#EAF2F8] dark:bg-navy-800 border border-[#E2E8F0] dark:border-cyan-500/30 flex items-center justify-center text-[#123B5D] dark:text-cyan-400 shrink-0 shadow-2xs mt-0.5 sm:mt-0">
            <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-bold text-[#1E293B] dark:text-white tracking-tight leading-tight break-words">
              {title}
            </h1>
            {amharicTitle && language === 'am' && (
              <span className="text-xs sm:text-sm font-amharic font-semibold text-[#0D9488] dark:text-cyan-400 bg-[#0D9488]/10 px-2.5 py-0.5 rounded-lg border border-[#0D9488]/20 break-words">
                {amharicTitle}
              </span>
            )}
            {badge && (
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#123B5D] dark:bg-cyan-500/15 text-white dark:text-cyan-300 border border-[#123B5D] dark:border-cyan-500/30 shadow-sm shrink-0">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 mt-1 leading-normal break-words">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {(actions || showLiveClock) && (
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2.5 pt-1 sm:pt-0 shrink-0">
          {showLiveClock && (
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-700 shadow-2xs">
              <Clock className="w-4 h-4 text-[#0D9488] shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                  {dateStr}
                </div>
                <div className="text-xs font-bold font-mono text-[#123B5D] dark:text-white">
                  {timeStr} <span className="text-[10px] font-sans text-[#94A3B8]">EAT</span>
                </div>
              </div>
            </div>
          )}
          {actions}
        </div>
      )}
    </div>
  );
};

/* ─── 2. WelcomeBanner ───────────────────────────────────────────────────── */
interface WelcomeBannerProps {
  userName: string;
  roleName: string;
  departmentName?: string;
  dutyLabel?: string;
  isOnDuty?: boolean;
  onDutyToggle?: () => void;
  metrics?: Array<{ label: string; value: string | number }>;
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  userName,
  roleName,
  departmentName,
  dutyLabel,
  isOnDuty,
  onDutyToggle,
  metrics,
}) => {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#123B5D] p-4 sm:p-6 text-white border border-[#173E5B] shadow-sm">
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0D9488] text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white break-words">
              Alem Ketema Enat General Hospital
            </span>
            {departmentName && (
              <>
                <span className="text-white/40">•</span>
                <span className="text-xs text-white/85 font-medium break-words">{departmentName}</span>
              </>
            )}
          </div>
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white break-words">
            Welcome back, <span className="text-teal-200">{userName}</span>
          </h2>
          <p className="text-xs sm:text-sm text-white/80 font-normal leading-relaxed max-w-2xl break-words">
            Active workspace assigned as <span className="text-teal-200 font-semibold capitalize">{roleName}</span>. Real-time clinical telemetry and synchronized queues active.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {dutyLabel && onDutyToggle && (
            <button
              type="button"
              onClick={onDutyToggle}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isOnDuty
                  ? 'bg-[#16A34A]/20 text-emerald-200 border-emerald-400/40 hover:bg-[#16A34A]/30'
                  : 'bg-[#173E5B] text-white/90 border-white/15 hover:bg-white/10'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${isOnDuty ? 'bg-emerald-400 animate-pulse' : 'bg-[#94A3B8]'}`} />
              <span>{dutyLabel}</span>
            </button>
          )}

          {metrics && metrics.length > 0 && (
            <div className="grid grid-cols-3 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-4 sm:divide-x sm:divide-white/15 bg-[#173E5B] p-2.5 sm:px-4 sm:py-2.5 rounded-xl border border-white/10">
              {metrics.map((m, idx) => (
                <div key={idx} className={`text-center sm:text-left ${idx > 0 ? 'sm:pl-4 border-l border-white/10 sm:border-l-0' : ''}`}>
                  <div className="text-[9px] sm:text-[10px] text-white/70 uppercase font-semibold tracking-wider truncate">{m.label}</div>
                  <div className="text-xs sm:text-base font-bold text-teal-200 font-mono">{m.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─── 3. StatisticCard ───────────────────────────────────────────────────── */
export type StatVariant = 'navy' | 'cyan' | 'teal' | 'blue' | 'green' | 'purple' | 'orange' | 'amber' | 'rose';

interface StatisticCardProps {
  title: string;
  amharicTitle?: string;
  value: string | number;
  icon: React.ElementType;
  change?: string | number;
  changeType?: 'positive' | 'negative' | 'neutral';
  subtitle?: string;
  variant?: StatVariant;
  onClick?: () => void;
  className?: string;
}

const variantStyles: Record<StatVariant, {
  iconBg: string;
  iconColor: string;
  borderColor: string;
  glowHover: string;
}> = {
  navy: {
    iconBg: 'bg-[#123B5D]/10 dark:bg-cyan-500/15 border-[#123B5D]/20 dark:border-cyan-500/30',
    iconColor: 'text-[#123B5D] dark:text-cyan-400',
    borderColor: 'dark:border-cyan-500/30',
    glowHover: 'hover:border-[#123B5D] hover:shadow-md',
  },
  cyan: {
    iconBg: 'bg-[#EAF2F8] dark:bg-cyan-500/15 border-[#E2E8F0] dark:border-cyan-500/30',
    iconColor: 'text-[#123B5D] dark:text-cyan-400',
    borderColor: 'dark:border-cyan-500/30',
    glowHover: 'hover:border-[#0D9488] hover:shadow-md',
  },
  teal: {
    iconBg: 'bg-[#0D9488]/10 dark:bg-teal-500/15 border-[#0D9488]/20 dark:border-teal-500/30',
    iconColor: 'text-[#0D9488] dark:text-teal-400',
    borderColor: 'dark:border-teal-500/30',
    glowHover: 'hover:border-[#0D9488] hover:shadow-md',
  },
  blue: {
    iconBg: 'bg-[#2563EB]/10 dark:bg-blue-500/15 border-[#2563EB]/20 dark:border-blue-500/30',
    iconColor: 'text-[#2563EB] dark:text-blue-400',
    borderColor: 'dark:border-blue-500/30',
    glowHover: 'hover:border-[#2563EB] hover:shadow-md',
  },
  green: {
    iconBg: 'bg-[#16A34A]/10 dark:bg-emerald-500/15 border-[#16A34A]/20 dark:border-emerald-500/30',
    iconColor: 'text-[#16A34A] dark:text-emerald-400',
    borderColor: 'dark:border-emerald-500/30',
    glowHover: 'hover:border-[#16A34A] hover:shadow-md',
  },
  purple: {
    iconBg: 'bg-purple-50 dark:bg-purple-500/15 border-purple-200 dark:border-purple-500/30',
    iconColor: 'text-purple-700 dark:text-purple-400',
    borderColor: 'dark:border-purple-500/30',
    glowHover: 'hover:border-purple-500 hover:shadow-md',
  },
  orange: {
    iconBg: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    iconColor: 'text-[#F59E0B] dark:text-amber-400',
    borderColor: 'dark:border-amber-500/30',
    glowHover: 'hover:border-[#F59E0B] hover:shadow-md',
  },
  amber: {
    iconBg: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    iconColor: 'text-[#D97706] dark:text-amber-400',
    borderColor: 'dark:border-amber-500/30',
    glowHover: 'hover:border-[#F59E0B] hover:shadow-md',
  },
  rose: {
    iconBg: 'bg-red-50 dark:bg-rose-500/15 border-red-200 dark:border-rose-500/30',
    iconColor: 'text-[#DC2626] dark:text-rose-400',
    borderColor: 'dark:border-rose-500/30',
    glowHover: 'hover:border-[#DC2626] hover:shadow-md',
  },
};

export const StatisticCard: React.FC<StatisticCardProps> = ({
  title,
  amharicTitle,
  value,
  icon: Icon,
  change,
  changeType = 'neutral',
  subtitle,
  variant = 'cyan',
  onClick,
  className = '',
}) => {
  const { language } = useLanguage();
  const styles = variantStyles[variant];

  return (
    <div
      onClick={onClick}
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl bg-white dark:bg-navy-900 p-4 sm:p-5 border border-[#E2E8F0] ${styles.borderColor} shadow-sm min-h-[128px] sm:min-h-[138px] transition-all duration-200 ${styles.glowHover} ${
        onClick ? 'cursor-pointer active:scale-[0.99] hover:-translate-y-0.5' : ''
      } ${className}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0 flex-1">
            <span className="text-xs font-semibold text-[#64748B] dark:text-slate-300 leading-snug line-clamp-2 block break-words" title={title}>
              {title}
            </span>
            {amharicTitle && language === 'am' && (
              <span className="text-[10px] sm:text-[11px] font-amharic text-[#94A3B8] dark:text-slate-400 leading-tight block mt-0.5 break-words" title={amharicTitle}>
                {amharicTitle}
              </span>
            )}
          </div>
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconBg} ${styles.iconColor}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>

        <div className="text-2xl sm:text-3xl font-extrabold text-[#123B5D] dark:text-white font-mono tracking-tight leading-none mt-1 break-words">
          {value}
        </div>
      </div>

      {(change !== undefined || subtitle) && (
        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] dark:border-white/10 flex flex-wrap items-center justify-between text-xs gap-1 sm:gap-2">
          {change !== undefined && (
            <div
              className={`inline-flex items-center gap-1 font-semibold shrink-0 text-[10px] sm:text-xs ${
                changeType === 'positive'
                  ? 'text-[#16A34A] dark:text-emerald-400'
                  : changeType === 'negative'
                  ? 'text-[#DC2626] dark:text-rose-400'
                  : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              {changeType === 'positive' && <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
              {changeType === 'negative' && <TrendingDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
              <span>{change}</span>
            </div>
          )}
          {subtitle && (
            <span className="text-[10px] sm:text-[11px] text-[#94A3B8] dark:text-slate-400 leading-tight text-right ml-auto break-words">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── 4. PriorityBadge ───────────────────────────────────────────────────── */
export type PriorityLevel = 'emergency' | 'critical' | 'urgent' | 'normal' | 'routine';

interface PriorityBadgeProps {
  priority?: PriorityLevel | string;
  size?: 'sm' | 'md';
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority = 'normal', size = 'sm' }) => {
  const norm = priority.toLowerCase();
  const isEmergency = norm === 'emergency' || norm === 'critical';
  const isUrgent = norm === 'urgent';

  const py = size === 'sm' ? 'py-0.5' : 'py-1';
  const px = size === 'sm' ? 'px-2' : 'px-2.5';
  const txt = size === 'sm' ? 'text-[11px]' : 'text-xs';

  if (isEmergency) {
    return (
      <span className={`inline-flex items-center gap-1.5 font-bold ${txt} ${px} ${py} rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 shadow-2xs`}>
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
        <span>P1 Emergency</span>
      </span>
    );
  }

  if (isUrgent) {
    return (
      <span className={`inline-flex items-center gap-1.5 font-bold ${txt} ${px} ${py} rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30`}>
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>P2 Urgent</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${txt} ${px} ${py} rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/25`}>
      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
      <span>P3 Routine</span>
    </span>
  );
};

/* ─── 5. WorkflowTabs ────────────────────────────────────────────────────── */
export interface WorkflowTabItem {
  id: string;
  label: string;
  amharic?: string;
  count?: number;
  icon?: React.ElementType;
}

interface WorkflowTabsProps {
  tabs: WorkflowTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const WorkflowTabs: React.FC<WorkflowTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className = '',
}) => {
  return (
    <div className={`bg-[#EAF2F8]/80 dark:bg-navy-950/90 p-1.5 rounded-2xl flex gap-1.5 overflow-x-auto text-xs font-semibold border border-[#E2E8F0] dark:border-navy-800/80 ${className}`}>
      {tabs.map(tab => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer select-none ${
              isActive
                ? 'bg-white dark:bg-navy-900 text-[#123B5D] dark:text-cyan-300 shadow-xs font-bold border border-[#E2E8F0] dark:border-cyan-500/30'
                : 'text-[#64748B] dark:text-slate-400 hover:text-[#123B5D] dark:hover:text-white hover:bg-white/60 dark:hover:bg-navy-800/50'
            }`}
          >
            {Icon && <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0D9488] dark:text-cyan-400' : ''}`} />}
            <span className="truncate">{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono leading-tight ${
                  isActive
                    ? 'bg-[#0D9488]/10 text-[#0D9488] dark:text-cyan-300 border border-[#0D9488]/25'
                    : 'bg-[#E2E8F0] dark:bg-navy-800 text-[#64748B] dark:text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

/* ─── 6. PatientCard (Mobile-Friendly Responsive Patient Component) ─────── */
interface PatientCardProps {
  id: string | number;
  mrn: string;
  name: string;
  age?: number | null;
  gender?: string;
  encounterNumber?: string;
  departmentName?: string;
  chiefComplaint?: string;
  currentStage?: string;
  priority?: PriorityLevel | string;
  elapsedMinutes?: number;
  assignedDoctor?: string;
  room?: string;
  safetyFlags?: {
    allergies?: string;
    bloodType?: string;
  };
  actions?: React.ReactNode;
}

export const PatientCard: React.FC<PatientCardProps> = ({
  id: _id,
  mrn,
  name,
  age,
  gender,
  encounterNumber,
  departmentName,
  chiefComplaint,
  currentStage,
  priority = 'normal',
  elapsedMinutes,
  assignedDoctor,
  room,
  safetyFlags,
  actions,
}) => {
  const [expanded, setExpanded] = useState(false);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0])
    .join('')
    .toUpperCase() || 'P';

  const hasAllergy = safetyFlags?.allergies && safetyFlags.allergies.toLowerCase() !== 'none';

  return (
    <div className="rounded-2xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 p-4 sm:p-5 shadow-xs transition-all space-y-3 hover:border-cyan-500/30">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 text-cyan-500 dark:text-cyan-300 font-black text-sm flex items-center justify-center shrink-0 border border-cyan-500/30">
            {initials}
          </div>
          <div className="min-w-0">
            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              {name}
            </h3>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-cyan-600 dark:text-cyan-400 font-bold">{mrn}</span>
              {gender && <span>• {gender}</span>}
              {age !== undefined && age !== null && <span>• {age}y</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <PriorityBadge priority={priority} />
          {elapsedMinutes !== undefined && (
            <span className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold ${
              elapsedMinutes > 30 ? 'text-rose-500 animate-pulse' : 'text-slate-400'
            }`}>
              <Clock className="w-3 h-3" />
              <span>{elapsedMinutes}m wait</span>
            </span>
          )}
        </div>
      </div>

      {chiefComplaint && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-navy-950/70 border border-slate-100 dark:border-navy-800 text-xs space-y-0.5">
          <div className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
            Chief Concern / Complaint
          </div>
          <div className="text-slate-900 dark:text-slate-100 font-semibold">{chiefComplaint}</div>
          {departmentName && (
            <div className="text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">{departmentName}</div>
          )}
        </div>
      )}

      {/* Safety alert chips */}
      {(hasAllergy || safetyFlags?.bloodType) && (
        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          {hasAllergy && (
            <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-bold flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Allergy: {safetyFlags.allergies}
            </span>
          )}
          {safetyFlags?.bloodType && (
            <span className="px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/25 font-semibold">
              Blood {safetyFlags.bloodType}
            </span>
          )}
        </div>
      )}

      {/* Expandable Meta details */}
      {expanded && (
        <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-navy-950/90 border border-slate-200/60 dark:border-navy-800 text-xs grid grid-cols-2 gap-2 animate-fadeIn">
          {encounterNumber && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Encounter</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">{encounterNumber}</span>
            </div>
          )}
          {currentStage && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Stage</span>
              <span className="text-slate-800 dark:text-slate-200 font-semibold">{currentStage}</span>
            </div>
          )}
          {assignedDoctor && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Doctor</span>
              <span className="text-slate-800 dark:text-slate-200">{assignedDoctor}</span>
            </div>
          )}
          {room && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Room</span>
              <span className="text-slate-800 dark:text-slate-200">{room}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-navy-800">
        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" /> Less info
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" /> More info
            </>
          )}
        </button>

        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
};

/* ─── 7. ChartCard ───────────────────────────────────────────────────────── */
interface ChartCardProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  actions,
  children,
  className = '',
}) => {
  return (
    <div className={`rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 p-4 sm:p-5 shadow-[0_1px_3px_rgba(18,59,93,0.05)] transition-colors ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0] dark:border-navy-800/80">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-[#1E293B] dark:text-white tracking-tight">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div>{children}</div>
    </div>
  );
};

/* ─── 8. EmptyState ──────────────────────────────────────────────────────── */
interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ElementType;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Search,
  action,
}) => {
  return (
    <div className="rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 p-8 sm:p-12 text-center shadow-2xs">
      <div className="w-12 h-12 rounded-2xl bg-[#EAF2F8] dark:bg-navy-800 text-[#123B5D] dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="font-bold text-[#1E293B] dark:text-white text-sm sm:text-base">{title}</h4>
      <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 max-w-sm mx-auto">{description}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-4 px-4 py-2 bg-[#0D9488] hover:bg-[#0f766e] text-white rounded-xl text-xs font-semibold shadow-xs transition active:scale-95 cursor-pointer"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};

/* ─── 9. ErrorBanner (Inline Accessible Alert Display) ──────────────────── */
interface ErrorBannerProps {
  message: string;
  title?: string;
  variant?: 'error' | 'warning';
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  message,
  title,
  variant = 'error',
  onRetry,
  onDismiss,
  className = '',
}) => {
  const isWarning = variant === 'warning';
  return (
    <div
      role="alert"
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border shadow-2xs transition-all ${
        isWarning
          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
          : 'bg-red-50 dark:bg-rose-950/60 border-red-200 dark:border-rose-500/40 text-red-900 dark:text-rose-200'
      } ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
            isWarning
              ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/30 text-[#D97706] dark:text-amber-400'
              : 'bg-red-100 dark:bg-rose-500/15 border-red-300 dark:border-rose-500/30 text-[#DC2626] dark:text-rose-400'
          }`}
        >
          {isWarning ? <AlertTriangle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          {title && (
            <p className={`text-xs font-bold uppercase tracking-wider ${isWarning ? 'text-[#D97706] dark:text-amber-300' : 'text-[#DC2626] dark:text-rose-300'}`}>
              {title}
            </p>
          )}
          <p className="text-xs sm:text-sm font-medium break-words">{message}</p>
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                isWarning
                  ? 'bg-white dark:bg-amber-500/15 hover:bg-amber-100 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                  : 'bg-white dark:bg-rose-500/15 hover:bg-red-100 border-red-300 dark:border-rose-500/40 text-red-900 dark:text-rose-200'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] dark:text-slate-300 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── 10. StatusToast (Header-Safe Floating Notification) ────────────────── */
interface StatusToastProps {
  type: 'success' | 'error' | 'warning';
  message: string;
  onClose?: () => void;
}

export const StatusToast: React.FC<StatusToastProps> = ({ type, message, onClose }) => {
  const styles =
    type === 'success'
      ? 'bg-white dark:bg-[#0a1329]/95 border-[#16A34A]/40 text-[#1E293B] dark:text-emerald-100'
      : type === 'warning'
      ? 'bg-white dark:bg-[#0a1329]/95 border-[#F59E0B]/50 text-[#1E293B] dark:text-amber-100'
      : 'bg-white dark:bg-[#0a1329]/95 border-[#DC2626]/40 text-[#1E293B] dark:text-rose-100';

  const iconColor =
    type === 'success' ? 'text-[#16A34A]' : type === 'warning' ? 'text-[#F59E0B]' : 'text-[#DC2626]';

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`fixed top-20 right-4 z-[120] max-w-[calc(100vw-2rem)] sm:max-w-md px-4 py-3 rounded-2xl shadow-lg border backdrop-blur-md text-xs sm:text-sm font-semibold flex items-center gap-3 transition-all ${styles}`}
    >
      {type === 'success' ? (
        <CheckCircle2 className={`w-5 h-5 shrink-0 ${iconColor}`} />
      ) : (
        <AlertTriangle className={`w-5 h-5 shrink-0 ${iconColor}`} />
      )}
      <span className="flex-1 break-words">{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="p-1 rounded-lg text-[#64748B] hover:text-[#1E293B] dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

/* ─── 11. ConfirmDialog (Error Prevention, Closure & Keyboard Esc Support) ── */
interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onConfirm: (reason?: string) => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Provide a brief reason...',
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setReason('');
      setReasonError('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const handleConfirmClick = () => {
    if (requireReason && !reason.trim()) {
      setReasonError(`${reasonLabel} is required before continuing.`);
      return;
    }
    setReasonError('');
    void onConfirm(requireReason ? reason.trim() : undefined);
  };

  const confirmBtnCls =
    variant === 'danger'
      ? 'bg-[#DC2626] hover:bg-red-700 text-white'
      : variant === 'warning'
      ? 'bg-[#D97706] hover:bg-amber-700 text-white'
      : 'bg-[#0D9488] hover:bg-[#0f766e] text-white';

  const iconWrapCls =
    variant === 'danger'
      ? 'bg-red-100 text-[#DC2626] dark:bg-rose-500/15 dark:text-rose-400'
      : variant === 'warning'
      ? 'bg-amber-100 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-400'
      : 'bg-[#EAF2F8] text-[#123B5D] dark:bg-cyan-500/15 dark:text-cyan-400';

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-700 shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconWrapCls}`}>
              {variant === 'primary' ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <h3 id="confirm-dialog-title" className="text-base font-bold text-[#1E293B] dark:text-white">
                {title}
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 mt-1 leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          {requireReason && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#1E293B] dark:text-slate-200">
                {reasonLabel} <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                rows={2}
                autoFocus
                value={reason}
                onChange={e => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError('');
                }}
                placeholder={reasonPlaceholder}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-[#F4F7FA] dark:bg-navy-950 text-[#1E293B] dark:text-white focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
              {reasonError && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-rose-400">
                  {reasonError}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-navy-800">
            <button
              type="button"
              disabled={isLoading}
              onClick={onCancel}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-navy-700 text-xs font-bold text-[#64748B] dark:text-slate-300 hover:bg-[#F4F7FA] dark:hover:bg-navy-800 transition cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleConfirmClick}
              className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5 ${confirmBtnCls}`}
            >
              {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{isLoading ? 'Processing...' : confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
