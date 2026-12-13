import React, { useState, useEffect, Suspense, lazy, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getDashboardRouteForRole } from '../utils/roleRoutes';
import api from '../services/api';
import {
  Users,
  CalendarDays,
  Hourglass,
  Building2,
  Stethoscope,
  FlaskConical,
  Pill,
  Wallet,
  RefreshCw,
  Shield,
  FileText,
  ArrowUpRight,
} from 'lucide-react';
import {
  DashboardHeader,
  StatisticCard,
  ChartCard,
  ErrorBanner,
} from '../components/common/PremiumUI';
import type { RevenuePeriod, RevenuePoint } from '../components/dashboard/RevenueChart';
import type { RegistrationPoint } from '../components/dashboard/PatientRegistrationChart';
import type { AppointmentStatusSlice } from '../components/dashboard/AppointmentStatisticsChart';
import EmergencyAlertCard, { EmergencyAlertItem } from '../components/dashboard/EmergencyAlertCard';
import SmartPatientQueue, { SmartQueueRow } from '../components/dashboard/SmartPatientQueue';
import RecentActivities, { HospitalActivityItem } from '../components/dashboard/RecentActivities';
import HospitalFooter from '../components/dashboard/HospitalFooter';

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

interface OpdMetrics {
  inTriage: number;
  waitingForDoctors: number;
  inConsultation: number;
  availableDoctors: number;
  labPending: number;
  pharmacyPending: number;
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
  const [opdMetrics, setOpdMetrics] = useState<OpdMetrics | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [revenueData, setRevenueData] = useState<RevenuePoint[]>([]);
  const [revenuePeriod, setRevenuePeriod] = useState<RevenuePeriod>('month');
  const [revenueLoading, setRevenueLoading] = useState(false);

  const [appointmentData, setAppointmentData] = useState<AppointmentStatusSlice[]>([]);
  const [patientDaily, setPatientDaily] = useState<RegistrationPoint[]>([]);
  const [patientWeekly, setPatientWeekly] = useState<RegistrationPoint[]>([]);
  const [patientMonthly, setPatientMonthly] = useState<Array<{ month?: string; label?: string; count: number | string }>>([]);
  const [diseaseData, setDiseaseData] = useState<any[]>([]);

  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlertItem[]>([]);
  const [queueRows, setQueueRows] = useState<SmartQueueRow[]>([]);
  const [activities, setActivities] = useState<HospitalActivityItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdminRole = user?.role === 'super_admin' || user?.role === 'admin';
  const canSeeAdminSummary = user?.role === 'super_admin' || user?.role === 'admin' || user?.role === 'hospital_manager';

  const fetchRevenueSeries = useCallback(async (period: RevenuePeriod) => {
    setRevenueLoading(true);
    try {
      const res = await api.get(`/reports/revenue?period=${period}`);
      setRevenueData(res.data?.data?.chart || []);
    } catch {
      // Keep previous series cleanly on transient error
    } finally {
      setRevenueLoading(false);
    }
  }, []);

  const fetchQueueOnly = useCallback(async () => {
    setQueueLoading(true);
    try {
      const res = await api.get('/opd');
      setQueueRows(res.data?.data?.queue || []);
    } catch {
      // Preserve last loaded queue
    } finally {
      setQueueLoading(false);
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        statsRes,
        opdMetricsRes,
        adminRes,
        apptRes,
        patientRes,
        diseaseRes,
        emergencyRes,
        queueRes,
        activitiesRes,
      ] = await Promise.allSettled([
        api.get('/reports/dashboard-stats'),
        api.get('/opd/dashboard-metrics'),
        canSeeAdminSummary ? api.get('/admin/stats') : Promise.resolve(null as any),
        api.get('/reports/appointments'),
        api.get('/reports/patients'),
        api.get('/reports/diseases'),
        api.get('/emergency/active'),
        api.get('/opd'),
        api.get('/reports/recent-activities'),
      ]);

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data?.data || null);
      }

      if (opdMetricsRes.status === 'fulfilled') {
        const d = opdMetricsRes.value.data?.data;
        if (d) {
          setOpdMetrics({
            inTriage: Number(d.kpis?.inTriage ?? 0),
            waitingForDoctors: Number(d.kpis?.waitingForDoctors ?? 0),
            inConsultation: Number(d.kpis?.inConsultation ?? 0),
            availableDoctors: Number(d.kpis?.availableDoctors ?? 0),
            labPending: Number(d.workstationQueues?.laboratory ?? 0),
            pharmacyPending: Number(d.workstationQueues?.pharmacy ?? 0),
          });
        }
      }

      if (adminRes.status === 'fulfilled' && adminRes.value?.data?.data) {
        setAdminStats(adminRes.value.data.data);
      }

      if (apptRes.status === 'fulfilled') {
        setAppointmentData(
          (apptRes.value.data?.data?.byStatus || []).map((d: any) => ({
            name: String(d.status || 'pending').charAt(0).toUpperCase() + String(d.status || 'pending').slice(1),
            value: parseInt(d.count, 10) || 0,
          }))
        );
      }

      if (patientRes.status === 'fulfilled') {
        const pData = patientRes.value.data?.data || {};
        setPatientDaily(pData.daily || []);
        setPatientWeekly(pData.weekly || []);
        setPatientMonthly(pData.monthly || []);
      }

      if (diseaseRes.status === 'fulfilled') {
        setDiseaseData(diseaseRes.value.data?.data?.topDiseases || []);
      }

      if (emergencyRes.status === 'fulfilled') {
        const eData = emergencyRes.value.data?.data;
        const list = Array.isArray(eData) ? eData : eData?.alerts || [];
        setEmergencyAlerts(list);
      }

      if (queueRes.status === 'fulfilled') {
        setQueueRows(queueRes.value.data?.data?.queue || []);
      }

      if (activitiesRes.status === 'fulfilled') {
        setActivities(activitiesRes.value.data?.data?.activities || []);
      }

      if (
        statsRes.status === 'rejected' &&
        opdMetricsRes.status === 'rejected' &&
        apptRes.status === 'rejected'
      ) {
        setError('Unable to load hospital telemetry metrics. Please verify your connection and retry.');
      }
    } catch {
      setError('Unable to load telemetry metrics. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [canSeeAdminSummary]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    fetchRevenueSeries(revenuePeriod);
  }, [revenuePeriod, fetchRevenueSeries]);

  // Route role-guarded users to their primary role workbench
  useEffect(() => {
    if (!user) return;
    const target = getDashboardRouteForRole(user.role);
    if (target !== '/dashboard') {
      navigate(target, { replace: true });
    }
  }, [user, navigate]);

  const userFullName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'Administrator';
  const roleBadge =
    user?.role === 'super_admin'
      ? 'Super Admin'
      : user?.role === 'admin'
      ? 'Hospital Admin'
      : 'Medical Director';

  const patientsInOpd = (opdMetrics?.waitingForDoctors ?? 0) + (opdMetrics?.inConsultation ?? 0);

  return (
    <div className="space-y-6">
      {/* ── 1. Dashboard Page Header with Live Africa/Addis_Ababa Clock ── */}
      <DashboardHeader
        title="Hospital Dashboard"
        amharicTitle="የሆስፒታል ዳሽቦርድ"
        subtitle={`Welcome back, ${userFullName} – Alem Ketema Enat General Hospital.`}
        badge={roleBadge}
        icon={Building2}
        showLiveClock={true}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {isAdminRole && (
              <button
                type="button"
                onClick={() => navigate('/admin/users')}
                className="btn-enterprise-secondary"
              >
                <Shield className="w-4 h-4 text-[#0D9488]" />
                <span>Users & Access</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="btn-enterprise-secondary"
            >
              <FileText className="w-4 h-4 text-[#2563EB]" />
              <span>Reports</span>
            </button>
            <button
              type="button"
              onClick={() => {
                fetchDashboardData();
                fetchRevenueSeries(revenuePeriod);
              }}
              disabled={loading}
              className="btn-enterprise-primary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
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

      {/* ── 2. Eight Real-Data Hospital Statistic Cards ─────────────────── */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-4 gap-4">
        <StatisticCard
          title="Total Patients"
          amharicTitle="ጠቅላላ ታካሚዎች"
          value={loading ? '—' : (adminStats?.totalPatients ?? stats?.totalPatients ?? 0).toLocaleString()}
          icon={Users}
          variant="navy"
          subtitle="Registered in registry"
          onClick={() => navigate('/patients')}
        />
        <StatisticCard
          title="Today's Appointments"
          amharicTitle="የዛሬ ቀጠሮዎች"
          value={loading ? '—' : (stats?.todayAppointments ?? 0).toLocaleString()}
          icon={CalendarDays}
          variant="teal"
          subtitle="Scheduled visits today"
          onClick={() => navigate('/appointments')}
        />
        <StatisticCard
          title="Waiting for Triage"
          amharicTitle="ትራያዥ የሚጠባበቁ"
          value={loading ? '—' : (opdMetrics?.inTriage ?? 0).toLocaleString()}
          icon={Hourglass}
          variant="orange"
          subtitle="Active triage queue"
          onClick={() => navigate('/triage')}
        />
        <StatisticCard
          title="Patients in OPD"
          amharicTitle="በOPD ያሉ ታካሚዎች"
          value={loading ? '—' : patientsInOpd.toLocaleString()}
          icon={Building2}
          variant="blue"
          subtitle="OPD consultation flow"
          onClick={() => navigate('/queue-management')}
        />
        <StatisticCard
          title="Available Doctors"
          amharicTitle="ዝግጁ ሀኪሞች"
          value={loading ? '—' : (opdMetrics?.availableDoctors ?? stats?.activeDoctors ?? 0).toLocaleString()}
          icon={Stethoscope}
          variant="green"
          subtitle="Clinicians on call"
          onClick={() => navigate('/doctors')}
        />
        <StatisticCard
          title="Lab Requests"
          amharicTitle="የላብራቶሪ ትዕዛዞች"
          value={loading ? '—' : (opdMetrics?.labPending ?? 0).toLocaleString()}
          icon={FlaskConical}
          variant="purple"
          subtitle="Pending lab queue"
          onClick={() => navigate('/lab-tests')}
        />
        <StatisticCard
          title="Pharmacy Orders"
          amharicTitle="የፋርማሲ ትዕዛዞች"
          value={loading ? '—' : (opdMetrics?.pharmacyPending ?? 0).toLocaleString()}
          icon={Pill}
          variant="teal"
          subtitle="Pending prescriptions"
          onClick={() => navigate('/prescriptions')}
        />
        <StatisticCard
          title="Today's Revenue"
          amharicTitle="የዛሬ ገቢ"
          value={loading ? '—' : `ETB ${Number(stats?.todayRevenue ?? 0).toLocaleString()}`}
          icon={Wallet}
          variant="green"
          subtitle="Collected payments (ETB)"
          onClick={() => navigate('/finance-reports')}
        />
      </div>

      {/* ── 3. Hospital Analytics Section (3 Charts in 1 Desktop Row) ──── */}
      <Suspense
        fallback={
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-800 animate-pulse p-5"
              />
            ))}
          </div>
        }
      >
        <DashboardAnalyticsCharts
          loading={loading || revenueLoading}
          revenuePeriod={revenuePeriod}
          onPeriodChange={setRevenuePeriod}
          revenueData={revenueData}
          appointmentData={appointmentData}
          patientDaily={patientDaily}
          patientWeekly={patientWeekly}
          patientMonthly={patientMonthly}
        />
      </Suspense>

      {/* ── 4. Operational Row: Emergency Alerts, Smart Queue & Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-4 flex flex-col">
          <EmergencyAlertCard
            alerts={emergencyAlerts}
            loading={loading}
            canViewPatientDetails={canSeeAdminSummary}
          />
        </div>
        <div className="lg:col-span-5 flex flex-col">
          <SmartPatientQueue
            queue={queueRows}
            loading={loading || queueLoading}
            onRefresh={fetchQueueOnly}
          />
        </div>
        <div className="lg:col-span-3 flex flex-col">
          <RecentActivities activities={activities} loading={loading} />
        </div>
      </div>

      {/* ── 5. Morbidity & Clinical Breakdown (Real Diagnoses Data) ────── */}
      {diseaseData.length > 0 && (
        <ChartCard
          title="Top Clinical Diagnoses & Morbidity"
          subtitle="Prevalence recorded across Outpatient & Emergency consultations"
          actions={
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="text-xs font-semibold text-[#0D9488] flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>Full Morbidity Report</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            {diseaseData.slice(0, 8).map((d: any, i: number) => {
              const maxCount = Math.max(1, parseInt(diseaseData[0]?.count || '1', 10));
              const pct = Math.min(100, Math.round(((parseInt(d.count, 10) || 0) / maxCount) * 100));
              return (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-[#F4F7FA] dark:bg-navy-950/60 border border-[#E2E8F0] dark:border-navy-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1E293B] dark:text-slate-200 truncate">
                      {d.disease_name}
                    </span>
                    <span className="font-mono font-bold text-[#123B5D] dark:text-cyan-400">
                      {d.count} cases
                    </span>
                  </div>
                  <div className="w-full bg-[#E2E8F0] dark:bg-navy-800 h-2 rounded-full overflow-hidden">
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

      {/* ── 6. Hospital Branding Footer ─────────────────────────────────── */}
      <HospitalFooter />
    </div>
  );
};

export default DashboardPage;
