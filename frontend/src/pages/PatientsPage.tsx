import React, { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useRoleAccess } from '../hooks/useRoleAccess';
import { usePatients, useCreatePatient, useUpdatePatient, useDeletePatient } from '../hooks/useApi';
import type { Patient } from '../hooks/useApi';
import { Plus, Search, Edit, Trash2, X, Eye, Users, QrCode, AlertCircle, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import PatientQRCode from '../components/PatientQRCode';
import type { PatientCardData } from '../components/PatientIDCard';
import WristbandScannerModal from '../components/WristbandScannerModal';
import { DashboardHeader, ConfirmDialog } from '../components/common/PremiumUI';
import { useFormValidation, validationPatterns } from '../hooks/useFormValidation';
import { FormInput } from '../components/forms';
import { useToast } from '../contexts/ToastContext';


const inp = 'input text-sm';
const lbl = 'block text-sm font-medium text-foreground mb-1';

const PatientsPage: React.FC = () => {
  const { can } = useRoleAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const { id: routePatientId } = useParams();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [viewing, setViewing] = useState<Patient | null>(null);
  const [viewingQr, setViewingQr] = useState<PatientCardData | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [modalError, setModalError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const handlePatientScanVerified = async (result: any) => {
    setShowScannerModal(false);
    const scanned = result?.patient;
    if (!scanned) return;
    try {
      const res = await api.get(`/patients/${scanned.id}`);
      setViewing(res.data.data);
      setViewingQr(null);
      setViewModal(true);
    } catch {
      setSearch(scanned.first_name + ' ' + scanned.last_name);
    }
  };
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phone: '', bloodType: '', dateOfBirth: '',
    address: '', gender: 'male', allergies: '', emergencyContactName: '',
    emergencyContactPhone: '', insuranceNumber: '', medicalHistory: ''
  });

  const validationRules = {
    firstName: {
      required: true,
      minLength: 2,
      pattern: validationPatterns.name,
      message: 'First name must be at least 2 characters and contain only letters'
    },
    lastName: {
      required: true,
      minLength: 2,
      pattern: validationPatterns.name,
      message: 'Last name must be at least 2 characters and contain only letters'
    },
    email: {
      pattern: validationPatterns.email,
      message: 'Please enter a valid email address'
    },
    phone: {
      pattern: validationPatterns.ethiopianPhone,
      message: 'Please enter a valid Ethiopian phone number'
    },
    dateOfBirth: {
      required: true,
      custom: (value: string) => {
        if (!value) return 'Date of birth is required';
        const dob = new Date(value);
        const today = new Date();
        if (dob > today) return 'Date of birth cannot be in the future';
        return null;
      }
    }
  };

  const { errors, validateForm, clearError, clearAllErrors, hasErrors } = useFormValidation(validationRules);

  // ── TanStack Query hooks ──────────────────────────────────────────────────
  const { data, isLoading } = usePatients({ page, search });
  const patients = data?.patients ?? [];
  const totalPages = data?.pagination?.totalPages ?? 1;

  const createPatient = useCreatePatient();
  const updatePatient = useUpdatePatient(editing?.id ?? 0);
  const deletePatient = useDeletePatient();

  const openAdd = () => {
    setEditing(null);
    setModalError('');
    clearAllErrors();
    setForm({
      firstName: '', lastName: '', email: '', phone: '', bloodType: '', dateOfBirth: '',
      address: '', gender: 'male', allergies: '', emergencyContactName: '',
      emergencyContactPhone: '', insuranceNumber: '', medicalHistory: ''
    });
    navigate('/patients/new');
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setModalError('');
    clearAllErrors();
    setForm({
      firstName: p.first_name, lastName: p.last_name, email: p.email || '',
      phone: p.phone || '', bloodType: p.blood_type || '',
      dateOfBirth: p.date_of_birth?.split('T')[0] || '',
      address: p.address || '', gender: p.gender || 'male',
      allergies: p.allergies || '', emergencyContactName: p.emergency_contact_name || '',
      emergencyContactPhone: p.emergency_contact_phone || '',
      insuranceNumber: p.insurance_number || '', medicalHistory: p.medical_history || ''
    });
    setShowModal(true);
  };

  const openView = (p: Patient) => { setViewing(p); setViewModal(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    if (!validateForm(form)) {
      const firstErr = Object.values(errors)[0] || 'Please fix the validation errors before submitting';
      setModalError(firstErr);
      showToast('error', 'Please fix the validation errors before submitting');
      return;
    }

    try {
      if (editing) {
        await updatePatient.mutateAsync(form as Record<string, unknown>);
        const okMsg = `Patient ${form.firstName} ${form.lastName} updated successfully`;
        setActionSuccess(okMsg);
        showToast('success', okMsg);
      } else {
        const response = await createPatient.mutateAsync(form as Record<string, unknown>);
        const patient = response.data.data.patient || response.data.data;
        setViewing(patient);
        setViewingQr(response.data.data.qr || null);
        setViewModal(true);
        const okMsg = `Patient ${form.firstName} ${form.lastName} registered successfully`;
        setActionSuccess(okMsg);
        showToast('success', okMsg);
      }
      setTimeout(() => setActionSuccess(''), 5000);
      setShowModal(false);
      clearAllErrors();
      if (location.pathname.endsWith('/new')) navigate('/patients');
    } catch (e: any) {
      const msg =
        e.response?.data?.message ||
        e.response?.data?.errors?.[0]?.message ||
        (e.request ? 'Server did not respond. Please verify connection and try again.' : 'Failed to save patient');
      setModalError(msg);
      showToast('error', msg);
    }
  };

  const handleDelete = (id: number) => {
    setDeleteTargetId(id);
  };

  const executeDeletePatient = async () => {
    if (!deleteTargetId) return;
    try {
      await deletePatient.mutateAsync(deleteTargetId);
      showToast('success', 'Patient record deleted');
      setDeleteTargetId(null);
    } catch (e: any) {
      showToast('error', e.response?.data?.message || 'Failed to delete patient');
    }
  };

  React.useEffect(() => {
    if (location.pathname.endsWith('/new')) {
      setEditing(null);
      setModalError('');
      clearAllErrors();
      setForm({
        firstName: '', lastName: '', email: '', phone: '', bloodType: '', dateOfBirth: '',
        address: '', gender: 'male', allergies: '', emergencyContactName: '',
        emergencyContactPhone: '', insuranceNumber: '', medicalHistory: ''
      });
      setShowModal(true);
    } else {
      setShowModal(false);
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (!routePatientId || routePatientId === 'new') return;
    let active = true;
    api.get(`/patients/${routePatientId}`)
      .then(response => {
        if (active) {
          setViewing(response.data.data);
          setViewingQr(null);
          setViewModal(true);
        }
      })
      .catch(error => {
        if (active) showToast('error', error.response?.data?.message || 'Unable to load patient profile');
      });
    return () => { active = false; };
  }, [routePatientId]);

  return (
    <div className="space-y-6">
      {/* ── Premium Header ─────────────────────────────────────────── */}
      <DashboardHeader
        title="Patient Medical Records Directory"
        amharicTitle="የታካሚዎች ማህደር"
        subtitle="Search hospital census, inspect longitudinal medical histories, issue wristbands, and register admissions"
        badge="Electronic Health Records"
        icon={Users}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              className="h-9 px-3.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan Wristband</span>
            </button>
            {can('patients:create') && (
              <button
                onClick={openAdd}
                className="h-9 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-xs transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Register Patient</span>
              </button>
            )}
          </div>
        }
      />

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by patient name, MRN, phone number, or email..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="w-full pl-10 pr-4 py-2.5 border border-input rounded-xl text-xs sm:text-sm bg-background text-foreground focus:ring-2 focus:ring-primary shadow-sm"
        />
      </div>

      {/* Mobile Card List (< sm) */}
      <div className="sm:hidden space-y-3">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground text-xs">Loading patient records...</div>
        ) : patients.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-xs bg-card rounded-2xl border border-border">
            No patients matching query
          </div>
        ) : (
          patients.map(p => (
            <div key={p.id} className="p-4 rounded-2xl bg-card border border-border shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-extrabold text-xs flex items-center justify-center border border-cyan-500/20 shrink-0">
                    {p.first_name?.[0]}{p.last_name?.[0]}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">{p.first_name} {p.last_name}</h3>
                    <p className="text-[11px] text-slate-500 font-mono">ID #{p.id} • {p.gender || 'N/A'}</p>
                  </div>
                </div>
                {p.blood_type && (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-full border border-rose-500/25">
                    Blood {p.blood_type}
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl space-y-0.5">
                <div>📞 Phone: <span className="font-semibold text-slate-800 dark:text-slate-200">{p.phone || 'None'}</span></div>
                {p.email && <div>✉️ Email: <span>{p.email}</span></div>}
                {p.date_of_birth && <div>🎂 DOB: <span>{new Date(p.date_of_birth).toLocaleDateString()}</span></div>}
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openView(p)}
                  className="flex-1 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> View Profile
                </button>
                {can('patients:edit') && (
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="py-1.5 px-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs cursor-pointer"
                  >
                    Edit
                  </button>
                )}
                {can('patients:delete') && (
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="py-1.5 px-3 bg-rose-50 dark:bg-rose-950/30 text-rose-600 font-semibold rounded-xl text-xs cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View (>= sm) */}
      <div className="hidden sm:block bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                {['Patient', 'Contact', 'DOB', 'Blood Type', 'Gender', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}><td colSpan={6} className="px-4 py-3">
                    <div className="animate-pulse h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                  </td></tr>
                ))
              ) : patients.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p>No patients found</p>
                </td></tr>
              ) : patients.map(p => (
                <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold text-xs shrink-0 border border-cyan-500/20">
                        {p.first_name?.[0]}{p.last_name?.[0]}
                      </div>
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{p.first_name} {p.last_name}</div>
                        <div className="text-slate-400 font-mono text-[11px]">ID #{p.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 font-mono">{p.phone || '—'}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {p.date_of_birth ? new Date(p.date_of_birth).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {p.blood_type ? (
                      <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-full border border-rose-500/20">
                        {p.blood_type}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 capitalize">{p.gender || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => openView(p)} title="View Details"
                        className="p-1.5 text-slate-400 hover:text-cyan-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"><Eye className="w-4 h-4" /></button>
                      {can('patients:edit') && (
                        <button onClick={() => openEdit(p)} title="Edit"
                          className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"><Edit className="w-4 h-4" /></button>
                      )}
                      {can('patients:delete') && (
                        <button onClick={() => handleDelete(p.id)} title="Delete"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1 text-xs border border-input rounded-lg disabled:opacity-40 hover:bg-muted text-muted-foreground">
                ← Prev
              </button>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 text-xs border border-input rounded-lg disabled:opacity-40 hover:bg-muted text-muted-foreground">
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground">{editing ? 'Edit Patient' : 'Register New Patient'}</h2>
              <button onClick={() => {
                setShowModal(false);
                clearAllErrors();
              }} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>
            <form noValidate onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                <span>Fields marked <span className="font-semibold text-red-500">* Required</span> are mandatory to register a patient.</span>
                <span className="font-medium">Other fields are Optional.</span>
              </div>
              {modalError && (
                <div role="alert" className="flex items-start gap-2 p-3 bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-500/40 text-[#DC2626] dark:text-rose-200 rounded-xl text-xs font-medium">
                  <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
              {hasErrors && (
                <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-xl">
                  <p className="text-xs font-bold text-red-800 dark:text-red-300 mb-1">Please fix the following errors:</p>
                  <ul className="text-[10px] text-red-700 dark:text-red-400 space-y-0.5">
                    {Object.values(errors).map((error, idx) => (
                      <li key={idx}>• {error}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput
                  label="First Name"
                  required
                  value={form.firstName}
                  onChange={e => {
                    setForm({ ...form, firstName: e.target.value });
                    clearError('firstName');
                  }}
                  error={errors.firstName}
                />
                <FormInput
                  label="Last Name"
                  required
                  value={form.lastName}
                  onChange={e => {
                    setForm({ ...form, lastName: e.target.value });
                    clearError('lastName');
                  }}
                  error={errors.lastName}
                />
              </div>
              <FormInput
                label="Email"
                type="email"
                optional
                value={form.email}
                onChange={e => {
                  setForm({ ...form, email: e.target.value });
                  clearError('email');
                }}
                error={errors.email}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput
                  label="Phone"
                  type="tel"
                  optional
                  value={form.phone}
                  onChange={e => {
                    setForm({ ...form, phone: e.target.value });
                    clearError('phone');
                  }}
                  error={errors.phone}
                />
                <FormInput
                  label="Date of Birth"
                  type="date"
                  required
                  value={form.dateOfBirth}
                  onChange={e => {
                    setForm({ ...form, dateOfBirth: e.target.value });
                    clearError('dateOfBirth');
                  }}
                  error={errors.dateOfBirth}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className={`${lbl} flex items-center justify-between`}><span>Gender <span className="text-red-500 font-bold">*</span></span><span className="text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Required</span></label>
                  <select required value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })} className={inp}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div><label className={`${lbl} flex items-center justify-between`}><span>Blood Type</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                  <select value={form.bloodType} onChange={e => setForm({ ...form, bloodType: e.target.value })} className={inp}>
                    <option value="">Unknown (Optional)</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div><label className={`${lbl} flex items-center justify-between`}><span>Address</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className={inp} placeholder="Street, Kebele, City (optional)" /></div>
              <div><label className={`${lbl} flex items-center justify-between`}><span>Allergies</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                <textarea value={form.allergies} onChange={e => setForm({ ...form, allergies: e.target.value })} rows={2} className={inp} placeholder="List any known allergies (optional)..." /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className={`${lbl} flex items-center justify-between`}><span>Emergency Contact Name</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                  <input value={form.emergencyContactName} onChange={e => setForm({ ...form, emergencyContactName: e.target.value })} className={inp} /></div>
                <div><label className={`${lbl} flex items-center justify-between`}><span>Emergency Contact Phone</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                  <input value={form.emergencyContactPhone} onChange={e => setForm({ ...form, emergencyContactPhone: e.target.value })} className={inp} /></div>
              </div>
              <div><label className={`${lbl} flex items-center justify-between`}><span>Insurance Number</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                <input value={form.insuranceNumber} onChange={e => setForm({ ...form, insuranceNumber: e.target.value })} className={inp} /></div>
              <div><label className={`${lbl} flex items-center justify-between`}><span>Medical History</span><span className="text-[10px] font-medium text-slate-400">Optional</span></label>
                <textarea value={form.medicalHistory} onChange={e => setForm({ ...form, medicalHistory: e.target.value })} rows={3} className={inp} /></div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => {
                  setShowModal(false);
                  clearAllErrors();
                }}
                  className="btn btn-outline">Cancel</button>
                <button type="submit"
                  className="btn btn-primary">
                  {editing ? 'Update' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Modal */}
      {actionSuccess && (
        <div role="status" className="fixed bottom-20 sm:bottom-6 right-6 z-40 flex items-center gap-2 px-4 py-3 bg-emerald-50 dark:bg-emerald-950/95 border border-emerald-200 dark:border-emerald-500/40 text-[#16A34A] dark:text-emerald-200 rounded-2xl text-xs font-semibold shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] dark:text-emerald-400 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {viewModal && viewing && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-primary font-bold">
                  {viewing.first_name?.[0]}{viewing.last_name?.[0]}
                </div>
                <h2 className="text-lg font-bold text-foreground">{viewing.first_name} {viewing.last_name}</h2>
              </div>
              <button
                onClick={() => {
                  setViewModal(false);
                  if (routePatientId) navigate('/patients');
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4 text-sm">
              {([
                ['Email', viewing.email],
                ['Phone', viewing.phone || '—'],
                ['Date of Birth', viewing.date_of_birth ? new Date(viewing.date_of_birth).toLocaleDateString() : '—'],
                ['Gender', viewing.gender || '—'],
                ['Blood Type', viewing.blood_type || '—'],
                ['Insurance #', viewing.insurance_number || '—'],
                ['Emergency Contact', viewing.emergency_contact_name || '—'],
                ['Emergency Phone', viewing.emergency_contact_phone || '—'],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs text-muted-foreground mb-0.5">{k}</p>
                  <p className="font-medium text-foreground text-sm">{v}</p>
                </div>
              ))}
              {viewing.allergies && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-0.5">Allergies</p>
                  <p className="text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{viewing.allergies}</p>
                </div>
              )}
              {viewing.medical_history && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-0.5">Medical History</p>
                  <p className="text-sm text-foreground bg-muted rounded-lg px-3 py-2">{viewing.medical_history}</p>
                </div>
              )}
              <div className="col-span-2">
                <PatientQRCode
                  key={viewing.id}
                  patientId={viewing.id}
                  initialQr={viewingQr}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Open Patient Record"
        />
      )}
      <ConfirmDialog
        isOpen={deleteTargetId !== null}
        title="Delete Patient Record"
        description="Are you sure you want to delete this patient? All related clinical records and encounters will also be permanently removed."
        confirmLabel="Delete Patient"
        cancelLabel="Keep Patient"
        variant="danger"
        isLoading={deletePatient.isPending}
        onConfirm={executeDeletePatient}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
};

export default PatientsPage;
