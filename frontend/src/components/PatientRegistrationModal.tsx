import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Droplet,
  Heart,
  Info,
  Mail,
  MapPin,
  Phone,
  Shield,
  ShieldCheck,
  Siren,
  User,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import api from '../services/api';
import type { Patient } from '../hooks/useApi';
import { capitalizeName } from '../utils/format';
import {
  EthiopianPhoneInput,
  toFullEthPhone,
  validatePhoneWithCountry,
} from './forms';

export type IntakePathway = 'self_pay' | 'cbhi' | 'indigent' | 'emergency';
export type AllergyStatusOption = 'unknown' | 'no_known' | 'reports';

export interface PatientRegistrationResult {
  patient: any;
  encounter?: any;
  invoice?: any;
  qr?: any;
  pathway: IntakePathway;
  sentToTriage: boolean;
  isEdit: boolean;
}

interface DuplicatePatientMatch {
  id: number;
  mrn: string;
  first_name: string;
  last_name: string;
  phone?: string;
  date_of_birth?: string;
  gender?: string;
  insurance_number?: string;
  match_reasons?: string[];
}

interface PatientRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: PatientRegistrationResult) => void;
  onSelectExistingPatient?: (patient: DuplicatePatientMatch) => void;
  initialPatient?: Patient | null;
  showSendToTriageOption?: boolean;
  defaultSendToTriage?: boolean;
}

interface FormState {
  firstName: string;
  fatherName: string;
  grandfatherName: string;
  dateOfBirth: string;
  gender: string;
  bloodType: string;
  phone: string;
  email: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insuranceProvider: string;
  insuranceNumber: string;
  medicalHistory: string;
  allergyStatus: AllergyStatusOption;
  allergiesText: string;
  intakePathway: IntakePathway;
  waiverReason: string;
  sendToTriageNow: boolean;
}

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const INSURANCE_PROVIDERS = [
  'Ethiopian CBHI (Community-Based Health Insurance)',
  'Indigent / Kebele Fee Waiver Program',
  'Private Health Insurance',
  'Employer / Institutional Coverage',
];
const NAME_RE = /^[a-zA-Z\s'-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createIdempotencyKey = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `pat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const splitLastNameParts = (lastName?: string): { fatherName: string; grandfatherName: string } => {
  const parts = String(lastName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { fatherName: parts[0] || '', grandfatherName: '' };
  return {
    fatherName: parts[0],
    grandfatherName: parts.slice(1).join(' '),
  };
};

const parseInitialAllergy = (allergies?: string): { status: AllergyStatusOption; text: string } => {
  const raw = String(allergies || '').trim();
  if (!raw) return { status: 'unknown', text: '' };
  if (/^no known allerg/i.test(raw) || /^none$/i.test(raw)) {
    return { status: 'no_known', text: '' };
  }
  return { status: 'reports', text: raw };
};

const buildInitialForm = (
  initialPatient?: Patient | null,
  defaultSendToTriage = false
): FormState => {
  if (initialPatient) {
    const { fatherName, grandfatherName } = splitLastNameParts(initialPatient.last_name);
    const parsedAllergy = parseInitialAllergy(initialPatient.allergies);
    return {
      firstName: initialPatient.first_name || '',
      fatherName,
      grandfatherName,
      dateOfBirth: initialPatient.date_of_birth?.split('T')[0] || '',
      gender: initialPatient.gender || '',
      bloodType: initialPatient.blood_type || '',
      phone: toFullEthPhone(initialPatient.phone),
      email: initialPatient.email || '',
      address: initialPatient.address || '',
      emergencyContactName: initialPatient.emergency_contact_name || '',
      emergencyContactPhone: toFullEthPhone(initialPatient.emergency_contact_phone),
      insuranceProvider: initialPatient.insurance_number ? INSURANCE_PROVIDERS[0] : '',
      insuranceNumber: initialPatient.insurance_number || '',
      medicalHistory: initialPatient.medical_history || '',
      allergyStatus: parsedAllergy.status,
      allergiesText: parsedAllergy.text,
      intakePathway: 'self_pay',
      waiverReason: 'CBHI Membership Booklet Verified',
      sendToTriageNow: false,
    };
  }
  return {
    firstName: '',
    fatherName: '',
    grandfatherName: '',
    dateOfBirth: '',
    gender: '',
    bloodType: '',
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    insuranceProvider: '',
    insuranceNumber: '',
    medicalHistory: '',
    allergyStatus: 'unknown',
    allergiesText: '',
    intakePathway: 'self_pay',
    waiverReason: 'CBHI Membership Booklet Verified',
    sendToTriageNow: defaultSendToTriage,
  };
};

const PatientRegistrationModal: React.FC<PatientRegistrationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onSelectExistingPatient,
  initialPatient = null,
  showSendToTriageOption = true,
  defaultSendToTriage = false,
}) => {
  const isEdit = Boolean(initialPatient?.id);
  const [form, setForm] = useState<FormState>(() =>
    buildInitialForm(initialPatient, defaultSendToTriage)
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState('');
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicatePatientMatch[]>([]);
  const [duplicateCode, setDuplicateCode] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(initialPatient, defaultSendToTriage));
      setFormErrors({});
      setApiError('');
      setDuplicateMatches([]);
      setDuplicateCode('');
      setSubmitting(false);
      submitLockRef.current = false;
      idempotencyKeyRef.current = createIdempotencyKey();
    }
  }, [isOpen, initialPatient, defaultSendToTriage]);

  if (!isOpen) return null;

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => {
      const next = { ...prev, [key]: value };
      if (key === 'intakePathway') {
        if (value === 'cbhi' && !prev.insuranceProvider) {
          next.insuranceProvider = INSURANCE_PROVIDERS[0];
          next.waiverReason = 'CBHI Membership Booklet Verified';
        } else if (value === 'indigent') {
          next.insuranceProvider = INSURANCE_PROVIDERS[1];
          next.waiverReason = 'Indigent Eligibility Verified & Approved';
        }
      }
      return next;
    });
    if (formErrors[key]) {
      setFormErrors(prev => ({ ...prev, [key]: '' }));
    }
    if (duplicateMatches.length > 0) {
      setDuplicateMatches([]);
      setDuplicateCode('');
    }
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    const cleanFirst = form.firstName.trim();
    const cleanFather = form.fatherName.trim();
    const cleanGrandfather = form.grandfatherName.trim();

    if (!cleanFirst) {
      errors.firstName = "Patient's given name is required";
    } else if (cleanFirst.length < 2) {
      errors.firstName = 'Given name must be at least 2 characters';
    } else if (!NAME_RE.test(cleanFirst)) {
      errors.firstName = 'Given name can only contain letters, spaces, hyphens, and apostrophes';
    }

    if (!cleanFather) {
      errors.fatherName = "Father's name is required";
    } else if (cleanFather.length < 2) {
      errors.fatherName = "Father's name must be at least 2 characters";
    } else if (!NAME_RE.test(cleanFather)) {
      errors.fatherName = "Father's name can only contain letters, spaces, hyphens, and apostrophes";
    }

    if (cleanGrandfather && !NAME_RE.test(cleanGrandfather)) {
      errors.grandfatherName = "Grandfather's name can only contain letters, spaces, hyphens, and apostrophes";
    }

    if (!form.dateOfBirth) {
      errors.dateOfBirth = 'Date of birth is required';
    } else {
      const dob = new Date(form.dateOfBirth);
      const today = new Date();
      const minAge = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
      if (dob > today) {
        errors.dateOfBirth = 'Date of birth cannot be in the future';
      } else if (dob < minAge) {
        errors.dateOfBirth = 'Date of birth cannot be more than 120 years ago';
      }
    }

    if (!form.gender) {
      errors.gender = 'Gender is required';
    }

    const phoneErr = validatePhoneWithCountry(form.phone);
    if (phoneErr) {
      errors.phone = phoneErr;
    }

    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address';
    }

    if (form.emergencyContactName.trim() && !form.emergencyContactPhone.trim()) {
      errors.emergencyContactPhone = 'Emergency contact phone is required when emergency contact name is provided';
    }
    if (form.emergencyContactPhone.trim() && !form.emergencyContactName.trim()) {
      errors.emergencyContactName = 'Emergency contact name is required when emergency contact phone is provided';
    }
    const emergencyPhoneErr = validatePhoneWithCountry(form.emergencyContactPhone);
    if (emergencyPhoneErr) {
      errors.emergencyContactPhone = emergencyPhoneErr;
    }

    if (!isEdit && form.intakePathway === 'cbhi') {
      if (!form.insuranceNumber.trim()) {
        errors.insuranceNumber = 'CBHI Booklet / Policy number is required for CBHI pathway';
      } else if (form.insuranceNumber.trim().length < 5) {
        errors.insuranceNumber = 'CBHI policy number must be at least 5 characters';
      }
    }

    if (form.allergyStatus === 'reports' && !form.allergiesText.trim()) {
      errors.allergiesText = 'Please describe the reported allergies or select Unknown / No Known Allergies';
    }

    if (form.address.trim().length > 500) {
      errors.address = 'Address must be less than 500 characters';
    }
    if (form.allergiesText.trim().length > 500) {
      errors.allergiesText = 'Allergies information must be less than 500 characters';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const resolveAllergyValue = (): string | undefined => {
    if (form.allergyStatus === 'no_known') return 'No Known Allergies';
    if (form.allergyStatus === 'reports') return form.allergiesText.trim() || undefined;
    return undefined;
  };

  const submitForm = async (allowDuplicate = false) => {
    if (submitLockRef.current || submitting) return;

    setApiError('');
    if (!allowDuplicate) {
      setDuplicateMatches([]);
      setDuplicateCode('');
    }

    if (!validate()) {
      setApiError('Please fix the validation errors before submitting.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    const cleanFirst = capitalizeName(form.firstName, true);
    const cleanLast = capitalizeName(
      [form.fatherName.trim(), form.grandfatherName.trim()].filter(Boolean).join(' '),
      true
    );
    const effectiveAllergy = resolveAllergyValue();

    try {
      if (isEdit && initialPatient) {
        const updatePayload = {
          firstName: cleanFirst,
          lastName: cleanLast,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          bloodType: form.bloodType || undefined,
          phone: toFullEthPhone(form.phone) || undefined,
          email: form.email.trim() || undefined,
          address: form.address.trim() || undefined,
          allergies: effectiveAllergy,
          emergencyContactName: form.emergencyContactName.trim() || undefined,
          emergencyContactPhone: toFullEthPhone(form.emergencyContactPhone) || undefined,
          insuranceNumber: form.insuranceNumber.trim() || undefined,
          medicalHistory: form.medicalHistory.trim() || undefined,
        };
        const res = await api.put(`/patients/${initialPatient.id}`, updatePayload);
        const updatedPatient = res.data?.data?.patient || res.data?.data || {
          ...initialPatient,
          first_name: cleanFirst,
          last_name: cleanLast,
        };
        onSuccess({
          patient: updatedPatient,
          pathway: 'self_pay',
          sentToTriage: false,
          isEdit: true,
        });
        return;
      }

      if (allowDuplicate) {
        idempotencyKeyRef.current = createIdempotencyKey();
      }

      const createPayload = {
        firstName: cleanFirst,
        lastName: cleanLast,
        first_name: cleanFirst,
        last_name: cleanLast,
        dateOfBirth: form.dateOfBirth,
        date_of_birth: form.dateOfBirth,
        gender: form.gender,
        bloodType: form.bloodType || undefined,
        blood_type: form.bloodType || undefined,
        phone: toFullEthPhone(form.phone) || undefined,
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
        allergies: effectiveAllergy,
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergency_contact_name: form.emergencyContactName.trim() || undefined,
        emergencyContactPhone: toFullEthPhone(form.emergencyContactPhone) || undefined,
        emergency_contact_phone: toFullEthPhone(form.emergencyContactPhone) || undefined,
        insuranceNumber: form.insuranceNumber.trim() || undefined,
        insurance_number: form.insuranceNumber.trim() || undefined,
        medicalHistory: form.medicalHistory.trim() || undefined,
        medical_history: form.medicalHistory.trim() || undefined,
        intake_pathway: form.intakePathway,
        waiver_reason:
          form.intakePathway === 'cbhi' || form.intakePathway === 'indigent'
            ? (form.waiverReason || (form.intakePathway === 'indigent' ? 'Indigent Eligibility Approved' : 'CBHI Membership Booklet Verified'))
            : undefined,
        allow_duplicate: allowDuplicate,
        idempotency_key: idempotencyKeyRef.current,
      };

      const res = await api.post('/patients', createPayload, {
        headers: { 'X-Idempotency-Key': idempotencyKeyRef.current },
      });
      const data = res.data?.data || {};
      const patient = data.patient || res.data?.patient || data;
      if (!patient?.id) {
        throw new Error('Patient record was not returned by the server');
      }

      const encounter = data.encounter || res.data?.encounter;
      const invoice = data.invoice || data.registration_invoice;
      const qr = data.qr || null;

      let sentToTriage =
        String(encounter?.status || '').trim().toLowerCase() === 'waiting_for_triage';

      if (showSendToTriageOption && form.sendToTriageNow && !sentToTriage) {
        try {
          let encId = encounter?.id;
          if (!encId) {
            const encRes = await api.post('/encounters', {
              patient_id: patient.id,
              encounter_type: form.intakePathway === 'emergency' ? 'emergency' : 'outpatient',
              idempotency_key: `${idempotencyKeyRef.current}-enc`,
            });
            encId = encRes.data?.data?.encounter?.id || encRes.data?.encounter?.id;
          }
          if (encId) {
            await api.post(`/encounters/${encId}/send-to-triage`);
            sentToTriage = true;
          }
        } catch (triageErr: any) {
          if (triageErr?.response?.data?.code === 'ALREADY_IN_TRIAGE') {
            sentToTriage = true;
          } else {
            console.error('Auto send-to-triage failed:', triageErr);
          }
        }
      }

      onSuccess({
        patient,
        encounter,
        invoice,
        qr,
        pathway: form.intakePathway,
        sentToTriage,
        isEdit: false,
      });
    } catch (err: any) {
      const code = err?.response?.data?.code || '';
      const dups = err?.response?.data?.data?.duplicates;
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.errors?.[0]?.message ||
        (err?.request ? 'Server did not respond. Please verify your connection and try again.' : err?.message) ||
        'Failed to save patient';

      if (err?.response?.status === 409) {
        setDuplicateCode(code || 'DUPLICATE_PATIENT');
        setDuplicateMatches(Array.isArray(dups) ? dups : []);
      }
      setApiError(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitForm(false);
  };

  const inputBase = (hasErr?: string, withLeftIcon = true) =>
    `w-full h-10 ${withLeftIcon ? 'pl-9' : 'px-3.5'} pr-3 rounded-xl border text-xs sm:text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
      hasErr
        ? 'border-red-500 focus:ring-red-500/25'
        : 'border-slate-200 dark:border-slate-700 focus:border-primary focus:ring-primary/20'
    }`;

  const errorList = Object.values(formErrors).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800 text-primary flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                {isEdit ? 'Edit Patient Record' : 'Register New Patient'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEdit
                  ? 'Update patient demographics, contact details, and safety flags.'
                  : 'Create a patient record and begin the intake process.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* API Error / Duplicate Banner */}
          {apiError && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                duplicateCode
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              }`}
            >
              <div className="flex items-start gap-2.5 font-semibold">
                {duplicateCode ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{apiError}</span>
              </div>

              {duplicateMatches.length > 0 && (
                <div className="space-y-2 pt-1">
                  {duplicateMatches.map((dup) => (
                    <div
                      key={dup.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-800/70"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {dup.first_name} {dup.last_name}{' '}
                          <span className="font-mono text-[11px] text-primary">({dup.mrn})</span>
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {dup.phone || 'No phone'}
                          {dup.date_of_birth ? ` · DOB: ${String(dup.date_of_birth).slice(0, 10)}` : ''}
                          {dup.match_reasons?.length ? ` · Match: ${dup.match_reasons.join(', ')}` : ''}
                        </p>
                      </div>
                      {onSelectExistingPatient && (
                        <button
                          type="button"
                          onClick={() => onSelectExistingPatient(dup)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Use Existing Patient
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {duplicateCode === 'DUPLICATE_PATIENT' && !isEdit && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-amber-200/80 dark:border-amber-800/70">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitForm(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirm Distinct Patient (Register Anyway)
                  </button>
                </div>
              )}
            </div>
          )}

          {errorList.length > 0 && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-xl"
            >
              <div className="flex items-center gap-2 mb-1">
                <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                <p className="text-xs font-bold text-red-800 dark:text-red-300">
                  Please fix the following errors:
                </p>
              </div>
              <ul className="text-[11px] text-red-700 dark:text-red-400 space-y-0.5">
                {errorList.map((errMsg, idx) => (
                  <li key={idx}>• {errMsg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Select Intake Pathway (4 Cards) */}
          {!isEdit && (
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-slate-900 dark:text-white">
                Select Intake Pathway <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 1. Self-Pay */}
                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'self_pay')}
                  className={`relative p-3.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'self_pay'
                      ? 'border-primary ring-2 ring-primary/15 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100/80 dark:bg-blue-900/50 text-primary flex items-center justify-center shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-xs text-slate-900 dark:text-white">1. Self-Pay</div>
                        <div className="text-sm font-extrabold text-primary leading-tight mt-0.5">50 ETB</div>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'self_pay'}
                      onChange={() => updateField('intakePathway', 'self_pay')}
                      className="mt-1 accent-primary"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-snug">
                    Registration fee. Payment required before triage.
                  </p>
                </button>

                {/* 2. CBHI */}
                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'cbhi')}
                  className={`relative p-3.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'cbhi'
                      ? 'border-primary ring-2 ring-primary/15 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100/80 dark:bg-blue-900/50 text-primary flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="font-bold text-xs text-slate-900 dark:text-white">2. CBHI</div>
                    </div>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'cbhi'}
                      onChange={() => updateField('intakePathway', 'cbhi')}
                      className="mt-1 accent-primary"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2.5 leading-snug">
                    Verify CBHI eligibility and apply fee waiver.
                  </p>
                </button>

                {/* 3. Indigent */}
                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'indigent')}
                  className={`relative p-3.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'indigent'
                      ? 'border-primary ring-2 ring-primary/15 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100/80 dark:bg-blue-900/50 text-primary flex items-center justify-center shrink-0">
                        <Heart className="w-4 h-4" />
                      </div>
                      <div className="font-bold text-xs text-slate-900 dark:text-white">3. Indigent</div>
                    </div>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'indigent'}
                      onChange={() => updateField('intakePathway', 'indigent')}
                      className="mt-1 accent-primary"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2.5 leading-snug">
                    Verify eligibility and record approval.
                  </p>
                </button>

                {/* 4. Emergency */}
                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'emergency')}
                  className={`relative p-3.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'emergency'
                      ? 'border-red-500 ring-2 ring-red-500/20 bg-red-50/90 dark:bg-red-950/40'
                      : 'border-red-200/80 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 hover:border-red-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-900/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                        <Siren className="w-4 h-4" />
                      </div>
                      <div className="font-bold text-xs text-red-700 dark:text-red-300">4. Emergency</div>
                    </div>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'emergency'}
                      onChange={() => updateField('intakePathway', 'emergency')}
                      className="mt-1 accent-red-600"
                    />
                  </div>
                  <p className="text-[11px] text-red-700/80 dark:text-red-300/80 mt-2.5 leading-snug">
                    Immediate clinical care. Do not delay treatment.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Card 1: Personal Information */}
          <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-primary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Personal Information
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Basic patient identification details.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Patient&apos;s Given Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    placeholder="Enter given name"
                    value={form.firstName}
                    onChange={(e) => updateField('firstName', capitalizeName(e.target.value))}
                    className={inputBase(formErrors.firstName)}
                  />
                </div>
                {formErrors.firstName && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.firstName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Father&apos;s Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    placeholder="Enter father's name"
                    value={form.fatherName}
                    onChange={(e) => updateField('fatherName', capitalizeName(e.target.value))}
                    className={inputBase(formErrors.fatherName)}
                  />
                </div>
                {formErrors.fatherName && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.fatherName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Grandfather&apos;s Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Enter grandfather's name"
                    value={form.grandfatherName}
                    onChange={(e) => updateField('grandfatherName', capitalizeName(e.target.value))}
                    className={inputBase(formErrors.grandfatherName)}
                  />
                </div>
                {formErrors.grandfatherName && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.grandfatherName}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Date of Birth <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={form.dateOfBirth}
                  onChange={(e) => updateField('dateOfBirth', e.target.value)}
                  className={inputBase(formErrors.dateOfBirth, false)}
                />
                {formErrors.dateOfBirth && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.dateOfBirth}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Gender <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => updateField('gender', e.target.value)}
                  className={inputBase(formErrors.gender, false)}
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
                {formErrors.gender && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.gender}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Blood Type <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Droplet className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={form.bloodType}
                    onChange={(e) => updateField('bloodType', e.target.value)}
                    className={inputBase(undefined, true)}
                  >
                    <option value="">Not recorded</option>
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Contact Information */}
          <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-primary flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Contact Information
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Contact details for the patient.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <EthiopianPhoneInput
                  value={form.phone}
                  onChange={(digits) => updateField('phone', digits)}
                  error={formErrors.phone}
                />
                {formErrors.phone && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    className={inputBase(formErrors.email)}
                  />
                </div>
                {formErrors.email && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.email}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Emergency Contact Name <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Contact person's name"
                    value={form.emergencyContactName}
                    onChange={(e) => updateField('emergencyContactName', e.target.value)}
                    className={inputBase(formErrors.emergencyContactName)}
                  />
                </div>
                {formErrors.emergencyContactName && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.emergencyContactName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Emergency Contact Phone <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <EthiopianPhoneInput
                  value={form.emergencyContactPhone}
                  onChange={(digits) => updateField('emergencyContactPhone', digits)}
                  error={formErrors.emergencyContactPhone}
                />
                {formErrors.emergencyContactPhone && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.emergencyContactPhone}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Kebele / Sub-city / Town"
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    className={inputBase(formErrors.address)}
                  />
                </div>
                {formErrors.address && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.address}</p>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Insurance Information */}
          <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-primary flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Insurance Information
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Only required for CBHI or other insurance pathways.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_1.6fr] gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Insurance Provider
                </label>
                <select
                  value={form.insuranceProvider}
                  onChange={(e) => updateField('insuranceProvider', e.target.value)}
                  className={inputBase(undefined, false)}
                >
                  <option value="">Select insurance provider</option>
                  {INSURANCE_PROVIDERS.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Insurance / Policy Number
                  {!isEdit && form.intakePathway === 'cbhi' && <span className="text-red-500"> *</span>}
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required={!isEdit && form.intakePathway === 'cbhi'}
                    placeholder="Enter policy number"
                    value={form.insuranceNumber}
                    onChange={(e) => updateField('insuranceNumber', e.target.value)}
                    className={inputBase(formErrors.insuranceNumber)}
                  />
                </div>
                {formErrors.insuranceNumber && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.insuranceNumber}</p>
                )}
              </div>
            </div>

            {!isEdit && (form.intakePathway === 'cbhi' || form.intakePathway === 'indigent') && (
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {form.intakePathway === 'indigent'
                    ? 'Indigent Approval Reference / Reason'
                    : 'CBHI Waiver Verification Note'}
                </label>
                <input
                  type="text"
                  value={form.waiverReason}
                  onChange={(e) => updateField('waiverReason', e.target.value)}
                  className={inputBase(undefined, false)}
                />
              </div>
            )}
          </div>

          {/* Card 4: Patient-reported Allergy Information */}
          <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Patient-reported Allergy Information{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Initial safety alert, requires clinical verification.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="allergy_status"
                  checked={form.allergyStatus === 'unknown'}
                  onChange={() => {
                    updateField('allergyStatus', 'unknown');
                    updateField('allergiesText', '');
                  }}
                  className="accent-primary"
                />
                <span>Unknown</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="allergy_status"
                  checked={form.allergyStatus === 'no_known'}
                  onChange={() => {
                    updateField('allergyStatus', 'no_known');
                    updateField('allergiesText', '');
                  }}
                  className="accent-primary"
                />
                <span>No Known Allergies</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="allergy_status"
                  checked={form.allergyStatus === 'reports'}
                  onChange={() => updateField('allergyStatus', 'reports')}
                  className="accent-primary"
                />
                <span>Reports Allergies</span>
              </label>
            </div>

            {form.allergyStatus === 'reports' && (
              <div>
                <input
                  type="text"
                  placeholder="Specify reported allergies (e.g., Penicillin, Sulfa, Peanuts)..."
                  value={form.allergiesText}
                  onChange={(e) => updateField('allergiesText', e.target.value)}
                  className={inputBase(formErrors.allergiesText, false)}
                />
                {formErrors.allergiesText && (
                  <p className="text-[10px] text-red-500 mt-1">{formErrors.allergiesText}</p>
                )}
              </div>
            )}
          </div>

          {!isEdit && showSendToTriageOption && form.intakePathway === 'self_pay' && (
            <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.sendToTriageNow}
                onChange={(e) => updateField('sendToTriageNow', e.target.checked)}
                className="w-4 h-4 rounded accent-primary"
              />
              <span>Create visit and send directly to Triage queue after registration</span>
            </label>
          )}
        </form>

        {/* Bottom Sticky Footer */}
        <div className="px-6 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <Info className="w-4 h-4 text-primary shrink-0" />
            <span>
              Required fields are marked with <span className="text-red-500 font-bold">*</span>
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitForm(false)}
              className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm inline-flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {submitting
                  ? isEdit
                    ? 'Saving...'
                    : 'Registering...'
                  : isEdit
                    ? 'Save Changes'
                    : 'Register Patient'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PatientRegistrationModal;
