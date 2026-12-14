import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, X, Phone, Mail, MapPin, Search, ShieldCheck, Calendar
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { PublicHospitalProfile } from '../../hooks/usePublicHospitalData';

interface PublicNavbarProps {
  hospital: PublicHospitalProfile;
}

export const PUBLIC_NAV_LINKS = [
  { label: 'Home', id: 'home', href: '/home' },
  { label: 'About Us', id: 'about', href: '/about' },
  { label: 'Services', id: 'services', href: '/services' },
  { label: 'Departments', id: 'departments', href: '/departments' },
  { label: 'Doctors', id: 'doctors', href: '/our-doctors' },
  { label: 'News', id: 'news', href: '/news' },
  { label: 'Photo Gallery', id: 'gallery', href: '/gallery' },
  { label: 'Contact Us', id: 'contact', href: '/contact' },
];

const PublicNavbar: React.FC<PublicNavbarProps> = ({ hospital }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const location = useLocation();
  const navigate = useNavigate();
  const { language } = useLanguage();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const isHomePage = location.pathname === '/' || location.pathname === '/home';
    if (!isHomePage) return;

    const sectionIds = ['home', 'about', 'services', 'departments', 'doctors', 'news', 'gallery', 'contact'];
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 140;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const id = sectionIds[i];
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPosition) {
          setActiveSection(id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  const handleNavClick = (e: React.MouseEvent, link: typeof PUBLIC_NAV_LINKS[0]) => {
    const isHomePage = location.pathname === '/' || location.pathname === '/home';
    if (isHomePage && link.id !== 'home') {
      const el = document.getElementById(link.id);
      if (el) {
        e.preventDefault();
        setMenuOpen(false);
        const targetY = el.getBoundingClientRect().top + window.scrollY - 76;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
        setActiveSection(link.id);
        return;
      }
    }
    setMenuOpen(false);
    if (link.id === 'home' && isHomePage) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setActiveSection('home');
      return;
    }
    navigate(link.href);
  };

  const isLinkActive = (link: typeof PUBLIC_NAV_LINKS[0]) => {
    const isHomePage = location.pathname === '/' || location.pathname === '/home';
    if (isHomePage) return activeSection === link.id;
    return location.pathname === link.href || (link.href !== '/home' && location.pathname.startsWith(link.href));
  };

  const primaryPhone = hospital.telephone.split('/')[0]?.trim() || hospital.telephone;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    setSearchOpen(false);
    setQuery('');
  };

  return (
    <>
      {/* Top Hospital Utility Strip */}
      <div className="bg-[#123B5D] text-white text-[11px] py-2 hidden md:block border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <a href={`tel:${primaryPhone.replace(/\s+/g, '')}`} className="flex items-center gap-1.5 hover:text-[#5EEAD4] transition-colors whitespace-nowrap">
              <Phone className="w-3 h-3 text-[#5EEAD4]" />
              <span>{hospital.telephone}</span>
            </a>
            <a href={`mailto:${hospital.email}`} className="flex items-center gap-1.5 hover:text-[#5EEAD4] transition-colors whitespace-nowrap">
              <Mail className="w-3 h-3 text-[#5EEAD4]" />
              <span>{hospital.email}</span>
            </a>
            <span className="hidden lg:flex items-center gap-1.5 text-white/80 truncate">
              <MapPin className="w-3 h-3 text-[#5EEAD4] shrink-0" />
              <span className="truncate">{hospital.addressEn}</span>
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0 text-white/85">
            <span>{hospital.hours.outpatient}</span>
            <span className="text-white/30">|</span>
            <span className="font-semibold text-[#5EEAD4]">{hospital.hours.emergency}</span>
          </div>
        </div>
      </div>

      {/* Light Horizontal Main Navigation Bar */}
      <header
        className={`sticky top-0 z-50 transition-all duration-200 border-b ${
          scrolled
            ? 'bg-white/95 backdrop-blur-md border-[#E2E8F0] shadow-md'
            : 'bg-white border-[#E2E8F0] shadow-sm'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          {/* LEFT: Authentic Hospital Branding */}
          <Link to="/home" className="flex items-center gap-3 shrink-0 group">
            <img
              src="/images/hospital.jpg.webp"
              alt="Alem Ketema Enat General Hospital"
              className="w-10 h-10 rounded-xl object-cover border border-[#E2E8F0] shadow-sm group-hover:scale-105 transition-transform"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-extrabold text-[#123B5D] tracking-tight">
                  Alem Ketema Enat
                </span>
                <span className="hidden xl:inline-flex px-1.5 py-0.5 rounded bg-[#EAF2F8] text-[#123B5D] text-[10px] font-bold">
                  AKEH
                </span>
              </div>
              <span className="block text-[11px] font-semibold text-[#0D9488]">
                {language === 'am' ? hospital.nameAm : 'General Hospital'}
              </span>
            </div>
          </Link>

          {/* CENTER: Primary Horizontal Navigation */}
          <nav aria-label="Primary Hospital Navigation" className="hidden lg:flex items-center gap-1 xl:gap-2">
            {PUBLIC_NAV_LINKS.map((link) => {
              const active = isLinkActive(link);
              return (
                <a
                  key={link.id}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link)}
                  className={`px-2.5 py-2 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap relative ${
                    active
                      ? 'text-[#0D9488] bg-[#EAF2F8]/80 font-bold'
                      : 'text-[#1E293B] hover:text-[#0D9488] hover:bg-[#F4F7FA]'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute bottom-0.5 left-2.5 right-2.5 h-0.5 rounded-full bg-[#0D9488]" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* RIGHT: Quick Search + Book + Staff Login */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden md:block">
              {!searchOpen ? (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search hospital website"
                  title="Search doctors, departments, or services"
                  className="w-9 h-9 rounded-xl bg-[#F4F7FA] hover:bg-[#EAF2F8] border border-[#E2E8F0] text-[#123B5D] flex items-center justify-center transition cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
              ) : (
                <form onSubmit={handleSearchSubmit} className="flex items-center">
                  <input
                    autoFocus
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search services, doctors..."
                    className="w-48 xl:w-60 pl-3 pr-8 py-1.5 text-xs rounded-xl border border-[#0D9488] bg-[#F4F7FA] text-[#1E293B] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={() => { setSearchOpen(false); setQuery(''); }}
                    className="-ml-6 text-[#64748B] hover:text-[#1E293B] text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </form>
              )}
            </div>

            <Link
              to="/book-appointment"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF2F8] hover:bg-[#0D9488] text-[#123B5D] hover:text-white border border-[#E2E8F0] text-xs font-bold transition whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Book Visit</span>
            </Link>

            <Link
              to="/login"
              className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0D9488] text-white text-xs font-bold shadow-sm transition whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Staff Login</span>
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              className="lg:hidden w-10 h-10 rounded-xl bg-[#F4F7FA] hover:bg-[#EAF2F8] border border-[#E2E8F0] text-[#123B5D] flex items-center justify-center transition cursor-pointer"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {menuOpen && (
          <div className="lg:hidden bg-white border-t border-[#E2E8F0] px-4 py-4 space-y-2 shadow-lg">
            <form onSubmit={handleSearchSubmit} className="pb-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search doctors, departments, services..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-[#1E293B]"
                />
              </div>
            </form>

            <div className="grid grid-cols-2 gap-1.5">
              {PUBLIC_NAV_LINKS.map((link) => {
                const active = isLinkActive(link);
                return (
                  <a
                    key={link.id}
                    href={link.href}
                    onClick={(e) => handleNavClick(e, link)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                      active
                        ? 'bg-[#EAF2F8] text-[#0D9488] border border-[#0D9488]/30 font-bold'
                        : 'text-[#1E293B] hover:bg-[#F4F7FA]'
                    }`}
                  >
                    {link.label}
                  </a>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#E2E8F0] flex flex-col sm:flex-row gap-2">
              <Link
                to="/book-appointment"
                onClick={() => setMenuOpen(false)}
                className="flex-1 text-center py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold"
              >
                Book Doctor Appointment
              </Link>
              <Link
                to="/login"
                onClick={() => setMenuOpen(false)}
                className="flex-1 text-center py-2.5 rounded-xl bg-[#123B5D] hover:bg-[#0B1735] text-white text-xs font-bold"
              >
                Staff Login
              </Link>
            </div>
          </div>
        )}
      </header>
    </>
  );
};

export default PublicNavbar;
