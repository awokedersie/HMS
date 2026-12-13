import React from 'react';
import { Search, AlertTriangle, CheckCircle2, X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DashboardHeader as PageHeader,
  StatisticCard as DashboardCard,
  EmptyState,
  ErrorBanner,
  StatusToast,
} from '../common/PremiumUI';
import { FormInput, FormSelect, FormTextarea } from '../forms';

export {
  PageHeader,
  DashboardCard,
  EmptyState,
  ErrorBanner,
  StatusToast,
  FormInput,
  FormSelect,
  FormTextarea,
};

/* ── StatusBadge ───────────────────────────────────────────────────────────── */
export type SemanticStatus =
  | 'success'
  | 'completed'
  | 'active'
  | 'paid'
  | 'warning'
  | 'urgent'
  | 'pending'
  | 'danger'
  | 'critical'
  | 'emergency'
  | 'cancelled'
  | 'info'
  | 'neutral';

const STATUS_STYLE_MAP: Record<string, string> = {
  success: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  completed: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  active: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  paid: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  normal: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  warning: 'bg-amber-50 text-[#F59E0B] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  urgent: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  pending: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  danger: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  critical: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  emergency: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  cancelled: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  info: 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  neutral: 'bg-[#F4F7FA] text-[#64748B] border-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const StatusBadge: React.FC<{
  status: string;
  label?: string;
  className?: string;
}> = ({ status, label, className = '' }) => {
  const key = status.toLowerCase();
  const styles = STATUS_STYLE_MAP[key] || STATUS_STYLE_MAP.neutral;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${styles} ${className}`}
    >
      {label || status.replace(/_/g, ' ')}
    </span>
  );
};

/* ── SearchInput ───────────────────────────────────────────────────────────── */
export const SearchInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = 'Search...', className = '' }) => (
  <div className={`relative ${className}`}>
    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-border bg-white dark:bg-card pl-9 pr-8 text-sm text-[#1E293B] dark:text-foreground placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488] transition"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Clear search"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#1E293B] cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

/* ── FilterPanel ───────────────────────────────────────────────────────────── */
export const FilterPanel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`bg-white dark:bg-card rounded-2xl border border-[#E2E8F0] dark:border-border p-4 shadow-[0_1px_2px_rgba(18,59,93,0.04)] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between ${className}`}
  >
    {children}
  </div>
);

/* ── LoadingSkeleton ───────────────────────────────────────────────────────── */
export const LoadingSkeleton: React.FC<{ rows?: number; columns?: number }> = ({
  rows = 5,
  columns = 5,
}) => (
  <div className="enterprise-table-container p-4 space-y-3">
    {Array.from({ length: rows }).map((_, rIdx) => (
      <div key={rIdx} className="grid gap-3 animate-pulse" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((__, cIdx) => (
          <div key={cIdx} className="h-4 bg-[#EAF2F8] dark:bg-slate-800 rounded-md" />
        ))}
      </div>
    ))}
  </div>
);

/* ── ConfirmDialog ─────────────────────────────────────────────────────────── */
export const ConfirmDialog: React.FC<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white dark:bg-card border border-[#E2E8F0] dark:border-border rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              variant === 'danger' ? 'bg-red-50 text-[#DC2626]' : 'bg-[#EAF2F8] text-[#123B5D]'
            }`}
          >
            {variant === 'danger' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1E293B] dark:text-white">{title}</h3>
            <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-border">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-enterprise-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`h-10 px-4 rounded-xl text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 ${
              variant === 'danger' ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-[#0D9488] hover:bg-[#0f766e]'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── DataTable ─────────────────────────────────────────────────────────────── */
export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Adjust your search or filters to see records.',
  page,
  totalPages,
  onPageChange,
}: {
  data: T[];
  columns: DataTableColumn<T>[];
  keyExtractor: (row: T) => string | number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  page?: number;
  totalPages?: number;
  onPageChange?: (next: number) => void;
}) {
  if (loading) {
    return <LoadingSkeleton rows={5} columns={Math.min(columns.length, 6)} />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="enterprise-table-container">
      <div className="overflow-x-auto">
        <table className="enterprise-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`enterprise-th ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={keyExtractor(row)} className="enterprise-tr">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`enterprise-td ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page !== undefined && totalPages !== undefined && totalPages > 1 && onPageChange && (
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-border bg-[#F4F7FA] dark:bg-card flex items-center justify-between text-xs text-[#64748B]">
          <span>
            Page <strong className="text-[#1E293B] dark:text-white">{page}</strong> of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#EAF2F8] disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4 text-[#123B5D]" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#EAF2F8] disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4 text-[#123B5D]" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── NotificationDropdown (Standalone Helper) ──────────────────────────────── */
export const NotificationDropdown: React.FC<{
  items: Array<{ id: number | string; title: string; message: string; is_read?: boolean; created_at?: string }>;
  onMarkAllRead?: () => void;
}> = ({ items, onMarkAllRead }) => {
  const unread = items.filter((i) => !i.is_read).length;
  return (
    <div className="w-80 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0a1329] rounded-2xl shadow-xl border border-[#E2E8F0] dark:border-navy-800 overflow-hidden text-[#1E293B] dark:text-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-navy-800 bg-[#F4F7FA] dark:bg-navy-900">
        <span className="text-xs font-bold text-[#123B5D] dark:text-white">Notifications</span>
        {unread > 0 && onMarkAllRead && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-[11px] font-semibold text-[#0D9488] hover:underline cursor-pointer"
          >
            Mark all read
          </button>
        )}
      </div>
      <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-navy-800">
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No notifications</p>
        ) : (
          items.map((n) => (
            <div key={n.id} className={`p-3 text-xs ${!n.is_read ? 'bg-[#EAF2F8]/60 dark:bg-cyan-950/30' : ''}`}>
              <p className="font-bold">{n.title}</p>
              <p className="text-[#64748B] dark:text-slate-300 mt-0.5 line-clamp-2">{n.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
