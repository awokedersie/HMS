import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Calendar, Search } from 'lucide-react';
import PublicLayout from '../../components/PublicLayout';
import { usePageMeta } from '../../hooks/usePublicHospitalData';
import { hospitalNewsArticles } from '../../data/hospitalNews';

const SearchResults: React.FC = () => {
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const query = q.trim().toLowerCase();

  usePageMeta(
    query ? `Search: ${q} — Alem Ketema Enat Hospital` : 'Search — Alem Ketema Enat Hospital',
    'Search medical services, departments, doctors, news, and appointment booking at Alem Ketema Enat General Hospital.'
  );

  const items = [
    { label: 'Home', description: 'Hospital overview, emergency dispatch, and key services.', href: '/home', category: 'Page' },
    { label: 'About Us', description: 'Hospital mission, vision, values, and verified institutional profile.', href: '/about', category: 'Page' },
    { label: 'Medical Services', description: 'Outpatient (OPD), Maternal & Child Health, Pediatrics, Lab, Pharmacy, and Emergency.', href: '/services', category: 'Clinical' },
    { label: 'Hospital Departments', description: 'Operational clinical and diagnostic departments at AKEH.', href: '/departments', category: 'Clinical' },
    { label: 'Doctors & Medical Staff', description: 'Browse registered hospital clinicians and specialists.', href: '/our-doctors', category: 'Directory' },
    { label: 'Book Doctor Appointment', description: 'Schedule an outpatient consultation visit online.', href: '/book-appointment', category: 'Patient Service' },
    { label: 'News & Announcements', description: 'Public health notices, schedules, and community announcements.', href: '/news', category: 'Updates' },
    { label: 'Photo Gallery', description: 'Verified hospital campus, departments, and healthcare views.', href: '/gallery', category: 'Media' },
    { label: 'Contact & Emergency Info', description: 'Verified Alem Ketema telephone numbers, hours, and inquiry form.', href: '/contact', category: 'Contact' },
    { label: 'Staff Login Portal', description: 'Authorized hospital personnel authentication.', href: '/login', category: 'Portal' },
    ...hospitalNewsArticles.map((article) => ({
      label: article.title,
      description: article.summary,
      href: `/news/${article.id}`,
      category: `News • ${article.category}`,
    })),
  ];

  const results = query
    ? items.filter(
        (i) =>
          i.label.toLowerCase().includes(query) ||
          i.description.toLowerCase().includes(query) ||
          i.category.toLowerCase().includes(query)
      )
    : [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3 text-[#0D9488]">
            <Search className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Hospital Directory Search</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[#123B5D]">
            {q ? `Search results for "${q}"` : 'Search AKEH Website'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Find departments, clinical services, doctors, patient guidance, and appointment booking.
          </p>
        </div>

        {query === '' ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-[#64748B]">Enter a search term in the navigation bar above to browse hospital services and pages.</p>
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
            <p className="font-semibold text-[#1E293B]">No matching public pages found for "{q}".</p>
            <p className="mt-2 text-sm text-[#64748B]">
              Try searching for terms like <strong>appointment</strong>, <strong>emergency</strong>, <strong>pediatrics</strong>, <strong>laboratory</strong>, or visit our{' '}
              <Link to="/contact" className="font-medium text-[#0D9488] underline">
                Contact page
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {results.map((r) => (
              <li key={r.href}>
                <Link
                  to={r.href}
                  className="group flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm transition hover:border-[#0D9488]/40 hover:bg-[#EAF2F8]/40"
                >
                  <div>
                    <span className="inline-block rounded-full bg-[#EAF2F8] px-2.5 py-0.5 text-[11px] font-semibold text-[#123B5D]">
                      {r.category}
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-[#1E293B] group-hover:text-[#123B5D]">
                      {r.label}
                    </h2>
                    <p className="mt-1 text-sm text-[#64748B]">{r.description}</p>
                  </div>
                  <ArrowRight className="h-5 w-5 shrink-0 text-[#0D9488] transition-transform group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#123B5D] p-6 text-white">
          <div>
            <p className="font-bold">Need an outpatient consultation?</p>
            <p className="text-sm text-slate-200">Book an appointment online with Alem Ketema Enat General Hospital.</p>
          </div>
          <Link
            to="/book-appointment"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#14B8A6]"
          >
            <Calendar className="h-4 w-4" />
            Book Appointment
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
};

export default SearchResults;
