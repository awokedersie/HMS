import React from 'react';
import { ShieldCheck, Clock, HeartHandshake } from 'lucide-react';

export const HospitalFooter: React.FC = () => {
  return (
    <footer className="rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 px-5 py-4 shadow-[0_1px_3px_rgba(18,59,93,0.04)]">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-sm font-bold text-[#123B5D] dark:text-white">
            Alem Ketema Enat General Hospital
          </div>
          <div className="text-xs font-medium text-[#0D9488] dark:text-teal-400">
            Better Healthcare. Healthier Community.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs font-semibold text-[#1E293B] dark:text-slate-200">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F7FA] dark:bg-navy-950 border border-[#E2E8F0] dark:border-navy-800">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
            <span>Quality Care – Our Priority</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F7FA] dark:bg-navy-950 border border-[#E2E8F0] dark:border-navy-800">
            <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>24/7 Emergency Service</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F7FA] dark:bg-navy-950 border border-[#E2E8F0] dark:border-navy-800">
            <HeartHandshake className="w-4 h-4 text-[#123B5D] dark:text-cyan-400 shrink-0" />
            <span>Trusted by Our Community</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default HospitalFooter;
