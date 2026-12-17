import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, X, Phone, Mail, MapPin,
  Facebook, Twitter, Instagram, Linkedin, ChevronRight, Search
} from 'lucide-react';
import AIChatbot from './AIChatbot';
import { useLanguage } from '../contexts/LanguageContext';
import api from '../services/api';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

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

  // Search box component — instant live autocomplete across public pages, departments & doctors
  function SearchBox() {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 150);
    const [dynamicItems, setDynamicItems] = useState<{ label: string; category: string; href: string }[]>([]);
    const [loadedDynamic, setLoadedDynamic] = useState(false);
    const [results, setResults] = useState<{ label: string; category: string; href: string }[]>([]);

    const staticPages = [
      ...navLinks.map(n => ({ label: n.label, category: 'Page', href: n.href })),
      { label: t('nav.news'), category: 'Page', href: '/news' },
      { label: t('nav.gallery'), category: 'Page', href: '/gallery' },
      { label: t('nav.contact'), category: 'Page', href: '/contact' },
      { label: t('nav.login'), category: 'Portal', href: '/login' },
    ];

    useEffect(() => {
      if (!open) {
        setQuery('');
        setResults([]);
        return;
      }
      if (loadedDynamic) return;
      let cancelled = false;
      Promise.allSettled([
        api.get('/public/departments'),
        api.get('/public/doctors'),
      ]).then(([deptRes, docRes]) => {
        if (cancelled) return;
        const items: { label: string; category: string; href: string }[] = [];
        if (deptRes.status === 'fulfilled') {
          const depts = deptRes.value.data?.data?.departments || deptRes.value.data?.data || [];
          depts.forEach((d: any) => {
            if (d?.name) {
              items.push({ label: d.name, category: 'Department', href: '/departments' });
            }
          });
        }
        if (docRes.status === 'fulfilled') {
          const docs = docRes.value.data?.data?.doctors || docRes.value.data?.data || [];
          docs.forEach((doc: any) => {
            const fullName = `${doc.first_name || ''} ${doc.last_name || ''}`.trim();
            if (fullName) {
              items.push({
                label: `Dr. ${fullName}${doc.specialization ? ` · ${doc.specialization}` : ''}`,
                category: 'Doctor',
                href: '/our-doctors',
              });
            }
          });
        }
        setDynamicItems(items);
        setLoadedDynamic(true);
      });
      return () => { cancelled = true; };
    }, [open, loadedDynamic]);

    useEffect(() => {
      const q = debouncedQuery.trim().toLowerCase();
      if (!q) {
        setResults([]);
        return;
      }
      const allItems = [...staticPages, ...dynamicItems];
      const matches = allItems.filter(s =>
        s.label.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      );
      setResults(matches.slice(0, 8));
    }, [debouncedQuery, dynamicItems]);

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
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hidden md:inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground cursor-pointer"
            title="Search site"
          >
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <form onSubmit={onSubmit} className="relative">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages, doctors, departments..."
              className="w-64 md:w-80 pl-3 pr-9 py-2 rounded-lg bg-card border border-border text-foreground text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="button"
              onClick={() => { setOpen(false); setQuery(''); }}
              aria-label="Close search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {results.length > 0 && (
              <div className="absolute left-0 top-full mt-2 w-full bg-card border border-border shadow-xl rounded-xl z-50 max-h-72 overflow-auto py-1">
                {results.map((r, i) => (
                  <Link
                    key={`${r.href}-${r.label}-${i}`}
                    to={r.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-foreground hover:bg-secondary transition-colors"
                  >
                    <span className="truncate font-medium">{r.label}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                      {r.category}
                    </span>
                  </Link>
                ))}
              </div>
            )}
            {query.trim() && results.length === 0 && (
              <div className="absolute left-0 top-full mt-2 w-full bg-card border border-border shadow-xl rounded-xl z-50 p-3 text-xs text-muted-foreground">
                No matching results for "{query.trim()}"
              </div>
            )}
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background text-foreground">
      {/* Top info bar */}
      <div className="bg-primary text-primary-foreground text-xs py-2 hidden md:block">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> +251 11 123 4567</span>
            <span className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> info@alemketemaenat.et</span>
            <span className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /> Alem Ketema, Merhabete Woreda, North Shewa, Amhara Region</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="opacity-90">Mon – Sat: 8:00 AM – 8:00 PM &nbsp;|&nbsp; Emergency: 24/7</span>
          </div>
        </div>
      </div>

      {/* Main navbar - fixed sticky header */}
      <header className={`sticky top-0 z-50 transition-all duration-300 border-b border-border ${scrolled ? 'shadow-lg bg-card/95 backdrop-blur-md' : 'bg-card shadow-xs'}`}>
        <div className="text-foreground">
          <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
            <Link to="/home" className="flex items-center gap-3">
              <img src="/images/hospital.jpg.webp" alt="Alem Ketema Enat Hospital" className="w-10 h-10 rounded-full object-cover shadow" />
              <div className="hidden sm:block">
                <p className="text-sm font-bold leading-tight text-foreground">Alem Ketema Enat</p>
                <p className="text-xs text-primary font-semibold leading-tight">General Hospital</p>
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
                      ? 'text-primary font-extrabold border-b-2 border-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {link.label}
                </a>
              ))}
              <Link to="/login" className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground shadow-sm transition hover:bg-primary/90 whitespace-nowrap">
                {t('nav.login')}
              </Link>
            </div>

            <div className="flex items-center gap-3 relative lg:hidden">
              <SearchBox />
              <button onClick={() => setMenuOpen(!menuOpen)} className="p-2 rounded-lg text-foreground hover:bg-secondary">
                {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="lg:hidden bg-card text-foreground border-t border-border px-6 py-4 space-y-3">
            <div className="space-y-1">
              {navLinks.map(link => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => handleNavClick(e, link)}
                  className={`block px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition ${
                    isLinkActive(link)
                      ? 'bg-primary/10 text-primary font-extrabold border-l-4 border-primary pl-3'
                      : 'hover:bg-secondary text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {link.label}
                </a>
              ))}
              <div className="pt-2 border-t border-border">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="block text-center py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold text-sm shadow-md transition"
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
                <a key={i} href="#" className="w-8 h-8 bg-gray-800 hover:bg-primary rounded-lg flex items-center justify-center transition-colors">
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
                    className="text-sm text-gray-400 hover:text-blue-400 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <ChevronRight className="w-3 h-3" />{link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/login" className="text-sm text-gray-400 hover:text-blue-400 transition-colors flex items-center gap-2">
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
