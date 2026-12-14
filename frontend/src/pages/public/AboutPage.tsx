import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import { usePageMeta, usePublicOverview } from '../../hooks/usePublicHospitalData';
import {
  Target, Eye, Heart, Award, Users, CheckCircle2, Building2, Stethoscope, Calendar
} from 'lucide-react';

const values = [
  { icon: Heart, title: 'Compassionate Care', desc: 'Treating every mother, child, and family member with empathy, privacy, and respect.' },
  { icon: Award, title: 'Clinical Safety', desc: 'Two-identifier patient verification, allergy checks, and evidence-based care workflows.' },
  { icon: Users, title: 'Community Trust', desc: 'Serving Merhabete Woreda and North Shewa communities through public health outreach.' },
  { icon: CheckCircle2, title: 'Accountability', desc: 'Transparent clinical and financial records built for modern Ethiopian healthcare.' },
];

const AboutPage: React.FC = () => {
  usePageMeta(
    'About Us | Alem Ketema Enat General Hospital',
    'Learn about Alem Ketema Enat General Hospital mission, vision, values, and clinical infrastructure in North Shewa Zone.'
  );

  const { hospital, metrics } = usePublicOverview();

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            About Us
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            {hospital.nameEn}
          </h1>
          <p className="text-[#5EEAD4] font-amharic text-sm sm:text-base font-semibold">
            {hospital.nameAm}
          </p>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            {hospital.tagline} Serving patients and families in {hospital.addressEn}.
          </p>
        </div>
      </section>

      <section className="py-16 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <img
              src="/images/hospital.jpg.webp"
              alt="Alem Ketema Enat General Hospital building"
              className="rounded-3xl border border-[#E2E8F0] shadow-lg w-full h-80 sm:h-96 object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-black text-[#123B5D]">
              Better Healthcare. Healthier Community.
            </h2>
            <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
              Alem Ketema Enat General Hospital delivers coordinated medical, maternal, pediatric, surgical, diagnostic, and pharmacy care for Alem Ketema and Merhabete Woreda. Our digital hospital platform unites Reception, Emergency Triage, Vitals, Outpatient Consultations, Laboratory, Pharmacy, and Cashier services for safe patient journeys.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] space-y-1.5">
                <Target className="w-5 h-5 text-[#0D9488]" />
                <h3 className="font-bold text-[#123B5D] text-sm">Our Mission</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Provide accessible, safe, and patient-centered medical care powered by qualified clinicians and reliable hospital systems.
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] space-y-1.5">
                <Eye className="w-5 h-5 text-[#2563EB]" />
                <h3 className="font-bold text-[#123B5D] text-sm">Our Vision</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  To serve as a model general hospital in Amhara Region recognized for clinical safety, maternal-child excellence, and community trust.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {metrics && (
        <section className="py-14 bg-[#F4F7FA]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Operational Departments', val: metrics.departmentsCount, icon: Building2 },
              { label: 'Registered Physicians', val: metrics.doctorsCount, icon: Stethoscope },
              { label: 'Active Clinical Services', val: metrics.activeServicesCount, icon: CheckCircle2 },
              { label: 'Inpatient Ward Beds', val: metrics.bedsCount, icon: Users },
            ].map((stat) => (
              <div key={stat.label} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm">
                <stat.icon className="w-5 h-5 text-[#0D9488] mb-2" />
                <div className="text-3xl font-black text-[#123B5D]">{stat.val}</div>
                <div className="text-xs font-semibold text-[#64748B] mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="py-16 bg-white border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-[#123B5D]">Our Core Values</h2>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Guiding every patient interaction across our wards, clinics, and outreach programs.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {values.map((v) => (
              <div key={v.title} className="p-6 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] text-[#0D9488] flex items-center justify-center">
                  <v.icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[#123B5D] text-base">{v.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{v.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center pt-2">
            <Link
              to="/book-appointment"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold shadow-sm transition"
            >
              <Calendar className="w-4 h-4" />
              <span>Book an Appointment</span>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};

export default AboutPage;
