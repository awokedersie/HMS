import React from 'react';
import { RefreshCw, QrCode, ShieldCheck, ShieldOff } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PatientIDCard, { type PatientCardData } from './PatientIDCard';
import PatientQRDownload from './PatientQRDownload';
import PatientQRPrint from './PatientQRPrint';

interface PatientQRCodeProps {
  patientId: number;
  initialQr?: PatientCardData | null;
}

interface QrHistorySummary {
  identities: Array<{
    id: number;
    token_version: string;
    status: string;
    is_active: boolean;
    created_at: string;
    last_used_at?: string | null;
  }>;
  wristbands: Array<{ id: number; printed_at: string }>;
  verifications: Array<{ id: number; verified_at: string }>;
}

const PatientQRCode: React.FC<PatientQRCodeProps> = ({ patientId, initialQr }) => {
  const { user } = useAuth();
  const [qr, setQr] = React.useState<PatientCardData | null>(initialQr || null);
  const [history, setHistory] = React.useState<QrHistorySummary | null>(null);
  const [loading, setLoading] = React.useState(!initialQr);
  const [error, setError] = React.useState('');

  const loadHistory = React.useCallback(async () => {
    try {
      const hRes = await api.get(`/patients/${patientId}/qr/history`);
      if (hRes.data?.data) {
        setHistory(hRes.data.data);
      }
    } catch {
      // Non-blocking metadata fetch
    }
  }, [patientId]);

  const loadQr = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/patients/${patientId}/qr`);
      setQr(response.data.data);
      await loadHistory();
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Unable to load patient QR code.');
    } finally {
      setLoading(false);
    }
  }, [patientId, loadHistory]);

  React.useEffect(() => {
    if (!initialQr) {
      void loadQr();
    } else {
      void loadHistory();
    }
  }, [initialQr, loadQr, loadHistory]);

  const regenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.post(`/patients/${patientId}/qr/regenerate`);
      setQr(response.data.data);
      await loadHistory();
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Unable to regenerate patient QR code.');
    } finally {
      setLoading(false);
    }
  };

  const replaceDamagedWristband = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.post(`/patients/${patientId}/qr/replace`, {
        reason: 'Replaced via Patient Identification Card modal'
      });
      if (response.data?.data?.qrCodeDataUrl) {
        setQr((prev) => prev ? {
          ...prev,
          qrCodeDataUrl: response.data.data.qrCodeDataUrl,
          issuedAt: response.data.data.newIdentity?.created_at || new Date().toISOString()
        } : prev);
      }
      await loadQr();
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Unable to issue replacement QR token.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <p className="py-4 text-center text-xs text-slate-500">Preparing secure patient QR code…</p>;
  }
  if (!qr) {
    return (
      <div role="alert" className="space-y-2 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
        <p>{error || 'Patient QR code is unavailable.'}</p>
        <button type="button" onClick={() => void loadQr()} className="font-bold underline">Try again</button>
      </div>
    );
  }

  const isAdministrator = user?.role === 'admin' || user?.role === 'super_admin';
  const canReplace = Boolean(user?.role && ['receptionist', 'nurse', 'doctor', 'admin', 'super_admin'].includes(user.role));
  const activeIdentity = history?.identities?.find((i) => i.is_active && i.status === 'active');

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
          <QrCode className="h-4 w-4 text-teal-700" />
          Patient identification card
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          <ShieldCheck className="h-3 w-3" />
          {activeIdentity ? `Active (${activeIdentity.token_version || 'v1'})` : 'Verified'}
        </span>
      </div>

      <PatientIDCard patient={qr} />

      {history && (
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
          <div>
            <span className="text-slate-400 block text-[10px]">Last Scanned</span>
            <span className="font-semibold">
              {activeIdentity?.last_used_at ? new Date(activeIdentity.last_used_at).toLocaleString() : 'Never scanned'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">Wristbands Printed</span>
            <span className="font-semibold">{history.wristbands?.length ?? 0}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">2-ID Verifications</span>
            <span className="font-semibold">{history.verifications?.length ?? 0}</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <PatientQRDownload qrCodeDataUrl={qr.qrCodeDataUrl} patientId={qr.patientId} />
        <PatientQRPrint />
        {canReplace && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void replaceDamagedWristband()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ShieldOff className="h-4 w-4 text-rose-600" />
            Replace &amp; Revoke Old QR
          </button>
        )}
        {isAdministrator && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void regenerate()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/30"
          >
            <RefreshCw className="h-4 w-4" />
            Regenerate QR
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
};

export default PatientQRCode;
