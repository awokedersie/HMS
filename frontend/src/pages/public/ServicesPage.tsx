import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import { usePageMeta, type PublicService } from '../../hooks/usePublicHospitalData';
import {
  Stethoscope, FlaskConical, Pill, Siren, Baby, Heart,
  Activity, Shield, Calendar, ChevronRight
} from 'lucide-react';

const categoryMeta: Record<string, { label: string; icon: React.ElementType }> = {
  all: { label: 'All Services', icon: Activity },
  consultation: { label: 'Medical Consultation & OPD', icon: Stethoscope },
  lab_test: { label: 'Laboratory & Diagnostics', icon: FlaskConical },
  pharmacy: { label: 'Pharmacy Services', icon: Pill },
  procedure: { label: 'Clinical Procedures', icon: Shield },
  emergency: { label: 'Emergency Care', icon: Siren },
  maternal: { label: 'Maternal & Child Care', icon: Baby },
  imaging: { label: 'Diagnostic Imaging', icon: Heart },
};

const ServicesPage: React.FC = () => {
  usePageMeta(
    'Medical Services | Alem Ketema Enat General Hospital',
    'Explore active clinical, laboratory, diagnostic, emergency, and pharmacy services offered at Alem Ketema Enat General Hospital.'
  );

  const [services, setServices] = useState<PublicService[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('all');

  useEffect(() => {
    let active = true;
    api.get('/public/services')
      .then((res) => {
        if (active) setServices(res.data?.data?.services || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const categories = ['all', ...Array.from(new Set(services.map((s) => s.category).filter(Boolean)))];
  const filtered = activeCategory === 'all'
    ? services
    : services.filter((s) => s.category === activeCategory);

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            Clinical Catalog
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">Our Medical Services</h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Active clinical, outpatient, emergency, diagnostic, and pharmacy services published directly from the Alem Ketema Enat General Hospital registry.
          </p>
        </div>
      </section>

      <section className="bg-white border-b border-[#E2E8F0] py-4 sticky top-[72px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap gap-2">
          {categories.map((cat) => {
            const label = categoryMeta[cat]?.label || cat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-[#0D9488] text-white shadow-sm'
                    : 'bg-[#F4F7FA] text-[#123B5D] border border-[#E2E8F0] hover:bg-[#EAF2F8]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-[#E2E8F0] h-44 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center text-sm text-[#64748B]">
              No active services matched your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((svc) => {
                const Icon = categoryMeta[svc.category]?.icon || Stethoscope;
                return (
                  <article
                    key={svc.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-[#EAF2F8] text-[#0D9488] flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F4F7FA] border border-[#E2E8F0] text-[10px] font-bold uppercase text-[#64748B]">
                          {svc.category.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h2 className="font-bold text-[#123B5D] text-base">{svc.name}</h2>
                      <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                        {svc.description || `Available clinical service under ${svc.department_name || 'Alem Ketema Enat General Hospital'}.`}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                      <span className="text-[#64748B] font-medium">
                        {svc.department_name || 'General Hospital'}
                      </span>
                      <Link
                        to={`/book-appointment${svc.department_id ? `?departmentId=${svc.department_id}` : ''}`}
                        className="font-bold text-[#0D9488] hover:text-[#123B5D] inline-flex items-center gap-1"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Request Visit</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
};

export default ServicesPage;
