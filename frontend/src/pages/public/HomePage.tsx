import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import {
  Heart, Shield, Award, Users, Stethoscope,
  FlaskConical, Baby, Brain,
  ChevronRight, Star, Phone, Calendar,
  CheckCircle2, ArrowRight, Sparkles, Pill,
  HelpCircle, ChevronDown, PhoneCall, Camera, Newspaper, Building2
} from 'lucide-react';
import { useInView } from '../../hooks/useInView';

/* ── Local Offline-Safe Image Assets ───────────────────────────────────────── */
const IMGS = {
  hero:      '/images/hms-login-hero.jpg',
  maternity: '/images/service-maternity.jpg',
  pediatrics:'/images/service-pediatrics.jpg',
  surgery:   '/images/service-surgery.jpg',
  lab:       '/images/service-lab.jpg',
  building:  '/images/hms-login-hero.jpg',
  icu:       '/images/service-neurology.jpg',
  pharmacy:  '/images/service-pharmacy.jpg',
};

function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const { ref, inView } = useInView();
  return (
    <div
      ref={ref as React.RefObject<HTMLDivElement>}
      className={`transition-all duration-700 ${inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

const getDeptIconAndColor = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('matern') || n.includes('gyneco') || n.includes('women')) {
    return { icon: Baby, color: 'text-pink-600 bg-pink-50 dark:bg-pink-900/30' };
  }
  if (n.includes('pediatr') || n.includes('child')) {
    return { icon: Heart, color: 'text-rose-600 bg-rose-50 dark:bg-rose-900/30' };
  }
  if (n.includes('cardio') || n.includes('heart')) {
    return { icon: Heart, color: 'text-red-600 bg-red-50 dark:bg-red-900/30' };
  }
  if (n.includes('neuro') || n.includes('brain')) {
    return { icon: Brain, color: 'text-purple-600 bg-purple-50 dark:bg-purple-900/30' };
  }
  if (n.includes('ortho') || n.includes('surg') || n.includes('bone')) {
    return { icon: Shield, color: 'text-orange-600 bg-orange-50 dark:bg-orange-900/30' };
  }
  if (n.includes('radio') || n.includes('imag') || n.includes('x-ray')) {
    return { icon: Camera, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30' };
  }
  if (n.includes('lab') || n.includes('patho')) {
    return { icon: FlaskConical, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30' };
  }
  if (n.includes('pharm')) {
    return { icon: Pill, color: 'text-primary bg-primary/10 dark:bg-blue-900/30' };
  }
  return { icon: Building2, color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/30' };
};

const services = [
  { icon: Baby, title: 'Maternity & Childbirth', desc: 'Comprehensive prenatal, painless labor, high-risk delivery and postnatal care.', color: 'bg-pink-500/10 text-pink-600 dark:text-pink-400', img: IMGS.maternity, badge: 'Popular' },
  { icon: Heart, title: 'Pediatrics & NICU', desc: 'Specialized newborn ICU and comprehensive child health treatments.', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400', img: IMGS.pediatrics, badge: 'Specialized' },
  { icon: Stethoscope, title: 'General & Laparoscopic Surgery', desc: 'Minimally invasive surgeries with rapid recovery times.', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', img: IMGS.surgery, badge: 'Advanced' },
  { icon: FlaskConical, title: 'Diagnostic Laboratory', desc: 'Automated blood analysis, pathology, and instant report generation.', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', img: IMGS.lab, badge: '24/7 Open' },
  { icon: Brain, title: 'Neurology & Brain Health', desc: 'Specialized consultations for headaches, stroke prevention & nerve disorders.', color: 'bg-purple-500/10 text-purple-600 dark:text-purple-400', img: IMGS.icu, badge: 'Expert' },
  { icon: Pill, title: '24/7 Hospital Pharmacy', desc: 'Authentic medications, prescriptions, and emergency medicine supplies.', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', img: IMGS.pharmacy, badge: 'Full Stock' },
];

const stats = [
  { value: '35+', label: 'Years of Excellence', icon: Award, sub: 'Established legacy' },
  { value: '50,000+', label: 'Patients Served', icon: Users, sub: 'Happy families' },
  { value: '80+', label: 'Specialist Doctors', icon: Stethoscope, sub: 'Expert medical staff' },
  { value: '200+', label: 'Modern Hospital Beds', icon: Shield, sub: 'ICU & Private wards' },
];

const testimonials = [
  { name: 'Tigist Alemu', role: 'Mother of 2', img: '/images/profile-samples/doctor-2.jpg', text: 'The maternity ward staff at Alem Ketema Enat Hospital were incredibly supportive. I felt safe and cared for during my entire delivery.', stars: 5, date: '2 weeks ago' },
  { name: 'Dr. Kebede Worku', role: 'Physician Practitioner', img: '/images/profile-samples/doctor-1.jpg', text: 'Alem Ketema Enat Hospital consistently demonstrates outstanding care in maternal-fetal medicine. I refer my patients to them with total confidence.', stars: 5, date: '1 month ago' },
  { name: 'Meron Tadesse', role: 'Patient', img: '/images/profile-samples/doctor-4.jpg', text: 'From the front desk registration to the laboratory and pharmacy, every staff member was polite, professional, and efficient.', stars: 5, date: '3 weeks ago' },
];

const faqs = [
  { q: 'What are the hospital emergency and intake hours?', a: 'Our Emergency Unit, Neonatal ICU, Operating Theatres, and Laboratory are open 24 hours a day, 7 days a week, 365 days a year.' },
  { q: 'How can I book an appointment with a specialist doctor?', a: 'You can book an appointment online via our website, call our desk directly at +251 11 123 4567, or visit our Reception Desk in person.' },
  { q: 'Does Alem Ketema Enat Hospital accept health insurance?', a: 'Yes! We partner with major national and private health insurance providers as well as Telebirr and digital payment systems.' },
  { q: 'What services are offered in the Maternity Department?', a: 'We offer full prenatal checkups, high-risk pregnancy monitoring, painless labor facilities, C-section surgical suites, and 24/7 NICU support.' },
];

const HomePage: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [showAllDepts, setShowAllDepts] = useState(false);
  const [publicDoctors, setPublicDoctors] = useState<any[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);

  useEffect(() => {
    api.get('/departments')
      .then(res => {
        const list = res.data.data?.departments || res.data.data || [];
        setDepartments(Array.isArray(list) ? list : []);
      })
      .catch(err => {
        console.error('Failed to load departments from DB:', err);
        setDepartments([]);
      })
      .finally(() => setLoadingDepts(false));

    api.get('/doctors/public')
      .then(res => {
        const list = res.data.data?.doctors || res.data.data || [];
        setPublicDoctors(Array.isArray(list) ? list : []);
      })
      .catch(err => {
        console.error('Failed to load doctors from DB:', err);
        setPublicDoctors([]);
      })
      .finally(() => setLoadingDoctors(false));
  }, []);

  return (
    <PublicLayout>
      {/* ── HERO SECTION (Light Healthcare Blue Harmony) ────────────────────────── */}
      <section id="home" className="relative bg-gradient-to-br from-blue-50 via-background to-blue-100/75 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-foreground overflow-hidden pt-12 pb-24 lg:pt-20 lg:pb-32 scroll-mt-24 border-b border-blue-100/80 dark:border-slate-800">
        {/* Soft Healthcare Blue Background Orbs & Grid */}
        <div className="absolute top-1/4 left-10 w-96 h-96 bg-primary/15 dark:bg-primary/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-blue-300/25 dark:bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(49,92,196,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(49,92,196,0.06)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-60 pointer-events-none" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            
            {/* Left Column: Hero Text */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              
              {/* Emergency Status Pill */}
              <div className="inline-flex items-center gap-2 rounded-full bg-card/90 dark:bg-slate-800/80 border border-blue-200/80 dark:border-slate-700/80 px-4 py-1.5 text-xs font-semibold shadow-2xs backdrop-blur-md">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">Emergency & OPD Open 24/7</span>
                <span className="text-muted-foreground">•</span>
                <span className="text-foreground/80">Alem Ketema Enat Hospital</span>
              </div>

              {/* Title */}
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1] text-blue-950 dark:text-white">
                Advanced Care for <br className="hidden sm:inline" />
                <span className="text-primary dark:text-blue-400">
                  Mothers, Children & Families
                </span>
              </h1>

              <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed mx-auto lg:mx-0">
                Alem Ketema Enat Hospital combines state-of-the-art medical technology with compassionate, patient-centered healthcare. Your family’s well-being is our highest priority.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-4 justify-center lg:justify-start pt-2">
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-primary hover:bg-blue-700 text-primary-foreground font-bold px-7 py-4 text-sm shadow-xl shadow-primary/25 transition-all hover:scale-105"
                >
                  <Calendar className="w-4 h-4" />
                  Book Doctor Appointment
                </Link>

                <a
                  href="tel:+251111234567"
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold px-6 py-4 text-sm shadow-lg shadow-rose-600/20 transition-all hover:scale-105"
                >
                  <PhoneCall className="w-4 h-4" />
                  24/7 Emergency Dispatch
                </a>

                <Link
                  to="/services"
                  className="inline-flex items-center gap-2 rounded-2xl bg-card hover:bg-secondary text-foreground font-semibold px-6 py-4 text-sm border border-border shadow-xs transition"
                >
                  Explore Services <ArrowRight className="w-4 h-4 text-primary" />
                </Link>
              </div>

              {/* Trust Features Badges */}
              <div className="pt-6 grid grid-cols-3 gap-4 border-t border-blue-200/70 dark:border-slate-800 max-w-lg mx-auto lg:mx-0 text-left">
                <div>
                  <div className="text-xl font-extrabold text-blue-950 dark:text-white">35+ Years</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Trusted Experience</div>
                </div>
                <div>
                  <div className="text-xl font-extrabold text-blue-950 dark:text-white">50k+ Patients</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Satisfied Families</div>
                </div>
                <div>
                  <div className="text-xl font-extrabold text-blue-950 dark:text-white">99.8%</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Care Satisfaction</div>
                </div>
              </div>
            </div>

            {/* Right Column: Hero Visual Container */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md lg:max-w-none">
                {/* Decorative Frame */}
                <div className="absolute -inset-2 rounded-3xl bg-gradient-to-r from-primary/35 to-blue-400/35 opacity-55 blur-xl"></div>
                
                <div className="relative rounded-3xl bg-card border border-blue-100 dark:border-slate-800 p-3 shadow-2xl overflow-hidden">
                  <img
                    src={IMGS.building}
                    alt="Alem Ketema Enat Hospital"
                    className="w-full h-96 lg:h-[440px] object-cover object-[28%_45%] rounded-2xl"
                  />
                  
                  {/* Floating Badge 1: Emergency */}
                  <div className="absolute bottom-6 left-6 right-6 bg-card/95 dark:bg-slate-900/90 backdrop-blur-md border border-border rounded-2xl p-4 shadow-xl flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Alem Ketema Enat Hospital</div>
                      <div className="text-xs text-muted-foreground">Full Emergency, Maternal & Pediatric Wing</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── QUICK ACCESS STRIP ─────────────────────────────────────────────────── */}
      <section className="relative z-20 -mt-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-xl border border-slate-200 dark:border-slate-700 flex items-start gap-4 transition hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
              <PhoneCall className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Emergency Intake</h3>
              <p className="text-xs text-slate-500 mt-1">24/7 Ambulance & Trauma Unit</p>
              <a href="tel:+251111234567" className="mt-2 inline-block text-xs font-bold text-rose-600 hover:underline">
                Call: +251 11 123 4567 →
              </a>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-xl border border-slate-200 dark:border-slate-700 flex items-start gap-4 transition hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-primary/10 dark:bg-blue-950/60 text-primary dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Doctor Consultation</h3>
              <p className="text-xs text-slate-500 mt-1">Book online or walk-in</p>
              <Link to="/contact" className="mt-2 inline-block text-xs font-bold text-primary hover:underline">
                Schedule Visit →
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-xl border border-slate-200 dark:border-slate-700 flex items-start gap-4 transition hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <FlaskConical className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Lab & Diagnostics</h3>
              <p className="text-xs text-slate-500 mt-1">Automated Pathology & Imaging</p>
              <Link to="/services" className="mt-2 inline-block text-xs font-bold text-blue-600 hover:underline">
                View Lab Tests →
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-xl border border-slate-200 dark:border-slate-700 flex items-start gap-4 transition hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Insurance & Billing</h3>
              <p className="text-xs text-slate-500 mt-1">Cashless & Telebirr payments</p>
              <Link to="/login" className="mt-2 inline-block text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline">
                Patient Portal →
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* ── STATS SECTION ───────────────────────────────────────────────────────── */}
      <section id="about" className="py-20 bg-white dark:bg-slate-900 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            <div className="lg:col-span-5 space-y-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 dark:bg-blue-950 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-primary dark:text-blue-300">
                <Sparkles className="w-3.5 h-3.5" /> About Us • Why Choose Alem Ketema Enat
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                Modern Healthcare Delivered With Heart & Precision.
              </h2>
              <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                We blend advanced clinical equipment with a warm, patient-first approach. Whether welcoming a new child, receiving surgical care, or managing health needs, families receive top-tier medical attention.
              </p>

              <div className="grid grid-cols-2 gap-4 pt-2">
                {[
                  { title: '24/7 Emergency', desc: 'Instant ER & Ambulance response' },
                  { title: 'Expert Specialists', desc: 'Board certified practitioners' },
                  { title: 'Modern Surgery Suites', desc: 'Sterile operating theatres' },
                  { title: 'Digital Health Records', desc: 'Secure & confidential EMR' },
                ].map((item) => (
                  <div key={item.title} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-xs">
                      <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 pl-6">{item.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-2 gap-4">
                {stats.map((s, idx) => (
                  <Reveal key={s.label} delay={idx * 100}>
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/70 dark:from-slate-800 dark:to-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition">
                      <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center mb-3 shadow-sm shadow-primary/25">
                        <s.icon className="w-5 h-5" />
                      </div>
                      <div className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">{s.value}</div>
                      <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">{s.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{s.sub}</div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── SPECIALIZED SERVICES ─────────────────────────────────────────────────── */}
      <section id="services" className="py-20 bg-slate-50 dark:bg-slate-950 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 dark:bg-blue-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Clinical Excellence
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              Specialized Medical Services
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base">
              Providing holistic, high-quality medical services for mothers, children, and every stage of family health.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {services.map((item, index) => (
              <Reveal key={item.title} delay={index * 80}>
                <div className="group rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col h-full hover:-translate-y-1">
                  
                  <div className="relative h-52 overflow-hidden">
                    <img src={item.img} alt={item.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-900/80 text-white backdrop-blur-md">
                      {item.badge}
                    </span>
                  </div>

                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${item.color}`}>
                        <item.icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-base">{item.title}</h3>
                    </div>

                    <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                      {item.desc}
                    </p>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                      <Link to="/services" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
                        View Department Details <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                      <Link to="/contact" className="text-[11px] font-semibold text-slate-500 hover:text-slate-800">
                        Book Doctor
                      </Link>
                    </div>
                  </div>

                </div>
              </Reveal>
            ))}
          </div>

        </div>
      </section>

      {/* ── CLINICAL DEPARTMENTS ─────────────────────────────────────────────────── */}
      <section id="departments" className="py-20 bg-slate-100 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 dark:bg-blue-950 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-primary dark:text-blue-300">
              <Building2 className="w-3.5 h-3.5" /> Hospital Infrastructure
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              Hospital Clinical Departments
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base">
              Dedicated medical wings staffed by specialized physicians, inpatient beds, and monitored recovery units.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {loadingDepts ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs animate-pulse flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-700 flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                    <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/2" />
                    <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/3 pt-1" />
                  </div>
                </div>
              ))
            ) : (
              (() => {
                const priorityOrder = ['emergency', 'general medicine', 'cardiology', 'gynecology', 'pediatrics', 'orthopedics', 'neurology', 'radiology'];
                const sortedDepts = [...departments].sort((a, b) => {
                  const aName = (a.name || '').toLowerCase();
                  const bName = (b.name || '').toLowerCase();
                  const aPri = priorityOrder.findIndex(p => aName.includes(p));
                  const bPri = priorityOrder.findIndex(p => bName.includes(p));
                  if (aPri !== -1 && bPri !== -1) return aPri - bPri;
                  if (aPri !== -1) return -1;
                  if (bPri !== -1) return 1;
                  return (parseInt(b.doctor_count) || 0) - (parseInt(a.doctor_count) || 0);
                });

                const deptsToDisplay = showAllDepts ? sortedDepts : sortedDepts.slice(0, 6);

                if (deptsToDisplay.length === 0) {
                  return (
                    <div className="col-span-full rounded-2xl bg-card border border-border p-10 text-center text-sm text-muted-foreground">
                      No departments are currently published.
                    </div>
                  );
                }

                return deptsToDisplay.map((dept, idx) => {
                  const meta = getDeptIconAndColor(dept.name);
                  const IconComponent = meta.icon;
                  const iconColor = meta.color;
                  const head = dept.head_doctor_name || 'Department Specialist';
                  const docCount = `${dept.doctor_count ?? 0} Doctor${parseInt(dept.doctor_count) === 1 ? '' : 's'} on duty`;

                  return (
                    <Reveal key={dept.id || dept.name} delay={idx * 50}>
                      <div className="p-6 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs hover:shadow-md transition flex flex-col justify-between h-full group">
                        <div className="flex items-start gap-4">
                          <div className={`p-3 rounded-xl flex-shrink-0 ${iconColor} group-hover:scale-105 transition-transform`}>
                            <IconComponent className="w-6 h-6" />
                          </div>
                          <div className="flex-1">
                            <h3 className="font-bold text-slate-900 dark:text-white text-base leading-snug group-hover:text-primary transition-colors">
                              {dept.name}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {dept.description || 'Specialized clinical wing equipped with modern medical technology and inpatient care.'}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                              Head: <strong className="text-slate-700 dark:text-slate-300">{head}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                            {docCount}
                          </span>
                          <Link to="/contact" className="text-[11px] font-semibold text-primary hover:underline">
                            Consult Wing →
                          </Link>
                        </div>
                      </div>
                    </Reveal>
                  );
                });
              })()
            )}
          </div>

          {/* Action links / Show More toggle */}
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            {departments.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllDepts(!showAllDepts)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-primary text-xs font-bold text-slate-800 dark:text-slate-200 transition shadow-xs cursor-pointer"
              >
                <span>{showAllDepts ? 'Show Fewer Departments' : `View More Departments (${departments.length})`}</span>
                <ChevronDown className={`w-4 h-4 text-primary transition-transform ${showAllDepts ? 'rotate-180' : ''}`} />
              </button>
            )}
            <Link
              to="/departments"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary hover:bg-blue-700 text-primary-foreground text-xs font-bold shadow-md shadow-primary/25 transition"
            >
              <span>Full Department Directory</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── MEET OUR DOCTORS ────────────────────────────────────────────────────── */}
      <section id="doctors" className="py-20 bg-white dark:bg-slate-900 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-14">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 dark:bg-blue-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary dark:text-blue-300">
                Medical Team
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Our Specialist Doctors
              </h2>
            </div>
            <Link
              to="/our-doctors"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
            >
              View Full Medical Directory <ArrowRight className="w-4 h-4 text-primary" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {loadingDoctors ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm animate-pulse">
                  <div className="h-56 bg-secondary" />
                  <div className="p-5 space-y-2.5">
                    <div className="h-4 bg-secondary rounded w-3/4" />
                    <div className="h-3 bg-secondary rounded w-1/2" />
                    <div className="h-8 bg-secondary rounded-xl w-full mt-3" />
                  </div>
                </div>
              ))
            ) : publicDoctors.length === 0 ? (
              <div className="col-span-full rounded-2xl bg-card border border-border p-10 text-center text-sm text-muted-foreground">
                No specialist doctors are currently listed.
              </div>
            ) : (
              publicDoctors.slice(0, 8).map((doc, idx) => {
                const fullName = `Dr. ${doc.first_name || ''} ${doc.last_name || ''}`.trim();
                const initials = `${(doc.first_name || 'D')[0]}${(doc.last_name || '')[0] || ''}`.toUpperCase();
                const photoSrc = doc.has_profile_photo ? `${api.defaults.baseURL}/doctors/public/${doc.id}/photo` : null;
                return (
                  <Reveal key={doc.id || fullName} delay={idx * 90}>
                    <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-lg transition h-full flex flex-col justify-between">
                      <div className="relative h-56 bg-primary/10 flex items-center justify-center overflow-hidden">
                        {photoSrc ? (
                          <img src={photoSrc} alt={fullName} className="w-full h-full object-cover object-top" />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-primary">
                            <div className="w-20 h-20 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center font-black text-2xl shadow-md">
                              {initials}
                            </div>
                          </div>
                        )}
                        <span className={`absolute top-3 left-3 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm ${
                          doc.is_available !== false ? 'bg-emerald-600' : 'bg-slate-600'
                        }`}>
                          {doc.is_available !== false ? 'Available Today' : 'On Schedule'}
                        </span>
                      </div>

                      <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-bold text-foreground text-base">{fullName}</h3>
                          <p className="text-xs font-semibold text-primary">{doc.specialization || doc.department_name || 'Medical Specialist'}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {doc.experience_years ? `${doc.experience_years} Years Experience` : (doc.qualification || doc.department_name || 'Hospital Physician')}
                          </p>
                        </div>

                        <div className="pt-3">
                          <Link
                            to={`/contact?doctor=${encodeURIComponent(fullName)}`}
                            className="w-full inline-flex items-center justify-center rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground font-bold py-2 px-3 text-xs transition"
                          >
                            Book Consultation
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                );
              })
            )}
          </div>

        </div>
      </section>

      {/* ── PATIENT TESTIMONIALS ────────────────────────────────────────────────── */}
      <section className="py-20 bg-gradient-to-b from-blue-50/75 to-background dark:from-slate-950 dark:to-slate-900 border-y border-blue-100/70 dark:border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10">
          
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 dark:bg-slate-800 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary dark:text-blue-400">
              Verified Reviews
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-blue-950 dark:text-white tracking-tight">
              What Families Say About Our Care
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.map((t, idx) => (
              <Reveal key={t.name} delay={idx * 100}>
                <div className="p-6 rounded-3xl bg-card border border-border shadow-md flex flex-col justify-between h-full space-y-4">
                  
                  <div className="space-y-3">
                    <div className="flex items-center gap-1 text-amber-400">
                      {[...Array(t.stars)].map((_, i) => <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />)}
                    </div>
                    <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed italic">
                      "{t.text}"
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-3 border-t border-border">
                    <img src={t.img} alt={t.name} className="w-10 h-10 rounded-full object-cover border border-border" />
                    <div>
                      <div className="font-bold text-foreground text-xs">{t.name}</div>
                      <div className="text-[11px] text-muted-foreground">{t.role} • {t.date}</div>
                    </div>
                  </div>

                </div>
              </Reveal>
            ))}
          </div>

        </div>
      </section>

      {/* ── FREQUENTLY ASKED QUESTIONS (FAQ) ────────────────────────────────────── */}
      <section className="py-20 bg-white dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          
          <div className="text-center mb-14 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 dark:bg-blue-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              <HelpCircle className="w-3.5 h-3.5" /> FAQ
            </span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">Quick answers about our hospital services, appointments, and emergency procedures.</p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden transition"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full text-left p-5 flex items-center justify-between font-bold text-slate-900 dark:text-white text-sm"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`w-4 h-4 text-primary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200/60 dark:border-slate-700/60 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* ── FEATURED NEWS & PHOTO GALLERY SHOWCASE ────────────────────────────────── */}
      <section id="news" className="py-20 bg-slate-100 dark:bg-slate-950 transition-colors border-t border-slate-200 dark:border-slate-800 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 space-y-12">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-primary/10 text-primary dark:text-blue-400 border border-primary/20 mb-3">
                <Sparkles className="w-3.5 h-3.5" /> Media & Community Showcase
              </span>
              <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                Hospital News & Photo Gallery
              </h2>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 mt-1 font-medium max-w-xl">
                Real-time press releases, clinical upgrades, and visual tours of Alem Ketema Enat General Hospital facilities in North Shewa Zone.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/news"
                className="px-5 py-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-primary text-xs font-extrabold text-slate-900 dark:text-white transition flex items-center gap-1.5 shadow-sm"
              >
                <Newspaper className="w-4 h-4 text-primary" /> Read Newsroom <ChevronRight className="w-4 h-4" />
              </Link>
              <Link
                to="/gallery"
                className="px-5 py-2.5 rounded-2xl bg-primary hover:bg-blue-700 text-xs font-extrabold text-primary-foreground transition flex items-center gap-1.5 shadow-lg shadow-primary/25"
              >
                <Camera className="w-4 h-4" /> View Full Gallery <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div id="gallery" className="grid grid-cols-1 md:grid-cols-3 gap-6 scroll-mt-24">
            {/* Gallery Card 1 */}
            <Link to="/gallery" className="group relative rounded-3xl overflow-hidden shadow-xl bg-slate-950 h-72 border border-slate-700">
              <img src="/images/hospital.jpg.webp" alt="Main Hospital Campus" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-black/60 backdrop-blur-md text-blue-300 border border-blue-400/40">
                Main Campus Tour
              </div>
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <h3 className="text-base font-extrabold leading-tight">24/7 Emergency Triage & Entrance</h3>
                <p className="text-xs text-slate-300 mt-1 font-medium">Alem Ketema, Merhabete Woreda</p>
              </div>
            </Link>

            {/* Gallery Card 2 */}
            <Link to="/gallery" className="group relative rounded-3xl overflow-hidden shadow-xl bg-slate-950 h-72 border border-slate-700">
              <img src={IMGS.maternity} alt="Maternal Ward" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-black/60 backdrop-blur-md text-pink-300 border border-pink-400/40">
                Maternal Care
              </div>
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <h3 className="text-base font-extrabold leading-tight">Maternal Delivery Suite & NICU</h3>
                <p className="text-xs text-slate-300 mt-1 font-medium">15 Neonatal Incubators & Obstetric Care</p>
              </div>
            </Link>

            {/* Gallery Card 3 - News Teaser */}
            <Link to="/news" className="group relative rounded-3xl overflow-hidden shadow-xl bg-gradient-to-br from-slate-900 to-blue-950 h-72 p-6 flex flex-col justify-between border border-blue-500/30">
              <div className="space-y-3">
                <span className="inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  Latest Announcement
                </span>
                <h3 className="text-lg font-black text-white group-hover:text-blue-400 transition-colors leading-snug">
                  24/7 EHR System & Dynamic Telebirr Payment Integration Live
                </h3>
                <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed font-medium">
                  Alem Ketema Enat Hospital cashier POS counters now support dynamic QR Telebirr and CBE Birr instant transfers.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-black text-blue-400 group-hover:translate-x-1 transition-transform">
                Read Press Release <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          </div>

        </div>
      </section>

      {/* ── EMERGENCY CONTACT BANNER ────────────────────────────────────────────── */}
      <section id="contact" className="py-16 bg-gradient-to-r from-blue-700 via-primary to-blue-800 text-white shadow-2xl scroll-mt-24">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
            Need Immediate Medical Assistance or Appointment?
          </h2>
          <p className="text-blue-100 text-sm sm:text-base max-w-2xl mx-auto">
            Our medical staff and emergency triage team are available 24/7. Walk in or call our hotline right away.
          </p>
          
          <div className="flex flex-wrap gap-4 justify-center pt-2">
            <a
              href="tel:+251111234567"
              className="inline-flex items-center gap-2 rounded-2xl bg-white text-blue-700 font-extrabold px-8 py-4 text-sm shadow-xl hover:bg-blue-50 transition"
            >
              <Phone className="w-4 h-4" /> Call Hotline: +251 11 123 4567
            </a>

            <Link
              to="/contact"
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900/40 hover:bg-slate-900/60 text-white font-bold px-8 py-4 text-sm border border-white/20 transition"
            >
              <Calendar className="w-4 h-4" /> Schedule Visit Online
            </Link>
          </div>
        </div>
      </section>

    </PublicLayout>
  );
};

export default HomePage;
