import React from 'react';
import { useToast } from '../contexts/ToastContext';
import { CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';

/**
 * Toast Demo Component
 * 
 * This component demonstrates all toast notification types.
 * Remove this file after testing or keep it for internal demos.
 */
const ToastDemo: React.FC = () => {
  const { showToast } = useToast();

  return (
    <div className="p-8 space-y-4 max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold text-foreground mb-6">Toast Notification Demo</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Success Toast */}
        <button
          onClick={() => showToast('success', 'Patient Updated Successfully')}
          className="flex items-center gap-3 p-4 rounded-xl bg-green-50 dark:bg-green-950/40 border-2 border-green-500 text-green-800 dark:text-green-100 hover:bg-green-100 dark:hover:bg-green-950/60 transition cursor-pointer"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <div className="text-left">
            <div className="font-bold text-sm">Success Toast</div>
            <div className="text-xs opacity-70">Click to show</div>
          </div>
        </button>

        {/* Error Toast */}
        <button
          onClick={() => showToast('error', 'Failed to save patient record')}
          className="flex items-center gap-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 text-rose-900 dark:text-rose-100 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition cursor-pointer"
        >
          <XCircle className="w-5 h-5 shrink-0" />
          <div className="text-left">
            <div className="font-bold text-sm">Error Toast</div>
            <div className="text-xs opacity-70">Click to show</div>
          </div>
        </button>

        {/* Warning Toast */}
        <button
          onClick={() => showToast('warning', 'Please review patient information before submitting')}
          className="flex items-center gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-500 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition cursor-pointer"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div className="text-left">
            <div className="font-bold text-sm">Warning Toast</div>
            <div className="text-xs opacity-70">Click to show</div>
          </div>
        </button>

        {/* Info Toast */}
        <button
          onClick={() => showToast('info', 'Patient record synchronized with database')}
          className="flex items-center gap-3 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border-2 border-blue-500 text-blue-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-950/60 transition cursor-pointer"
        >
          <Info className="w-5 h-5 shrink-0" />
          <div className="text-left">
            <div className="font-bold text-sm">Info Toast</div>
            <div className="text-xs opacity-70">Click to show</div>
          </div>
        </button>
      </div>

      <div className="mt-8 p-4 bg-muted/50 rounded-xl border border-border">
        <h3 className="font-bold text-sm text-foreground mb-2">Features:</h3>
        <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
          <li>Auto-dismiss after 4 seconds</li>
          <li>Swipe right to dismiss on mobile</li>
          <li>Click X button to close</li>
          <li>Fully accessible with keyboard navigation</li>
          <li>Stacks multiple notifications</li>
          <li>Dark mode support</li>
        </ul>
      </div>

      <div className="mt-4 p-4 bg-primary/5 rounded-xl border border-primary/20">
        <h3 className="font-bold text-sm text-foreground mb-2">Usage in Code:</h3>
        <pre className="text-xs bg-background p-3 rounded-lg overflow-x-auto">
          <code>{`import { useToast } from '../contexts/ToastContext';

const { showToast } = useToast();

// Show success notification
showToast('success', 'Patient Updated Successfully');

// Show error notification
showToast('error', 'Failed to save patient');

// Custom duration (default: 4000ms)
showToast('info', 'Quick message', 2000);`}</code>
        </pre>
      </div>
    </div>
  );
};

export default ToastDemo;
