import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import { usePageMeta, usePublicOverview } from '../../hooks/usePublicHospitalData';
import {
  Phone, Mail, MapPin, Clock, Send,
  CheckCircle2, AlertCircle, Siren, Calendar, ExternalLink
} from 'lucide-react';

const hours = [
  { day: 'Monday – Friday', time: '8:00 AM – 8:00 PM' },
  { day: 'Saturday', time: '8:00 AM – 6:00 PM' },
  { day: 'Sunday', time: '9:00 AM – 4:00 PM' },
  { day: 'Emergency & Triage', time: '24 Hours / 7 Days' },
];

const ContactPage: React.FC = () => {
  usePageMeta(
    'Contact Us | Alem Ketema Enat General Hospital',
    'Contact Alem Ketema Enat General Hospital in North Shewa Zone. View verified telephone numbers, working hours, emergency guidance, and submit an online inquiry.'
  );

  const { hospital } = usePublicOverview();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [ticket, setTicket] = useState<{ ticket_number: string; full_name: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/public/contact', {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        subject: form.subject.trim(),
        message: form.message.trim()
      });
      if (res.data?.success && res.data.data?.inquiry) {
        setTicket(res.data.data.inquiry);
      } else {
        setError('Unable to confirm message delivery.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.message ||
        'Unable to send inquiry right now. Please try again or call hospital reception.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const primaryPhone = hospital.telephone.split('/')[0]?.trim() || hospital.telephone;
  const inp = 'w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-sm text-[#1E293B] focus:ring-2 focus:ring-[#0D9488] focus:outline-none transition';
  const lbl = 'block text-xs font-bold uppercase tracking-wider text-[#123B5D] mb-1.5';

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            Hospital Contact Desk
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">Contact Us</h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Verified contact channels, emergency triage guidance, and direct inquiry submission for {hospital.nameEn}.
          </p>
        </div>
      </section>

      {/* Verified Contact Cards */}
      <section className="bg-white py-10 border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="rounded-2xl p-5 bg-[#EAF2F8] border border-[#E2E8F0]">
            <Phone className="w-5 h-5 text-[#123B5D] mb-2" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Hospital Telephone</p>
            <p className="font-bold text-[#123B5D] text-sm mt-1">{hospital.telephone}</p>
            <p className="text-xs text-[#64748B] mt-0.5">{hospital.hours.outpatient}</p>
          </div>

          <div id="emergency-info" className="rounded-2xl p-5 bg-rose-50 border border-rose-200 scroll-mt-24">
            <Siren className="w-5 h-5 text-[#DC2626] mb-2" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">24/7 Emergency Triage</p>
            <p className="font-bold text-[#1E293B] text-sm mt-1">Open 24 Hours / 7 Days</p>
            <p className="text-xs text-[#64748B] mt-0.5">
              Call <a href={`tel:${primaryPhone.replace(/\s+/g, '')}`} className="font-bold text-[#DC2626] underline">{primaryPhone}</a> or arrive at Emergency Entrance.
            </p>
          </div>

          <div className="rounded-2xl p-5 bg-[#EAF2F8] border border-[#E2E8F0]">
            <Mail className="w-5 h-5 text-[#0D9488] mb-2" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Official Email</p>
            <p className="font-bold text-[#123B5D] text-sm mt-1">{hospital.email}</p>
            <p className="text-xs text-[#64748B] mt-0.5">Administrative &amp; Patient Desk</p>
          </div>

          <div className="rounded-2xl p-5 bg-[#EAF2F8] border border-[#E2E8F0]">
            <MapPin className="w-5 h-5 text-[#2563EB] mb-2" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Hospital Address</p>
            <p className="font-bold text-[#123B5D] text-sm mt-1">{hospital.addressEn}</p>
            <p className="text-xs font-amharic text-[#0D9488] mt-0.5">{hospital.addressAm}</p>
          </div>
        </div>
      </section>

      {/* Contact Form & Hours / Map */}
      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 shadow-sm">
            {ticket ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-black text-[#123B5D]">Inquiry Delivered</h2>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto">
                  Thank you, <strong>{ticket.full_name}</strong>. Your inquiry has been recorded under ticket reference{' '}
                  <span className="font-mono font-bold text-[#123B5D]">{ticket.ticket_number}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTicket(null);
                    setForm({ fullName: '', email: '', phone: '', subject: '', message: '' });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="border-b border-[#E2E8F0] pb-3">
                  <h2 className="text-lg font-black text-[#123B5D]">Send Us a Message</h2>
                  <p className="text-xs text-[#64748B]">
                    Looking to schedule an outpatient visit?{' '}
                    <Link to="/book-appointment" className="font-bold text-[#0D9488] hover:underline">
                      Use Online Appointment Booking →
                    </Link>
                  </p>
                </div>

                {error && (
                  <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#DC2626] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={lbl}>Full Name *</label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Your full name"
                      className={inp}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Email Address *</label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="you@example.com"
                      className={inp}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={lbl}>Phone Number</label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+251 9X XXX XXXX"
                      className={inp}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Subject *</label>
                    <input
                      type="text"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="General inquiry, billing, or feedback"
                      className={inp}
                    />
                  </div>
                </div>

                <div>
                  <label className={lbl}>Message *</label>
                  <textarea
                    required
                    rows={4}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Write your inquiry or message..."
                    className={inp}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] disabled:opacity-50 text-white font-bold text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Sending Message...' : 'Send Message'}</span>
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h3 className="font-bold text-[#123B5D] text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0D9488]" /> Working Hours
              </h3>
              <div className="divide-y divide-[#E2E8F0] text-xs">
                {hours.map((h) => (
                  <div key={h.day} className="py-2.5 flex items-center justify-between">
                    <span className="font-semibold text-[#1E293B]">{h.day}</span>
                    <span className="font-mono text-[#0D9488] font-bold">{h.time}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
              <h3 className="font-bold text-[#123B5D] text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#2563EB]" /> Location &amp; Directions
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                {hospital.nameEn} is located in <strong>{hospital.addressEn}</strong>.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href="https://www.google.com/maps/search/?api=1&query=Alem+Ketema+North+Shewa+Ethiopia"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EAF2F8] hover:bg-[#123B5D] text-[#123B5D] hover:text-white text-xs font-bold transition"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <Link
                  to="/book-appointment"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};

export default ContactPage;
