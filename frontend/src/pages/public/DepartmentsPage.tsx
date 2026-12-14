import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import api from '../../services/api';
import {
  usePageMeta,
  type PublicDepartment,
  type PublicService
} from '../../hooks/usePublicHospitalData';
import {
  Building2, Users, Calendar, ChevronRight, X,
  Baby, Heart, Siren, FlaskConical, Pill, Camera, Shield, Stethoscope
} from 'lucide-react';

const getDeptIcon = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('matern') || n.includes('gyneco') || n.includes('obstet')) return Baby;
  if (n.includes('pediatr') || n.includes('child') || n.includes('cardio')) return Heart;
  if (n.includes('emerg')) return Siren;
  if (n.includes('lab')) return FlaskConical;
  if (n.includes('pharm')) return Pill;
  if (n.includes('radio') || n.includes('imag')) return Camera;
  if (n.includes('surg') || n.includes('ortho')) return Shield;
  return Stethoscope;
};

const DepartmentsPage: React.FC = () => {
  usePageMeta(
    'Clinical Departments | Alem Ketema Enat General Hospital',
    'View operational medical departments, head physicians, and department services at Alem Ketema Enat General Hospital.'
  );

  const [departments, setDepartments] = useState<PublicDepartment[]>([]);
  const [services, setServices] = useState<PublicService[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState<PublicDepartment | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/public/departments'),
      api.get('/public/services')
    ])
      .then(([dRes, sRes]) => {
        if (!active) return;
        if (dRes.status === 'fulfilled') setDepartments(dRes.value.data?.data?.departments || []);
        if (sRes.status === 'fulfilled') setServices(sRes.value.data?.data?.services || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const deptServices = (deptId: number) => services.filter((s) => s.department_id === deptId);

  return (
    <PublicLayout>
      <section className="bg-[#123B5D] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0D9488] text-xs font-bold uppercase tracking-wider">
            <Building2 className="w-3.5 h-3.5" /> Clinical Infrastructure
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">Hospital Departments</h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto">
            Operational clinical wings verified in the Alem Ketema Enat General Hospital database.
          </p>
        </div>
      </section>

      <section className="py-14 bg-[#F4F7FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-[#E2E8F0] h-56 animate-pulse" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center text-sm text-[#64748B]">
              No active departments returned from the server right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {departments.map((dept) => {
                const Icon = getDeptIcon(dept.name);
                const linkedServices = deptServices(dept.id);
                return (
                  <article
                    key={dept.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-[#EAF2F8] text-[#0D9488] flex items-center justify-center">
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F7FA] border border-[#E2E8F0] text-[11px] font-bold text-[#123B5D]">
                          <Users className="w-3.5 h-3.5 text-[#0D9488]" />
                          {dept.doctor_count ?? 0} Physicians
                        </span>
                      </div>

                      <h2 className="text-lg font-bold text-[#123B5D]">{dept.name}</h2>
                      <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
                        {dept.description || 'Clinical department operating at Alem Ketema Enat General Hospital.'}
                      </p>

                      {dept.head_doctor_name && (
                        <p className="text-xs text-[#1E293B] mt-3">
                          Department Lead: <strong className="text-[#123B5D]">{dept.head_doctor_name}</strong>
                        </p>
                      )}

                      {linkedServices.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {linkedServices.slice(0, 3).map((s) => (
                            <span key={s.id} className="px-2 py-0.5 rounded-md bg-[#EAF2F8] text-[#123B5D] text-[10px] font-semibold">
                              {s.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDept(dept)}
                        className="text-xs font-bold text-[#123B5D] hover:text-[#0D9488] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Details</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        to={`/book-appointment?departmentId=${dept.id}`}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Book Visit</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {selectedDept && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="p-5 bg-[#123B5D] text-white flex items-center justify-between">
              <h3 className="font-bold text-base">{selectedDept.name}</h3>
              <button type="button" onClick={() => setSelectedDept(null)} aria-label="Close department details" className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs sm:text-sm">
              <p className="text-[#64748B] leading-relaxed">
                {selectedDept.description || 'Clinical department providing specialized inpatient and outpatient services.'}
              </p>
              <div className="bg-[#F4F7FA] p-4 rounded-xl border border-[#E2E8F0] text-xs space-y-1.5">
                <p><strong>Head Physician:</strong> {selectedDept.head_doctor_name || 'Assigned Clinical Lead'}</p>
                <p><strong>Registered Physicians:</strong> {selectedDept.doctor_count ?? 0}</p>
                <p><strong>Available Services:</strong> {deptServices(selectedDept.id).map((s) => s.name).join(', ') || 'Consultations & clinical evaluation'}</p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedDept(null)} className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#64748B] cursor-pointer">
                  Close
                </button>
                <Link
                  to={`/book-appointment?departmentId=${selectedDept.id}`}
                  className="px-5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold"
                >
                  Book Department Appointment
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </PublicLayout>
  );
};

export default DepartmentsPage;
