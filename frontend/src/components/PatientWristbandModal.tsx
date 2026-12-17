import React, { useState, useEffect } from 'react';
import { X, Printer, ShieldAlert, CheckCircle2, AlertTriangle, Download } from 'lucide-react';
import api from '../services/api';

interface PatientWristbandModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: {
    id: number;
    first_name: string;
    last_name: string;
    date_of_birth?: string;
    gender?: string;
    blood_type?: string;
    allergies?: string;
    phone?: string;
    created_at?: string;
  };
  encounterId?: number;
}

const PatientWristbandModal: React.FC<PatientWristbandModalProps> = ({
  isOpen,
  onClose,
  patient,
  encounterId
}) => {
  const [printing, setPrinting] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [printType, setPrintType] = useState<'initial' | 'reprint' | 'replace'>('initial');
  const [replacementReason, setReplacementReason] = useState('Damaged or torn wristband');
  const [replacementNotice, setReplacementNotice] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);

  useEffect(() => {
    if (!isOpen || !patient?.id) return;
    let isMounted = true;
    api.get(`/patients/${patient.id}/qr`)
      .then(res => {
        if (isMounted && res.data?.data?.qrCodeDataUrl) {
          setQrDataUrl(res.data.data.qrCodeDataUrl);
        }
      })
      .catch(err => {
        console.warn('Unable to load patient QR for wristband:', err);
      });
    return () => { isMounted = false; };
  }, [isOpen, patient?.id]);

  if (!isOpen || !patient) return null;

  const mrn = `PAT-${String(patient.id).padStart(4, '0')}`;
  const fullName = `${patient.first_name} ${patient.last_name}`.toUpperCase();
  const dob = patient.date_of_birth ? new Date(patient.date_of_birth).toLocaleDateString('en-GB') : 'Unknown';
  const gender = patient.gender ? patient.gender.toUpperCase() : 'N/A';
  const bloodType = patient.blood_type || 'Unspecified';
  const regDate = patient.created_at ? new Date(patient.created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');

  // Calculate age
  let age = 'N/A';
  if (patient.date_of_birth) {
    const diffMs = Date.now() - new Date(patient.date_of_birth).getTime();
    age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} Yrs`;
  }

  const handleReplaceToken = async () => {
    setReplacing(true);
    setReplacementNotice(null);
    try {
      const res = await api.post(`/patients/${patient.id}/qr/replace`, {
        replacement_reason: replacementReason
      });
      if (res.data?.success && res.data.data?.qrCodeDataUrl) {
        setQrDataUrl(res.data.data.qrCodeDataUrl);
        setReplacementNotice('Old token revoked. New cryptographic QR identity issued.');
      }
    } catch (err: any) {
      setReplacementNotice(err.response?.data?.message || 'Failed to replace QR identity token');
    } finally {
      setReplacing(false);
    }
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await api.post(`/patients/${patient.id}/wristband-printed`, {
        encounter_id: encounterId,
        barcode: mrn,
        print_reason: printType,
        replacement_reason: printType === 'replace' ? replacementReason : undefined
      });
      setPrintSuccess(true);
      window.print();
    } catch (err) {
      console.error('Error logging wristband print event:', err);
      // Still allow print even if audit log request fails
      window.print();
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">Print Patient Identification Wristband</h2>
              <p className="text-xs text-indigo-200">Standard Thermal 1" x 11" Medical Hospital Specimen Band</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body & Printable Wristband Preview */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {printSuccess && (
            <div className="p-3 bg-green-50 dark:bg-green-950/50 border border-green-300 dark:border-green-700 rounded-2xl text-green-800 dark:text-green-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
              <span>Wristband print event successfully recorded in audit log.</span>
            </div>
          )}

          {/* Print Reason / Replacement Selector */}
          <div className="p-4 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Wristband Issuance Type
              </span>
              <span className="text-[10px] text-slate-400 font-mono">Token Lifecycle Control</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPrintType('initial')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition border ${printType === 'initial'
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
              >
                Initial Admission
              </button>
              <button
                type="button"
                onClick={() => setPrintType('reprint')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition border ${printType === 'reprint'
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
              >
                Reprint Existing
              </button>
              <button
                type="button"
                onClick={() => setPrintType('replace')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition border ${printType === 'replace'
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
              >
                Replace Damaged (Revoke)
              </button>
            </div>

            {printType === 'replace' && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Revocation &amp; Replacement Reason *
                </label>
                <div className="flex gap-2">
                  <select
                    value={replacementReason}
                    onChange={e => setReplacementReason(e.target.value)}
                    className="flex-1 text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl"
                  >
                    <option value="Damaged or torn wristband">Damaged or torn wristband</option>
                    <option value="Illegible barcode or QR code">Illegible barcode or QR code</option>
                    <option value="Lost or removed during clinical procedure">Lost or removed during clinical procedure</option>
                    <option value="Expired token after discharge or readmission">Expired token after discharge or readmission</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleReplaceToken}
                    disabled={replacing}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-xs transition disabled:opacity-50 shrink-0"
                  >
                    {replacing ? 'Revoking…' : 'Issue New QR Token'}
                  </button>
                </div>
                {replacementNotice && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    {replacementNotice}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ── HIGH FIDELITY THERMAL WRISTBAND STRIP ── */}
          <div className="relative border-4 border-dashed border-slate-300 dark:border-slate-700 p-4 rounded-3xl bg-slate-50 dark:bg-slate-950/40">
            <span className="absolute -top-3 left-6 px-3 py-0.5 bg-slate-200 dark:bg-slate-800 rounded-full text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
              Printable Medical Strip (Dimensions: 275mm x 25mm)
            </span>

            <div
              id="printable-wristband"
              className="mt-2 bg-white text-slate-950 p-4 rounded-2xl shadow-lg border-2 border-slate-900 flex items-center justify-between gap-4 font-sans select-none"
            >
              {/* Left Segment: Hospital Identity & Vitals */}
              <div className="space-y-1.5 flex-1 border-r border-slate-300 pr-4">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-slate-950 text-white text-[9px] font-black uppercase rounded tracking-wider">
                    ALEM KETEMA ENAT HOSPITAL
                  </span>
                  <span className="text-[10px] font-mono font-black text-indigo-700">
                    ADM: {regDate}
                  </span>
                </div>

                <div className="text-base font-black tracking-tight leading-none text-slate-950">
                  {fullName}
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-slate-700 pt-0.5">
                  <div>
                    <span className="text-[9px] text-slate-400 block font-normal uppercase">MRN</span>
                    <span className="font-mono font-black text-slate-950">{mrn}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 block font-normal uppercase">DOB / Age</span>
                    <span>{dob} ({age})</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 block font-normal uppercase">Gender / Blood</span>
                    <span>{gender} • <strong className="text-red-700">{bloodType}</strong></span>
                  </div>
                </div>

                {patient.allergies && (
                  <div className="mt-1 px-2 py-0.5 bg-red-100 border border-red-300 rounded text-[10px] font-black text-red-800 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-red-600" />
                    <span>ALLERGIES: {patient.allergies.toUpperCase()}</span>
                  </div>
                )}
              </div>

              {/* Right Segment: Scannable Barcode & QR */}
              <div className="flex items-center gap-3 pl-2 flex-shrink-0">
                {/* Barcode visual */}
                <div className="flex flex-col items-center">
                  <svg className="w-36 h-12" viewBox="0 0 144 48">
                    {/* Simulated Code 128 vertical bars */}
                    <rect x="0" y="0" width="3" height="40" fill="#000" />
                    <rect x="5" y="0" width="2" height="40" fill="#000" />
                    <rect x="9" y="0" width="5" height="40" fill="#000" />
                    <rect x="16" y="0" width="2" height="40" fill="#000" />
                    <rect x="20" y="0" width="4" height="40" fill="#000" />
                    <rect x="26" y="0" width="1" height="40" fill="#000" />
                    <rect x="30" y="0" width="6" height="40" fill="#000" />
                    <rect x="38" y="0" width="3" height="40" fill="#000" />
                    <rect x="43" y="0" width="2" height="40" fill="#000" />
                    <rect x="47" y="0" width="5" height="40" fill="#000" />
                    <rect x="54" y="0" width="3" height="40" fill="#000" />
                    <rect x="60" y="0" width="2" height="40" fill="#000" />
                    <rect x="64" y="0" width="4" height="40" fill="#000" />
                    <rect x="71" y="0" width="2" height="40" fill="#000" />
                    <rect x="75" y="0" width="6" height="40" fill="#000" />
                    <rect x="83" y="0" width="1" height="40" fill="#000" />
                    <rect x="86" y="0" width="3" height="40" fill="#000" />
                    <rect x="91" y="0" width="5" height="40" fill="#000" />
                    <rect x="98" y="0" width="2" height="40" fill="#000" />
                    <rect x="102" y="0" width="4" height="40" fill="#000" />
                    <rect x="108" y="0" width="3" height="40" fill="#000" />
                    <rect x="113" y="0" width="2" height="40" fill="#000" />
                    <rect x="117" y="0" width="5" height="40" fill="#000" />
                    <rect x="124" y="0" width="3" height="40" fill="#000" />
                    <rect x="129" y="0" width="2" height="40" fill="#000" />
                    <rect x="133" y="0" width="4" height="40" fill="#000" />
                    <rect x="139" y="0" width="2" height="40" fill="#000" />
                  </svg>
                  <span className="text-[10px] font-mono font-black tracking-widest text-slate-900 mt-0.5">
                    *{mrn}*
                  </span>
                </div>

                {/* 2D Cryptographic QR Code */}
                <div className="w-16 h-16 bg-white rounded-lg p-0.5 border border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden shadow-xs">
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt={`Scannable QR for ${mrn}`} className="w-full h-full object-contain" />
                  ) : (
                    <div className="w-full h-full bg-slate-100 flex items-center justify-center text-[9px] text-slate-400 font-mono font-bold">
                      QR...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions for Testing and Scanning */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <div className="text-slate-600 dark:text-slate-300">
              <span className="font-bold">Scannable Identifiers:</span> MRN is <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">{mrn}</code>
            </div>
            <div className="flex items-center gap-2">
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`patient-${mrn}-qr.png`}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg transition inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Scannable QR
                </a>
              )}
            </div>
          </div>

          {/* Hospital Staff Protocol Instructions */}
          <div className="p-4 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/40 rounded-2xl text-xs space-y-1.5 text-indigo-900 dark:text-indigo-200">
            <p className="font-extrabold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-indigo-600" /> Clinical Verification Protocol:
            </p>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
              <li>Fasten securely to patient's non-dominant wrist upon admission or consultation handoff.</li>
              <li>Always scan or verify MRN before administering medication, drawing blood, or surgery.</li>
              <li>Red allergy banner indicates documented adverse reactions in clinical history.</li>
            </ul>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={printing}
            className="flex items-center gap-2 px-6 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-extrabold shadow-lg transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            {printing ? 'Preparing Print...' : 'Print Wristband (Thermal / Standard)'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PatientWristbandModal;
