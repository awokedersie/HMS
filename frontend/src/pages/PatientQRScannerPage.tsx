import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck, History, User,
  ArrowRight, Smartphone, Laptop, Clock,
  FileText, Activity, Stethoscope, Pill, Receipt, FlaskConical, RefreshCw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PatientQRScanner, { VerifiedPatient } from '../components/PatientQRScanner';
import { useAuth } from '../contexts/AuthContext';
import api from '../services/api';
import { getRolePatientWorkflowUrl, getRoleWorkflowLabel } from '../utils/roleWorkflowRouting';

interface ScanHistoryItem {
  patient: VerifiedPatient;
  scannedAt: Date;
  department?: string;
  scannedBy?: string;
}

const PatientQRScannerPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyScope, setHistoryScope] = useState<'all' | 'mine'>('all');

  const fetchRecentScans = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await api.get('/patients/qr/recent-scans', {
        params: { limit: 10, mine: historyScope === 'mine' ? 'true' : 'false' }
      });
      const rows = res.data?.data?.scans || [];
      setScanHistory(
        rows.map((r: any) => ({
          patient: r.patient,
          scannedAt: new Date(r.scanned_at),
          department: r.department,
          scannedBy: r.scanned_by
        }))
      );
    } catch (err) {
      console.warn('Failed to load recent QR scans from database:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [historyScope]);

  useEffect(() => {
    void fetchRecentScans();
  }, [fetchRecentScans]);

  const handlePatientVerified = (result: { patient: VerifiedPatient; verified_at?: string }) => {
    setScanHistory(prev => {
      const filtered = prev.filter(item => item.patient.id !== result.patient.id);
      return [
        {
          patient: result.patient,
          scannedAt: result.verified_at ? new Date(result.verified_at) : new Date(),
          department: user?.role?.toUpperCase(),
          scannedBy: user ? `${user.firstName} ${user.lastName}` : undefined
        },
        ...filtered
      ].slice(0, 10);
    });
    void fetchRecentScans();
  };

  const getRoleQuickLinks = () => {
    switch (user?.role) {
      case 'receptionist':
        return [
          { label: 'Reception Workflow', path: '/reception-workflow', icon: FileText },
          { label: 'Patient Directory', path: '/patients', icon: User },
        ];
      case 'doctor':
        return [
          { label: 'Consultation Room', path: '/consultation', icon: Stethoscope },
          { label: 'Doctor Dashboard', path: '/doctor', icon: Activity },
        ];
      case 'nurse':
        return [
          { label: 'Triage Dashboard', path: '/triage', icon: Activity },
          { label: 'Vitals Management', path: '/vitals', icon: Stethoscope },
        ];
      case 'lab_technician':
        return [
          { label: 'Laboratory Dashboard', path: '/lab-dashboard', icon: FlaskConical },
          { label: 'Lab Tests Catalog', path: '/lab-tests', icon: FileText },
        ];
      case 'pharmacist':
        return [
          { label: 'Pharmacy Dashboard', path: '/pharmacy', icon: Pill },
          { label: 'Prescriptions Queue', path: '/prescriptions', icon: FileText },
        ];
      case 'cashier':
        return [
          { label: 'Cashier Dashboard', path: '/cashier', icon: Receipt },
          { label: 'Invoices & Billing', path: '/invoices', icon: FileText },
        ];
      default:
        return [
          { label: 'Patient Management', path: '/patients', icon: User },
          { label: 'General Dashboard', path: '/dashboard', icon: Activity },
        ];
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#123B5D] text-white p-6 sm:p-8 rounded-2xl shadow-sm border border-[#173E5B]">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-teal-400 text-xs font-black uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Alem Ketema Enat Hospital Patient Identification
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Dual-Device QR Scanner
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
            High-speed optical QR code verification using built-in webcams, desktop USB cameras, Android rear/front cameras, and iPhone Safari/Chrome mobile browsers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/10 text-xs font-semibold flex items-center gap-2">
            <Laptop className="w-4 h-4 text-teal-300" />
            <span>Desktop & Laptop</span>
          </div>
          <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/10 text-xs font-semibold flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-indigo-300" />
            <span>Android & iOS</span>
          </div>
        </div>
      </div>

      {/* Main Scanner Section */}
      <PatientQRScanner
        autoStart={true}
        onPatientVerified={handlePatientVerified}
        onContinue={(result) => navigate(getRolePatientWorkflowUrl(user?.role || '', result.patient.id))}
        continueLabel={`Open in ${getRoleWorkflowLabel(user?.role || '')}`}
        showHeader={true}
      />

      {/* Bottom Grid: Recent Scans & Security Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Database Scans (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2 font-black text-sm text-slate-900 dark:text-white">
              <History className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Recent Audited Patient Scans (Live DB)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setHistoryScope('all')}
                  className={`px-2.5 py-1 rounded-md transition ${historyScope === 'all' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500'}`}
                >
                  All Staff
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryScope('mine')}
                  className={`px-2.5 py-1 rounded-md transition ${historyScope === 'mine' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500'}`}
                >
                  My Scans
                </button>
              </div>
              <button
                type="button"
                onClick={() => void fetchRecentScans()}
                disabled={historyLoading}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 transition disabled:opacity-50"
                title="Refresh scan history from PostgreSQL"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
              </button>
              <span className="text-xs font-bold text-slate-400">
                {scanHistory.length} identified
              </span>
            </div>
          </div>

          {historyLoading && scanHistory.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Loading persisted scan history from PostgreSQL…
            </div>
          ) : scanHistory.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 space-y-1">
              <Clock className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="font-semibold">No verified QR scans recorded yet.</p>
              <p>Scan a patient QR card/wristband or look up by MRN above to verify and log to PostgreSQL.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {scanHistory.map(({ patient, scannedAt, department, scannedBy }) => (
                <div key={`${patient.id}-${scannedAt.getTime()}`} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-xs shrink-0">
                      {patient.first_name?.[0] || 'P'}{patient.last_name?.[0] || ''}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {patient.first_name} {patient.last_name}
                      </h4>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        {patient.mrn} • {scannedAt.toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        {department ? ` • ${department}` : ''}
                        {scannedBy ? ` • ${scannedBy}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(getRolePatientWorkflowUrl(user?.role || '', patient.id))}
                      className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 shadow-2xs"
                      title={`Open directly in ${getRoleWorkflowLabel(user?.role || '')}`}
                    >
                      <span>{getRoleWorkflowLabel(user?.role || '')}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/patients/${patient.id}`)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold transition"
                      title="View complete EMR profile"
                    >
                      <span>EMR</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Security & Quick Actions (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Department Links */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Authorized Department Shortcuts
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {getRoleQuickLinks().map(link => {
                const IconComponent = link.icon;
                return (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => navigate(link.path)}
                    className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 rounded-2xl text-left transition flex flex-col gap-2 group"
                  >
                    <IconComponent className="w-5 h-5 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-snug">
                      {link.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Security Guarantee Box */}
          <div className="bg-gradient-to-br from-indigo-50/60 via-slate-50 to-teal-50/60 dark:from-slate-900 dark:via-slate-850 dark:to-slate-900 rounded-3xl p-6 border border-indigo-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-black text-indigo-900 dark:text-indigo-300 uppercase tracking-wider text-[11px]">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Security Architecture
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Hospital QR codes contain <strong>zero medical data</strong> or personally identifiable information on paper. They carry an opaque, single-use cryptographically random token that requires authenticated server verification and is audited on every scan.
            </p>
            <div className="pt-2 border-t border-indigo-100/60 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
              <span>MoH Audit Standard: Compliant</span>
              <span>TLS / HTTPS Protected</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PatientQRScannerPage;
