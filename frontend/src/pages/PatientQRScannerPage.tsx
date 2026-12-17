import React, { useState } from 'react';
import {
  QrCode, Info, ShieldCheck, CheckCircle2, History,
  Clock, Eye, ArrowRight, UserPlus
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PatientQRScanner, { VerifiedPatient } from '../components/PatientQRScanner';
import { useAuth } from '../contexts/AuthContext';
import { getRolePatientWorkflowUrl, getRoleWorkflowLabel } from '../utils/roleWorkflowRouting';

interface ScanHistoryItem {
  patient: VerifiedPatient;
  scannedAt: Date;
}

const PatientQRScannerPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);

  const handlePatientVerified = (result: { patient: VerifiedPatient; verified_at?: string }) => {
    setScanHistory((prev) => {
      const filtered = prev.filter((item) => item.patient.id !== result.patient.id);
      return [{ patient: result.patient, scannedAt: new Date() }, ...filtered].slice(0, 10);
    });
  };

  const roleActionLabel =
    user?.role === 'receptionist'
      ? 'Check-in'
      : user?.role === 'nurse'
        ? 'Send to Triage'
        : 'Open';

  const rightSidePanel = (
    <div className="space-y-4">
      {/* 1. How It Works Card */}
      <div className="relative overflow-hidden bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-3.5 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">How It Works?</h3>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                  1
                </span>
                <span>Scan the patient QR code using your camera.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
                <span>Patient information will be displayed instantly.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                  3
                </span>
                <span>You can then check-in, send to triage, or view details.</span>
              </li>
            </ol>
          </div>

          {/* Subtle Decorative QR Card Accent */}
          <div className="hidden sm:flex relative w-20 h-20 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 items-center justify-center shrink-0 mt-2">
            <QrCode className="w-11 h-11 text-primary/70" />
            <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>

      {/* 2. Fast & Secure Banner Card */}
      <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50/95 via-teal-50/60 to-emerald-50/30 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-4 flex items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Fast &amp; Secure</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Quick access to patient information with cryptographic verification.
            </p>
          </div>
        </div>

        <div className="w-10 h-10 rounded-xl bg-emerald-100/90 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
      </div>

      {/* 3. Recent Scans Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <History className="w-4 h-4 text-primary" />
            <span>Recent Scans</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/patients')}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {scanHistory.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-400 space-y-1">
            <Clock className="w-7 h-7 text-slate-300 dark:text-slate-700 mx-auto mb-1.5" />
            <p className="font-semibold text-slate-500 dark:text-slate-400">No scans recorded yet in this session</p>
            <p>Scan a patient QR code on the left to view live history here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-2.5 text-left font-semibold">Time</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Patient</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Action</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scanHistory.slice(0, 5).map(({ patient, scannedAt }) => (
                  <tr
                    key={`${patient.id}-${scannedAt.getTime()}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {scannedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white truncate max-w-[140px]">
                      {patient.first_name} {patient.last_name}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${patient.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary/50 hover:text-primary text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-primary" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(getRolePatientWorkflowUrl(user?.role || '', patient.id))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 text-[11px] font-semibold text-primary transition cursor-pointer"
                          title={`Open in ${getRoleWorkflowLabel(user?.role || '')}`}
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>{roleActionLabel}</span>
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Success</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Top Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#3b82f6] text-white px-6 py-5 sm:px-7 sm:py-6 shadow-md">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shrink-0">
              <QrCode className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Patient QR Scanner
              </h1>
              <p className="text-xs sm:text-sm text-blue-100 mt-0.5 max-w-xl">
                Scan the patient QR code to quickly view patient details, check-in, or send to triage.
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 opacity-25 select-none pointer-events-none">
            <div className="w-16 h-16 rounded-2xl border-2 border-white/60 flex items-center justify-center">
              <QrCode className="w-10 h-10 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Scanner + Info/History Section */}
      <PatientQRScanner
        autoStart={true}
        onPatientVerified={handlePatientVerified}
        onContinue={(result) => navigate(getRolePatientWorkflowUrl(user?.role || '', result.patient.id))}
        continueLabel={`Open in ${getRoleWorkflowLabel(user?.role || '')}`}
        showHeader={false}
        hideInstructions={true}
        sidePanel={rightSidePanel}
      />
    </div>
  );
};

export default PatientQRScannerPage;
