import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, X, Phone, Mail, MapPin,
  Facebook, Twitter, Instagram, Linkedin, ChevronRight, Search
} from 'lucide-react';
import AIChatbot from './AIChatbot';
import { useLanguage } from '../contexts/LanguageContext';

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    if (!location.hash) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname]);

  // Smooth scroll to hash on landing
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const timer = setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          const navHeight = 72;
          const targetY = el.getBoundingClientRect().top + window.scrollY - navHeight;
          window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
          setActiveSection(id);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [location.pathname, location.hash]);

  // Scrollspy to highlight active section on Home page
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

  const { t } = useLanguage();

  const navLinks = [
    { label: t('nav.home'), id: 'home', href: '/home' },
    { label: t('nav.about'), id: 'about', href: '/about' },
    { label: t('nav.services'), id: 'services', href: '/services' },
    { label: t('nav.departments'), id: 'departments', href: '/departments' },
    { label: t('nav.doctors'), id: 'doctors', href: '/our-doctors' },
    { label: t('nav.news'), id: 'news', href: '/news' },
    { label: t('nav.gallery'), id: 'gallery', href: '/gallery' },
    { label: t('nav.contact'), id: 'contact', href: '/contact' },
  ];

  const handleNavClick = (e: React.MouseEvent, link: typeof navLinks[0]) => {
    e.preventDefault();
    setMenuOpen(false);
    const isHomePage = location.pathname === '/' || location.pathname === '/home';

    if (isHomePage) {
      if (link.id === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.history.replaceState(null, '', window.location.pathname);
        setActiveSection('home');
        return;
      }
      const el = document.getElementById(link.id);
      if (el) {
        const navHeight = 72;
        const targetY = el.getBoundingClientRect().top + window.scrollY - navHeight;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
        window.history.replaceState(null, '', `#${link.id}`);
        setActiveSection(link.id);
      }
    } else {
      navigate(`/home#${link.id}`);
    }
  };

  const isLinkActive = (link: typeof navLinks[0]) => {
    const isHomePage = location.pathname === '/' || location.pathname === '/home';
    if (isHomePage) {
      return activeSection === link.id;
    }
    return location.pathname === link.href;
  };

  // Search box component — lightweight client-side search over public pages
  function SearchBox() {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<{ label: string; href: string }[]>([]);

    const searchable = [
      ...navLinks,
      { label: t('nav.news'), href: '/news' },
      { label: t('nav.gallery'), href: '/gallery' },
      { label: t('nav.contact'), href: '/contact' },
      { label: t('nav.login'), href: '/login' },
    ];

    useEffect(() => {
      if (!open) {
        setQuery('');
        setResults([]);
      }
    }, [open]);

    useEffect(() => {
      const q = query.trim().toLowerCase();
      if (!q) return setResults([]);
      const res = searchable.filter(s => s.label.toLowerCase().includes(q));
      setResults(res.slice(0, 6));
    }, [query]);

    const onSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (results.length > 0) {
        navigate(results[0].href);
      } else if (query.trim()) {
        navigate(`/search?q=${encodeURIComponent(query.trim())}`);
      }
      setOpen(false);
    };

    return (
      <div className="relative">
        {!open ? (
          <button onClick={() => setOpen(true)} className="hidden md:inline-flex items-center gap-2 text-sm text-gray-300 hover:text-white">
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <form onSubmit={onSubmit} className="relative">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search site..."
              className="w-64 md:w-80 pl-3 pr-10 py-2 rounded-md bg-white text-gray-900 text-sm shadow-sm"
            />
            <button type="button" onClick={() => { setOpen(false); setQuery(''); }} className="absolute right-0 top-0 mt-2 mr-2 text-gray-500 hover:text-gray-700">✕</button>

            {results.length > 0 && (
              <div className="absolute left-0 mt-10 w-full bg-white shadow-lg rounded-md z-50 max-h-64 overflow-auto">
                {results.map(r => (
                  <Link key={r.href} to={r.href} onClick={() => setOpen(false)} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    {r.label}
                  </Link>
                ))}
              </div>
            )}
            {query && results.length === 0 && (
              <div className="absolute left-0 mt-10 w-full bg-white shadow-lg rounded-md z-50 p-3 text-sm text-gray-600">No results — press Enter to search</div>
            )}
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Top info bar */}
      <div className="bg-primary text-white text-xs py-2 hidden md:block">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> +251 11 123 4567</span>
            <span className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> info@alemketemaenat.et</span>
            <span className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /> Alem Ketema, Merhabete Woreda, North Shewa, Amhara Region</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-blue-200">Mon – Sat: 8:00 AM – 8:00 PM &nbsp;|&nbsp; Emergency: 24/7</span>
          </div>
        </div>
      </div>

      {/* Main navbar - fixed sticky header */}
      <header className={`sticky top-0 z-50 transition-all duration-300 shadow-md ${scrolled ? 'shadow-xl bg-secondary/95 backdrop-blur-md' : 'bg-secondary'}`}>
        <div className="text-white">
          <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
            <Link to="/home" className="flex items-center gap-3">
              <img src="/images/hospital.jpg.webp" alt="Alem Ketema Enat Hospital" className="w-10 h-10 rounded-full object-cover shadow" />
              <div className="hidden sm:block">
                <p className="text-sm font-bold leading-tight">Alem Ketema Enat</p>
                <p className="text-xs text-gray-300 font-medium leading-tight">Hospital (አለም ከተማ)</p>
              </div>
            </Link>

            <div className="hidden lg:flex items-center gap-5">
              {navLinks.map((link) => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => handleNavClick(e, link)}
                  className={`text-xs font-semibold uppercase tracking-wide px-1.5 py-2 transition cursor-pointer ${
                    isLinkActive(link)
                      ? 'text-white font-extrabold border-b-2 border-emerald-400'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  {link.label}
                </a>
              ))}
              <Link to="/login" className="inline-flex items-center justify-center rounded-full bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-700 whitespace-nowrap">
                {t('nav.login')}
              </Link>
            </div>

            <div className="flex items-center gap-3 relative lg:hidden">
              <SearchBox />
              <button onClick={() => setMenuOpen(!menuOpen)} className="p-2 rounded-lg text-gray-200 hover:bg-gray-800">
                {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="lg:hidden bg-secondary text-gray-200 px-6 py-4 space-y-3">
            <div className="space-y-1">
              {navLinks.map(link => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => handleNavClick(e, link)}
                  className={`block px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition ${
                    isLinkActive(link)
                      ? 'bg-emerald-500/20 text-emerald-300 font-extrabold border-l-4 border-emerald-400 pl-3'
                      : 'hover:bg-slate-800 text-gray-300 hover:text-white'
                  }`}
                >
                  {link.label}
                </a>
              ))}
              <div className="pt-2 border-t border-gray-700">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="block text-center py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm shadow-md transition"
                >
                  {t('nav.login')}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Page content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-300">
        <div className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <img src="/images/hospital.jpg.webp" alt="Alem Ketema Enat Hospital" className="w-10 h-10 rounded-xl object-cover" />
              <div>
                <p className="font-bold text-white text-sm">Alem Ketema Enat Hospital</p>
                <p className="text-xs text-blue-400">Caring for Every Mother & Child</p>
              </div>
            </div>
            <p className="text-sm text-gray-400 leading-relaxed mb-5">
              Providing compassionate, high-quality maternal and child healthcare to the people of Addis Ababa since 1985.
            </p>
            <div className="flex gap-3">
              {[Facebook, Twitter, Instagram, Linkedin].map((Icon, i) => (
                <a key={i} href="#" className="w-8 h-8 bg-gray-800 hover:bg-blue-600 rounded-lg flex items-center justify-center transition-colors">
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Quick Links</h3>
            <ul className="space-y-2.5">
              {navLinks.map(link => (
                <li key={link.id}>
                  <a
                    href={`#${link.id}`}
                    onClick={(e) => handleNavClick(e, link)}
                    className="text-sm text-gray-400 hover:text-emerald-400 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <ChevronRight className="w-3 h-3" />{link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/login" className="text-sm text-gray-400 hover:text-emerald-400 transition-colors flex items-center gap-2">
                  <ChevronRight className="w-3 h-3" />Staff Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Services */}
          <div>
            <h3 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Our Services</h3>
            <ul className="space-y-2.5">
              {['Maternity Care', 'Pediatrics', 'Emergency', 'Laboratory', 'Pharmacy', 'Radiology', 'General Surgery', 'Outpatient'].map(s => (
                <li key={s}>
                  <Link to="/services" className="text-sm text-gray-400 hover:text-blue-400 transition-colors flex items-center gap-2">
                    <ChevronRight className="w-3 h-3" />{s}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Contact Us</h3>
            <ul className="space-y-4">
              <li className="flex items-start gap-3 text-sm text-gray-400">
                <MapPin className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" />
                Alem Ketema Enat Hospital,<br />Addis Ababa, Ethiopia
              </li>
              <li className="flex items-center gap-3 text-sm text-gray-400">
                <Phone className="w-4 h-4 text-blue-400 flex-shrink-0" />
                +251 11 123 4567
              </li>
              <li className="flex items-center gap-3 text-sm text-gray-400">
                <Mail className="w-4 h-4 text-blue-400 flex-shrink-0" />
                info@alemketemaenat.et
              </li>
              <li className="text-sm text-gray-400">
                <span className="text-white font-medium">Emergency Line:</span><br />
                <span className="text-red-400 font-bold text-base">+251 11 999 0000</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-gray-800">
          <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-500">
            <span>© {new Date().getFullYear()} Alem Ketema Enat Hospital. All rights reserved.</span>
            <div className="flex items-center gap-4">
              <Link to="/login" className="hover:text-blue-400 transition-colors">Staff Portal</Link>
              <span className="text-gray-700">|</span>
              <span>Built with care for better healthcare.</span>
            </div>
          </div>
        </div>
      </footer>

      {/* AI Chatbot */}
      <AIChatbot />
    </div>
  );
};

export default PublicLayout;
