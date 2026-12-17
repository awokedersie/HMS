import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import { Stethoscope, Search, ArrowRight, Award, Clock, Phone, Building2 } from 'lucide-react';
import { useInView } from '../../hooks/useInView';

const HERO_IMG = 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=1200&q=80&auto=format';

function Reveal({ children, className = '', delay = 0 }:
  { children: React.ReactNode; className?: string; delay?: number }) {
  const { ref, inView } = useInView();
  return (
    <div ref={ref as React.RefObject<HTMLDivElement>}
      className={`fade-up ${inView ? 'in-view' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

interface PublicDoctor {
  id: number;
  first_name: string;
  last_name: string;
  specialization?: string;
  qualification?: string;
  experience_years?: number;
  is_available?: boolean;
  department_name?: string;
  has_profile_photo?: boolean;
}

const DoctorsPublicPage: React.FC = () => {
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('All');

  useEffect(() => {
    api.get('/doctors/public')
      .then(res => {
        const list = res.data.data?.doctors || res.data.data || [];
        setDoctors(Array.isArray(list) ? list : []);
      })
      .catch(err => {
        console.error('Failed to load doctors:', err);
        setDoctors([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const departments = useMemo(() => {
    const names = Array.from(
      new Set(doctors.map(d => d.department_name || d.specialization || 'General Medicine').filter(Boolean))
    );
    return ['All', ...names];
  }, [doctors]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return doctors.filter(d => {
      const fullName = `Dr. ${d.first_name || ''} ${d.last_name || ''}`.toLowerCase();
      const spec = (d.specialization || '').toLowerCase();
      const deptLabel = d.department_name || d.specialization || 'General Medicine';
      return (dept === 'All' || deptLabel === dept) && (!q || fullName.includes(q) || spec.includes(q));
    });
  }, [doctors, dept, search]);

  return (
    <PublicLayout>

      {/* ── HERO ── */}
      <section className="relative py-28 overflow-hidden bg-gray-900">
        <div className="absolute inset-0">
          <img src={HERO_IMG} alt="Medical team" className="w-full h-full object-cover opacity-100" />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 text-center">
          <Reveal>
            <div className="bg-white/95 backdrop-blur-sm rounded-3xl p-10 shadow-2xl max-w-3xl mx-auto">
              <span className="inline-block px-4 py-1.5 bg-primary rounded-full text-xs font-bold uppercase tracking-wider mb-5 text-primary-foreground">Our Team</span>
              <h1 className="text-4xl lg:text-6xl font-extrabold mb-5 leading-tight text-gray-900">Meet Our Specialists</h1>
              <p className="text-gray-600 text-lg max-w-2xl mx-auto leading-relaxed">
                Highly qualified, compassionate doctors dedicated to delivering the best possible care to every patient.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── FILTERS ── */}
      <section className="bg-card border-b border-border py-6 sticky top-14 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input type="text" placeholder="Search by name or specialty..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-border bg-background text-foreground rounded-xl text-sm focus:ring-2 focus:ring-ring focus:border-transparent" />
          </div>
          <div className="flex flex-wrap gap-2">
            {departments.map(d => (
              <button key={d} onClick={() => setDept(d)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  dept === d ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}>
                {d}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── DOCTORS GRID ── */}
      <section className="py-16 bg-background">
        <div className="max-w-7xl mx-auto px-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-card rounded-2xl border border-border overflow-hidden animate-pulse">
                  <div className="h-52 bg-secondary" />
                  <div className="p-5 space-y-2.5">
                    <div className="h-4 bg-secondary rounded w-3/4" />
                    <div className="h-3 bg-secondary rounded w-1/2" />
                    <div className="h-3 bg-secondary rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              <Stethoscope className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">No doctors found matching your search.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {filtered.map((doc, i) => {
                const fullName = `Dr. ${doc.first_name || ''} ${doc.last_name || ''}`.trim();
                const initials = `${(doc.first_name || 'D')[0]}${(doc.last_name || '')[0] || ''}`.toUpperCase();
                const photoSrc = doc.has_profile_photo ? `${api.defaults.baseURL}/doctors/public/${doc.id}/photo` : null;

                return (
                  <Reveal key={doc.id} delay={(i % 4) * 80}>
                    <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden hover-lift group h-full flex flex-col justify-between">
                      <div className="relative h-52 bg-primary/10 flex items-center justify-center overflow-hidden">
                        {photoSrc ? (
                          <img src={photoSrc} alt={fullName}
                            className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-110" />
                        ) : (
                          <div className="w-20 h-20 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center font-black text-2xl shadow-md">
                            {initials}
                          </div>
                        )}
                        <span className={`absolute top-3 left-3 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm ${
                          doc.is_available !== false ? 'bg-emerald-600' : 'bg-slate-600'
                        }`}>
                          {doc.is_available !== false ? 'Available Today' : 'On Schedule'}
                        </span>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-bold text-foreground text-sm group-hover:text-primary transition-colors">{fullName}</h3>
                          <p className="text-primary text-xs font-semibold mt-0.5">{doc.specialization || 'Medical Specialist'}</p>

                          <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                            {doc.department_name && (
                              <div className="flex items-center gap-2">
                                <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                                <span>{doc.department_name}</span>
                              </div>
                            )}
                            {doc.experience_years && (
                              <div className="flex items-center gap-2">
                                <Award className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                                <span>{doc.experience_years} years experience</span>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                              <span>{doc.is_available !== false ? 'Accepting Consultations' : 'By Appointment'}</span>
                            </div>
                            {doc.qualification && (
                              <div className="flex items-center gap-2">
                                <Stethoscope className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                                <span>{doc.qualification}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-4">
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
              })}
            </div>
          )}
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-14 bg-primary text-primary-foreground">
        <div className="max-w-4xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8">
          <Reveal className="text-center md:text-left">
            <h2 className="text-2xl font-extrabold mb-2">Not Sure Which Doctor to See?</h2>
            <p className="opacity-85 text-sm">Our reception team will match you with the right specialist.</p>
          </Reveal>
          <Reveal delay={100} className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
            <Link to="/contact"
              className="px-6 py-3 bg-yellow-400 text-gray-900 font-bold rounded-xl hover:bg-yellow-300 transition-colors inline-flex items-center gap-2 hover-lift">
              Contact Us <ArrowRight className="w-4 h-4" />
            </Link>
            <a href="tel:+251111234567"
              className="px-6 py-3 bg-white/20 text-white font-bold rounded-xl hover:bg-white/30 transition-colors inline-flex items-center gap-2 border border-white/40 backdrop-blur-sm">
              <Phone className="w-4 h-4" /> Call Us
            </a>
          </Reveal>
        </div>
      </section>

    </PublicLayout>
  );
};

export default DoctorsPublicPage;
