import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getDashboardRouteForRole } from '../utils/roleRoutes';
import api from '../services/api';
import {
  Users, Stethoscope, Activity,
  Bed, RefreshCw, Building2, Shield,
  CreditCard, FileText, ArrowUpRight, Calendar
} from 'lucide-react';
import {
  DashboardHeader,
  WelcomeBanner,
  StatisticCard,
  ChartCard,
  ErrorBanner
} from '../components/common/PremiumUI';

const DashboardAnalyticsCharts = lazy(() => import('../components/dashboard/DashboardAnalyticsCharts'));

interface DashboardStats {
  totalPatients: number;
  activeDoctors: number;
  todayAppointments: number;
  availableBeds: number;
  pendingInvoices: number;
  currentAdmissions: number;
  todayRevenue: number;
}

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  totalPatients: number;
  totalDoctors: number;
  totalDepartments: number;
}

const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [revenueData, setRevenueData] = useState<any[]>([]);
  const [appointmentData, setAppointmentData] = useState<any[]>([]);
  const [diseaseData, setDiseaseData] = useState<any[]>([]);
  const [patientMonthly, setPatientMonthly] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [revenuePeriod, setRevenuePeriod] = useState<'week' | 'month' | 'year'>('month');
  const [error, setError] = useState<string | null>(null);

  const isAdminRole = user?.role === 'super_admin' || user?.role === 'admin';

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, adminRes, revenueRes, apptRes, diseaseRes, patientRes] = await Promise.allSettled([
        api.get('/reports/dashboard-stats'),
        isAdminRole ? api.get('/admin/stats') : Promise.resolve(null as any),
        api.get(`/reports/revenue?period=${revenuePeriod}`),
        api.get('/reports/appointments'),
        api.get('/reports/diseases'),
        api.get('/reports/patients'),
      ]);

      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data.data);
      if (adminRes.status === 'fulfilled' && adminRes.value?.data?.data) setAdminStats(adminRes.value.data.data);
      if (revenueRes.status === 'fulfilled') setRevenueData(revenueRes.value.data.data.chart || []);
      if (apptRes.status === 'fulfilled') {
        setAppointmentData(
          (apptRes.value.data.data.byStatus || []).map((d: any) => ({
            name: d.status.charAt(0).toUpperCase() + d.status.slice(1),
            value: parseInt(d.count) || 0
          }))
        );
      }
      if (diseaseRes.status === 'fulfilled') setDiseaseData(diseaseRes.value.data.data.topDiseases || []);
      if (patientRes.status === 'fulfilled') setPatientMonthly(patientRes.value.data.data.monthly || []);

      if (statsRes.status === 'rejected' && revenueRes.status === 'rejected' && apptRes.status === 'rejected') {
        setError('Unable to load hospital telemetry metrics. Please check your connection and retry.');
      }
    } catch {
      setError('Unable to load telemetry metrics. Showing active clinical state.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [revenuePeriod]);

  // Route role-guarded users to their primary role dashboard
  useEffect(() => {
    if (!user) return;
    const target = getDashboardRouteForRole(user.role);
    if (target !== '/dashboard') {
      navigate(target, { replace: true });
    }
  }, [user, navigate]);

  const roleHeaderConfig =
    user?.role === 'super_admin'
      ? {
          title: 'Hospital Executive Command Center',
          amharicTitle: 'የሆስፒታል አመራር ማዕከል',
          subtitle: 'Real-time clinical census, revenue intelligence, and cross-department telemetry',
          badge: 'Super Admin',
        }
      : user?.role === 'admin'
      ? {
          title: 'Hospital Administration Dashboard',
          amharicTitle: 'የሲስተም አስተዳደር ማዕከል',
          subtitle: 'Staff accounts, department capacity, operational analytics, and service controls',
          badge: 'System Admin',
        }
      : {
          title: 'Medical Director Operations Dashboard',
          amharicTitle: 'የሜዲካል ዳይሬክተር ማዕከል',
          subtitle: 'Department capacity, inpatient admissions, board governance, and financial telemetry',
          badge: 'Medical Director',
        };

  return (
    <div className="space-y-6">
      {/* ── 1. Master Healthcare SaaS Header ─────────────────────────── */}
      <DashboardHeader
        title={roleHeaderConfig.title}
        amharicTitle={roleHeaderConfig.amharicTitle}
        subtitle={roleHeaderConfig.subtitle}
        badge={roleHeaderConfig.badge}
        icon={Building2}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {isAdminRole && (
              <button
                type="button"
                onClick={() => navigate('/admin/users')}
                className="btn-enterprise-secondary"
              >
                <Shield className="w-4 h-4 text-[#0D9488]" />
                <span>Staff Directory</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="btn-enterprise-secondary"
            >
              <FileText className="w-4 h-4 text-[#2563EB]" />
              <span>Analytics</span>
            </button>
            <button
              type="button"
              onClick={fetchDashboardData}
              disabled={loading}
              className="btn-enterprise-primary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* ── 2. Luminous Welcome Banner ───────────────────────────────── */}
      <WelcomeBanner
        userName={`${user?.firstName || 'Staff'} ${user?.lastName || ''}`}
        roleName={user?.role === 'hospital_manager' ? 'Medical Director' : (user?.role?.replace(/_/g, ' ') || 'Executive')}
        departmentName="North Shewa Healthcare Network"
        metrics={[
          { label: 'Active Beds', value: stats?.availableBeds ?? '—' },
          { label: 'Admissions', value: stats?.currentAdmissions ?? '—' },
          { label: 'Revenue (ETB)', value: stats?.todayRevenue != null ? Number(stats.todayRevenue).toLocaleString() : '0' }
        ]}
      />

      {error && (
        <ErrorBanner
          title="Telemetry Notice"
          message={error}
          variant="warning"
          onRetry={fetchDashboardData}
          onDismiss={() => setError(null)}
        />
      )}

      {/* ── 3. Enterprise KPI Statistic Cards ────────────────────────── */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <StatisticCard
          title="Total Patients"
          amharicTitle="ጠቅላላ ታካሚዎች"
          value={adminStats?.totalPatients ?? stats?.totalPatients ?? '—'}
          icon={Users}
          variant="cyan"
          subtitle="Hospital Census"
          onClick={() => navigate('/patients')}
        />
        <StatisticCard
          title="Today's Appointments"
          amharicTitle="የዛሬ ቀጠሮዎች"
          value={stats?.todayAppointments ?? '—'}
          icon={Calendar}
          variant="blue"
          subtitle="Scheduled Bookings"
          onClick={() => navigate('/appointments')}
        />
        <StatisticCard
          title="Available Doctors"
          amharicTitle="ሀኪሞች"
          value={adminStats?.totalDoctors ?? stats?.activeDoctors ?? '—'}
          icon={Stethoscope}
          variant="teal"
          subtitle="Clinicians On Call"
          onClick={() => navigate('/doctors')}
        />
        <StatisticCard
          title="Clinical Units"
          amharicTitle="ክፍሎች"
          value={adminStats?.totalDepartments ?? 8}
          icon={Building2}
          variant="purple"
          subtitle="Departments"
          onClick={() => navigate('/departments-admin')}
        />
        <StatisticCard
          title="Admissions"
          amharicTitle="የተኛ ታካሚ"
          value={stats?.currentAdmissions ?? '—'}
          icon={Activity}
          variant="teal"
          subtitle="Inpatient Census"
          onClick={() => navigate('/admissions')}
        />
        <StatisticCard
          title="Available Beds"
          amharicTitle="ክፍት አልጋ"
          value={stats?.availableBeds ?? '—'}
          icon={Bed}
          variant="amber"
          subtitle="Ward Capacity"
          onClick={() => navigate('/beds')}
        />
        <StatisticCard
          title="Pending Invoices"
          amharicTitle="ክፍያ የሚጠባበቁ"
          value={stats?.pendingInvoices ?? '—'}
          icon={Shield}
          variant="rose"
          subtitle="Billing Queue"
          onClick={() => navigate('/invoices')}
        />
        <StatisticCard
          title="Today's Revenue"
          amharicTitle="የዛሬ ገቢ"
          value={stats?.todayRevenue != null ? `ETB ${Number(stats.todayRevenue).toLocaleString()}` : 'ETB 0'}
          icon={CreditCard}
          variant="teal"
          change="TeleBirr / Cash"
          changeType="positive"
          subtitle="Reconciled"
          onClick={() => navigate('/finance-reports')}
        />
      </div>

      {/* ── 4. Lazy-Loaded Clinical & Financial Telemetry Charts ──── */}
      <Suspense fallback={
        <div className="h-72 rounded-2xl bg-white dark:bg-slate-900/40 border border-[#E2E8F0] dark:border-slate-800/80 animate-pulse flex flex-col items-center justify-center p-6 space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#0D9488] border-t-transparent animate-spin" />
          <p className="text-xs text-[#64748B] dark:text-slate-400 font-medium">Loading analytics charts...</p>
        </div>
      }>
        <DashboardAnalyticsCharts
          loading={loading}
          revenuePeriod={revenuePeriod}
          onPeriodChange={setRevenuePeriod}
          revenueData={revenueData}
          appointmentData={appointmentData}
          patientMonthly={patientMonthly}
        />
      </Suspense>

      {/* ── 6. Morbidity & Disease Analytics ─────────────────────────── */}
      {diseaseData.length > 0 && (
        <ChartCard
          title="Top Clinical Morbidities & Diagnoses"
          subtitle="Prevalence of clinical conditions recorded across Outpatient & Emergency consultations"
          actions={
            <button
              onClick={() => navigate('/reports')}
              className="text-xs font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>Full Morbidity Report</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {diseaseData.slice(0, 8).map((d: any, i: number) => {
              const maxCount = parseInt(diseaseData[0]?.count || 1);
              const pct = Math.min(100, Math.round(((parseInt(d.count) || 0) / maxCount) * 100));
              return (
                <div key={i} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{d.disease_name}</span>
                    <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{d.count} cases</span>
                  </div>
                  <div className="w-full bg-[#E2E8F0] dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0D9488] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </ChartCard>
      )}
    </div>
  );
};

export default DashboardPage;
