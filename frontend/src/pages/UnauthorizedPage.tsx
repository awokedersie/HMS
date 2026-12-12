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
    <div className="min-h-screen bg-[#070e1e] text-white flex items-center justify-center px-4">
      <div className="text-center max-w-md bg-[#0a1329] border border-rose-500/30 rounded-3xl p-8 shadow-2xl">
        <div className="w-20 h-20 bg-rose-500/15 border border-rose-500/30 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldOff className="w-10 h-10 text-rose-400" />
        </div>
        <h1 className="text-3xl font-extrabold text-white mb-3">Access Denied</h1>
        <p className="text-slate-300 text-sm mb-2 leading-relaxed">
          You don't have permission to view this page.
        </p>
        {user && (
          <p className="text-xs text-slate-400 mb-8">
            Your role (<span className="font-semibold text-cyan-400 capitalize">{user.role?.replace(/_/g, ' ')}</span>) does not have access to this section.
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center justify-center gap-2 px-6 py-2.5 border border-navy-700 bg-navy-900 text-slate-200 font-semibold rounded-xl hover:bg-navy-800 transition-colors text-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Go Back
          </button>
          <Link
            to={homeRoute}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-500 hover:to-blue-500 transition-colors text-sm"
          >
            <Home className="w-4 h-4" /> My Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};

export default UnauthorizedPage;
