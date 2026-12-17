import React, { useEffect, useState } from 'react';
import { AlertCircle, Banknote, ShieldCheck, UserPlus, X } from 'lucide-react';
import api from '../services/api';
import type { Patient } from '../hooks/useApi';
import { capitalizeName } from '../utils/format';

import {
  EthiopianPhoneInput,
  toFullEthPhone,
  validatePhoneWithCountry,
} from './forms';

export type IntakePathway = 'self_pay' | 'cbhi' | 'emergency';

export interface PatientRegistrationResult {
  patient: any;
  encounter?: any;
  invoice?: any;
  qr?: any;
  pathway: IntakePathway;
  sentToTriage: boolean;
  isEdit: boolean;
}

interface PatientRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: PatientRegistrationResult) => void;
  initialPatient?: Patient | null;
  showSendToTriageOption?: boolean;
  defaultSendToTriage?: boolean;
}

interface FormState {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  bloodType: string;
  phone: string;
  email: string;
  address: string;
  allergies: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insuranceNumber: string;
  medicalHistory: string;
  intakePathway: IntakePathway;
  waiverReason: string;
  sendToTriageNow: boolean;
}

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const NAME_RE = /^[a-zA-Z\s'-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const buildInitialForm = (
  initialPatient?: Patient | null,
  defaultSendToTriage = false
): FormState => {
  if (initialPatient) {
    return {
      firstName: initialPatient.first_name || '',
      lastName: initialPatient.last_name || '',
      dateOfBirth: initialPatient.date_of_birth?.split('T')[0] || '',
      gender: initialPatient.gender || 'male',
      bloodType: initialPatient.blood_type || '',
      phone: toFullEthPhone(initialPatient.phone),
      email: initialPatient.email || '',
      address: initialPatient.address || '',
      allergies: initialPatient.allergies || '',
      emergencyContactName: initialPatient.emergency_contact_name || '',
      emergencyContactPhone: toFullEthPhone(initialPatient.emergency_contact_phone),
      insuranceNumber: initialPatient.insurance_number || '',
      medicalHistory: initialPatient.medical_history || '',
      intakePathway: 'self_pay',
      waiverReason: 'CBHI Membership Booklet Verified',
      sendToTriageNow: false,
    };
  }
  return {
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 'male',
    bloodType: '',
    phone: '',
    email: '',
    address: '',
    allergies: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    insuranceNumber: '',
    medicalHistory: '',
    intakePathway: 'self_pay',
    waiverReason: 'CBHI Membership Booklet Verified',
    sendToTriageNow: defaultSendToTriage,
  };
};

const PatientRegistrationModal: React.FC<PatientRegistrationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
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
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(initialPatient, defaultSendToTriage));
      setFormErrors({});
      setApiError('');
      setSubmitting(false);
    }
  }, [isOpen, initialPatient, defaultSendToTriage]);

  if (!isOpen) return null;

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (formErrors[key]) {
      setFormErrors(prev => ({ ...prev, [key]: '' }));
    }
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    const cleanFirst = form.firstName.trim();
    const cleanLast = form.lastName.trim();

    if (!cleanFirst) {
      errors.firstName = 'First name is required';
    } else if (cleanFirst.length < 2) {
      errors.firstName = 'First name must be at least 2 characters';
    } else if (!NAME_RE.test(cleanFirst)) {
      errors.firstName = 'First name can only contain letters, spaces, hyphens, and apostrophes';
    }

    if (!cleanLast) {
      errors.lastName = 'Last name is required';
    } else if (cleanLast.length < 2) {
      errors.lastName = 'Last name must be at least 2 characters';
    } else if (!NAME_RE.test(cleanLast)) {
      errors.lastName = 'Last name can only contain letters, spaces, hyphens, and apostrophes';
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
        errors.insuranceNumber = 'CBHI Booklet/Policy number is required for CBHI pathway';
      } else if (form.insuranceNumber.trim().length < 5) {
        errors.insuranceNumber = 'CBHI number must be at least 5 characters';
      }
    }

    if (form.address.trim().length > 500) {
      errors.address = 'Address must be less than 500 characters';
    }
    if (form.allergies.trim().length > 500) {
      errors.allergies = 'Allergies information must be less than 500 characters';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError('');

    if (!validate()) {
      setApiError('Please fix the validation errors before submitting.');
      return;
    }

    setSubmitting(true);
    const cleanFirst = capitalizeName(form.firstName, true);
    const cleanLast = capitalizeName(form.lastName, true);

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
          allergies: form.allergies.trim() || undefined,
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
        allergies: form.allergies.trim() || undefined,
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergency_contact_name: form.emergencyContactName.trim() || undefined,
        emergencyContactPhone: toFullEthPhone(form.emergencyContactPhone) || undefined,
        emergency_contact_phone: toFullEthPhone(form.emergencyContactPhone) || undefined,
        insuranceNumber: form.insuranceNumber.trim() || undefined,
        insurance_number: form.insuranceNumber.trim() || undefined,
        medicalHistory: form.medicalHistory.trim() || undefined,
        medical_history: form.medicalHistory.trim() || undefined,
        intake_pathway: form.intakePathway,
        waiver_reason: form.intakePathway === 'cbhi' ? form.waiverReason : undefined,
      };

      const res = await api.post('/patients', createPayload);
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
            });
            encId = encRes.data?.data?.encounter?.id || encRes.data?.encounter?.id;
          }
          if (encId) {
            await api.post(`/encounters/${encId}/send-to-triage`);
            sentToTriage = true;
          }
        } catch (triageErr) {
          console.error('Auto send-to-triage failed:', triageErr);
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
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.errors?.[0]?.message ||
        (err?.request ? 'Server did not respond. Please verify your connection and try again.' : err?.message) ||
        'Failed to save patient';
      setApiError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const fieldCls = (hasErr?: string) =>
    `input text-xs sm:text-sm ${hasErr ? 'border-red-500 focus:ring-red-500' : ''}`;

  const errorList = Object.values(formErrors).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="card w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl border border-border">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border sticky top-0 bg-card z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground leading-tight">
                {isEdit ? 'Edit Patient' : 'Register New Patient'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isEdit
                  ? 'Update patient demographics, safety flags, and medical background.'
                  : 'Create new patient record and initialize intake workflow.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-6 space-y-4">
          {apiError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-semibold"
            >
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{apiError}</span>
            </div>
          )}

          {errorList.length > 0 && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-xl"
            >
              <div className="flex items-center gap-2 mb-1.5">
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

          {!isEdit && (
            <div className="space-y-2.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-foreground">
                Select Intake Pathway *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'self_pay')}
                  className={`p-3 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'self_pay'
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 w-full">
                    <span className="font-bold text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Banknote className="h-4 w-4" /> 1. Self-Pay
                    </span>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'self_pay'}
                      onChange={() => updateField('intakePathway', 'self_pay')}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    50 ETB card registration fee at Cashier desk before triage.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'cbhi')}
                  className={`p-3 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'cbhi'
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 w-full">
                    <span className="font-bold text-xs text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" /> 2. CBHI / Indigent
                    </span>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'cbhi'}
                      onChange={() => updateField('intakePathway', 'cbhi')}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    1-Click fee waiver with Kebele Booklet verification.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateField('intakePathway', 'emergency')}
                  className={`p-3 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
                    form.intakePathway === 'emergency'
                      ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 w-full">
                    <span className="font-bold text-xs text-red-800 dark:text-red-300 flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4" /> 3. Emergency
                    </span>
                    <input
                      type="radio"
                      name="intake_pathway"
                      checked={form.intakePathway === 'emergency'}
                      onChange={() => updateField('intakePathway', 'emergency')}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Immediate clinical care · Zero upfront payment · Deferred billing.
                  </p>
                </button>
              </div>

              {form.intakePathway === 'cbhi' && (
                <div className="p-3 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/80 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-900 dark:text-blue-300 mb-1">
                      CBHI Booklet / Policy Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. AMH-KB-40291"
                      value={form.insuranceNumber}
                      onChange={e => updateField('insuranceNumber', e.target.value)}
                      className={`w-full px-3 py-1.5 text-xs rounded-lg border bg-card focus:ring-1 focus:ring-blue-500 ${
                        formErrors.insuranceNumber
                          ? 'border-red-500 focus:ring-red-500'
                          : 'border-blue-200 dark:border-blue-700'
                      }`}
                    />
                    {formErrors.insuranceNumber && (
                      <p className="text-[10px] text-red-500 mt-1">{formErrors.insuranceNumber}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-900 dark:text-blue-300 mb-1">
                      Waiver Justification / Audit Reason
                    </label>
                    <input
                      type="text"
                      value={form.waiverReason}
                      onChange={e => updateField('waiverReason', e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-blue-200 dark:border-blue-700 bg-card focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Names */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                First Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Abebe"
                value={form.firstName}
                onChange={e => updateField('firstName', capitalizeName(e.target.value))}
                className={fieldCls(formErrors.firstName)}
              />
              {formErrors.firstName && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.firstName}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Last Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Bikila"
                value={form.lastName}
                onChange={e => updateField('lastName', capitalizeName(e.target.value))}
                className={fieldCls(formErrors.lastName)}
              />
              {formErrors.lastName && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.lastName}</p>
              )}
            </div>
          </div>

          {/* DOB, Gender, Blood Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Date of Birth <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={e => updateField('dateOfBirth', e.target.value)}
                className={fieldCls(formErrors.dateOfBirth)}
              />
              {formErrors.dateOfBirth && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.dateOfBirth}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Gender <span className="text-red-500">*</span>
              </label>
              <select
                value={form.gender}
                onChange={e => updateField('gender', e.target.value)}
                className={fieldCls(formErrors.gender)}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
              {formErrors.gender && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.gender}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Blood Type</label>
              <select
                value={form.bloodType}
                onChange={e => updateField('bloodType', e.target.value)}
                className={fieldCls()}
              >
                <option value="">Unknown</option>
                {BLOOD_TYPES.map(bt => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Phone Number</label>
              <EthiopianPhoneInput
                value={form.phone}
                onChange={digits => updateField('phone', digits)}
                error={formErrors.phone}
              />
              {formErrors.phone && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.phone}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Email Address</label>
              <input
                type="email"
                placeholder="optional@hospital.com"
                value={form.email}
                onChange={e => updateField('email', e.target.value)}
                className={fieldCls(formErrors.email)}
              />
              {formErrors.email && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.email}</p>
              )}
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Emergency Contact Name
              </label>
              <input
                type="text"
                placeholder="Contact full name"
                value={form.emergencyContactName}
                onChange={e => updateField('emergencyContactName', e.target.value)}
                className={fieldCls(formErrors.emergencyContactName)}
              />
              {formErrors.emergencyContactName && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.emergencyContactName}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Emergency Contact Phone
              </label>
              <EthiopianPhoneInput
                value={form.emergencyContactPhone}
                onChange={digits => updateField('emergencyContactPhone', digits)}
                error={formErrors.emergencyContactPhone}
              />
              {formErrors.emergencyContactPhone && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.emergencyContactPhone}</p>
              )}
            </div>
          </div>

          {/* Address & Insurance Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Address</label>
              <input
                type="text"
                placeholder="Kebele / Sub-city / Town"
                value={form.address}
                onChange={e => updateField('address', e.target.value)}
                className={fieldCls(formErrors.address)}
              />
              {formErrors.address && (
                <p className="text-[10px] text-red-500 mt-1">{formErrors.address}</p>
              )}
            </div>
            {(isEdit || form.intakePathway !== 'cbhi') && (
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Insurance Number
                </label>
                <input
                  type="text"
                  placeholder="Optional policy / insurance ID"
                  value={form.insuranceNumber}
                  onChange={e => updateField('insuranceNumber', e.target.value)}
                  className={fieldCls(formErrors.insuranceNumber)}
                />
              </div>
            )}
          </div>

          {/* Known Allergies */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Known Allergies</label>
            <input
              type="text"
              placeholder="e.g. Penicillin, Latex, Sulfa drugs"
              value={form.allergies}
              onChange={e => updateField('allergies', e.target.value)}
              className={fieldCls(formErrors.allergies)}
            />
            {formErrors.allergies && (
              <p className="text-[10px] text-red-500 mt-1">{formErrors.allergies}</p>
            )}
          </div>

          {/* Medical History */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Medical History
            </label>
            <textarea
              rows={2}
              placeholder="Optional chronic conditions, prior surgeries, or clinical notes..."
              value={form.medicalHistory}
              onChange={e => updateField('medicalHistory', e.target.value)}
              className={fieldCls()}
            />
          </div>

          {/* Triage Queue Option */}
          {!isEdit && showSendToTriageOption && (
            <div className="pt-2 border-t border-border">
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    form.sendToTriageNow ||
                    form.intakePathway === 'cbhi' ||
                    form.intakePathway === 'emergency'
                  }
                  disabled={form.intakePathway === 'cbhi' || form.intakePathway === 'emergency'}
                  onChange={e => updateField('sendToTriageNow', e.target.checked)}
                  className="rounded border-border text-primary"
                />
                <span>
                  Automatically place in <strong>Triage Waiting Queue</strong>
                  {(form.intakePathway === 'cbhi' || form.intakePathway === 'emergency') && (
                    <span className="text-muted-foreground"> (automatic for {form.intakePathway.toUpperCase()})</span>
                  )}
                </span>
              </label>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? isEdit
                  ? 'Updating...'
                  : 'Registering...'
                : isEdit
                  ? 'Update Patient'
                  : 'Register Patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PatientRegistrationModal;
