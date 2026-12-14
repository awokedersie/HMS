import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import { hospitalNewsArticles } from '../../data/hospitalNews';
import { usePageMeta } from '../../hooks/usePublicHospitalData';
import { Newspaper, Calendar, Clock, ChevronRight, Search } from 'lucide-react';

const NewsPage: React.FC = () => {
  usePageMeta(
    'News & Announcements | Alem Ketema Enat General Hospital',
    'Official announcements, public health education, and service updates from Alem Ketema Enat General Hospital.'
  );

  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  const categories = ['All', ...Array.from(new Set(hospitalNewsArticles.map((a) => a.category)))];
  const filtered = hospitalNewsArticles.filter((a) => {
    const matchCat = category === 'All' || a.category === category;
    const q = search.trim().toLowerCase();
    const matchQ = !q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            <Newspaper className="w-3.5 h-3.5" /> Newsroom &amp; Public Health
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">News &amp; Announcements</h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Hospital updates, preventive health education, and service announcements from Alem Ketema Enat General Hospital.
          </p>
        </div>
      </section>

      <section className="bg-white border-b border-[#E2E8F0] py-4 sticky top-[72px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  category === cat
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-[#F4F7FA] text-[#123B5D] border border-[#E2E8F0] hover:bg-[#EAF2F8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative md:w-72">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-xs text-[#1E293B]"
            />
          </div>
        </div>
      </section>

      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center text-sm text-[#64748B]">
              No matching articles found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filtered.map((article) => (
                <article
                  key={article.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  {article.image && (
                    <img
                      src={article.image}
                      alt={article.title}
                      className="w-full h-56 object-cover"
                    />
                  )}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EAF2F8] text-[#123B5D] font-bold">
                          {article.category}
                        </span>
                        <span className="text-[#64748B] flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                          {article.date}
                        </span>
                        <span className="text-[#64748B] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                          {article.readTime}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-[#123B5D] leading-snug">
                        {article.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                        {article.summary}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                      <span className="text-[#64748B] font-medium">{article.author}</span>
                      <Link
                        to={`/news/${article.id}`}
                        className="font-bold text-[#0D9488] hover:text-[#123B5D] inline-flex items-center gap-1"
                      >
                        <span>Read More</span>
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
};

export default NewsPage;
