import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import {
  usePageMeta,
  usePublicOverview,
  type PublicDepartment,
  type PublicDoctor
} from '../../hooks/usePublicHospitalData';
import {
  Calendar, CheckCircle2, Clock, Stethoscope, Building2,
  AlertCircle, ArrowRight, ShieldCheck
} from 'lucide-react';

const TIME_SLOTS = [
  '08:30 AM', '09:30 AM', '10:30 AM', '11:30 AM',
  '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM'
];

const AppointmentBookingPage: React.FC = () => {
  usePageMeta(
    'Book Appointment | Alem Ketema Enat General Hospital',
    'Request an outpatient doctor appointment online at Alem Ketema Enat General Hospital.'
  );

  const [searchParams] = useSearchParams();
  const { hospital } = usePublicOverview();
  const [departments, setDepartments] = useState<PublicDepartment[]>([]);
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [form, setForm] = useState({
    fullName: '',
    patientId: '',
    phone: '',
    email: '',
    departmentId: searchParams.get('departmentId') || '',
    doctorId: searchParams.get('doctorId') || '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    preferredTime: '09:30 AM',
    reason: ''
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    booking_reference: string;
    full_name: string;
    appointment_date: string;
    preferred_time: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/public/departments'),
      api.get('/public/doctors')
    ])
      .then(([dRes, docRes]) => {
        if (!active) return;
        if (dRes.status === 'fulfilled') setDepartments(dRes.value.data?.data?.departments || []);
        if (docRes.status === 'fulfilled') setDoctors(docRes.value.data?.data?.doctors || []);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => { active = false; };
  }, []);

  const filteredDoctors = form.departmentId
    ? doctors.filter((d) => String(d.department_id) === String(form.departmentId))
    : doctors;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim() || !form.phone.trim() || !form.appointmentDate || !form.reason.trim()) {
      setError('Please complete all required fields before submitting your appointment request.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/public/appointments', {
        fullName: form.fullName.trim(),
        patientId: form.patientId.trim() || undefined,
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        departmentId: form.departmentId ? parseInt(form.departmentId, 10) : undefined,
        doctorId: form.doctorId ? parseInt(form.doctorId, 10) : undefined,
        appointmentDate: form.appointmentDate,
        preferredTime: form.preferredTime,
        reason: form.reason.trim()
      });

      if (res.data?.success && res.data.data?.booking) {
        setConfirmation(res.data.data.booking);
      } else {
        setError('Unable to confirm booking response from hospital server.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.message ||
        'Unable to submit appointment request. Please check your details and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const inp = 'w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-sm text-[#1E293B] focus:ring-2 focus:ring-[#0D9488] focus:outline-none transition';
  const lbl = 'block text-xs font-bold uppercase tracking-wider text-[#123B5D] mb-1.5';

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-14 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5" /> Outpatient Scheduling
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">Book Doctor Appointment</h1>
          <p className="text-slate-200 text-xs sm:text-sm max-w-2xl mx-auto">
            Submit an appointment request to {hospital.nameEn}. For medical emergencies, please visit Emergency Triage immediately without booking online.
          </p>
        </div>
      </section>

      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8">
              {confirmation ? (
                <div className="py-8 text-center space-y-5">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                      Request Recorded in Hospital System
                    </span>
                    <h2 className="text-2xl font-black text-[#123B5D]">
                      Appointment Request Submitted
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto">
                      Thank you, <strong>{confirmation.full_name}</strong>. Please present your reference number at Hospital Reception during check-in.
                    </p>
                  </div>

                  <div className="max-w-md mx-auto bg-[#F4F7FA] rounded-2xl border border-[#E2E8F0] p-5 text-left text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Booking Reference:</span>
                      <span className="font-mono font-black text-[#123B5D] text-sm">{confirmation.booking_reference}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Requested Date:</span>
                      <span className="font-bold text-[#1E293B]">
                        {new Date(confirmation.appointment_date).toLocaleDateString()} ({confirmation.preferred_time})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Current Status:</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold uppercase text-[10px]">
                        Pending Reception Confirmation
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setForm((prev) => ({ ...prev, reason: '' }));
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold cursor-pointer"
                    >
                      Book Another Appointment
                    </button>
                    <Link
                      to="/home"
                      className="px-5 py-2.5 rounded-xl border border-[#E2E8F0] text-[#123B5D] text-xs font-bold hover:bg-[#EAF2F8]"
                    >
                      Return Home
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="border-b border-[#E2E8F0] pb-3">
                    <h2 className="text-lg font-black text-[#123B5D]">Patient &amp; Clinic Selection</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Fields marked with * are required. Registration or CBHI verification is completed at Reception.
                    </p>
                  </div>

                  {error && (
                    <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#DC2626] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={lbl}>Patient Full Name *</label>
                      <input
                        type="text"
                        required
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        placeholder="e.g. Abebe Kebede"
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Patient ID / MRN (Optional if Returning)</label>
                      <input
                        type="text"
                        value={form.patientId}
                        onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                        placeholder="e.g. PAT-0001"
                        className={inp}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={lbl}>Phone Number *</label>
                      <input
                        type="tel"
                        required
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="+251 9X XXX XXXX"
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Email Address (Optional)</label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="patient@example.com"
                        className={inp}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={lbl}>Department</label>
                      <select
                        value={form.departmentId}
                        disabled={loadingCatalog}
                        onChange={(e) => setForm({ ...form, departmentId: e.target.value, doctorId: '' })}
                        className={inp}
                      >
                        <option value="">Any Appropriate Department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Preferred Doctor</label>
                      <select
                        value={form.doctorId}
                        disabled={loadingCatalog}
                        onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                        className={inp}
                      >
                        <option value="">Any Available Physician ({filteredDoctors.length})</option>
                        {filteredDoctors.map((doc) => (
                          <option key={doc.id} value={String(doc.id)}>
                            Dr. {doc.first_name} {doc.last_name} {doc.specialization ? `(${doc.specialization})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={lbl}>Appointment Date *</label>
                      <input
                        type="date"
                        required
                        min={todayIso}
                        value={form.appointmentDate}
                        onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Preferred Time *</label>
                      <select
                        value={form.preferredTime}
                        onChange={(e) => setForm({ ...form, preferredTime: e.target.value })}
                        className={inp}
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={lbl}>Reason for Visit / Clinical Symptoms *</label>
                    <textarea
                      required
                      rows={3}
                      value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                      placeholder="Briefly describe your consultation need or symptoms..."
                      className={inp}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] disabled:opacity-50 text-white font-bold text-sm shadow-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{submitting ? 'Submitting Appointment Request...' : 'Submit Appointment Request'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h3 className="font-bold text-[#123B5D] text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0D9488]" />
                Outpatient Visit Guidance
              </h3>
              <ul className="text-xs text-[#64748B] space-y-2.5 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Building2 className="w-4 h-4 text-[#123B5D] shrink-0 mt-0.5" />
                  <span>Check in at Reception 15 minutes before your scheduled time slot.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Stethoscope className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>All outpatient visits undergo Nurse Triage &amp; Vitals check before Physician consultation.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <span>Standard registration fees, CBHI waivers, and digital payments (TeleBirr / CBE Birr) are processed at Reception &amp; Cashier desks.</span>
                </li>
              </ul>
            </div>

            <div className="bg-[#DC2626] text-white rounded-2xl p-6 space-y-2">
              <h3 className="font-bold text-sm">Medical Emergency?</h3>
              <p className="text-xs text-rose-100 leading-relaxed">
                Do not wait for an online booking. Visit Emergency Triage directly (Open 24/7) or call our hospital desk at <strong>{hospital.telephone}</strong>.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </PublicLayout>
  );
};

export default AppointmentBookingPage;
