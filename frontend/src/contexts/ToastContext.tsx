import React, { createContext, useContext, useState, useCallback } from 'react';
import * as ToastPrimitive from '@radix-ui/react-toast';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (type: Toast['type'], message: string, duration?: number) => void;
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

  const showToast = useCallback((type: Toast['type'], message: string, duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    const toast: Toast = { id, type, message, duration };

    setToasts(prev => [...prev, toast]);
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
      <ToastPrimitive.Provider swipeDirection="right">
        {toasts.map(toast => (
          <ToastItem key={toast.id} toast={toast} onRemove={removeToast} />
        ))}
        <ToastPrimitive.Viewport className="fixed top-20 right-4 z-[120] flex flex-col gap-2 w-full max-w-[calc(100vw-2rem)] sm:max-w-md outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
};

const ToastItem: React.FC<{ toast: Toast; onRemove: (id: string) => void }> = ({ toast, onRemove }) => {
  const getToastStyles = (type: Toast['type']) => {
    switch (type) {
      case 'success':
        return 'bg-green-50 dark:bg-green-950/95 border-green-500 text-green-800 dark:text-green-100';
      case 'error':
        return 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-100';
      case 'warning':
        return 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-100';
      case 'info':
        return 'bg-blue-50 dark:bg-blue-950/40 border-primary text-blue-900 dark:text-blue-100';
      default:
        return 'bg-card border-border text-foreground';
    }
  };

  const getIcon = (type: Toast['type']) => {
    const className = "w-5 h-5 shrink-0";
    switch (type) {
      case 'success':
        return <CheckCircle2 className={`${className} text-green-600 dark:text-green-400`} />;
      case 'error':
        return <XCircle className={className} />;
      case 'warning':
        return <AlertTriangle className={className} />;
      case 'info':
        return <Info className={className} />;
      default:
        return null;
    }
  };

  return (
    <ToastPrimitive.Root
      duration={toast.duration}
      onOpenChange={(open) => !open && onRemove(toast.id)}
      className={`group flex items-center gap-3 px-4 py-3 rounded-xl border-2 shadow-lg backdrop-blur-sm data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-right-full ${getToastStyles(toast.type)}`}
    >
      {getIcon(toast.type)}
      <ToastPrimitive.Description className="text-sm font-semibold flex-1">
        {toast.message}
      </ToastPrimitive.Description>
      <ToastPrimitive.Close
        className="text-current/70 hover:text-current transition rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10"
        aria-label="Close"
      >
        <X className="w-4 h-4" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
};
