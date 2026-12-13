import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldOff, ArrowLeft, Home } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getDashboardRouteForRole } from '../utils/roleRoutes';

const UnauthorizedPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const homeRoute = user ? getDashboardRouteForRole(user.role) : '/home';

  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#070e1e] text-[#1E293B] dark:text-white flex items-center justify-center px-4">
      <div className="text-center max-w-md bg-white dark:bg-[#0a1329] border border-[#E2E8F0] dark:border-rose-500/30 rounded-2xl p-8 shadow-lg">
        <div className="w-16 h-16 bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/30 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <ShieldOff className="w-8 h-8 text-[#DC2626] dark:text-rose-400" />
        </div>
        <h1 className="text-2xl font-bold text-[#123B5D] dark:text-white mb-2">Access Denied</h1>
        <p className="text-[#64748B] dark:text-slate-300 text-sm mb-2 leading-relaxed">
          You don't have permission to view this page.
        </p>
        {user && (
          <p className="text-xs text-[#64748B] dark:text-slate-400 mb-7">
            Your role (<span className="font-semibold text-[#0D9488] dark:text-cyan-400 capitalize">{user.role?.replace(/_/g, ' ')}</span>) does not have access to this section.
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-enterprise-secondary"
          >
            <ArrowLeft className="w-4 h-4" /> Go Back
          </button>
          <Link
            to={homeRoute}
            className="btn-enterprise-primary"
          >
            <Home className="w-4 h-4" /> My Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};

export default UnauthorizedPage;
