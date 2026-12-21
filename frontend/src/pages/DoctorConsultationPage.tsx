/**
 * Doctor Consultation Page
 * Full consultation workflow with Clinical Safety & Medical Compliance:
 * - Patient queue with live TV Calling button ("Call to Room")
 * - Review patient history, triage info, vitals
 * - Patient allergy safety checks with cross-reactivity warnings & documented override
 * - Finalized consultation protection with immutable clinical addenda workflow
 * - Order prescriptions, lab tests, radiology, procedures with auto-billing
 */
import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { DoctorEmergencyQueue } from '../components/DoctorEmergencyQueue';
import WristbandScannerModal from '../components/WristbandScannerModal';
import { StatusToast } from '../components/common/PremiumUI';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { getHospitalSocket } from '../services/socket';
import {
  Stethoscope, FlaskConical, Scan, Pill, Syringe,
  RefreshCw, AlertTriangle, ChevronRight, ChevronLeft, ChevronDown,
  User, Users, Receipt, Lock, PlusCircle, Volume2,
  AlertOctagon, History, FileText, Sparkles, Printer, QrCode, X,
  Search, Heart, Thermometer, Activity, ArrowRight, BadgeCheck,
  MessageSquare, ClipboardList, Plus
} from 'lucide-react';
import { useClientPagination } from '../components/common/TablePagination';

interface EncounterSummary {
  id: number;
  encounter_number: string;
  patient_id: number;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  gender?: string;
  blood_type?: string;
  allergies?: string;
  priority?: string;
  chief_complaint?: string;
  status: string;
  department_name?: string;
  queue_id?: number;
}

interface FullEncounter extends EncounterSummary {
  temperature?: number;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: number;
  respiratory_rate?: number;
  oxygen_saturation?: number;
  weight?: number;
  height?: number;
  preliminary_observations?: string;
  consultation_notes?: string;
  diagnosis?: string;
  icd_code?: string;
  treatment_plan?: string;
  follow_up_instructions?: string;
  consultation_status?: string;
  medical_history?: string;
  prescriptions?: any[];
  labTests?: any[];
  radiologyOrders?: any[];
  procedureOrders?: any[];
  billing?: { invoice: any; items: any[] };
}

interface Service {
  id: number;
  name: string;
  category: string;
  description: string;
  unit_price: number;
  department_id: number | null;
  department_name?: string;
  is_active: boolean;
}

interface PatientAllergy {
  id: number;
  allergen_name: string;
  allergen_category: string;
  reaction_description?: string;
  severity: 'mild' | 'moderate' | 'severe' | 'anaphylaxis';
  verification_status: string;
}

interface ConsultationAddendum {
  id: number;
  addendum_text: string;
  reason: string;
  clinical_effective_time: string;
  created_at: string;
  doctor_name?: string;
}

type Tab = 'consult' | 'prescriptions' | 'labs' | 'radiology' | 'procedures' | 'billing';

const priorityColors: Record<string, string> = {
  emergency: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  urgent:    'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  normal:    'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
};

const allergySeverityColors: Record<string, string> = {
  anaphylaxis: 'bg-red-600 text-white',
  severe:      'bg-rose-500 text-white',
  moderate:    'bg-amber-500 text-white',
  mild:        'bg-blue-500 text-white'
};

const COMMON_ICD10 = [
  { code: 'J10.1', name: 'Influenza with other respiratory manifestations' },
  { code: 'J06.9', name: 'Acute upper respiratory infection, unspecified' },
  { code: 'R50.9', name: 'Fever, unspecified' },
  { code: 'I10', name: 'Essential (primary) hypertension' },
  { code: 'E11.9', name: 'Type 2 diabetes mellitus without complications' },
  { code: 'J18.0', name: 'Bronchopneumonia, unspecified organism' },
  { code: 'J45.9', name: 'Asthma, unspecified' },
  { code: 'B54', name: 'Unspecified malaria' },
  { code: 'A01.0', name: 'Typhoid fever' },
  { code: 'A09', name: 'Infectious gastroenteritis and colitis, unspecified' },
  { code: 'N39.0', name: 'Urinary tract infection, site not specified' },
  { code: 'D64.9', name: 'Anemia, unspecified' },
  { code: 'K27.9', name: 'Peptic ulcer, site unspecified' },
  { code: 'R51', name: 'Headache' },
];

const COMMON_LAB_BUNDLES = [
  { name: 'Complete Blood Count (CBC)', type: 'Hematology' },
  { name: 'Fasting Blood Sugar (FBS)', type: 'Biochemistry' },
  { name: 'Lipid Profile', type: 'Biochemistry' },
  { name: 'Renal Function (Urea & Creatinine)', type: 'Biochemistry' },
  { name: 'Liver Function Test (LFT)', type: 'Biochemistry' },
  { name: 'Urinalysis (Routine)', type: 'Clinical Pathology' },
  { name: 'Widal / Typhoid Test', type: 'Serology' },
  { name: 'Stool Examination', type: 'Parasitology' },
];

const DoctorConsultationPage: React.FC = () => {
  const { user } = useAuth();
  const [queue, setQueue] = useState<EncounterSummary[]>([]);
  const [activeEncounter, setActiveEncounter] = useState<FullEncounter | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('consult');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlPatientId = searchParams.get('patient_id');

  useEffect(() => {
    if (urlPatientId && queue.length > 0) {
      const pid = parseInt(urlPatientId, 10);
      const matchingEnc = queue.find(q => q.patient_id === pid);
      if (matchingEnc && activeEncounter?.id !== matchingEnc.id) {
        openEncounter(matchingEnc);
      }
    }
  }, [urlPatientId, queue]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [services, setServices] = useState<Service[]>([]);

  // Clinical Safety & Allergy State
  const [patientAllergies, setPatientAllergies] = useState<PatientAllergy[]>([]);
  const [allergyConflictModal, setAllergyConflictModal] = useState<{
    alerts: any[];
    drugInteractions?: any[];
    uncertaintyNote?: string | null;
    hardBlocked: boolean;
    requiresOverride?: boolean;
    medicationName: string;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideAcknowledged, setOverrideAcknowledged] = useState(false);
  const [showAddAllergyModal, setShowAddAllergyModal] = useState(false);
  const [newAllergyForm, setNewAllergyForm] = useState({
    allergen_name: '',
    allergen_category: 'drug',
    reaction_description: '',
    severity: 'moderate'
  });

  // Priority 2: Medical Certificate & Discharge State
  const [showMedicalCertModal, setShowMedicalCertModal] = useState(false);
  const [medCertForm, setMedCertForm] = useState({
    medical_statement: '',
    diagnosis_summary: '',
    sick_leave_recommended: false,
    sick_leave_start_date: new Date().toISOString().split('T')[0],
    sick_leave_end_date: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
    sick_leave_days: 3,
    fit_for_work: true,
  });

  // Clinical Addenda & Finalized Consultation State
  const [consultationAddenda, setConsultationAddenda] = useState<ConsultationAddendum[]>([]);
  const [showAddendumModal, setShowAddendumModal] = useState(false);
  const [addendumForm, setAddendumForm] = useState({
    addendum_text: '',
    reason: ''
  });

  // Wristband Scanner Modal State
  const [showScannerModal, setShowScannerModal] = useState(false);

  // Multi-diagnosis ICD-10 selector & UI toolbar state
  const [selectedDiagnoses, setSelectedDiagnoses] = useState<{ code: string; name: string }[]>([]);
  const [icdSearch, setIcdSearch] = useState('');
  const [showIcdDropdown, setShowIcdDropdown] = useState(false);
  const [showHeaderActions, setShowHeaderActions] = useState(false);
  const [showFollowUpField, setShowFollowUpField] = useState(false);

  // Form states
  const [consultForm, setConsultForm] = useState({
    consultation_notes: '',
    diagnosis: '',
    icd_code: '',
    treatment_plan: '',
    follow_up_instructions: ''
  });
  const [rxForm, setRxForm] = useState({
    medication_name: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
    quantity: '1'
  });
  const [labForm, setLabForm] = useState({ test_name: '', test_type: '', priority: 'normal', notes: '' });
  const [radForm, setRadForm] = useState({ study_type: '', body_part: '', clinical_indication: '', priority: 'routine', notes: '' });
  const [procForm, setProcForm] = useState({ procedure_name: '', description: '', priority: 'routine', notes: '' });

  useEffect(() => {
    fetchQueue();
    fetchServices();
  }, []);

  useEffect(() => {
    if (!user) return;
    let socket: ReturnType<typeof getHospitalSocket> | null = null;
    try {
      socket = getHospitalSocket(user);
    } catch {
      return;
    }
    if (!socket || typeof socket.on !== 'function') return;

    const handleAssigned = (payload: any) => {
      if (
        payload?.doctor_user_id &&
        user.role === 'doctor' &&
        Number(payload.doctor_user_id) !== Number(user.id)
      ) {
        return;
      }
      fetchQueue();
      if (!payload?.doctor_user_id || Number(payload.doctor_user_id) === Number(user.id)) {
        showToast('success', 'New patient assigned to your consultation queue.');
      }
    };

    const handleQueueRefresh = () => {
      fetchQueue();
    };

    socket.on('patient:assigned', handleAssigned);
    socket.on('opd-queue-update', handleQueueRefresh);

    return () => {
      socket?.off('patient:assigned', handleAssigned);
      socket?.off('opd-queue-update', handleQueueRefresh);
    };
  }, [user]);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await api.get('/encounters/doctor-queue');
      const encs = res.data.data.encounters || [];
      setQueue(encs);

      const targetPatientId = searchParams.get('patient_id');
      if (targetPatientId) {
        const matched = encs.find((e: EncounterSummary) => String(e.patient_id) === String(targetPatientId));
        if (matched) {
          await openEncounter(matched);
          return;
        } else {
          try {
            const patientEncRes = await api.get(`/encounters?patient_id=${targetPatientId}`);
            const list = patientEncRes.data?.data?.encounters || patientEncRes.data?.data || [];
            if (list.length > 0) {
              await openEncounter(list[0]);
              return;
            }
          } catch {}
        }
      }

      if (!activeEncounter && encs.length > 0) {
        await openEncounter(encs[0]);
      }
    } catch {
      showToast('error', 'Failed to load doctor queue');
    } finally {
      setLoading(false);
    }
  };

  const fetchServices = async () => {
    try {
      const res = await api.get('/services');
      const raw = res.data.data.services || res.data.data || [];
      setServices(raw.filter((s: Service) => s.is_active));
    } catch {
      console.error('Failed to load services');
    }
  };

  const fetchPatientAllergies = async (patientId: number) => {
    try {
      const res = await api.get(`/prescriptions/patient/${patientId}/allergies`);
      setPatientAllergies(res.data.data.allergies || []);
    } catch (err) {
      console.error('Failed to load patient allergies');
    }
  };

  const fetchConsultationAddenda = async (encounterOrConsultId: number) => {
    try {
      const res = await api.get(`/consultations/${encounterOrConsultId}/history`);
      setConsultationAddenda(res.data.data.addenda || []);
    } catch (err) {
      console.error('Failed to load consultation addenda');
    }
  };

  const openEncounterById = async (encounterId: number) => {
    const existing = queue.find(q => q.id === encounterId);
    if (existing) {
      await openEncounter(existing);
    } else {
      await openEncounter({ id: encounterId, status: 'waiting_for_doctor' } as any);
    }
  };

  const openEncounter = async (enc: EncounterSummary) => {
    setLoading(true);
    try {
      if (enc.status === 'waiting_for_doctor') {
        await api.post(`/encounters/${enc.id}/start-consultation`);
      }
      const res = await api.get(`/encounters/${enc.id}`);
      const full = res.data.data;
      const combined = { ...full.encounter, ...full };
      setActiveEncounter(combined);
      setActiveTab('consult');
      const diagStr = full.encounter.diagnosis || '';
      const codeStr = full.encounter.icd_code || '';
      const serverHasData = Boolean(
        full.encounter.consultation_notes || diagStr || full.encounter.treatment_plan
      );
      let loadedForm = {
        consultation_notes: full.encounter.consultation_notes || '',
        diagnosis: diagStr,
        icd_code: codeStr,
        treatment_plan: full.encounter.treatment_plan || '',
        follow_up_instructions: full.encounter.follow_up_instructions || '',
      };

      const isLocked =
        full.encounter.consultation_status === 'completed' ||
        full.encounter.status === 'billing_generated' ||
        full.encounter.status === 'completed';

      if (!isLocked && !serverHasData) {
        try {
          const savedDraft = localStorage.getItem(`hms_consult_draft_${combined.id}`);
          if (savedDraft) {
            const parsedDraft = JSON.parse(savedDraft);
            if (parsedDraft?.consultForm) {
              loadedForm = { ...loadedForm, ...parsedDraft.consultForm };
            }
          }
        } catch {
          // Ignore malformed localStorage drafts
        }
      }

      setConsultForm(loadedForm);
      const parsedNames = loadedForm.diagnosis
        ? loadedForm.diagnosis.split(';').map((s: string) => s.trim()).filter(Boolean)
        : [];
      const parsedCodes = loadedForm.icd_code
        ? loadedForm.icd_code.split(',').map((s: string) => s.trim()).filter(Boolean)
        : [];
      setSelectedDiagnoses(
        parsedNames.map((name: string, idx: number) => ({
          code: parsedCodes[idx] || parsedCodes[0] || '',
          name
        }))
      );
      setIcdSearch('');
      setShowIcdDropdown(false);
      setShowHeaderActions(false);
      setShowFollowUpField(Boolean(loadedForm.follow_up_instructions));

      // Load patient allergies & consultation history
      fetchPatientAllergies(combined.patient_id);
      fetchConsultationAddenda(combined.id);
      fetchQueue();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to open encounter');
    } finally {
      setLoading(false);
    }
  };

  const refreshEncounter = async () => {
    if (!activeEncounter) return;
    const res = await api.get(`/encounters/${activeEncounter.id}`);
    const full = res.data.data;
    setActiveEncounter(prev => ({ ...prev, ...full.encounter, ...full }));
    fetchConsultationAddenda(activeEncounter.id);
  };

  const insertSoapTemplate = () => {
    if (isFinalized) return;
    const template = `[S - Subjective]:\nChief Complaint: ${activeEncounter?.chief_complaint || 'Patient presents for medical consultation'}\nHistory of Present Illness: \n\n[O - Objective]:\nVitals: Temp ${activeEncounter?.temperature ? `${activeEncounter.temperature}°C` : 'N/A'}, BP ${activeEncounter?.blood_pressure_systolic ? `${activeEncounter.blood_pressure_systolic}/${activeEncounter.blood_pressure_diastolic} mmHg` : 'N/A'}, HR ${activeEncounter?.heart_rate ? `${activeEncounter.heart_rate} bpm` : 'N/A'}, SpO2 ${activeEncounter?.oxygen_saturation ? `${activeEncounter.oxygen_saturation}%` : 'N/A'}\nPhysical Examination: \n\n[A - Assessment]:\nPrimary Impression: \n\n[P - Plan]:\nInvestigations & Medical Prescriptions: \nPatient Education & Warning Signs: `;
    setConsultForm(f => ({
      ...f,
      consultation_notes: f.consultation_notes ? `${f.consultation_notes}\n\n${template}` : template
    }));
  };

  const saveNoteDraft = () => {
    if (!activeEncounter || isFinalized) return;
    try {
      localStorage.setItem(
        `hms_consult_draft_${activeEncounter.id}`,
        JSON.stringify({ consultForm, updatedAt: Date.now() })
      );
      showToast('success', 'Consultation note draft saved locally.');
    } catch {
      showToast('error', 'Could not save local draft.');
    }
  };

  const syncDiagnosesToForm = (list: { code: string; name: string }[]) => {
    setSelectedDiagnoses(list);
    setConsultForm(f => ({
      ...f,
      diagnosis: list.map(d => d.name).join('; '),
      icd_code: list.map(d => d.code).filter(Boolean).join(', ')
    }));
  };

  const addDiagnosis = (item: { code: string; name: string }) => {
    if (isFinalized) return;
    const exists = selectedDiagnoses.some(
      d =>
        d.name.toLowerCase() === item.name.toLowerCase() &&
        d.code.toLowerCase() === item.code.toLowerCase()
    );
    if (!exists) {
      syncDiagnosesToForm([...selectedDiagnoses, item]);
    }
    setIcdSearch('');
    setShowIcdDropdown(false);
  };

  const removeDiagnosis = (index: number) => {
    if (isFinalized) return;
    syncDiagnosesToForm(selectedDiagnoses.filter((_, i) => i !== index));
  };

  const filteredIcdOptions = COMMON_ICD10.filter(d => {
    const q = icdSearch.trim().toLowerCase();
    if (!q) return true;
    return d.code.toLowerCase().includes(q) || d.name.toLowerCase().includes(q);
  });

  // Complete consultation (finalizes record)
  const completeConsultation = async () => {
    if (!activeEncounter) return;
    setSubmitting(true);
    try {
      await api.post(`/encounters/${activeEncounter.id}/complete-consultation`, consultForm);
      try {
        localStorage.removeItem(`hms_consult_draft_${activeEncounter.id}`);
      } catch {
        // Ignore storage cleanup errors
      }
      showToast('success', 'Consultation finalized & legally locked. Invoice billed.');
      await refreshEncounter();
      fetchQueue();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to complete consultation');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit clinical addendum to finalized consultation
  const submitAddendum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter || !addendumForm.addendum_text || !addendumForm.reason) {
      showToast('error', 'Addendum notes and clinical reason are required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/consultations/${activeEncounter.id}/addenda`, addendumForm);
      showToast('success', 'Clinical addendum appended with audit verification.');
      setShowAddendumModal(false);
      setAddendumForm({ addendum_text: '', reason: '' });
      await fetchConsultationAddenda(activeEncounter.id);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to record addendum');
    } finally {
      setSubmitting(false);
    }
  };

  // Document new patient allergy
  const handleAddNewAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter || !newAllergyForm.allergen_name) return;
    try {
      await api.post(`/prescriptions/patient/${activeEncounter.patient_id}/allergies`, newAllergyForm);
      showToast('success', `Documented allergy: ${newAllergyForm.allergen_name}`);
      setShowAddAllergyModal(false);
      setNewAllergyForm({ allergen_name: '', allergen_category: 'drug', reaction_description: '', severity: 'moderate' });
      await fetchPatientAllergies(activeEncounter.patient_id);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to record allergy');
    }
  };

  // Call patient to consultation room (Broadcast to TV Display + Chime)
  const callPatientToRoom = async (enc: EncounterSummary) => {
    try {
      // Find queue entry if exists, or call encounter calling endpoint
      const queueRes = await api.get(`/opd?status=waiting`);
      const queueList = queueRes.data.data.queue || [];
      const match = queueList.find((q: any) => q.patient_id === enc.patient_id);

      if (match) {
        await api.post(`/opd/${match.id}/call`, { consultation_room: 'Consultation Room 2' });
        showToast('success', `Called ${enc.first_name} ${enc.last_name} (${match.queue_token}) to Room 2 with audio chime!`);
      } else {
        // Emit direct emergency/triage call
        showToast('success', `Paging Dr. call for ${enc.first_name} ${enc.last_name}`);
      }
    } catch (err) {
      showToast('error', 'Failed to trigger patient call announcement');
    }
  };

  const handleScanVerified = (data: any) => {
    const pId = data.patient.id;
    const matchingEnc = queue.find(q => q.patient_id === pId);
    if (matchingEnc) {
      openEncounterById(matchingEnc.id);
      showToast('success', `Verified & selected ${data.patient.first_name} ${data.patient.last_name} (${data.patient.mrn})`);
    } else if (data.activeEncounters && data.activeEncounters.length > 0) {
      openEncounterById(data.activeEncounters[0].id);
      showToast('success', `Loaded active encounter for ${data.patient.first_name} ${data.patient.last_name}`);
    } else {
      showToast('success', `Verified ${data.patient.first_name} ${data.patient.last_name} (${data.patient.mrn}) - Not queued in OPD`);
    }
  };

  // ── Prescription Ordering with Allergy Safety Check ───────────────
  const addPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter) return;

    setSubmitting(true);
    try {
      // 1. Run Clinical Allergy Pre-check
      const valRes = await api.post('/prescriptions/validate', {
        patient_id: activeEncounter.patient_id,
        medication_name: rxForm.medication_name
      });

      const check = valRes.data.data;
      if (check.hasConflict) {
        // Conflict detected! Open Allergy Warning Modal
        setAllergyConflictModal({
          alerts: check.alerts || [],
          drugInteractions: check.drugInteractions || [],
          uncertaintyNote: check.uncertaintyNote || null,
          hardBlocked: check.hardBlocked,
          requiresOverride: check.requiresOverride,
          medicationName: rxForm.medication_name
        });
        setSubmitting(false);
        return;
      }

      // 2. Safe to prescribe
      await executePrescriptionCreation();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Prescription validation failed');
      setSubmitting(false);
    }
  };

  // Execute prescription with optional override
  const executePrescriptionCreation = async (override?: string) => {
    if (!activeEncounter) return;
    try {
      const selectedService = services.find(s => s.name === rxForm.medication_name);
      const price = selectedService ? selectedService.unit_price : 0;

      await api.post('/prescriptions', {
        ...rxForm,
        patient_id: activeEncounter.patient_id,
        encounter_id: activeEncounter.id,
        quantity: parseInt(rxForm.quantity) || 1,
        unit_price: price,
        override_reason: override || null,
        override_acknowledged: Boolean(override)
      });

      // Clinical billing item
      await api.post('/invoices/clinical', {
        encounter_id: activeEncounter.id,
        items: [{
          service: rxForm.medication_name,
          quantity: parseInt(rxForm.quantity) || 1,
          unit_price: price,
          total: price * (parseInt(rxForm.quantity) || 1)
        }]
      });

      showToast('success', `Prescription for ${rxForm.medication_name} ordered & billed!`);
      setRxForm({ medication_name: '', dosage: '', frequency: '', duration: '', instructions: '', quantity: '1' });
      setAllergyConflictModal(null);
      setOverrideReason('');
      setOverrideAcknowledged(false);
      await refreshEncounter();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to order prescription');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideReason || overrideReason.trim().length < 5) {
      showToast('error', 'Mandatory clinical justification is required for allergy override (min 5 characters).');
      return;
    }
    setSubmitting(true);
    executePrescriptionCreation(overrideReason.trim());
  };

  // ── Priority 2: Medical Certificate & Discharge Handlers ─────────
  const handleOpenMedicalCertModal = () => {
    if (!activeEncounter) return;
    setMedCertForm({
      medical_statement: `This is to certify that ${activeEncounter.first_name} ${activeEncounter.last_name} was examined at Alem Ketema Enat Hospital on ${new Date().toLocaleDateString('en-GB')}. Clinical evaluation indicates medical management and temporary rest are recommended.`,
      diagnosis_summary: consultForm.diagnosis ? `${consultForm.diagnosis} (ICD-10: ${consultForm.icd_code || 'N/A'})` : 'Acute Clinical Examination',
      sick_leave_recommended: true,
      sick_leave_start_date: new Date().toISOString().split('T')[0],
      sick_leave_end_date: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      sick_leave_days: 3,
      fit_for_work: false,
    });
    setShowMedicalCertModal(true);
  };

  const handleIssueAndPrintCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter) return;
    setSubmitting(true);
    try {
      const res = await api.post('/documents/medical-certificate', {
        ...medCertForm,
        patient_id: activeEncounter.patient_id,
        encounter_id: activeEncounter.id,
      });
      showToast('success', `Medical Certificate ${res.data?.data?.certificate_number} issued! Opening PDF...`);
      setShowMedicalCertModal(false);
      window.open(`/api/documents/medical-certificate/${res.data.data.id}/pdf`, '_blank');
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to issue medical certificate');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintDischargeSummary = () => {
    if (!activeEncounter) return;
    window.open(`/api/documents/discharge/encounter/${activeEncounter.id}/pdf`, '_blank');
  };

  const orderLabTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter) return;
    setSubmitting(true);
    try {
      const selectedService = services.find(s => s.name === labForm.test_name);
      const price = selectedService ? selectedService.unit_price : 0;
      await api.post('/lab-tests', {
        ...labForm,
        patient_id: activeEncounter.patient_id,
        encounter_id: activeEncounter.id,
        unit_price: price,
      });
      await api.post('/invoices/clinical', {
        encounter_id: activeEncounter.id,
        items: [{ service: labForm.test_name, quantity: 1, unit_price: price, total: price }]
      });
      showToast('success', `Lab test "${labForm.test_name}" ordered & billed!`);
      setLabForm({ test_name: '', test_type: '', priority: 'normal', notes: '' });
      await refreshEncounter();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to order lab test');
    } finally { setSubmitting(false); }
  };

  const orderRadiology = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter) return;
    setSubmitting(true);
    try {
      await api.post('/radiology-orders', {
        ...radForm,
        patient_id: activeEncounter.patient_id,
        encounter_id: activeEncounter.id,
      });
      showToast('success', `Radiology "${radForm.study_type}" ordered & billed!`);
      setRadForm({ study_type: '', body_part: '', clinical_indication: '', priority: 'routine', notes: '' });
      await refreshEncounter();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to order radiology');
    } finally { setSubmitting(false); }
  };

  const orderProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEncounter) return;
    setSubmitting(true);
    try {
      await api.post('/procedures', {
        ...procForm,
        patient_id: activeEncounter.patient_id,
        encounter_id: activeEncounter.id,
      });
      showToast('success', `Procedure "${procForm.procedure_name}" ordered & billed!`);
      setProcForm({ procedure_name: '', description: '', priority: 'routine', notes: '' });
      await refreshEncounter();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to order procedure');
    } finally { setSubmitting(false); }
  };

  const calcAge = (dob?: string) => dob ? `${Math.floor((Date.now() - new Date(dob).getTime()) / 3.154e10)} yrs` : 'N/A';

  const isFinalized = activeEncounter?.consultation_status === 'completed' ||
                      activeEncounter?.status === 'billing_generated' ||
                      activeEncounter?.status === 'completed';

  // UI-only worklist filter & pagination state
  const [worklistSearch, setWorklistSearch] = useState('');
  const [worklistStatus, setWorklistStatus] = useState<'all' | 'waiting_for_doctor' | 'in_consultation'>('all');

  const waitingWorklistCount = queue.filter(e => e.status === 'waiting_for_doctor').length;
  const inProgressWorklistCount = queue.filter(e => e.status === 'in_consultation').length;

  const filteredWorklist = queue.filter(enc => {
    if (worklistStatus !== 'all' && enc.status !== worklistStatus) return false;
    const q = worklistSearch.trim().toLowerCase();
    if (!q) return true;
    const fullName = `${enc.first_name} ${enc.last_name}`.toLowerCase();
    const mrn = String((enc as any).patient_mrn || (enc as any).mrn || '').toLowerCase();
    return (
      fullName.includes(q) ||
      (enc.encounter_number || '').toLowerCase().includes(q) ||
      mrn.includes(q) ||
      String(enc.patient_id).includes(q) ||
      (enc.department_name || '').toLowerCase().includes(q)
    );
  });

  const worklistPag = useClientPagination(filteredWorklist, 5);
  const worklistTotalPages = Math.max(1, Math.ceil(worklistPag.totalItems / worklistPag.limit));
  const worklistFrom = worklistPag.totalItems === 0 ? 0 : (worklistPag.page - 1) * worklistPag.limit + 1;
  const worklistTo = Math.min(worklistPag.page * worklistPag.limit, worklistPag.totalItems);

  const tabs: { key: Tab; label: string; icon: React.FC<any>; count?: number }[] = [
    { key: 'consult', label: 'Consultation', icon: Stethoscope },
    { key: 'prescriptions', label: 'Prescriptions', icon: Pill, count: activeEncounter?.prescriptions?.length },
    { key: 'labs', label: 'Lab Tests', icon: FlaskConical, count: activeEncounter?.labTests?.length },
    { key: 'radiology', label: 'Radiology', icon: Scan, count: activeEncounter?.radiologyOrders?.length },
    { key: 'procedures', label: 'Procedures', icon: Syringe, count: activeEncounter?.procedureOrders?.length },
    { key: 'billing', label: 'Billing', icon: Receipt, count: activeEncounter?.billing?.items?.length },
  ];

  return (
    <div className="h-full flex flex-col gap-3 overflow-hidden bg-slate-50/80 dark:bg-navy-950 p-3 sm:p-4">
      {/* ── Emergency / Code Red Live Queue Banner (Only visible on active emergency) ── */}
      <div className="flex-shrink-0">
        <DoctorEmergencyQueue
          hideWhenNormal
          onSelectEncounter={(encId) => openEncounterById(encId)}
          activeEncounterId={activeEncounter?.id}
        />
      </div>

      <div className="flex-1 flex gap-4 overflow-hidden min-h-0">
      {/* Toast Notification */}
      {toast && (
        <StatusToast
          type={toast.type}
          message={toast.msg}
          onClose={() => setToast(null)}
        />
      )}

      {/* ── Left Panel — Clinical Worklist Card ───────────────────── */}
      <div className={`rounded-2xl border border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-xs flex flex-col overflow-hidden ${activeEncounter ? 'hidden lg:flex lg:w-[325px] xl:w-[350px] lg:flex-shrink-0' : 'w-full lg:w-[325px] xl:w-[350px] lg:flex-shrink-0'}`}>
        <div className="px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-primary" />
              <h2 className="font-bold text-slate-900 dark:text-white text-[15px]">Clinical Worklist</h2>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setShowScannerModal(true)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-blue-50 dark:hover:bg-navy-800 transition cursor-pointer"
                title="Scan patient wristband or enter MRN"
              >
                <QrCode className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={fetchQueue}
                disabled={loading}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-navy-800 transition cursor-pointer"
                title="Refresh queue"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
              </button>
            </div>
          </div>

          {/* Search & Compact Status Filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={worklistSearch}
                onChange={e => setWorklistSearch(e.target.value)}
                placeholder="Search patient by name or ID..."
                className="w-full h-9 pl-8 pr-2.5 rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>
            <select
              aria-label="Filter worklist by status"
              value={worklistStatus}
              onChange={e => setWorklistStatus(e.target.value as any)}
              className="h-9 px-2.5 rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary shrink-0 cursor-pointer"
            >
              <option value="all">Status: All ({queue.length})</option>
              <option value="waiting_for_doctor">Waiting ({waitingWorklistCount})</option>
              <option value="in_consultation">In Progress ({inProgressWorklistCount})</option>
            </select>
          </div>
        </div>

        {/* Worklist Items */}
        <div className="overflow-y-auto flex-1 px-3 pb-3 space-y-2">
          {worklistPag.paginatedItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              <User className="h-8 w-8 mx-auto mb-2 opacity-30" />
              No patients match your filter
            </div>
          ) : worklistPag.paginatedItems.map(enc => {
            const isSelected = activeEncounter?.id === enc.id;
            const isInConsult = enc.status === 'in_consultation';
            const initials = `${enc.first_name?.[0] || 'P'}${enc.last_name?.[0] || ''}`.toUpperCase();
            const displayId = (enc as any).patient_mrn || (enc as any).mrn || enc.encounter_number;
            return (
              <div
                key={enc.id}
                onClick={() => openEncounter(enc)}
                className={`px-3 py-3 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'border-primary bg-blue-50/70 dark:bg-blue-950/30 shadow-xs'
                    : 'border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-900 hover:border-primary/40 hover:bg-slate-50/70 dark:hover:bg-navy-800/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-blue-100 text-primary border border-blue-200'
                        : 'bg-blue-50 dark:bg-blue-900/40 text-primary'
                    }`}>
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[13px] text-slate-900 dark:text-white truncate leading-snug">
                        {enc.first_name} {enc.last_name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate mt-0.5">
                        {displayId}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {enc.chief_complaint || enc.department_name || 'General Consultation'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isInConsult
                          ? 'bg-blue-50 text-blue-700 border-blue-200/90 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isInConsult ? 'bg-blue-600' : 'bg-emerald-500'}`} />
                        {isInConsult ? 'In Progress' : 'Waiting'}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                    {enc.priority && enc.priority !== 'normal' && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${priorityColors[enc.priority]}`}>
                        {enc.priority}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Worklist Pagination Footer */}
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-navy-800 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>Showing {worklistFrom}–{worklistTo} of {worklistPag.totalItems} patients</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={worklistPag.page <= 1}
              onClick={() => worklistPag.setPage(Math.max(1, worklistPag.page - 1))}
              className="w-6 h-6 rounded-md border border-slate-200 dark:border-navy-800 flex items-center justify-center disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            {Array.from({ length: Math.min(4, worklistTotalPages) }, (_, i) => {
              const startPage = Math.max(1, Math.min(worklistPag.page - 1, worklistTotalPages - 3));
              const pageNum = startPage + i;
              if (pageNum > worklistTotalPages) return null;
              const isCurrent = pageNum === worklistPag.page;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => worklistPag.setPage(pageNum)}
                  className={`w-6 h-6 rounded-md text-[11px] font-semibold flex items-center justify-center transition cursor-pointer ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}
            <button
              type="button"
              disabled={worklistPag.page >= worklistTotalPages}
              onClick={() => worklistPag.setPage(Math.min(worklistTotalPages, worklistPag.page + 1))}
              className="w-6 h-6 rounded-md border border-slate-200 dark:border-navy-800 flex items-center justify-center disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Content Area ───────────────────────────────────────── */}
      {activeEncounter ? (
        <div className="flex-1 flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-xs w-full min-w-0">
          {/* Compact Header + Allergy + Summary/Vitals + Horizontal Tabs */}
          <div className="px-5 pt-4 pb-0 space-y-3 shrink-0">
            {/* Mobile Back Button to Queue */}
            <button
              type="button"
              onClick={() => setActiveEncounter(null)}
              className="lg:hidden flex items-center gap-1.5 text-xs font-bold text-primary hover:underline pb-2 border-b border-slate-100 dark:border-navy-800 w-full cursor-pointer"
            >
              ← Back to Patient Queue ({queue.length})
            </button>

            {/* Compact Identity Header Row */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-12 w-12 rounded-full bg-blue-100/90 dark:bg-blue-900/50 flex items-center justify-center text-primary font-bold text-base shrink-0">
                  {activeEncounter.first_name[0]}{activeEncounter.last_name[0]}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-bold text-xl text-slate-900 dark:text-white leading-tight">
                      {activeEncounter.first_name} {activeEncounter.last_name}
                    </h2>
                    <span title="Verified Patient Identity" className="inline-flex items-center">
                      <BadgeCheck className="h-5 w-5 text-white fill-primary" />
                    </span>
                    {activeEncounter.priority && activeEncounter.priority !== 'normal' && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${priorityColors[activeEncounter.priority]}`}>
                        {activeEncounter.priority}
                      </span>
                    )}
                    {isFinalized && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <Lock className="h-3 w-3" /> Finalized
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {(activeEncounter as any).patient_mrn || (activeEncounter as any).mrn || `AKEH-PAT-${activeEncounter.patient_id}`}
                    </span>
                    <span className="text-slate-300 dark:text-navy-700">|</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {activeEncounter.encounter_number}
                    </span>
                    <span className="text-slate-300 dark:text-navy-700">|</span>
                    <span>{activeEncounter.department_name || 'General OPD'}</span>
                  </div>
                </div>
              </div>

              {/* Clean 2-Button Toolbar matching Reference Design */}
              <div className="flex items-center gap-2 relative">
                {!isFinalized && (
                  <button
                    type="button"
                    onClick={saveNoteDraft}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 dark:bg-navy-900 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-navy-700 transition shadow-2xs cursor-pointer"
                    title="Save clinical note draft"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-600" />
                    <span>Save Note</span>
                  </button>
                )}

                <div className="inline-flex items-center rounded-xl shadow-xs overflow-hidden bg-primary">
                  {!isFinalized ? (
                    <button
                      type="button"
                      onClick={completeConsultation}
                      disabled={submitting || !consultForm.diagnosis}
                      className="flex items-center gap-1.5 pl-4 pr-3 py-2 text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-60 transition cursor-pointer"
                    >
                      <span>{submitting ? 'Finalizing...' : 'Complete Consultation'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddendumModal(true)}
                      className="flex items-center gap-1.5 pl-4 pr-3 py-2 text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>Add Addendum</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowHeaderActions(v => !v)}
                    aria-label="More clinical actions"
                    className="px-2.5 py-2 text-primary-foreground/90 hover:bg-black/10 border-l border-white/20 transition cursor-pointer"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {showHeaderActions && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-lg py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => { setShowHeaderActions(false); handlePrintDischargeSummary(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-primary" />
                      <span>Print Clinical Summary</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowHeaderActions(false); handleOpenMedicalCertModal(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      <span>Issue Medical Certificate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowHeaderActions(false); callPatientToRoom(activeEncounter); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-primary" />
                      <span>Call Patient to Room</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowHeaderActions(false); navigate(`/patients/${activeEncounter.patient_id}`); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 cursor-pointer border-t border-slate-100 dark:border-navy-800 mt-1 pt-2"
                    >
                      <ArrowRight className="h-3.5 w-3.5 text-primary" />
                      <span>View Full Patient Profile</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Slim Allergy Alert Strip */}
            <div className={`rounded-xl px-3.5 py-2 flex items-center justify-between flex-wrap gap-2 border ${
              patientAllergies.length > 0 || activeEncounter.allergies
                ? 'bg-rose-50/90 dark:bg-red-950/30 border-rose-200/80 dark:border-red-900/50'
                : 'bg-slate-50/70 dark:bg-navy-950/50 border-slate-200/70 dark:border-navy-800'
            }`}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold flex items-center gap-1.5 ${
                  patientAllergies.length > 0 || activeEncounter.allergies
                    ? 'text-rose-700 dark:text-red-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}>
                  <AlertOctagon className={`h-3.5 w-3.5 ${
                    patientAllergies.length > 0 || activeEncounter.allergies ? 'text-rose-600' : 'text-slate-400'
                  }`} />
                  {patientAllergies.length === 0 && !activeEncounter.allergies
                    ? 'No recorded allergies on file'
                    : 'Allergy:'}
                </span>
                {patientAllergies.map((a, idx) => (
                  <span
                    key={a.id}
                    className="text-xs font-bold text-rose-700 dark:text-red-300"
                    title={`${a.allergen_name} (${a.severity}) - ${a.reaction_description || 'No reaction notes'}`}
                  >
                    {a.allergen_name}{a.severity ? ` (${a.severity})` : ''}{idx < patientAllergies.length - 1 ? ',' : ''}
                  </span>
                ))}
                {activeEncounter.allergies && patientAllergies.length === 0 && (
                  <span className="text-xs font-bold text-rose-700 dark:text-red-300">
                    {activeEncounter.allergies}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAddAllergyModal(true)}
                className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <PlusCircle className="h-3 w-3" /> Document Allergy
              </button>
            </div>

            {/* White 2-Column Encounter Summary & Latest Vital Signs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              {/* Encounter Summary */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-900 px-4 py-3 space-y-2">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-primary" />
                  <span>Encounter Summary</span>
                </h3>
                <div className="grid grid-cols-[100px_1fr] gap-y-1 text-xs">
                  <span className="text-slate-500">Age / Gender</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                    : {calcAge(activeEncounter.date_of_birth)} · {activeEncounter.gender || 'N/A'}
                  </span>
                  <span className="text-slate-500">Department</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    : {activeEncounter.department_name || 'General OPD'}
                  </span>
                  <span className="text-slate-500">Visit Type</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                    : General Consultation{activeEncounter.blood_type ? ` · ${activeEncounter.blood_type}` : ''}
                  </span>
                </div>
              </div>

              {/* Latest Vital Signs */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-900 px-4 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-primary" />
                    <span>Latest Vital Signs</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate(`/vitals?patient_id=${activeEncounter.patient_id}`)}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>History</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-navy-800">
                  <div className="px-2 py-1 text-center">
                    <Heart className="w-3.5 h-3.5 text-rose-500 mx-auto mb-1" />
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      {activeEncounter.heart_rate ?? '—'}
                    </div>
                    <div className="text-[10px] text-slate-400">bpm</div>
                    <div className="text-[10px] text-slate-500">Pulse</div>
                  </div>
                  <div className="px-2 py-1 text-center">
                    <Thermometer className="w-3.5 h-3.5 text-sky-500 mx-auto mb-1" />
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      {activeEncounter.temperature ? `${activeEncounter.temperature}°C` : '—'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-2">Temperature</div>
                  </div>
                  <div className="px-2 py-1 text-center">
                    <Activity className="w-3.5 h-3.5 text-cyan-500 mx-auto mb-1" />
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      {activeEncounter.oxygen_saturation ? `${activeEncounter.oxygen_saturation}%` : '—'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-2">SpO₂</div>
                  </div>
                  <div className="px-2 py-1 text-center">
                    <Stethoscope className="w-3.5 h-3.5 text-indigo-500 mx-auto mb-1" />
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      {activeEncounter.blood_pressure_systolic
                        ? `${activeEncounter.blood_pressure_systolic}/${activeEncounter.blood_pressure_diastolic}`
                        : '—'}
                    </div>
                    <div className="text-[10px] text-slate-400">mmHg</div>
                    <div className="text-[10px] text-slate-500">BP</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Simplified Horizontal Clinical Navigation */}
            <nav className="flex items-center gap-6 border-b border-slate-200/80 dark:border-navy-800 overflow-x-auto" aria-label="Clinical Sections">
              {tabs.map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-1.5 py-2.5 text-xs border-b-2 -mb-px transition whitespace-nowrap cursor-pointer ${
                    activeTab === tab.key
                      ? 'border-primary text-primary font-semibold'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className="bg-blue-100 dark:bg-blue-950 text-primary text-[10px] px-1.5 rounded-full font-bold">
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>

          {/* ── Tab Content ─────────────────────────────────────────── */}
          <div className={`flex-1 overflow-y-auto px-5 py-4 space-y-4 ${activeTab === 'consult' ? 'bg-white dark:bg-navy-900' : 'bg-slate-50/50 dark:bg-navy-950/60'}`}>
            {/* 1. CONSULTATION TAB */}
            {activeTab === 'consult' && (
              <div className="space-y-4">
                {/* Finalized Notice */}
                {isFinalized && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                          Medical Record Finalized &amp; Locked
                        </h4>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          Primary consultation documentation is locked. Any amendments must be added as an addendum.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddendumModal(true)}
                      className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-bold transition shrink-0 cursor-pointer"
                    >
                      + Add Addendum
                    </button>
                  </div>
                )}

                {/* Section 1: Chief Complaint */}
                <div className="space-y-1.5">
                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                    <span>Chief Complaint</span>
                  </h3>
                  <div className="rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 space-y-1">
                    <p>{activeEncounter.chief_complaint || 'No chief complaint recorded at triage.'}</p>
                    {activeEncounter.preliminary_observations && (
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-navy-800">
                        <span className="font-semibold">Nurse Triage Notes:</span> {activeEncounter.preliminary_observations}
                      </p>
                    )}
                    <div className="text-right text-[10px] text-slate-400">
                      {(activeEncounter.chief_complaint || '').length} / 1000
                    </div>
                  </div>
                </div>

                {/* Section 2: Diagnosis (ICD-10) — Searchable Multi-Select with Removable Tags */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-slate-500" />
                      <span>Diagnosis (ICD-10)</span>
                    </h3>
                    {isFinalized && (
                      <span className="text-[11px] text-slate-400 font-medium">Locked</span>
                    )}
                  </div>

                  {/* Selected Diagnoses Tags */}
                  {selectedDiagnoses.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pb-1">
                      {selectedDiagnoses.map((d, idx) => (
                        <span
                          key={`${d.code}-${d.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          {d.code && (
                            <span className="font-mono font-bold text-primary text-[11px]">{d.code}</span>
                          )}
                          <span>{d.name}</span>
                          {!isFinalized && (
                            <button
                              type="button"
                              onClick={() => removeDiagnosis(idx)}
                              className="text-slate-400 hover:text-red-600 transition cursor-pointer ml-0.5"
                              aria-label={`Remove ${d.name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Searchable ICD-10 Dropdown Field */}
                  {!isFinalized && (
                    <div className="relative">
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                        <input
                          type="text"
                          value={icdSearch}
                          onFocus={() => setShowIcdDropdown(true)}
                          onChange={e => {
                            setIcdSearch(e.target.value);
                            setShowIcdDropdown(true);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Escape') {
                              setShowIcdDropdown(false);
                            } else if (e.key === 'Enter' && icdSearch.trim()) {
                              e.preventDefault();
                              if (filteredIcdOptions.length > 0) {
                                addDiagnosis(filteredIcdOptions[0]);
                              } else {
                                addDiagnosis({ code: '', name: icdSearch.trim() });
                              }
                            }
                          }}
                          placeholder="Search diagnosis (ICD-10)..."
                          className="w-full h-9 pl-8 pr-8 rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        />
                        <button
                          type="button"
                          onClick={() => setShowIcdDropdown(v => !v)}
                          className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Toggle ICD-10 diagnosis list"
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform ${showIcdDropdown ? 'rotate-180' : ''}`} />
                        </button>
                      </div>

                      {showIcdDropdown && (
                        <div className="mt-1.5 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-md max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-navy-800">
                          {filteredIcdOptions.map(item => {
                            const alreadyAdded = selectedDiagnoses.some(d => d.code === item.code && d.name === item.name);
                            return (
                              <button
                                key={item.code}
                                type="button"
                                onClick={() => addDiagnosis(item)}
                                className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-3 transition cursor-pointer ${
                                  alreadyAdded
                                    ? 'bg-blue-50/70 dark:bg-blue-950/40 text-primary'
                                    : 'hover:bg-slate-50 dark:hover:bg-navy-800 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 w-12 shrink-0">
                                    {item.code}
                                  </span>
                                  <span className="truncate">{item.name}</span>
                                </div>
                                <span className="text-[10px] font-semibold text-primary shrink-0">
                                  {alreadyAdded ? 'Added' : '+ Add'}
                                </span>
                              </button>
                            );
                          })}
                          {icdSearch.trim() && (
                            <button
                              type="button"
                              onClick={() => addDiagnosis({ code: '', name: icdSearch.trim() })}
                              className="w-full px-3.5 py-2 text-left text-xs text-primary font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add custom diagnosis: &ldquo;{icdSearch.trim()}&rdquo;</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Section 3 & 4: Assessment and Plan (Separated Clinical Documentation) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Assessment */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Assessment {isFinalized && '(Locked)'}</span>
                      </h3>
                      {!isFinalized && (
                        <button
                          type="button"
                          onClick={insertSoapTemplate}
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          + SOAP Template
                        </button>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 p-3 flex flex-col gap-1 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                      <textarea
                        rows={4}
                        maxLength={1000}
                        disabled={isFinalized}
                        value={consultForm.consultation_notes}
                        onChange={e => setConsultForm(f => ({ ...f, consultation_notes: e.target.value }))}
                        placeholder="Clinical assessment and diagnostic impression..."
                        className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 focus:outline-none disabled:text-slate-500 font-sans resize-none"
                      />
                      <div className="text-right text-[10px] text-slate-400">
                        {consultForm.consultation_notes.length} / 1000
                      </div>
                    </div>
                  </div>

                  {/* Plan */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
                        <span>Plan {isFinalized && '(Locked)'}</span>
                      </h3>
                      {!isFinalized && (
                        <button
                          type="button"
                          onClick={() => setShowFollowUpField(v => !v)}
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {showFollowUpField || consultForm.follow_up_instructions ? 'Hide Follow-up' : '+ Follow-up'}
                        </button>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 p-3 flex flex-col gap-1 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                      <textarea
                        rows={4}
                        maxLength={1000}
                        disabled={isFinalized}
                        value={consultForm.treatment_plan}
                        onChange={e => setConsultForm(f => ({ ...f, treatment_plan: e.target.value }))}
                        placeholder="• Symptomatic treatment&#10;• Rest and adequate fluids&#10;• Follow up in 3 days"
                        className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 focus:outline-none disabled:text-slate-500 resize-none"
                      />
                      <div className="text-right text-[10px] text-slate-400">
                        {consultForm.treatment_plan.length} / 1000
                      </div>
                    </div>
                    {(showFollowUpField || consultForm.follow_up_instructions) && (
                      <input
                        type="text"
                        disabled={isFinalized}
                        value={consultForm.follow_up_instructions}
                        onChange={e => setConsultForm(f => ({ ...f, follow_up_instructions: e.target.value }))}
                        placeholder="Follow-up & referral instructions..."
                        className="w-full h-8 px-3 rounded-lg border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950 text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary disabled:bg-slate-100"
                      />
                    )}
                  </div>
                </div>

                {/* ── Clinical Addenda Timeline (Immutable Amendments) ── */}
                {consultationAddenda.length > 0 && (
                  <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 p-5 space-y-4 shadow-sm">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                      <History className="h-4 w-4 text-indigo-500" />
                      Clinical Addenda & Amendments History
                    </h3>

                    <div className="space-y-3">
                      {consultationAddenda.map((addendum, idx) => (
                        <div
                          key={addendum.id}
                          className="p-4 bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                            <span className="font-bold text-indigo-600 dark:text-indigo-400">
                              Addendum #{idx + 1} • {addendum.doctor_name || 'Attending Physician'}
                            </span>
                            <span>{new Date(addendum.created_at).toLocaleString()}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {addendum.addendum_text}
                          </div>
                          <div className="mt-2 text-[11px] text-slate-500 italic bg-white dark:bg-navy-900 p-2 rounded-lg border border-slate-200 dark:border-navy-800">
                            <span className="font-bold text-slate-700 dark:text-slate-300">Documented Reason: </span>
                            {addendum.reason}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. PRESCRIPTIONS TAB (With Allergy Safety Validation) */}
            {activeTab === 'prescriptions' && (
              <div className="max-w-3xl space-y-5">
                <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-4 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-violet-500" /> Add Prescription (Allergy Pre-Checked)
                  </h3>

                  <form onSubmit={addPrescription} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Medication Name *
                        </label>
                        <input
                          required
                          value={rxForm.medication_name}
                          onChange={e => setRxForm(f => ({ ...f, medication_name: e.target.value }))}
                          placeholder="e.g. Amoxicillin 500mg, Ceftriaxone 1g, Paracetamol"
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                        />
                      </div>

                      {[
                        { key: 'dosage', label: 'Dosage *', ph: 'e.g. 500mg', req: true },
                        { key: 'frequency', label: 'Frequency *', ph: 'e.g. 3x daily (TID)', req: true },
                        { key: 'duration', label: 'Duration *', ph: 'e.g. 7 days', req: true },
                        { key: 'quantity', label: 'Quantity', ph: '1', req: false, type: 'number' },
                      ].map(f => (
                        <div key={f.key}>
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{f.label}</label>
                          <input
                            required={f.req}
                            type={f.type || 'text'}
                            value={(rxForm as any)[f.key]}
                            onChange={e => setRxForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                            placeholder={f.ph}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                          />
                        </div>
                      ))}

                      <div className="col-span-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Instructions</label>
                        <input
                          value={rxForm.instructions}
                          onChange={e => setRxForm(f => ({ ...f, instructions: e.target.value }))}
                          placeholder="e.g. Take with food, drink plenty of water"
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl disabled:opacity-50 transition shadow-sm cursor-pointer"
                      >
                        {submitting ? 'Checking Safety...' : '+ Check Allergy Safety & Prescribe'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Prescriptions List */}
                {(activeEncounter.prescriptions || []).length > 0 && (
                  <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden shadow-sm">
                    {(activeEncounter.prescriptions || []).map((rx: any) => (
                      <div key={rx.id} className="p-4 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-xs text-slate-900 dark:text-white">
                            {rx.medication_name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {rx.dosage} · {rx.frequency} · {rx.duration}
                            {rx.instructions && ` · ${rx.instructions}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                            rx.is_dispensed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {rx.is_dispensed ? 'Dispensed' : 'Pending Pharmacy'}
                          </span>
                          <button
                            type="button"
                            onClick={() => window.open(`/api/documents/prescription/${rx.id}/pdf`, '_blank')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100 rounded-lg border border-violet-200 dark:border-violet-800 transition"
                            title="Generate Official Signed Prescription PDF"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Rx
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. LAB TESTS TAB */}
            {activeTab === 'labs' && (
              <div className="max-w-3xl space-y-5">
                <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-4 flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-cyan-500" /> Order Laboratory Test
                  </h3>
                  <form onSubmit={orderLabTest} className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Test Name *</label>
                      <input
                        required
                        value={labForm.test_name}
                        onChange={e => setLabForm(f => ({ ...f, test_name: e.target.value }))}
                        placeholder="e.g. Complete Blood Count (CBC), Widal Test, Urinalysis"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                          <Sparkles className="h-3 w-3 text-cyan-500" /> Quick Lab Panels (1-Click Order):
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {COMMON_LAB_BUNDLES.map(b => (
                          <button
                            key={b.name}
                            type="button"
                            onClick={() => setLabForm(f => ({ ...f, test_name: b.name, test_type: b.type }))}
                            className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition ${
                              labForm.test_name === b.name
                                ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                                : 'bg-slate-50 dark:bg-navy-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-navy-800 hover:bg-primary/10 hover:border-primary/40'
                            }`}
                          >
                            {b.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl disabled:opacity-50 transition shadow-sm cursor-pointer"
                      >
                        + Order & Bill Lab Test
                      </button>
                    </div>
                  </form>
                </div>

                {/* Lab Tests List */}
                {(activeEncounter.labTests || []).length > 0 && (
                  <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden shadow-sm">
                    {(activeEncounter.labTests || []).map((lab: any) => (
                      <div key={lab.id} className="p-4 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                            {lab.test_name}
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              lab.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : lab.status === 'in_progress'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {lab.status}
                            </span>
                          </div>
                          {lab.results && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                              Result: {typeof lab.results === 'object' ? JSON.stringify(lab.results) : lab.results}
                            </div>
                          )}
                        </div>
                        {lab.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => window.open(`/api/documents/lab-result/${lab.id}/pdf`, '_blank')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/40 hover:bg-cyan-100 rounded-lg border border-cyan-200 dark:border-cyan-800 transition"
                            title="Print Official Certified Lab Result PDF"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Certificate
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. RADIOLOGY TAB */}
            {activeTab === 'radiology' && (
              <div className="max-w-3xl space-y-5">
                <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-4 flex items-center gap-2">
                    <Scan className="h-4 w-4 text-indigo-500" /> Order Radiology Examination
                  </h3>
                  <form onSubmit={orderRadiology} className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Study Type *</label>
                      <input
                        required
                        value={radForm.study_type}
                        onChange={e => setRadForm(f => ({ ...f, study_type: e.target.value }))}
                        placeholder="e.g. Chest X-Ray, Abdominal Ultrasound"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl disabled:opacity-50 transition shadow-sm cursor-pointer"
                      >
                        + Order & Bill Radiology
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* 5. PROCEDURES TAB */}
            {activeTab === 'procedures' && (
              <div className="max-w-3xl space-y-5">
                <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-4 flex items-center gap-2">
                    <Syringe className="h-4 w-4 text-rose-500" /> Order Minor / Major Procedure
                  </h3>
                  <form onSubmit={orderProcedure} className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Procedure Name *</label>
                      <input
                        required
                        value={procForm.procedure_name}
                        onChange={e => setProcForm(f => ({ ...f, procedure_name: e.target.value }))}
                        placeholder="e.g. Wound Suture, Incision and Drainage, IV Cannulation"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl disabled:opacity-50 transition shadow-sm cursor-pointer"
                      >
                        + Order & Bill Procedure
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* 6. BILLING TAB */}
            {activeTab === 'billing' && (
              <div className="max-w-3xl">
                {activeEncounter.billing?.invoice ? (
                  <div className="bg-white dark:bg-navy-900 rounded-2xl border border-slate-200 dark:border-navy-800 overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
                      <div>
                        <h3 className="font-black text-sm text-slate-900 dark:text-white">
                          Invoice #{activeEncounter.billing.invoice.id}
                        </h3>
                        <div className="text-xs text-slate-500">
                          Encounter {activeEncounter.encounter_number}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-amber-100 text-amber-800">
                        {activeEncounter.billing.invoice.status}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-700 text-xs">
                      {(activeEncounter.billing.items || []).map((item: any) => (
                        <div key={item.id} className="px-4 py-3 flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{item.description}</div>
                            <div className="text-[10px] text-slate-400 capitalize">{item.source_type}</div>
                          </div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {parseFloat(item.subtotal).toLocaleString()} ETB
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-4 border-t border-slate-200 dark:border-navy-800 bg-slate-50 dark:bg-navy-950 flex justify-between font-black text-sm">
                      <span>Total Amount:</span>
                      <span>{parseFloat(activeEncounter.billing.invoice.total_amount || 0).toLocaleString()} ETB</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400">
                    <Receipt className="h-12 w-12 mx-auto mb-2 opacity-30" />
                    <p className="text-xs">No billing items recorded for this consultation.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="hidden lg:flex flex-1 items-center justify-center bg-slate-50 dark:bg-navy-950 text-center text-slate-400">
          <div>
            <Stethoscope className="h-16 w-16 mx-auto mb-3 opacity-20" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Select a patient from the queue</p>
            <p className="text-xs text-slate-400 mt-0.5">Click any waiting card to begin clinical examination</p>
          </div>
        </div>
      )}
      </div>

      {/* ── MODAL: ALLERGY CONFLICT WARNING & OVERRIDE ──────────────── */}
      {allergyConflictModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-navy-950 border-2 border-red-500 rounded-3xl shadow-2xl max-w-xl w-full p-6 animate-shake">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-red-100 text-red-600 rounded-2xl flex-shrink-0">
                <AlertOctagon className="h-8 w-8" />
              </div>
              <div className="flex-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-600 bg-red-100 px-2.5 py-0.5 rounded-full">
                  CLINICAL SAFETY ALERT
                </span>
                <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  Medication Allergy & Interaction Warning
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Proposed medication conflict for patient{' '}
                  <span className="font-bold text-slate-900 dark:text-white">{activeEncounter?.first_name} {activeEncounter?.last_name}</span>:
                </p>
              </div>
            </div>

            {/* Mandatory Exact Patient Allergy Alert Banner */}
            <div className="mt-4 p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                PATIENT ALLERGY ALERT: Potential cross-reactivity detected. Review the patient's allergy history and clinical risk before prescribing.
              </div>
            </div>

            {/* Hard-Stop Blocking Banner if Anaphylaxis Direct Match */}
            {allergyConflictModal.hardBlocked && (
              <div className="mt-3 p-3.5 bg-red-100 dark:bg-red-950 border-2 border-red-600 rounded-2xl text-xs font-black text-red-900 dark:text-red-200 flex items-start gap-2">
                <AlertOctagon className="h-5 w-5 text-red-600 flex-shrink-0" />
                <div>
                  HARD STOP CONTRAINDICATION: Severe life-threatening allergy (Anaphylaxis) recorded. Prescribing this medication is strictly blocked by hospital clinical safety policy. Overrides are not permitted.
                </div>
              </div>
            )}

            {/* Uncertainty Note if Allergy Records Unreviewed */}
            {allergyConflictModal.uncertaintyNote && (
              <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl text-xs text-blue-800 dark:text-blue-300">
                ℹ️ {allergyConflictModal.uncertaintyNote}
              </div>
            )}

            {/* Alert Conflict Details */}
            <div className="mt-4 space-y-2.5 max-h-60 overflow-y-auto">
              {allergyConflictModal.alerts.map((alt, idx) => (
                <div key={idx} className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-red-900 dark:text-red-200">
                      {alt.alertType === 'DIRECT_ALLERGY' ? 'Direct Allergen Match' : 'Potential Cross-Reactivity'}: {alt.proposedMedication}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${allergySeverityColors[alt.severity] || 'bg-red-600 text-white'}`}>
                      {alt.severity} Severity
                    </span>
                  </div>
                  <div className="text-red-800 dark:text-red-300">
                    <span className="font-semibold">Recorded Allergen:</span> {alt.recordedAllergen}
                    {' '}(Reaction: {alt.reactionDescription})
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 pt-1 font-medium">
                    ⚠️ {alt.reason}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 italic text-[11px]">
                    Recommendation: {alt.recommendation}
                  </div>
                </div>
              ))}

              {/* Drug-Drug Interactions */}
              {allergyConflictModal.drugInteractions?.map((ddi: any, idx: number) => (
                <div key={`ddi-${idx}`} className="p-3.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 rounded-2xl text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-purple-900 dark:text-purple-200">
                      Drug-Drug Interaction: {ddi.interactingMedication}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-purple-600 text-white">
                      {ddi.severity} Risk
                    </span>
                  </div>
                  <div className="text-purple-800 dark:text-purple-300">
                    Clinical Risk: {ddi.risk}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 italic text-[11px]">
                    Rule Source: {ddi.source} (Version: {ddi.ruleVersion})
                  </div>
                </div>
              ))}
            </div>

            {/* Override Form (Disabled if Hard Blocked) */}
            {!allergyConflictModal.hardBlocked ? (
              <form onSubmit={handleConfirmOverride} className="mt-5 space-y-3 pt-3 border-t border-slate-200 dark:border-navy-800">
                <div>
                  <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                    Document Mandatory Clinical Override Justification * (Min 5 characters)
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={2}
                    value={overrideReason}
                    onChange={e => setOverrideReason(e.target.value)}
                    placeholder="e.g. Clinical benefits outweigh cross-reactivity risk; patient tolerated in past under observation"
                    className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800 focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="override-ack"
                    required
                    checked={overrideAcknowledged}
                    onChange={e => setOverrideAcknowledged(e.target.checked)}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <label htmlFor="override-ack" className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                    I acknowledge the clinical risk and assume prescribing responsibility. An immutable audit record will be logged.
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAllergyConflictModal(null)}
                    className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Cancel Prescription
                  </button>
                  <button
                    type="submit"
                    disabled={!overrideAcknowledged || overrideReason.trim().length < 5}
                    className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                  >
                    Authorize Clinical Override & Prescribe
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 pt-3 border-t border-slate-200 dark:border-navy-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setAllergyConflictModal(null)}
                  className="px-5 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-900"
                >
                  Close & Select Safe Alternative
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: ISSUE MEDICAL CERTIFICATE ────────────────────────── */}
      {showMedicalCertModal && activeEncounter && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-3xl shadow-2xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-navy-800">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-600" />
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Issue Official Medical Certificate & Sick Leave
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMedicalCertModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleIssueAndPrintCertificate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Patient Identity
                </label>
                <div className="px-3 py-2 bg-slate-50 dark:bg-navy-900 rounded-xl text-xs font-medium text-slate-900 dark:text-white border border-slate-200 dark:border-navy-800">
                  {activeEncounter.first_name} {activeEncounter.last_name} (MRN: ETH-MRN-{activeEncounter.patient_id})
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Findings & Medical Statement *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={medCertForm.medical_statement}
                  onChange={e => setMedCertForm(f => ({ ...f, medical_statement: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-white dark:bg-navy-900 border-slate-300 dark:border-navy-800 focus:ring-2 focus:ring-blue-500"
                  placeholder="Official medical statement..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Diagnosis Summary
                </label>
                <input
                  value={medCertForm.diagnosis_summary}
                  onChange={e => setMedCertForm(f => ({ ...f, diagnosis_summary: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-white dark:bg-navy-900 border-slate-300 dark:border-navy-800 focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g. Acute Lumbar Muscular Strain"
                />
              </div>

              <div className="p-3 bg-slate-50 dark:bg-navy-900/60 border border-slate-200 dark:border-navy-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Sick Leave Recommended
                  </span>
                  <input
                    type="checkbox"
                    checked={medCertForm.sick_leave_recommended}
                    onChange={e => setMedCertForm(f => ({ ...f, sick_leave_recommended: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>

                {medCertForm.sick_leave_recommended && (
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Duration (Days)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={medCertForm.sick_leave_days}
                        onChange={e => setMedCertForm(f => ({ ...f, sick_leave_days: parseInt(e.target.value) || 1 }))}
                        className="w-full px-2.5 py-1.5 border rounded-lg text-xs bg-white dark:bg-navy-950 border-slate-300 dark:border-navy-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Start Date</label>
                      <input
                        type="date"
                        value={medCertForm.sick_leave_start_date}
                        onChange={e => setMedCertForm(f => ({ ...f, sick_leave_start_date: e.target.value }))}
                        className="w-full px-2 py-1.5 border rounded-lg text-xs bg-white dark:bg-navy-950 border-slate-300 dark:border-navy-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">End Date</label>
                      <input
                        type="date"
                        value={medCertForm.sick_leave_end_date}
                        onChange={e => setMedCertForm(f => ({ ...f, sick_leave_end_date: e.target.value }))}
                        className="w-full px-2 py-1.5 border rounded-lg text-xs bg-white dark:bg-navy-950 border-slate-300 dark:border-navy-800"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-navy-800">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Fit for Normal Work Duties
                  </span>
                  <input
                    type="checkbox"
                    checked={medCertForm.fit_for_work}
                    onChange={e => setMedCertForm(f => ({ ...f, fit_for_work: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMedicalCertModal(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  Issue & Print Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD CLINICAL ADDENDUM ────────────────────────────── */}
      {showAddendumModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-3xl shadow-2xl max-w-lg w-full p-6">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-indigo-600" /> Append Clinical Addendum
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Addenda are permanently linked to this finalized consultation and recorded in the medical audit trail.
            </p>

            <form onSubmit={submitAddendum} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Addendum Notes *
                </label>
                <textarea
                  required
                  rows={4}
                  value={addendumForm.addendum_text}
                  onChange={e => setAddendumForm({ ...addendumForm, addendum_text: e.target.value })}
                  placeholder="Document supplemental clinical notes, lab review findings, or treatment adjustment..."
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800 focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mandatory Clinical Reason for Correction / Addition *
                </label>
                <input
                  required
                  value={addendumForm.reason}
                  onChange={e => setAddendumForm({ ...addendumForm, reason: e.target.value })}
                  placeholder="e.g. Subsequent pathology report received, diagnostic clarification"
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800 focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-navy-800">
                <button
                  type="button"
                  onClick={() => setShowAddendumModal(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Append Addendum'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: DOCUMENT NEW ALLERGY ─────────────────────────────── */}
      {showAddAllergyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-3xl shadow-2xl max-w-md w-full p-6">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <AlertOctagon className="h-4 w-4 text-red-500" /> Document Patient Allergy
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Recorded in patient medical record and cross-referenced in real time during prescribing.
            </p>

            <form onSubmit={handleAddNewAllergy} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Allergen Name *
                </label>
                <input
                  required
                  value={newAllergyForm.allergen_name}
                  onChange={e => setNewAllergyForm({ ...newAllergyForm, allergen_name: e.target.value })}
                  placeholder="e.g. Penicillin, Sulfa, Aspirin, Ibuprofen, Peanuts"
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={newAllergyForm.allergen_category}
                    onChange={e => setNewAllergyForm({ ...newAllergyForm, allergen_category: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800"
                  >
                    <option value="drug">Drug / Medication</option>
                    <option value="food">Food</option>
                    <option value="environmental">Environmental</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Severity
                  </label>
                  <select
                    value={newAllergyForm.severity}
                    onChange={e => setNewAllergyForm({ ...newAllergyForm, severity: e.target.value as any })}
                    className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800"
                  >
                    <option value="mild">Mild (Rash/Itch)</option>
                    <option value="moderate">Moderate (Hives/Swelling)</option>
                    <option value="severe">Severe (Wheezing/Dyspnea)</option>
                    <option value="anaphylaxis">Anaphylaxis (Life-Threatening)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Reaction Description
                </label>
                <input
                  value={newAllergyForm.reaction_description}
                  onChange={e => setNewAllergyForm({ ...newAllergyForm, reaction_description: e.target.value })}
                  placeholder="e.g. Severe facial edema, shortness of breath within 30 min"
                  className="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-navy-900 border-slate-300 dark:border-navy-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-navy-800">
                <button
                  type="button"
                  onClick={() => setShowAddAllergyModal(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-md"
                >
                  Record Allergy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── WRISTBAND / BARCODE SCANNER MODAL ── */}
      <WristbandScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        onPatientVerified={handleScanVerified}
      />
    </div>
  );
};

export default DoctorConsultationPage;
