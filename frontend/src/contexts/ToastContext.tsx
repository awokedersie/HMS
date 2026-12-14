import React, { createContext, useContext, useState, useCallback } from 'react';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
  action?: ToastAction;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (type: Toast['type'], message: string, duration?: number, action?: ToastAction) => void;
  removeToast: (id: string) => void;
  clearToasts: () => void;
}

const DEFAULT_TOAST_CONTEXT: ToastContextType = {
  toasts: [],
  showToast: () => {},
  removeToast: () => {},
  clearToasts: () => {},
};

const ToastContext = createContext<ToastContextType>(DEFAULT_TOAST_CONTEXT);

export const useToast = () => {
  return useContext(ToastContext) || DEFAULT_TOAST_CONTEXT;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((type: Toast['type'], message: string, duration = 4500, action?: ToastAction) => {
    const id = Math.random().toString(36).substring(2, 9);
    const toast: Toast = { id, type, message, duration, action };

    setToasts(prev => [...prev, toast]);

    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, showToast, removeToast, clearToasts }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
};

const ToastContainer: React.FC<{ toasts: Toast[]; onRemove: (id: string) => void }> = ({ toasts, onRemove }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-20 right-4 z-[120] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)] sm:max-w-md">
      {toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: Toast; onRemove: (id: string) => void }> = ({ toast, onRemove }) => {
  const getToastStyles = (type: Toast['type']) => {
    switch (type) {
      case 'success':
        return 'bg-[#0a1329]/95 border-emerald-500/50 text-emerald-100';
      case 'error':
        return 'bg-[#0a1329]/95 border-rose-500/50 text-rose-100';
      case 'warning':
        return 'bg-[#0a1329]/95 border-amber-500/50 text-amber-100';
      case 'info':
        return 'bg-[#0a1329]/95 border-cyan-500/50 text-cyan-100';
      default:
        return 'bg-[#0a1329]/95 border-navy-700 text-slate-100';
    }
  };

  const getIcon = (type: Toast['type']) => {
    switch (type) {
      case 'success':
        return '✓';
      case 'error':
        return '✕';
      case 'warning':
        return '⚠';
      case 'info':
        return 'ℹ';
      default:
        return '';
    }
  };

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg backdrop-blur-sm animate-in slide-in-from-right-full duration-300 ${getToastStyles(toast.type)}`}
    >
      <span className="text-lg font-bold shrink-0">{getIcon(toast.type)}</span>
      <p className="text-sm font-medium flex-1">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onRemove(toast.id);
          }}
          className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white border border-white/20 transition shrink-0 cursor-pointer"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onRemove(toast.id)}
        className="text-current/70 hover:text-current transition shrink-0 cursor-pointer"
      >
        ✕
      </button>
    </div>
  );
};
