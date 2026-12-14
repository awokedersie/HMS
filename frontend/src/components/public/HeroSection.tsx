import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, PhoneCall, ArrowRight, Stethoscope } from 'lucide-react';
import type { PublicHospitalMetrics, PublicHospitalProfile } from '../../hooks/usePublicHospitalData';

interface HeroSectionProps {
  hospital: PublicHospitalProfile;
  metrics: PublicHospitalMetrics | null;
}

const HeroSection: React.FC<HeroSectionProps> = ({ hospital, metrics }) => {
  const scrollToServices = () => {
    const el = document.getElementById('services');
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  return (
    <section
      id="home"
      className="relative bg-gradient-to-br from-[#050B1C] via-[#0B1735] to-[#123B5D] text-white overflow-hidden pt-12 pb-24 lg:pt-20 lg:pb-28 scroll-mt-24"
    >
      {/* Subtle architectural grid & ambient clinical glow */}
      <div className="absolute top-1/4 left-10 w-80 h-80 bg-[#2563EB]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-8 right-10 w-96 h-96 bg-[#0D9488]/20 rounded-full blur-3xl pointer-events-none" />
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '4rem 4rem'
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Column: Headline, Description & Primary CTAs */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            {/* Top Status Badge */}
            <div className="inline-flex items-center gap-2 rounded-full bg-[#0B1735]/90 border border-white/15 px-4 py-1.5 text-xs font-semibold backdrop-blur-md">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <span className="text-[#5EEAD4]">Emergency &amp; OPD Open 24/7</span>
              <span className="text-white/30">•</span>
              <span className="text-slate-200">{hospital.nameEn}</span>
            </div>

            {/* Main Headline with Teal-Blue-Purple Gradient Accent */}
            <h1 className="text-3xl sm:text-5xl lg:text-[56px] font-black tracking-tight leading-[1.12]">
              Advanced Care for{' '}
              <span className="bg-gradient-to-r from-[#14B8A6] via-[#60A5FA] to-[#818CF8] bg-clip-text text-transparent">
                Mothers, Children &amp; Families
              </span>
            </h1>

            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed mx-auto lg:mx-0">
              Alem Ketema Enat Hospital combines modern medical services with compassionate, patient-centered healthcare. Your family&apos;s well-being is our highest priority.
            </p>

            {/* Three Main Action Buttons */}
            <div className="flex flex-wrap gap-3.5 justify-center lg:justify-start pt-2">
              <Link
                to="/book-appointment"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#0D9488] hover:bg-[#14B8A6] text-white font-bold px-6 py-3.5 text-sm shadow-lg shadow-[#0D9488]/25 transition-all hover:scale-[1.02]"
              >
                <Calendar className="w-4 h-4" />
                <span>Book Doctor Appointment</span>
              </Link>

              <Link
                to="/contact#emergency-info"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#DC2626] hover:bg-[#E11D48] text-white font-bold px-6 py-3.5 text-sm shadow-lg shadow-[#DC2626]/25 transition-all hover:scale-[1.02]"
              >
                <PhoneCall className="w-4 h-4" />
                <span>24/7 Emergency Dispatch</span>
              </Link>

              <button
                type="button"
                onClick={scrollToServices}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/5 hover:bg-white/10 text-white font-semibold px-6 py-3.5 text-sm border border-white/20 transition cursor-pointer"
              >
                <span>Explore Services</span>
                <ArrowRight className="w-4 h-4 text-[#5EEAD4]" />
              </button>
            </div>

            {/* Verified PostgreSQL Hospital Telemetry */}
            {metrics && (
              <div className="pt-6 grid grid-cols-3 gap-4 border-t border-white/10 max-w-lg mx-auto lg:mx-0 text-left">
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white">{metrics.departmentsCount}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">Clinical Departments</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white">{metrics.doctorsCount}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">Registered Physicians</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white">{metrics.bedsCount}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">Inpatient Beds</div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Authentic Hospital Photograph */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div className="absolute -inset-2 rounded-[28px] bg-gradient-to-r from-[#0D9488] to-[#2563EB] opacity-25 blur-xl" />
              <div className="relative rounded-[24px] bg-[#0B1735] border border-white/15 p-2.5 shadow-2xl overflow-hidden">
                <img
                  src="/images/hospital.jpg.webp"
                  alt="Alem Ketema Enat General Hospital main building"
                  className="w-full h-80 sm:h-96 lg:h-[430px] object-cover rounded-[18px]"
                />
                {/* Floating Info Card */}
                <div className="absolute bottom-5 left-5 right-5 bg-[#050B1C]/90 backdrop-blur-md border border-white/15 rounded-2xl p-4 shadow-xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0D9488]/20 border border-[#14B8A6]/40 text-[#5EEAD4] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">Alem Ketema Enat Hospital</div>
                    <div className="text-xs text-slate-300 truncate">Full Emergency, Maternal &amp; Pediatric Services</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
