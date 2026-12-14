import React from 'react';
import { Link, useParams } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import { hospitalNewsArticles } from '../../data/hospitalNews';
import { usePageMeta } from '../../hooks/usePublicHospitalData';
import { ArrowLeft, Calendar, Clock, User } from 'lucide-react';

const NewsDetailPage: React.FC = () => {
  const { id } = useParams();
  const article = hospitalNewsArticles.find((a) => String(a.id) === String(id)) || hospitalNewsArticles[0];

  usePageMeta(
    `${article.title} | Alem Ketema Enat General Hospital`,
    article.summary
  );

  return (
    <PublicLayout>
      <section className="py-12 bg-[#F4F7FA]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
          <Link
            to="/news"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#123B5D] hover:text-[#0D9488]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All News &amp; Announcements</span>
          </Link>

          <article className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
            {article.image && (
              <img
                src={article.image}
                alt={article.title}
                className="w-full h-64 sm:h-80 object-cover"
              />
            )}
            <div className="p-6 sm:p-10 space-y-6">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                <span className="px-3 py-1 rounded-full bg-[#EAF2F8] text-[#123B5D] font-bold">
                  {article.category}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                  {article.date}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                  {article.readTime}
                </span>
                <span className="flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-[#0D9488]" />
                  {article.author}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-[#123B5D] leading-tight">
                {article.title}
              </h1>

              <div className="space-y-4 text-sm sm:text-base text-[#1E293B] leading-relaxed">
                {article.content.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </div>
          </article>
        </div>
      </section>
    </PublicLayout>
  );
};

export default NewsDetailPage;
