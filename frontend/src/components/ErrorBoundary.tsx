import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { getDashboardRouteForRole } from '../utils/roleRoutes';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    try {
      const storedUser = localStorage.getItem('user');
      const role = storedUser ? JSON.parse(storedUser)?.role : undefined;
      window.location.href = getDashboardRouteForRole(role);
    } catch {
      window.location.href = '/dashboard';
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#070e1e] text-[#1E293B] dark:text-white flex items-center justify-center p-6">
          <div
            role="alert"
            className="max-w-lg w-full bg-white dark:bg-[#0a1329] rounded-2xl shadow-xl border border-[#E2E8F0] dark:border-rose-500/30 p-8 text-center space-y-6 animate-fade-in"
          >
            <div className="w-16 h-16 bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/30 text-[#DC2626] dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-[#123B5D] dark:text-white">Something went wrong</h2>
              <p className="text-[#64748B] dark:text-slate-300 text-sm">
                An unexpected UI exception occurred in the Hospital Management application.
              </p>
            </div>

            {this.state.error && (
              <div className="p-4 bg-[#F4F7FA] dark:bg-[#070e1e] border border-[#E2E8F0] dark:border-navy-700/80 rounded-xl text-left overflow-auto max-h-40">
                <p className="text-xs font-mono text-[#DC2626] dark:text-rose-400 font-semibold mb-1">
                  {this.state.error.name}: {this.state.error.message}
                </p>
                {this.state.errorInfo?.componentStack && (
                  <pre className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 whitespace-pre-wrap">
                    {this.state.errorInfo.componentStack.slice(0, 300)}...
                  </pre>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-enterprise-primary"
              >
                <RefreshCw className="w-4 h-4" /> Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="btn-enterprise-secondary"
              >
                <Home className="w-4 h-4 text-[#0D9488]" /> Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
