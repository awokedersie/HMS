import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import {
  usePageMeta,
  type PublicDepartment,
  type PublicDoctor
} from '../../hooks/usePublicHospitalData';
import { Stethoscope, Search, Calendar, Building2, X, CheckCircle2 } from 'lucide-react';

const DoctorsPublicPage: React.FC = () => {
  usePageMeta(
    'Doctors & Medical Staff | Alem Ketema Enat General Hospital',
    'Browse registered specialist physicians, view departments, and request outpatient appointments at Alem Ketema Enat General Hospital.'
  );

  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [departments, setDepartments] = useState<PublicDepartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedDoctor, setSelectedDoctor] = useState<PublicDoctor | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/public/doctors'),
      api.get('/public/departments')
    ])
      .then(([docRes, deptRes]) => {
        if (!active) return;
        if (docRes.status === 'fulfilled') setDoctors(docRes.value.data?.data?.doctors || []);
        if (deptRes.status === 'fulfilled') setDepartments(deptRes.value.data?.data?.departments || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filtered = doctors.filter((d) => {
    const matchDept = selectedDeptId === 'all' || String(d.department_id) === selectedDeptId;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      `${d.first_name} ${d.last_name}`.toLowerCase().includes(q) ||
      (d.specialization || '').toLowerCase().includes(q) ||
      (d.department_name || '').toLowerCase().includes(q);
    return matchDept && matchSearch;
  });

  return (
    <PublicLayout>
      {/* Header Banner */}
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            Medical Team
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Doctors &amp; Medical Staff
          </h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Verified physicians currently registered at Alem Ketema Enat General Hospital. Search by specialty or clinical department to request an appointment.
          </p>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="bg-white border-b border-[#E2E8F0] py-5 sticky top-[72px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor name, medical specialty, or department..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-sm text-[#1E293B] focus:ring-2 focus:ring-[#0D9488] focus:outline-none"
            />
          </div>
          <select
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            aria-label="Filter doctors by department"
            className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] text-sm font-semibold text-[#123B5D] focus:ring-2 focus:ring-[#0D9488] focus:outline-none"
          >
            <option value="all">All Departments ({doctors.length})</option>
            {departments.map((dept) => (
              <option key={dept.id} value={String(dept.id)}>
                {dept.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Directory Grid */}
      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-[#E2E8F0] h-64 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center">
              <Stethoscope className="w-12 h-12 text-[#94A3B8] mx-auto mb-3" />
              <h2 className="font-bold text-[#123B5D] text-lg">No Matching Doctors Found</h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                Try clearing your search filter or selecting a different department.
              </p>
              {(search || selectedDeptId !== 'all') && (
                <button
                  type="button"
                  onClick={() => { setSearch(''); setSelectedDeptId('all'); }}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filtered.map((doc) => {
                const initials = `${doc.first_name?.[0] || 'D'}${doc.last_name?.[0] || 'R'}`.toUpperCase();
                return (
                  <article
                    key={doc.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-4">
                        <div className="w-14 h-14 rounded-2xl bg-[#123B5D] text-white font-black text-lg flex items-center justify-center">
                          {initials}
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          doc.is_available
                            ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            : 'bg-slate-100 text-[#64748B] border border-[#E2E8F0]'
                        }`}>
                          {doc.is_available ? 'Available' : 'Scheduled'}
                        </span>
                      </div>

                      <h2 className="font-bold text-[#123B5D] text-base">
                        Dr. {doc.first_name} {doc.last_name}
                      </h2>
                      <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
                        {doc.specialization || 'Medical Physician'}
                      </p>

                      <div className="mt-3 space-y-1 text-xs text-[#64748B]">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#123B5D]" />
                          <span>{doc.department_name || 'General Outpatient'}</span>
                        </div>
                        {doc.qualification && (
                          <div className="text-[11px]">{doc.qualification}</div>
                        )}
                        {doc.experience_years && (
                          <div className="text-[11px]">{doc.experience_years} years clinical experience</div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDoctor(doc)}
                        className="flex-1 py-2 rounded-xl border border-[#E2E8F0] hover:bg-[#F4F7FA] text-xs font-bold text-[#123B5D] transition cursor-pointer"
                      >
                        Profile
                      </button>
                      <Link
                        to={`/book-appointment?doctorId=${doc.id}${doc.department_id ? `&departmentId=${doc.department_id}` : ''}`}
                        className="flex-1 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold text-center inline-flex items-center justify-center gap-1 transition"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Book</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Doctor Profile Modal */}
      {selectedDoctor && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-[#123B5D] text-white flex items-center justify-between">
              <h3 className="font-bold text-base">
                Dr. {selectedDoctor.first_name} {selectedDoctor.last_name}
              </h3>
              <button type="button" onClick={() => setSelectedDoctor(null)} aria-label="Close profile" className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs sm:text-sm">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0D9488]">{selectedDoctor.specialization || 'Physician'}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                  <CheckCircle2 className="w-4 h-4" />
                  {selectedDoctor.is_available ? 'Accepting Appointments' : 'Check Schedule'}
                </span>
              </div>
              <div className="space-y-2 bg-[#F4F7FA] p-4 rounded-xl border border-[#E2E8F0] text-xs">
                <p><strong>Department:</strong> {selectedDoctor.department_name || 'Hospital Outpatient'}</p>
                {selectedDoctor.qualification && <p><strong>Qualification:</strong> {selectedDoctor.qualification}</p>}
                {selectedDoctor.experience_years && <p><strong>Experience:</strong> {selectedDoctor.experience_years} years</p>}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedDoctor(null)} className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#64748B] cursor-pointer">
                  Close
                </button>
                <Link
                  to={`/book-appointment?doctorId=${selectedDoctor.id}${selectedDoctor.department_id ? `&departmentId=${selectedDoctor.department_id}` : ''}`}
                  className="px-5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </PublicLayout>
  );
};

export default DoctorsPublicPage;
