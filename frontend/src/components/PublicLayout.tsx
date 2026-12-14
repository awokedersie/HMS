import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import PublicNavbar from './public/PublicNavbar';
import PublicFooter from './public/PublicFooter';
import AIChatbot from './AIChatbot';
import { usePublicOverview } from '../hooks/usePublicHospitalData';

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hospital } = usePublicOverview();
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FA] text-[#1E293B] font-sans">
      <PublicNavbar hospital={hospital} />
      <main className="flex-1">{children}</main>
      <PublicFooter hospital={hospital} />

      {showTop && (
        <button
          type="button"
          aria-label="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-24 right-5 z-40 w-10 h-10 rounded-full bg-[#123B5D] hover:bg-[#0D9488] text-white shadow-lg flex items-center justify-center transition cursor-pointer"
          title="Back to top"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      <AIChatbot />
    </div>
  );
};

export default PublicLayout;
