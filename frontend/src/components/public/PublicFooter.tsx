import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MapPin, Clock, ChevronRight, ShieldCheck, X } from 'lucide-react';
import type { PublicHospitalProfile } from '../../hooks/usePublicHospitalData';

interface PublicFooterProps {
  hospital: PublicHospitalProfile;
}

const PublicFooter: React.FC<PublicFooterProps> = ({ hospital }) => {
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | 'accessibility' | null>(null);
  const primaryPhone = hospital.telephone.split('/')[0]?.trim() || hospital.telephone;

  return (
    <>
      <footer className="bg-[#050B1C] text-slate-300 border-t border-[#123B5D]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Hospital Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/images/hospital.jpg.webp"
                alt="Alem Ketema Enat General Hospital"
                className="w-11 h-11 rounded-xl object-cover border border-white/15"
              />
              <div>
                <p className="font-bold text-white text-sm leading-snug">
                  Alem Ketema Enat General Hospital
                </p>
                <p className="text-[11px] text-[#5EEAD4] font-semibold">
                  {hospital.nameAm}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {hospital.tagline} Delivering compassionate outpatient, emergency triage, maternal, pediatric, diagnostic, and pharmacy care for Alem Ketema and Merhabete Woreda families.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#123B5D]/60 border border-[#0D9488]/40 text-[11px] font-semibold text-[#5EEAD4]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>AKEH Official Portal</span>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h3 className="text-white font-bold mb-4 text-xs uppercase tracking-wider">Quick Links</h3>
            <ul className="space-y-2.5 text-xs">
              {[
                { label: 'Home', to: '/home' },
                { label: 'About Us', to: '/about' },
                { label: 'Medical Services', to: '/services' },
                { label: 'Clinical Departments', to: '/departments' },
                { label: 'Doctors & Specialists', to: '/our-doctors' },
                { label: 'News & Announcements', to: '/news' },
                { label: 'Photo Gallery', to: '/gallery' },
              ].map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="text-slate-400 hover:text-[#5EEAD4] transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Patient Services */}
          <div>
            <h3 className="text-white font-bold mb-4 text-xs uppercase tracking-wider">Patient Services</h3>
            <ul className="space-y-2.5 text-xs">
              {[
                { label: 'Book Appointment Online', to: '/book-appointment' },
                { label: 'Patient Registration Guide', to: '/register' },
                { label: '24/7 Emergency Information', to: '/contact#emergency-info' },
                { label: 'Contact Hospital Desk', to: '/contact' },
                { label: 'Patient & Staff Portal Login', to: '/login' },
              ].map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="text-slate-400 hover:text-[#5EEAD4] transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Verified Contact Information */}
          <div>
            <h3 className="text-white font-bold mb-4 text-xs uppercase tracking-wider">Contact Information</h3>
            <ul className="space-y-3.5 text-xs text-slate-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <span>{hospital.addressEn}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <a href={`tel:${primaryPhone.replace(/\s+/g, '')}`} className="hover:text-white transition-colors">
                  {hospital.telephone}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <a href={`mailto:${hospital.email}`} className="hover:text-white transition-colors">
                  {hospital.email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <div>
                  <span className="block">{hospital.hours.outpatient}</span>
                  <span className="block text-[#5EEAD4] font-semibold mt-0.5">{hospital.hours.emergency}</span>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Accessibility Bar */}
        <div className="border-t border-white/10 bg-[#040816]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-400">
            <span>
              © {new Date().getFullYear()} Alem Ketema Enat General Hospital (AKEH). All rights reserved.
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => setPolicyModal('privacy')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => setPolicyModal('terms')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
                Terms &amp; Conditions
              </button>
              <button type="button" onClick={() => setPolicyModal('accessibility')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
                Accessibility
              </button>
            </div>
          </div>
        </div>
      </footer>

      {policyModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white text-[#1E293B] border border-[#E2E8F0] shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h4 className="font-bold text-base text-[#123B5D] capitalize">
                {policyModal === 'privacy' ? 'Patient Privacy Policy' : policyModal === 'terms' ? 'Hospital Terms & Conditions' : 'Website Accessibility Commitment'}
              </h4>
              <button type="button" onClick={() => setPolicyModal(null)} aria-label="Close" className="text-[#64748B] hover:text-[#123B5D] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              {policyModal === 'privacy'
                ? 'Alem Ketema Enat General Hospital strictly protects patient health data. Public appointment booking and inquiry forms never expose private medical records on public pages.'
                : policyModal === 'terms'
                ? 'Online appointment requests are scheduled by hospital reception according to specialist clinic hours. Emergency triage is provided 24/7 regardless of prior registration or payment.'
                : 'This hospital portal supports semantic keyboard navigation, clear text contrast, and responsive layouts across desktop, tablet, and mobile devices.'}
            </p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="px-4 py-2 rounded-xl bg-[#123B5D] text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PublicFooter;
