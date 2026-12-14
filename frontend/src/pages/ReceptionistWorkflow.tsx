/**
 * Receptionist Workflow Page
 * - Search/register patients
 * - Create encounters
 * - Send to triage queue
 */
import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  Search, UserPlus, ClipboardList, ArrowRight, RefreshCw,
  CheckCircle2, User, Printer, QrCode, DollarSign, Receipt,
  ShieldCheck, AlertCircle
} from 'lucide-react';
import QueueTokenTicket, { QueueTicketData } from '../components/queue/QueueTokenTicket';
import PatientWristbandModal from '../components/PatientWristbandModal';
import WristbandScannerModal from '../components/WristbandScannerModal';
import PatientJourneyHandoff from '../components/workflow/PatientJourneyHandoff';
import { DashboardHeader, WorkflowTabs } from '../components/common/PremiumUI';
import { useToast } from '../contexts/ToastContext';

interface Patient {
  id: number;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  gender?: string;
  phone?: string;
  email?: string;
  blood_type?: string;
}

interface InvoiceSummary {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_phone?: string;
  total_amount: string | number;
  amount_paid?: string | number;
  status: string;
  notes?: string;
  created_at: string;
  invoice_date?: string;
}

interface Encounter {
  id: number;
  encounter_number: string;
  patient_id: number;
  status: string;
  first_name: string;
  last_name: string;
  created_at: string;
}

const statusColors: Record<string, string> = {
  registered: 'bg-slate-100 text-slate-700',
  waiting_for_triage: 'bg-amber-100 text-amber-700',
  in_triage: 'bg-blue-100 text-blue-700',
  triage_completed: 'bg-blue-100 text-blue-700',
  department_assigned: 'bg-indigo-100 text-indigo-700',
  doctor_assigned: 'bg-violet-100 text-violet-700',
  waiting_for_doctor: 'bg-purple-100 text-purple-700',
  in_consultation: 'bg-cyan-100 text-cyan-700',
  services_ordered: 'bg-teal-100 text-teal-700',
  billing_generated: 'bg-orange-100 text-orange-700',
  payment_pending: 'bg-yellow-100 text-yellow-700',
  paid: 'bg-green-100 text-green-700',
  completed: 'bg-emerald-100 text-emerald-700',
};

const statusLabels: Record<string, string> = {
  registered: 'Registered',
  waiting_for_triage: 'Waiting for Triage',
  in_triage: 'In Triage',
  triage_completed: 'Triage Completed',
  department_assigned: 'Dept. Assigned',
  doctor_assigned: 'Doctor Assigned',
  waiting_for_doctor: 'Waiting for Doctor',
  in_consultation: 'In Consultation',
  services_ordered: 'Services Ordered',
  billing_generated: 'Billing Generated',
  payment_pending: 'Payment Pending',
  paid: 'Paid',
  completed: 'Completed',
};

const ReceptionistWorkflow: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [selectedPatientInvoice, setSelectedPatientInvoice] = useState<InvoiceSummary | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [activeTab, setActiveTab] = useState<'search' | 'encounters' | 'billing'>('search');
  const [printTicket, setPrintTicket] = useState<QueueTicketData | null>(null);
  const [wristbandPatient, setWristbandPatient] = useState<any | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);

  const urlPatientId = searchParams.get('patient_id');

  useEffect(() => {
    if (urlPatientId) {
      const pid = parseInt(urlPatientId, 10);
      if (!isNaN(pid)) {
        loadPatientById(pid);
      }
    }
  }, [urlPatientId]);

  const fetchPatientInvoice = async (patientId: number) => {
    try {
      const res = await api.get(`/invoices?patient_id=${patientId}&limit=5`);
      const list = res.data?.data?.invoices || [];
      const pendingInv = list.find((i: any) => i.status === 'pending' || i.status === 'partial') || list[0] || null;
      setSelectedPatientInvoice(pendingInv);
    } catch {
      setSelectedPatientInvoice(null);
    }
  };

  const fetchInvoices = async () => {
    try {
      const res = await api.get('/invoices?status=pending&limit=50');
      const list = res.data?.data?.invoices || [];
      setInvoices(Array.isArray(list) ? list : []);
    } catch {
      // ignore
    }
  };

  const applyCbhiWaiver = async (invoiceId: number) => {
    try {
      setLoading(true);
      await api.put(`/invoices/${invoiceId}`, {
        status: 'paid',
        discount: 50.00,
        notes: 'CBHI Member Card Verified - 100% Intake Card Fee Covered (Waiver Applied)'
      });
      showToast('success', 'CBHI Verification Applied! 50 ETB card fee waived.');
      fetchInvoices();
      if (selectedPatient) {
        fetchPatientInvoice(selectedPatient.id);
      }
    } catch {
      showToast('error', 'Failed to apply CBHI waiver');
    } finally {
      setLoading(false);
    }
  };

  const loadPatientById = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/patients/${id}`);
      if (res.data?.success && res.data.data) {
        setSelectedPatient(res.data.data);
        fetchPatientInvoice(res.data.data.id);
        setActiveTab('search');
        setSearch(`${res.data.data.first_name} ${res.data.data.last_name}`);
        showToast('success', `Identified patient: ${res.data.data.first_name} ${res.data.data.last_name} (${res.data.data.mrn || 'ID #' + id})`);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handlePatientScanVerified = async (result: any) => {
    setShowScannerModal(false);
    const scannedPatient = result?.patient;
    if (!scannedPatient) return;
    try {
      const res = await api.get(`/patients/${scannedPatient.id}`);
      setSelectedPatient(res.data.data);
      fetchPatientInvoice(res.data.data.id);
      setSearch(`${scannedPatient.first_name} ${scannedPatient.last_name}`);
      setActiveTab('search');
      showToast('success', `Identified patient: ${scannedPatient.first_name} ${scannedPatient.last_name} (${scannedPatient.mrn || 'ID #' + scannedPatient.id})`);
    } catch {
      setSelectedPatient(scannedPatient);
      fetchPatientInvoice(scannedPatient.id);
      setActiveTab('search');
    }
  };

  // New patient form with 3 Intake Pathways
  const [showRegForm, setShowRegForm] = useState(false);
  const [regForm, setRegForm] = useState({
    first_name: '', last_name: '', date_of_birth: '', gender: 'male',
    phone: '', email: '', blood_type: '', address: '', allergies: '',
    emergency_contact_name: '', emergency_contact_phone: '',
    intake_pathway: 'self_pay' as 'self_pay' | 'cbhi' | 'emergency',
    insurance_number: '',
    waiver_reason: 'CBHI Membership Booklet Verified'
  });
  const [regFormErrors, setRegFormErrors] = useState<Record<string, string>>({});
  const [regApiError, setRegApiError] = useState('');
  const [regSuccessNotice, setRegSuccessNotice] = useState('');

  useEffect(() => {
    fetchEncounters();
    fetchInvoices();
  }, []);

  const fetchEncounters = async () => {
    try {
      const res = await api.get('/encounters?status=registered&status=waiting_for_triage&limit=50');
      setEncounters(res.data.data.encounters || []);
    } catch { }
  };

  const searchPatients = async () => {
    if (!search.trim()) return;
    setLoading(true);
    try {
      const res = await api.get(`/patients?search=${encodeURIComponent(search)}&limit=20`);
      setPatients(res.data.data.patients || []);
    } catch {
      showToast('error', 'Failed to search patients');
    } finally { setLoading(false); }
  };

  const validateRegForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Required fields
    if (!regForm.first_name.trim()) {
      errors.first_name = 'First name is required';
    } else if (regForm.first_name.trim().length < 2) {
      errors.first_name = 'First name must be at least 2 characters';
    } else if (!/^[a-zA-Z\s'-]+$/.test(regForm.first_name.trim())) {
      errors.first_name = 'First name can only contain letters, spaces, hyphens, and apostrophes';
    }

    if (!regForm.last_name.trim()) {
      errors.last_name = 'Last name is required';
    } else if (regForm.last_name.trim().length < 2) {
      errors.last_name = 'Last name must be at least 2 characters';
    } else if (!/^[a-zA-Z\s'-]+$/.test(regForm.last_name.trim())) {
      errors.last_name = 'Last name can only contain letters, spaces, hyphens, and apostrophes';
    }

    if (!regForm.date_of_birth) {
      errors.date_of_birth = 'Date of birth is required';
    } else {
      const dob = new Date(regForm.date_of_birth);
      const today = new Date();
      const minAge = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
      const maxAge = new Date(today.getFullYear() - 0, today.getMonth(), today.getDate());

      if (dob > maxAge) {
        errors.date_of_birth = 'Date of birth cannot be in the future';
      } else if (dob < minAge) {
        errors.date_of_birth = 'Date of birth cannot be more than 120 years ago';
      }
    }

    if (!regForm.gender) {
      errors.gender = 'Gender is required';
    }

    // Phone validation
    if (regForm.phone && regForm.phone.trim()) {
      const phoneRegex = /^(\+?251)?[0-9]{9,10}$/;
      if (!phoneRegex.test(regForm.phone.trim().replace(/[\s-]/g, ''))) {
        errors.phone = 'Please enter a valid Ethiopian phone number (e.g., +251911234567 or 0911234567)';
      }
    }

    // Email validation
    if (regForm.email && regForm.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(regForm.email.trim())) {
        errors.email = 'Please enter a valid email address';
      }
    }

    // Emergency contact validation
    if (regForm.emergency_contact_name && !regForm.emergency_contact_phone) {
      errors.emergency_contact_phone = 'Emergency contact phone is required when emergency contact name is provided';
    }

    if (regForm.emergency_contact_phone && !regForm.emergency_contact_name) {
      errors.emergency_contact_name = 'Emergency contact name is required when emergency contact phone is provided';
    }

    if (regForm.emergency_contact_phone) {
      const phoneRegex = /^(\+?251)?[0-9]{9,10}$/;
      if (!phoneRegex.test(regForm.emergency_contact_phone.trim().replace(/[\s-]/g, ''))) {
        errors.emergency_contact_phone = 'Please enter a valid Ethiopian phone number';
      }
    }

    // CBHI validation
    if (regForm.intake_pathway === 'cbhi') {
      if (!regForm.insurance_number.trim()) {
        errors.insurance_number = 'CBHI Booklet/Policy number is required for CBHI pathway';
      } else if (regForm.insurance_number.trim().length < 5) {
        errors.insurance_number = 'CBHI number must be at least 5 characters';
      }
    }

    // Address validation
    if (regForm.address && regForm.address.trim().length > 500) {
      errors.address = 'Address must be less than 500 characters';
    }

    // Allergies validation
    if (regForm.allergies && regForm.allergies.trim().length > 500) {
      errors.allergies = 'Allergies information must be less than 500 characters';
    }

    setRegFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegApiError('');

    // Validate form
    if (!validateRegForm()) {
      const msg = 'Please fix the validation errors before submitting';
      setRegApiError(msg);
      showToast('error', msg);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...regForm,
        firstName: regForm.first_name.trim(),
        lastName: regForm.last_name.trim(),
        dateOfBirth: regForm.date_of_birth,
        gender: regForm.gender,
        email: regForm.email.trim() || undefined,
        phone: regForm.phone.trim() || undefined,
      };

      const res = await api.post('/patients', payload);
      const patient = res.data?.data?.patient || res.data?.data || res.data?.patient;

      if (!patient || !patient.id) {
        throw new Error('Patient record was not returned by the server');
      }

      let successMsg = `Patient ${patient.first_name} ${patient.last_name} registered successfully!`;
      if (regForm.intake_pathway === 'cbhi') {
        successMsg += ' CBHI 50 ETB fee waived & authorized for Triage queue.';
      } else if (regForm.intake_pathway === 'emergency') {
        successMsg += ' Emergency intake priority activated; billing deferred.';
      } else {
        successMsg += ' 50 ETB Card Invoice created for Cashier clearance.';
      }

      setRegSuccessNotice(successMsg);
      setTimeout(() => setRegSuccessNotice(''), 6000);
      showToast('success', successMsg);
      setSelectedPatient(patient);
      fetchPatientInvoice(patient.id);
      fetchInvoices();
      fetchEncounters();
      setShowRegForm(false);
      setRegForm({
        first_name: '', last_name: '', date_of_birth: '', gender: 'male',
        phone: '', email: '', blood_type: '', address: '', allergies: '',
        emergency_contact_name: '', emergency_contact_phone: '',
        intake_pathway: 'self_pay', insurance_number: '', waiver_reason: 'CBHI Membership Booklet Verified'
      });
      setRegFormErrors({});
      // Also add newly registered patient to the search list
      setPatients(prev => [patient, ...prev.filter(p => p.id !== patient.id)]);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.message ||
        err.message ||
        'Registration failed';
      setRegApiError(msg);
      showToast('error', msg);
    } finally { setLoading(false); }
  };

  const printOrReprintTicket = async (patientId: number, encounterId?: number) => {
    try {
      const res = await api.post('/opd', {
        patient_id: patientId,
        encounter_id: encounterId || null,
        department_id: 1,
        priority: 'normal'
      });
      if (res.data.data?.queue) {
        setPrintTicket(res.data.data.queue);
      }
    } catch (err: any) {
      showToast('error', 'Failed to generate queue ticket');
    }
  };

  const createEncounterAndSendToTriage = async (patientId: number, encounterType = 'outpatient') => {
    setLoading(true);
    try {
      // Create encounter
      const encRes = await api.post('/encounters', { patient_id: patientId, encounter_type: encounterType });
      const encounter = encRes.data.data.encounter;
      // Send to triage
      await api.post(`/encounters/${encounter.id}/send-to-triage`);
      showToast('success', `Encounter ${encounter.encounter_number} created & sent to triage!`);
      setSelectedPatient(null);
      fetchEncounters();
      // Generate OPD Queue ticket & trigger print modal
      await printOrReprintTicket(patientId, encounter.id);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to create encounter');
    } finally { setLoading(false); }
  };

  const filteredPatients = patients.filter(p => {
    const q = search.toLowerCase();
    const name = `${p.first_name} ${p.last_name}`.toLowerCase();
    return name.includes(q) || String(p.id).includes(q) || (p.phone || '').includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Premium Dashboard Header */}
      <DashboardHeader
        title="Reception & Patient Intake Desk"
        amharicTitle="የመቀበያ እና የታካሚ መመዝገቢያ"
        subtitle="Search electronic medical records, enroll new patients, and initiate outpatient triage encounters"
        badge="Reception Desk"
        icon={UserPlus}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              className="h-9 px-3.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              <span>Scan Patient QR</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRegForm(true);
                setActiveTab('search');
                setRegFormErrors({});
                setRegApiError('');
              }}
              className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Register Patient</span>
            </button>
          </div>
        }
      />

      {/* Inline Registration Success Banner */}
      {regSuccessNotice && (
        <div role="status" className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 text-[#16A34A] dark:text-emerald-200 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-emerald-400 shrink-0" />
            <span>{regSuccessNotice}</span>
          </div>
          <button type="button" onClick={() => setRegSuccessNotice('')} className="text-[#16A34A] hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-white">×</button>
        </div>
      )}

      {/* Segmented Control Tabs */}
      <WorkflowTabs
        tabs={[
          { id: 'search', label: 'Patient Directory & Search' },
          { id: 'encounters', label: 'Active Encounters', count: encounters.length },
          { id: 'billing', label: 'Registration Invoices', count: invoices.length }
        ]}
        activeTab={activeTab}
        onChange={id => setActiveTab(id as any)}
      />

      {/* Search Tab */}
      {activeTab === 'search' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Search Panel */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
              <Search className="h-5 w-5 text-primary" /> Search Patient
            </h2>
            <div className="flex gap-2">
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && searchPatients()}
                placeholder="Search by name, ID, or phone..."
                className="input flex-1"
              />
              <button
                onClick={searchPatients}
                disabled={loading}
                className="btn btn-primary"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setShowScannerModal(true)}
                title="Scan Patient QR Code via Camera"
                className="btn btn-outline"
              >
                <QrCode className="w-4 h-4" />
                <span className="hidden sm:inline">Scan QR</span>
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {filteredPatients.length === 0 && search && (
                <div className="text-center py-8">
                  <User className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">No patients found</p>
                  <button
                    onClick={() => {
                      setShowRegForm(true);
                      setRegFormErrors({});
                    }}
                    className="mt-3 text-primary text-sm hover:underline font-medium"
                  >
                    + Register new patient
                  </button>
                </div>
              )}
              {filteredPatients.slice(0, 10).map(p => (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPatient(p);
                    fetchPatientInvoice(p.id);
                  }}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition
                    ${selectedPatient?.id === p.id
                      ? 'border-primary bg-primary/10 dark:bg-primary/20'
                      : 'border-border hover:border-primary/50 hover:bg-muted/50'
                    }`}
                >
                  <div>
                    <div className="font-medium text-foreground text-sm">
                      {p.first_name} {p.last_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      ID: #{p.id} · {p.phone || 'No phone'} · {p.blood_type || 'Blood type N/A'}
                    </div>
                  </div>
                  <CheckCircle2 className={`h-5 w-5 ${selectedPatient?.id === p.id ? 'text-primary' : 'text-muted-foreground'}`} />
                </div>
              ))}
            </div>
          </div>

          {/* Patient Action Panel */}
          <div className="space-y-4">
            {selectedPatient ? (
              <div className="space-y-4">
                <PatientJourneyHandoff
                  currentStage="register"
                  patient={{
                    id: selectedPatient.id,
                    mrn: (selectedPatient as any).mrn || `PAT-${String(selectedPatient.id).padStart(4, '0')}`,
                    first_name: selectedPatient.first_name,
                    last_name: selectedPatient.last_name,
                    gender: selectedPatient.gender,
                    date_of_birth: selectedPatient.date_of_birth,
                    blood_type: selectedPatient.blood_type,
                    phone: selectedPatient.phone,
                    allergies: (selectedPatient as any).allergies
                  }}
                  nextActionLabel="Send Outpatient to Triage"
                  nextActionDescription="Patient verified at Reception desk. Create visit and route to Triage & Vitals desk."
                  onNextAction={() => createEncounterAndSendToTriage(selectedPatient.id, 'outpatient')}
                  nextActionLoading={loading}
                  secondaryAction={{
                    label: 'Print Wristband',
                    icon: Printer,
                    onClick: () => setWristbandPatient(selectedPatient)
                  }}
                />

                {/* Registration Fee & Intake Billing Status */}
                <div className="card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                        <Receipt className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                          Intake Card Fee (50 ETB)
                        </h3>
                        <p className="text-[11px] text-muted-foreground">Registration fee & cashier clearance status</p>
                      </div>
                    </div>
                    {selectedPatientInvoice ? (
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                        selectedPatientInvoice.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : (selectedPatientInvoice.notes || '').includes('CBHI')
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}>
                        {selectedPatientInvoice.status === 'paid'
                          ? 'Paid ✓'
                          : (selectedPatientInvoice.notes || '').includes('CBHI')
                            ? 'CBHI Waived ✓'
                            : 'Pending Cashier'}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                        Free / Exempt
                      </span>
                    )}
                  </div>

                  {selectedPatientInvoice && selectedPatientInvoice.status !== 'paid' && !(selectedPatientInvoice.notes || '').includes('CBHI') && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border">
                      <button
                        type="button"
                        onClick={() => navigate(`/cashier?patient_id=${selectedPatient.id}`)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 rounded-xl text-xs font-semibold transition"
                      >
                        <DollarSign className="h-3.5 w-3.5" />
                        <span>Send to Cashier (Pay 50 ETB)</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => applyCbhiWaiver(selectedPatientInvoice.id)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-xl text-xs font-semibold transition"
                        title="Verify Ethiopian CBHI insurance card and waive 50 ETB fee"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Apply CBHI Waiver</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                      Create Visit by Acuity / Department:
                    </p>
                    <button
                      onClick={() => setSelectedPatient(null)}
                      className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Clear Selection
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['outpatient', 'emergency', 'inpatient'] as const).map(type => (
                      <button
                        key={type}
                        onClick={() => createEncounterAndSendToTriage(selectedPatient.id, type)}
                        disabled={loading}
                        className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border font-bold text-xs transition disabled:opacity-50
                          ${type === 'emergency'
                            ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                            : type === 'inpatient'
                              ? 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/40 dark:border-purple-900 dark:text-purple-300'
                              : 'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-950/40 dark:border-teal-900 dark:text-teal-300'
                          }`}
                      >
                        <span className="capitalize">{type}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="card p-6 text-center">
                <ClipboardList className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Select a patient to create an encounter</p>
              </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="card p-4">
                <div className="text-2xl font-bold text-foreground">{patients.length}</div>
                <div className="text-xs text-muted-foreground mt-1">Search Results</div>
              </div>
              <div className="card p-4">
                <div className="text-2xl font-bold text-teal-600">{encounters.filter(e => e.status === 'waiting_for_triage').length}</div>
                <div className="text-xs text-muted-foreground mt-1">Waiting for Triage</div>
              </div>
              <div
                onClick={() => setActiveTab('billing')}
                className="card p-4 cursor-pointer hover:border-amber-400 hover:shadow-md transition"
              >
                <div className="text-2xl font-bold text-amber-600">{invoices.length}</div>
                <div className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
                  <span>Pending Card Fees</span>
                  <span className="text-amber-600 font-bold">→</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Encounters Tab */}
      {activeTab === 'encounters' && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Active Encounters</h2>
            <button onClick={fetchEncounters} className="text-muted-foreground hover:text-foreground">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-border">
            {encounters.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No active encounters</div>
            ) : encounters.map(enc => (
              <div key={enc.id} className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="font-medium text-foreground text-sm">
                    {enc.first_name} {enc.last_name}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {enc.encounter_number} · {new Date(enc.created_at).toLocaleTimeString()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => printOrReprintTicket(enc.patient_id, enc.id)}
                    className="px-2.5 py-1 bg-muted hover:bg-muted/80 text-muted-foreground rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                    title="Print or reprint patient queue ticket"
                  >
                    <Printer className="h-3.5 w-3.5" /> Ticket
                  </button>
                  <button
                    onClick={() => setWristbandPatient({
                      id: enc.patient_id,
                      first_name: enc.first_name,
                      last_name: enc.last_name,
                      created_at: enc.created_at,
                      encounterId: enc.id
                    })}
                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                    title="Print patient medical identification wristband"
                  >
                    <Printer className="h-3.5 w-3.5 text-indigo-600" /> Wristband
                  </button>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusColors[enc.status] || 'bg-muted'}`}>
                    {statusLabels[enc.status] || enc.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Billing Hand-off Tab */}
      {activeTab === 'billing' && (
        <div className="card overflow-hidden">
          <div className="p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-amber-500" />
                <h2 className="font-bold text-foreground text-lg">Intake & Registration Billing Hand-off</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Outstanding 50 ETB card registration fees waiting for Cashier collection or CBHI exemption verification.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchInvoices}
                className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition"
                title="Refresh invoices"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <button
                onClick={() => navigate('/cashier')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition"
              >
                <span>Full Cashier Desk</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-border">
            {invoices.length === 0 ? (
              <div className="p-12 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-foreground">All Intake Fees Cleared</p>
                <p className="text-xs text-muted-foreground mt-1">No pending registration or intake invoices in the queue.</p>
              </div>
            ) : (
              invoices.map(inv => (
                <div key={inv.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/50 transition">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground text-sm">
                        {inv.patient_name || `Patient #${inv.patient_id}`}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-muted text-muted-foreground">
                        Inv #{inv.id}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
                      <span>Phone: {inv.patient_phone || 'N/A'}</span>
                      <span>•</span>
                      <span>Created: {new Date(inv.created_at || inv.invoice_date || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span>•</span>
                      <span className="text-muted-foreground italic">{inv.notes || 'Intake Card Fee'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end md:self-auto">
                    <div className="text-right">
                      <div className="text-sm font-black text-amber-600 dark:text-amber-400">
                        {Number(inv.total_amount).toFixed(2)} ETB
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        {inv.status}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          await loadPatientById(inv.patient_id);
                          setActiveTab('search');
                        }}
                        className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-muted-foreground rounded-lg text-xs font-semibold transition"
                        title="Load patient details in action panel"
                      >
                        Select & Triage
                      </button>
                      <button
                        onClick={() => navigate(`/cashier?patient_id=${inv.patient_id}`)}
                        className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-lg text-xs font-semibold transition flex items-center gap-1"
                        title="Hand off patient to Cashier desk for payment"
                      >
                        <DollarSign className="h-3 w-3" />
                        <span>Send to Cashier</span>
                      </button>
                      <button
                        onClick={() => applyCbhiWaiver(inv.id)}
                        disabled={loading}
                        className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg text-xs font-semibold transition"
                        title="Apply Ethiopian CBHI insurance card waiver"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Register New Patient Modal */}
      {showRegForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="card w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" /> Register New Patient
              </h2>
              <button onClick={() => {
                setShowRegForm(false);
                setRegFormErrors({});
                setRegApiError('');
              }} className="text-muted-foreground hover:text-foreground text-2xl">×</button>
            </div>
            {regApiError && (
              <div role="alert" className="mb-3 p-3 bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-500/40 text-[#DC2626] dark:text-rose-200 rounded-xl flex items-start gap-2 text-xs font-semibold">
                <AlertCircle className="h-4 w-4 text-[#DC2626] dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{regApiError}</span>
              </div>
            )}
            {Object.keys(regFormErrors).length > 0 && (
              <div role="alert" className="mb-3 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-xl">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  <p className="text-xs font-bold text-red-800 dark:text-red-300">Please fix the following errors:</p>
                </div>
                <ul className="text-[10px] text-red-700 dark:text-red-400 space-y-1">
                  {Object.values(regFormErrors).filter(Boolean).map((error, idx) => (
                    <li key={idx}>• {error}</li>
                  ))}
                </ul>
              </div>
            )}
            <form noValidate onSubmit={handleRegisterPatient} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                <span>Fields marked <span className="font-semibold text-red-500">* Required</span> are mandatory to register a patient.</span>
                <span className="font-medium">Remaining fields are Optional.</span>
              </div>
              {/* 3 Patient Intake Pathways */}
              <div className="space-y-2">
                <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-foreground">
                  <span>Select Intake Pathway <span className="text-red-500">*</span></span>
                  <span className="text-[10px] font-semibold text-red-600 dark:text-red-400">Required</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* 1. Self-Pay */}
                  <div
                    onClick={() => {
                      setRegForm(prev => ({ ...prev, intake_pathway: 'self_pay' }));
                      setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                    }}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                      regForm.intake_pathway === 'self_pay'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <DollarSign className="h-4 w-4" /> 1. Self-Pay
                      </span>
                      <input
                        type="radio"
                        name="intake_pathway"
                        checked={regForm.intake_pathway === 'self_pay'}
                        onChange={() => {
                          setRegForm(prev => ({ ...prev, intake_pathway: 'self_pay' }));
                          setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      50 ETB card registration fee at Cashier desk before triage.
                    </p>
                  </div>

                  {/* 2. CBHI / Indigent */}
                  <div
                    onClick={() => {
                      setRegForm(prev => ({ ...prev, intake_pathway: 'cbhi' }));
                      setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                    }}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                      regForm.intake_pathway === 'cbhi'
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4" /> 2. CBHI / Indigent
                      </span>
                      <input
                        type="radio"
                        name="intake_pathway"
                        checked={regForm.intake_pathway === 'cbhi'}
                        onChange={() => {
                          setRegForm(prev => ({ ...prev, intake_pathway: 'cbhi' }));
                          setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      1-Click Fee Waiver with Kebele Booklet verification.
                    </p>
                  </div>

                  {/* 3. Emergency */}
                  <div
                    onClick={() => {
                      setRegForm(prev => ({ ...prev, intake_pathway: 'emergency' }));
                      setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                    }}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                      regForm.intake_pathway === 'emergency'
                        ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-red-800 dark:text-red-300 flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4" /> 3. Emergency
                      </span>
                      <input
                        type="radio"
                        name="intake_pathway"
                        checked={regForm.intake_pathway === 'emergency'}
                        onChange={() => {
                          setRegForm(prev => ({ ...prev, intake_pathway: 'emergency' }));
                          setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Immediate clinical care · Zero upfront payment · Deferred billing.
                    </p>
                  </div>
                </div>

                {/* Conditional CBHI details */}
                {regForm.intake_pathway === 'cbhi' && (
                  <div className="p-3 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/80 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-900 dark:text-blue-300 mb-1">
                        CBHI Booklet / Policy Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. AMH-KB-40291"
                        value={regForm.insurance_number}
                        onChange={e => {
                          setRegForm(prev => ({ ...prev, insurance_number: e.target.value }));
                          if (regFormErrors.insurance_number) {
                            setRegFormErrors(prev => ({ ...prev, insurance_number: '' }));
                          }
                        }}
                        className={`w-full px-3 py-1.5 text-xs rounded-lg border border-blue-200 dark:border-blue-700 dark:bg-card focus:ring-1 focus:ring-blue-500 ${regFormErrors.insurance_number ? 'border-red-500 focus:ring-red-500' : ''}`}
                      />
                      {regFormErrors.insurance_number && (
                        <p className="text-[10px] text-red-500 mt-1">{regFormErrors.insurance_number}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-900 dark:text-blue-300 mb-1">
                        Waiver Justification / Audit Reason
                      </label>
                      <input
                        type="text"
                        value={regForm.waiver_reason}
                        onChange={e => setRegForm(prev => ({ ...prev, waiver_reason: e.target.value }))}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-blue-200 dark:border-blue-700 dark:bg-card focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'first_name', label: 'First Name', required: true },
                  { key: 'last_name', label: 'Last Name', required: true },
                  { key: 'date_of_birth', label: 'Date of Birth', type: 'date', required: true },
                  { key: 'phone', label: 'Phone', type: 'tel' },
                  { key: 'email', label: 'Email', type: 'email' },
                  { key: 'emergency_contact_name', label: 'Emergency Contact Name' },
                  { key: 'emergency_contact_phone', label: 'Emergency Contact Phone' },
                ].map(field => (
                  <div key={field.key} className={field.key === 'date_of_birth' ? 'col-span-1' : ''}>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground mb-1">
                      <span>{field.label} {field.required && <span className="text-red-500 font-bold">*</span>}</span>
                      {field.required ? (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Required</span>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-400">Optional</span>
                      )}
                    </label>
                    <input
                      type={field.type || 'text'}
                      required={field.required}
                      value={(regForm as any)[field.key]}
                      onChange={e => {
                        setRegForm(prev => ({ ...prev, [field.key]: e.target.value }));
                        if (regFormErrors[field.key]) {
                          setRegFormErrors(prev => ({ ...prev, [field.key]: '' }));
                        }
                      }}
                      className={`input text-sm ${regFormErrors[field.key] ? 'border-red-500 focus:ring-red-500' : ''}`}
                    />
                    {regFormErrors[field.key] && (
                      <p className="text-[10px] text-red-500 mt-1">{regFormErrors[field.key]}</p>
                    )}
                  </div>
                ))}
                <div>
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground mb-1">
                    <span>Gender <span className="text-red-500 font-bold">*</span></span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Required</span>
                  </label>
                  <select
                    value={regForm.gender}
                    onChange={e => {
                      setRegForm(prev => ({ ...prev, gender: e.target.value }));
                      if (regFormErrors.gender) {
                        setRegFormErrors(prev => ({ ...prev, gender: '' }));
                      }
                    }}
                    className={`input text-sm ${regFormErrors.gender ? 'border-red-500 focus:ring-red-500' : ''}`}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                  {regFormErrors.gender && (
                    <p className="text-[10px] text-red-500 mt-1">{regFormErrors.gender}</p>
                  )}
                </div>
                <div>
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground mb-1">
                    <span>Blood Type</span>
                    <span className="text-[10px] font-medium text-slate-400">Optional</span>
                  </label>
                  <select
                    value={regForm.blood_type}
                    onChange={e => setRegForm(prev => ({ ...prev, blood_type: e.target.value }))}
                    className="input text-sm"
                  >
                    <option value="">Unknown (Optional)</option>
                    {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground mb-1">
                  <span>Address</span>
                  <span className="text-[10px] font-medium text-slate-400">Optional</span>
                </label>
                <textarea
                  rows={2}
                  value={regForm.address}
                  onChange={e => {
                    setRegForm(prev => ({ ...prev, address: e.target.value }));
                    if (regFormErrors.address) {
                      setRegFormErrors(prev => ({ ...prev, address: '' }));
                    }
                  }}
                  className={`input text-sm ${regFormErrors.address ? 'border-red-500 focus:ring-red-500' : ''}`}
                />
                {regFormErrors.address && (
                  <p className="text-[10px] text-red-500 mt-1">{regFormErrors.address}</p>
                )}
              </div>
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground mb-1">
                  <span>Known Allergies</span>
                  <span className="text-[10px] font-medium text-slate-400">Optional</span>
                </label>
                <input
                  value={regForm.allergies}
                  onChange={e => {
                    setRegForm(prev => ({ ...prev, allergies: e.target.value }));
                    if (regFormErrors.allergies) {
                      setRegFormErrors(prev => ({ ...prev, allergies: '' }));
                    }
                  }}
                  placeholder="e.g. Penicillin, Sulfa drugs"
                  className={`input text-sm ${regFormErrors.allergies ? 'border-red-500 focus:ring-red-500' : ''}`}
                />
                {regFormErrors.allergies && (
                  <p className="text-[10px] text-red-500 mt-1">{regFormErrors.allergies}</p>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => {
                  setShowRegForm(false);
                  setRegFormErrors({});
                }}
                  className="btn btn-outline"
                >
                  Cancel
                </button>
                <button type="submit" disabled={loading}
                  className="btn btn-primary"
                >
                  {loading ? 'Registering...' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Printable Queue Ticket Modal ── */}
      {printTicket && (
        <QueueTokenTicket
          ticket={printTicket}
          onClose={() => setPrintTicket(null)}
          onReprint={() => {
            if (printTicket.patient_id) {
              printOrReprintTicket(printTicket.patient_id, printTicket.encounter_id);
            }
          }}
        />
      )}

      {/* ── Printable Patient Wristband Modal ── */}
      {wristbandPatient && (
        <PatientWristbandModal
          isOpen={!!wristbandPatient}
          onClose={() => setWristbandPatient(null)}
          patient={wristbandPatient}
          encounterId={wristbandPatient?.encounterId}
        />
      )}

      {/* ── Patient QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Select Patient Record"
        />
      )}
    </div>
  );
};

export default ReceptionistWorkflow;
