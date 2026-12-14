import React, { useEffect, useState } from 'react';
import PublicLayout from '../../components/PublicLayout';
import { usePageMeta } from '../../hooks/usePublicHospitalData';
import { Camera, MapPin, ChevronLeft, ChevronRight, X, Eye } from 'lucide-react';

interface GalleryItem {
  id: number;
  title: string;
  category: 'Hospital Building' | 'Medical Departments' | 'Community Activities';
  location: string;
  image: string;
  caption: string;
}

const galleryItems: GalleryItem[] = [
  {
    id: 1,
    title: 'Alem Ketema Enat General Hospital Main Campus',
    category: 'Hospital Building',
    location: 'Alem Ketema, Merhabete Woreda',
    image: '/images/hospital.jpg.webp',
    caption: 'Main entrance and clinical complex of Alem Ketema Enat General Hospital serving Merhabete Woreda and North Shewa communities.'
  },
  {
    id: 2,
    title: '24/7 Emergency Intake & Triage Access',
    category: 'Hospital Building',
    location: 'Emergency Wing, Main Campus',
    image: '/images/hospital.jpg.webp',
    caption: 'Round-the-clock emergency reception and ambulance access designed for rapid triage and immediate clinical stabilization.'
  },
  {
    id: 3,
    title: 'Outpatient, Maternal & Pediatric Wing',
    category: 'Medical Departments',
    location: 'Clinical Services Pavilion',
    image: '/images/hospital.jpg.webp',
    caption: 'Dedicated clinical workstations integrating Reception, Triage Vitals, Outpatient Consultations, Laboratory, and Pharmacy.'
  }
];

const categories = ['All', 'Hospital Building', 'Medical Departments', 'Community Activities'];

const GalleryPage: React.FC = () => {
  usePageMeta(
    'Photo Gallery | Alem Ketema Enat General Hospital',
    'Authentic facility views and department highlights from Alem Ketema Enat General Hospital.'
  );

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const filtered = selectedCategory === 'All'
    ? galleryItems
    : galleryItems.filter((item) => item.category === selectedCategory);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') setActiveIndex((prev) => (prev === null ? null : (prev + 1) % filtered.length));
      if (e.key === 'ArrowLeft') setActiveIndex((prev) => (prev === null ? null : (prev - 1 + filtered.length) % filtered.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, filtered.length]);

  const activeItem = activeIndex !== null ? filtered[activeIndex] : null;

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            <Camera className="w-3.5 h-3.5" /> Hospital Visual Tour
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">Photo Gallery</h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Authentic photography of Alem Ketema Enat General Hospital in North Shewa Zone, Ethiopia.
          </p>
        </div>
      </section>

      <section className="py-12 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap justify-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => { setSelectedCategory(cat); setActiveIndex(null); }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0D9488] text-white shadow-sm'
                    : 'bg-white text-[#123B5D] border border-[#E2E8F0] hover:bg-[#EAF2F8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center text-sm text-[#64748B]">
              Additional verified hospital photographs for &quot;{selectedCategory}&quot; will appear here once published by hospital administration.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((item, idx) => (
                <article
                  key={item.id}
                  onClick={() => setActiveIndex(idx)}
                  className="group bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm hover:shadow-md transition cursor-pointer"
                >
                  <div className="relative h-60 overflow-hidden bg-[#123B5D]">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#050B1C]/75 text-white text-[10px] font-bold flex items-center gap-1">
                      <Eye className="w-3 h-3 text-[#5EEAD4]" /> View
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                      {item.category}
                    </span>
                    <h2 className="font-bold text-[#123B5D] text-base">{item.title}</h2>
                    <p className="text-xs text-[#64748B] line-clamp-2">{item.caption}</p>
                    <p className="text-[11px] text-[#64748B] flex items-center gap-1 pt-1">
                      <MapPin className="w-3 h-3 text-[#0D9488]" /> {item.location}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Interactive Lightbox with Next / Previous */}
      {activeItem && activeIndex !== null && (
        <div
          className="fixed inset-0 z-[130] bg-[#050B1C]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#E2E8F0]">
            <div className="p-4 bg-[#123B5D] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm sm:text-base">{activeItem.title}</h3>
                <p className="text-[11px] text-[#5EEAD4]">{activeItem.location}</p>
              </div>
              <button
                type="button"
                aria-label="Close lightbox"
                onClick={() => setActiveIndex(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative bg-[#050B1C]">
              <img src={activeItem.image} alt={activeItem.title} className="w-full max-h-[65vh] object-contain mx-auto" />
              {filtered.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => setActiveIndex((activeIndex - 1 + filtered.length) % filtered.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#123B5D] hover:bg-white flex items-center justify-center shadow-lg cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setActiveIndex((activeIndex + 1) % filtered.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#123B5D] hover:bg-white flex items-center justify-center shadow-lg cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
            <div className="p-4 sm:p-5 bg-white text-xs sm:text-sm text-[#1E293B] flex items-center justify-between gap-4">
              <p>{activeItem.caption}</p>
              <span className="text-xs font-mono text-[#64748B] shrink-0">
                {activeIndex + 1} / {filtered.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </PublicLayout>
  );
};

export default GalleryPage;
