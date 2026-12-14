import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import HeroSection from '../../components/public/HeroSection';
import PatientInformationSection from '../../components/public/PatientInformationSection';
import api from '../../services/api';
import {
  usePageMeta,
  usePublicOverview,
  type PublicDepartment,
  type PublicDoctor,
  type PublicService
} from '../../hooks/usePublicHospitalData';
import {
  Heart, Shield, Award, Users, Stethoscope, FlaskConical, Baby,
  ChevronRight, Phone, Calendar, CheckCircle2, ArrowRight,
  Pill, HelpCircle, ChevronDown, PhoneCall, Camera, Newspaper,
  Building2, Activity, Siren
} from 'lucide-react';

const getDeptIcon = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('matern') || n.includes('gyneco') || n.includes('obstet')) return Baby;
  if (n.includes('pediatr') || n.includes('child') || n.includes('cardio')) return Heart;
  if (n.includes('emerg') || n.includes('trauma')) return Siren;
  if (n.includes('lab') || n.includes('patho')) return FlaskConical;
  if (n.includes('pharm')) return Pill;
  if (n.includes('radio') || n.includes('imag')) return Camera;
  if (n.includes('surg') || n.includes('ortho')) return Shield;
  return Building2;
};

const CORE_SERVICES_CATALOG = [
  { icon: Stethoscope, title: 'Outpatient Department (OPD)', desc: 'Scheduled and walk-in specialist consultations supported by structured nurse triage and digital queues.' },
  { icon: Siren, title: 'Emergency Services', desc: 'Round-the-clock emergency resuscitation, trauma triage, and acute stabilization without payment delays.' },
  { icon: Baby, title: 'Maternal & Child Health', desc: 'Antenatal monitoring, safe labor and delivery care, obstetric consultation, and postnatal follow-up.' },
  { icon: Heart, title: 'Pediatric Services', desc: 'Dedicated pediatric outpatient care, immunization guidance, growth monitoring, and child emergency assessment.' },
  { icon: FlaskConical, title: 'Laboratory Services', desc: 'Hematology, clinical chemistry, microbiology, and verified electronic laboratory result reporting.' },
  { icon: Pill, title: 'Pharmacy Services', desc: 'Batch-verified essential medicines dispensing, prescription safety screening, and bilingual patient counseling.' },
  { icon: Shield, title: 'Inpatient Services', desc: 'Monitored general and specialized inpatient wards with nursing shift continuity and bed management.' },
  { icon: Activity, title: 'Diagnostic & Consultation', desc: 'Integrated imaging, vital signs telemetry, and preventive medical screenings under one hospital system.' },
];

const faqs = [
  {
    q: 'What are Alem Ketema Enat General Hospital service hours?',
    a: 'Outpatient clinics operate Monday through Saturday from 8:00 AM to 8:00 PM. Emergency triage and acute stabilization operate 24 hours a day, 7 days a week.'
  },
  {
    q: 'How can I book an appointment online?',
    a: 'Use the Book Doctor Appointment button on any page to select your preferred department, doctor, date, and reason for visit. Reception confirms your outpatient slot using your booking reference.'
  },
  {
    q: 'Does the hospital support CBHI insurance and digital payments?',
    a: 'Yes. Verified Community-Based Health Insurance (CBHI) members follow a dedicated registration waiver pathway, and self-pay counters accept Cash, TeleBirr, and CBE Birr.'
  },
  {
    q: 'What happens during an emergency arrival?',
    a: 'Emergency patients are prioritized directly into Triage for immediate clinical stabilization without waiting for upfront registration fee payment.'
  }
];

const HomePage: React.FC = () => {
  usePageMeta(
    'Alem Ketema Enat General Hospital | Better Healthcare. Healthier Community.',
    'Official website of Alem Ketema Enat General Hospital (AKEH) in North Shewa Zone, Ethiopia. Explore departments, specialist doctors, medical services, and online appointment booking.'
  );

  const { hospital, metrics } = usePublicOverview();
  const [departments, setDepartments] = useState<PublicDepartment[]>([]);
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [services, setServices] = useState<PublicService[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllDepts, setShowAllDepts] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/public/departments'),
      api.get('/public/doctors'),
      api.get('/public/services')
    ])
      .then(([deptRes, docRes, svcRes]) => {
        if (!active) return;
        if (deptRes.status === 'fulfilled') {
          setDepartments(deptRes.value.data?.data?.departments || []);
        }
        if (docRes.status === 'fulfilled') {
          setDoctors(docRes.value.data?.data?.doctors || []);
        }
        if (svcRes.status === 'fulfilled') {
          setServices(svcRes.value.data?.data?.services || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const displayedDepts = showAllDepts ? departments : departments.slice(0, 6);
  const featuredDoctors = doctors.slice(0, 4);
  const primaryPhone = hospital.telephone.split('/')[0]?.trim() || hospital.telephone;

  return (
    <PublicLayout>
      {/* ── 1. HERO SECTION ─────────────────────────────────────────────────── */}
      <HeroSection hospital={hospital} metrics={metrics} />

      {/* ── 2. QUICK ACCESS CARDS STRIP ─────────────────────────────────────── */}
      <section className="relative z-20 -mt-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/contact#emergency-info"
            className="bg-white rounded-2xl p-5 shadow-md border border-[#E2E8F0] flex items-start gap-3.5 hover:-translate-y-0.5 hover:border-[#DC2626]/40 transition"
          >
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-[#DC2626] flex items-center justify-center shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#123B5D] text-sm">Emergency Triage</h2>
              <p className="text-xs text-[#64748B] mt-0.5">24/7 immediate stabilization</p>
              <span className="mt-2 inline-block text-xs font-bold text-[#DC2626]">
                View Dispatch Info →
              </span>
            </div>
          </Link>

          <Link
            to="/book-appointment"
            className="bg-white rounded-2xl p-5 shadow-md border border-[#E2E8F0] flex items-start gap-3.5 hover:-translate-y-0.5 hover:border-[#0D9488]/40 transition"
          >
            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] text-[#0D9488] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#123B5D] text-sm">Doctor Appointment</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Request outpatient slot online</p>
              <span className="mt-2 inline-block text-xs font-bold text-[#0D9488]">
                Book Online →
              </span>
            </div>
          </Link>

          <Link
            to="/services"
            className="bg-white rounded-2xl p-5 shadow-md border border-[#E2E8F0] flex items-start gap-3.5 hover:-translate-y-0.5 hover:border-[#2563EB]/40 transition"
          >
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#123B5D] text-sm">Lab &amp; Pharmacy</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Diagnostics &amp; batch dispensing</p>
              <span className="mt-2 inline-block text-xs font-bold text-[#2563EB]">
                Explore Services →
              </span>
            </div>
          </Link>

          <Link
            to="/login"
            className="bg-white rounded-2xl p-5 shadow-md border border-[#E2E8F0] flex items-start gap-3.5 hover:-translate-y-0.5 hover:border-[#123B5D]/40 transition"
          >
            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] text-[#123B5D] flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#123B5D] text-sm">Patient &amp; Staff Portal</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Secure HMS login &amp; CBHI</p>
              <span className="mt-2 inline-block text-xs font-bold text-[#123B5D]">
                Sign In →
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* ── 3. ABOUT THE HOSPITAL ───────────────────────────────────────────── */}
      <section id="about" className="py-20 bg-white mt-12 border-y border-[#E2E8F0] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-3xl overflow-hidden border border-[#E2E8F0] shadow-lg bg-[#F4F7FA]">
                <img
                  src="/images/hospital.jpg.webp"
                  alt="Alem Ketema Enat General Hospital facility"
                  className="w-full h-80 sm:h-96 object-cover"
                />
                <div className="p-4 bg-[#123B5D] text-white flex items-center justify-between text-xs">
                  <span className="font-bold">{hospital.addressEn}</span>
                  <span className="text-[#5EEAD4] font-semibold">AKEH</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
                <Award className="w-3.5 h-3.5 text-[#0D9488]" />
                About Us
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
                About Alem Ketema Enat Hospital
              </h2>
              <p className="text-[#64748B] text-sm sm:text-base leading-relaxed">
                Serving families across Alem Ketema, Merhabete Woreda, and surrounding communities in North Shewa Zone, Alem Ketema Enat General Hospital provides integrated outpatient, inpatient, emergency, maternal, pediatric, laboratory, and pharmacy care.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="p-4 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0]">
                  <div className="font-bold text-xs uppercase tracking-wider text-[#0D9488]">Our Mission</div>
                  <p className="text-xs text-[#1E293B] mt-1.5 leading-relaxed">
                    Deliver safe, equitable, compassionate clinical services with transparent patient-first workflows.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0]">
                  <div className="font-bold text-xs uppercase tracking-wider text-[#0D9488]">Our Vision</div>
                  <p className="text-xs text-[#1E293B] mt-1.5 leading-relaxed">
                    Better Healthcare. Healthier Community. A trusted regional center of clinical safety.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0]">
                  <div className="font-bold text-xs uppercase tracking-wider text-[#0D9488]">Core Values</div>
                  <p className="text-xs text-[#1E293B] mt-1.5 leading-relaxed">
                    Clinical safety, dignity, teamwork, accountability, and community trust.
                  </p>
                </div>
              </div>

              {metrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {[
                    { label: 'Departments', val: metrics.departmentsCount, icon: Building2 },
                    { label: 'Medical Doctors', val: metrics.doctorsCount, icon: Stethoscope },
                    { label: 'Hospital Beds', val: metrics.bedsCount, icon: Users },
                    { label: 'Active Services', val: metrics.activeServicesCount, icon: CheckCircle2 },
                  ].map((item) => (
                    <div key={item.label} className="p-3.5 rounded-xl bg-[#EAF2F8]/70 border border-[#E2E8F0]">
                      <item.icon className="w-4 h-4 text-[#0D9488] mb-1" />
                      <div className="text-xl font-black text-[#123B5D]">{item.val}</div>
                      <div className="text-[11px] font-semibold text-[#64748B]">{item.label}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <Link
                  to="/about"
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#0D9488] hover:text-[#123B5D] transition"
                >
                  <span>Read Full Hospital Profile &amp; Governance</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. MEDICAL SERVICES SECTION ─────────────────────────────────────── */}
      <section id="services" className="py-20 bg-[#F4F7FA] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
                Clinical Capabilities
              </span>
              <h2 className="mt-2.5 text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
                Our Medical Services
              </h2>
              <p className="mt-1.5 text-sm text-[#64748B] max-w-2xl">
                Comprehensive care delivered through coordinated clinical workstations across outpatient, emergency, diagnostic, and pharmacy departments.
              </p>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-[#EAF2F8] border border-[#E2E8F0] px-4 py-2.5 text-xs font-bold text-[#123B5D] transition shrink-0"
            >
              <span>View All Services ({services.length || CORE_SERVICES_CATALOG.length})</span>
              <ChevronRight className="w-4 h-4 text-[#0D9488]" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CORE_SERVICES_CATALOG.map((svc) => (
              <div
                key={svc.title}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm hover:shadow-md hover:border-[#0D9488]/40 transition flex flex-col justify-between"
              >
                <div>
                  <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] text-[#0D9488] flex items-center justify-center mb-4">
                    <svc.icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-[#123B5D] text-base">{svc.title}</h3>
                  <p className="mt-2 text-xs text-[#64748B] leading-relaxed">{svc.desc}</p>
                </div>
                <div className="mt-5 pt-3 border-t border-[#E2E8F0]">
                  <Link
                    to="/services"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0D9488] hover:text-[#123B5D] transition"
                  >
                    <span>Learn More</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. CLINICAL DEPARTMENTS (FROM POSTGRESQL) ───────────────────────── */}
      <section id="departments" className="py-20 bg-white border-y border-[#E2E8F0] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
                <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
                Hospital Wings
              </span>
              <h2 className="mt-2.5 text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
                Hospital Clinical Departments
              </h2>
              <p className="mt-1.5 text-sm text-[#64748B] max-w-2xl">
                Operational medical departments currently configured in the Alem Ketema Enat Hospital registry.
              </p>
            </div>
            <Link
              to="/departments"
              className="inline-flex items-center gap-2 rounded-xl bg-[#123B5D] hover:bg-[#0D9488] text-white text-xs font-bold px-5 py-2.5 transition shrink-0"
            >
              <span>Full Department Directory</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] animate-pulse h-36" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] text-sm text-[#64748B]">
              Department directory is temporarily unavailable. Please visit our Reception desk or check back shortly.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {displayedDepts.map((dept) => {
                  const IconComponent = getDeptIcon(dept.name);
                  return (
                    <div
                      key={dept.id}
                      className="p-6 rounded-2xl bg-[#F4F7FA] border border-[#E2E8F0] hover:bg-white hover:border-[#0D9488]/40 hover:shadow-md transition flex flex-col justify-between"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-white border border-[#E2E8F0] text-[#0D9488] flex items-center justify-center shrink-0">
                          <IconComponent className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[#123B5D] text-base">{dept.name}</h3>
                          <p className="text-xs text-[#64748B] mt-1 line-clamp-2">
                            {dept.description || 'Clinical department operating within Alem Ketema Enat General Hospital.'}
                          </p>
                          {dept.head_doctor_name && (
                            <p className="text-[11px] text-[#1E293B] mt-2 font-medium">
                              Head: <span className="font-bold">{dept.head_doctor_name}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E2E8F0] font-semibold text-[#123B5D]">
                          {dept.doctor_count ?? 0} Physician{Number(dept.doctor_count) === 1 ? '' : 's'}
                        </span>
                        <Link
                          to={`/book-appointment?departmentId=${dept.id}`}
                          className="font-bold text-[#0D9488] hover:text-[#123B5D]"
                        >
                          View &amp; Book →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>

              {departments.length > 6 && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllDepts((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0D9488] text-xs font-bold text-[#123B5D] cursor-pointer"
                  >
                    <span>{showAllDepts ? 'Show Fewer Departments' : `View All ${departments.length} Departments`}</span>
                    <ChevronDown className={`w-4 h-4 text-[#0D9488] transition-transform ${showAllDepts ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ── 6. DOCTORS & MEDICAL STAFF (FROM POSTGRESQL) ────────────────────── */}
      <section id="doctors" className="py-20 bg-[#F4F7FA] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
                Medical Team
              </span>
              <h2 className="mt-2.5 text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
                Doctors &amp; Medical Staff
              </h2>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Registered physicians serving across Alem Ketema Enat General Hospital departments.
              </p>
            </div>
            <Link
              to="/our-doctors"
              className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-[#EAF2F8] border border-[#E2E8F0] px-4 py-2.5 text-xs font-bold text-[#123B5D] transition shrink-0"
            >
              <span>View Full Medical Directory ({doctors.length})</span>
              <ArrowRight className="w-4 h-4 text-[#0D9488]" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="rounded-2xl bg-white border border-[#E2E8F0] h-64 animate-pulse" />
              ))}
            </div>
          ) : featuredDoctors.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-white border border-[#E2E8F0] text-sm text-[#64748B]">
              Physician directory is currently being updated. Contact reception at {hospital.telephone} for clinic schedules.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredDoctors.map((doc) => {
                const initials = `${doc.first_name?.[0] || 'D'}${doc.last_name?.[0] || 'R'}`.toUpperCase();
                return (
                  <div
                    key={doc.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="w-14 h-14 rounded-2xl bg-[#123B5D] text-white font-black text-lg flex items-center justify-center shadow-sm">
                          {initials}
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          doc.is_available
                            ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            : 'bg-slate-100 text-[#64748B] border border-[#E2E8F0]'
                        }`}>
                          {doc.is_available ? 'Available' : 'On Schedule'}
                        </span>
                      </div>

                      <h3 className="font-bold text-[#123B5D] text-base">
                        Dr. {doc.first_name} {doc.last_name}
                      </h3>
                      <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
                        {doc.specialization || 'General Practice'}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        {doc.department_name || 'Clinical Department'}
                        {doc.experience_years ? ` • ${doc.experience_years} yrs exp.` : ''}
                      </p>
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E2E8F0]">
                      <Link
                        to={`/book-appointment?doctorId=${doc.id}${doc.department_id ? `&departmentId=${doc.department_id}` : ''}`}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EAF2F8] hover:bg-[#0D9488] text-[#123B5D] hover:text-white font-bold py-2.5 px-3 text-xs transition"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Book Appointment</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ── 7. PATIENT INFORMATION & HEALTH EDUCATION ───────────────────────── */}
      <PatientInformationSection />

      {/* ── 8. NEWS & PHOTO GALLERY SHOWCASE ────────────────────────────────── */}
      <section id="news" className="py-20 bg-[#F4F7FA] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
                Updates &amp; Media
              </span>
              <h2 className="mt-2.5 text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
                News, Announcements &amp; Gallery
              </h2>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Hospital announcements, public health education, and verified facility showcase.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/news"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0D9488] text-xs font-bold text-[#123B5D] transition"
              >
                <Newspaper className="w-4 h-4 text-[#0D9488]" />
                <span>All News &amp; Events</span>
              </Link>
              <Link
                to="/gallery"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#123B5D] hover:bg-[#0D9488] text-xs font-bold text-white transition"
              >
                <Camera className="w-4 h-4" />
                <span>Open Photo Gallery</span>
              </Link>
            </div>
          </div>

          <div id="gallery" className="grid grid-cols-1 md:grid-cols-3 gap-6 scroll-mt-24">
            <Link to="/news/1" className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between">
              <img src="/images/hospital.jpg.webp" alt="Alem Ketema Enat General Hospital Entrance" className="w-full h-48 object-cover" />
              <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">Hospital Upgrade</span>
                  <h3 className="font-bold text-[#123B5D] text-base mt-1">
                    Integrated Digital Triage &amp; Electronic Health Record Workflow
                  </h3>
                  <p className="text-xs text-[#64748B] mt-1.5 line-clamp-2">
                    Streamlined Reception, Triage, OPD, Laboratory, Pharmacy, and Cashier services for faster patient care.
                  </p>
                </div>
                <span className="text-xs font-bold text-[#0D9488] pt-3 inline-flex items-center gap-1">
                  Read More <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>

            <Link to="/news/4" className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm hover:shadow-md transition p-6 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#EAF2F8] text-[#123B5D]">
                  Community Health
                </span>
                <h3 className="font-bold text-[#123B5D] text-lg leading-snug">
                  Preventive Screening &amp; Maternal Health Awareness in Merhabete Woreda
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Community outreach campaigns providing blood pressure, diabetes screening, immunization guidance, and maternal referrals.
                </p>
              </div>
              <span className="text-xs font-bold text-[#0D9488] pt-4 inline-flex items-center gap-1">
                Read Full Article <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <div className="bg-[#123B5D] text-white rounded-2xl p-6 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5EEAD4]">
                  <HelpCircle className="w-3.5 h-3.5" /> Quick Questions
                </span>
                <div className="space-y-2">
                  {faqs.slice(0, 3).map((faq, idx) => (
                    <div key={faq.q} className="rounded-xl bg-white/10 border border-white/10">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                        className="w-full text-left p-3 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                      </button>
                      {openFaq === idx && (
                        <p className="px-3 pb-3 text-[11px] text-slate-200 leading-relaxed">{faq.a}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <Link to="/contact" className="mt-4 text-xs font-bold text-[#5EEAD4] hover:underline inline-flex items-center gap-1">
                Contact Hospital Desk <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 9. EMERGENCY & APPOINTMENT CTA BANNER ───────────────────────────── */}
      <section id="contact" className="py-16 bg-[#123B5D] text-white scroll-mt-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
            Need Medical Assistance or an Outpatient Appointment?
          </h2>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Our Emergency Triage unit operates 24/7. Call our hospital desk or submit an appointment request online.
          </p>
          <div className="flex flex-wrap gap-3.5 justify-center pt-2">
            <a
              href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2 rounded-2xl bg-white text-[#123B5D] font-extrabold px-6 py-3.5 text-sm shadow-md hover:bg-[#EAF2F8] transition"
            >
              <Phone className="w-4 h-4 text-[#DC2626]" />
              <span>Call: {primaryPhone}</span>
            </a>
            <Link
              to="/book-appointment"
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0D9488] hover:bg-[#14B8A6] text-white font-bold px-6 py-3.5 text-sm shadow-md transition"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Doctor Appointment</span>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};

export default HomePage;
