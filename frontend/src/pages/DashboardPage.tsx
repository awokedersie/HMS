import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getDashboardRouteForRole } from '../utils/roleRoutes';
import { getUserDisplayName } from '../utils/format';
import api from '../services/api';
import {
  Users, Stethoscope, Calendar, CreditCard,
  LayoutGrid, Download, RefreshCw, MoreHorizontal,
  ArrowDown, ArrowUpRight, Eye
} from 'lucide-react';
import {
  StatisticCard,
  ErrorBanner
} from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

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

interface DoctorRow {
  id: number;
  first_name: string;
  last_name: string;
  specialization?: string;
  department_name?: string;
  is_available?: boolean;
}

interface PatientRow {
  id: number;
  first_name: string;
  last_name: string;
  gender?: string;
  blood_type?: string;
  patient_status?: string;
}

const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [revenueData, setRevenueData] = useState<any[]>([]);
  const [appointmentData, setAppointmentData] = useState<any[]>([]);
  const [patientMonthly, setPatientMonthly] = useState<any[]>([]);
  const [topDoctors, setTopDoctors] = useState<DoctorRow[]>([]);
  const [newPatients, setNewPatients] = useState<PatientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [revenuePeriod, setRevenuePeriod] = useState<'week' | 'month' | 'year'>('week');
  const [error, setError] = useState<string | null>(null);
  const doctorsPag = useClientPagination(topDoctors, 5);
  const patientsPag = useClientPagination(newPatients, 5);

  const isAdminRole = user?.role === 'super_admin';

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, adminRes, revenueRes, apptRes, patientRes, doctorsRes, patientsListRes] = await Promise.allSettled([
        api.get('/reports/dashboard-stats'),
        isAdminRole ? api.get('/admin/stats') : Promise.resolve(null as any),
        api.get(`/reports/revenue?period=${revenuePeriod}`),
        api.get('/reports/appointments'),
        api.get('/reports/patients'),
        api.get('/doctors'),
        api.get('/patients?limit=25'),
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
      if (patientRes.status === 'fulfilled') setPatientMonthly(patientRes.value.data.data.monthly || []);
      if (doctorsRes.status === 'fulfilled') {
        setTopDoctors(doctorsRes.value.data?.data?.doctors || []);
      }
      if (patientsListRes.status === 'fulfilled') {
        setNewPatients(patientsListRes.value.data?.data?.patients || []);
      }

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

  const handleExportSummary = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Total Patients', String(adminStats?.totalPatients ?? stats?.totalPatients ?? 0)],
      ['Total Doctors', String(adminStats?.totalDoctors ?? stats?.activeDoctors ?? 0)],
      ['Today Appointments', String(stats?.todayAppointments ?? 0)],
      ['Today Revenue (ETB)', String(stats?.todayRevenue ?? 0)],
      ['Available Beds', String(stats?.availableBeds ?? 0)],
      ['Current Admissions', String(stats?.currentAdmissions ?? 0)],
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hms-dashboard-${revenuePeriod}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getInitials = (first?: string, last?: string) =>
    `${(first || 'U')[0]}${(last || '')[0] || ''}`.toUpperCase();

  return (
    <div className="space-y-5">
      {/* ── 1. Dashboard Overview Top Row (Matching Reference Image) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-tight">
              Welcome, {getUserDisplayName(user)}
            </h1>
            <p className="text-xs text-muted-foreground">Dashboard Overview</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={revenuePeriod}
            onChange={(e) => setRevenuePeriod(e.target.value as 'week' | 'month' | 'year')}
            aria-label="Report period"
            className="h-9 px-3 rounded-xl bg-card border border-border text-xs font-semibold text-foreground shadow-2xs focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
          >
            <option value="week">Last Week</option>
            <option value="month">Last Month</option>
            <option value="year">This Year</option>
          </select>

          <button
            type="button"
            onClick={handleExportSummary}
            className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <span>Export</span>
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={fetchDashboardData}
            disabled={loading}
            title="Refresh Dashboard"
            aria-label="Refresh Dashboard"
            className="h-9 w-9 rounded-xl bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground transition flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Telemetry Notice"
          message={error}
          variant="warning"
          onRetry={fetchDashboardData}
          onDismiss={() => setError(null)}
        />
      )}

      {/* ── 2. 4 KPI Cards Row (Identical Layout to Reference Image) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatisticCard
          title="Total Patients"
          value={adminStats?.totalPatients ?? stats?.totalPatients ?? 0}
          icon={Users}
          variant="blue"
          change="+14%"
          changeType="positive"
          subtitle="vs past month"
          onClick={() => navigate('/patients')}
        />
        <StatisticCard
          title="Total Doctors"
          value={adminStats?.totalDoctors ?? stats?.activeDoctors ?? 0}
          icon={Stethoscope}
          variant="blue"
          change={`${adminStats?.totalDepartments ?? 8} units`}
          changeType="positive"
          subtitle="active roster"
          onClick={() => navigate('/doctors')}
        />
        <StatisticCard
          title="Appointments"
          value={stats?.todayAppointments ?? 0}
          icon={Calendar}
          variant="blue"
          change={`${stats?.currentAdmissions ?? 0} admitted`}
          changeType="neutral"
          subtitle={`${stats?.availableBeds ?? 0} beds free`}
          onClick={() => navigate('/appointments')}
        />
        <StatisticCard
          title="Total Earnings"
          value={`ETB ${Number(stats?.todayRevenue ?? 0).toLocaleString()}`}
          icon={CreditCard}
          variant="blue"
          change={`${stats?.pendingInvoices ?? 0} pending`}
          changeType="positive"
          subtitle="today's collections"
          onClick={() => navigate('/finance-reports')}
        />
      </div>

      {/* ── 3. Middle Analytics Row (Donut + Bar + Revenue Stream) ──── */}
      <Suspense fallback={
        <div className="h-72 rounded-2xl bg-card border border-border animate-pulse flex flex-col items-center justify-center p-6 space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs text-muted-foreground font-medium">Loading visual analytics...</p>
        </div>
      }>
        <DashboardAnalyticsCharts
          loading={loading}
          revenuePeriod={revenuePeriod}
          onPeriodChange={setRevenuePeriod}
          revenueData={revenueData}
          appointmentData={appointmentData}
          patientMonthly={patientMonthly}
          totalPatients={adminStats?.totalPatients ?? stats?.totalPatients ?? 0}
          totalStaff={adminStats?.activeUsers ?? 0}
          onNavigatePatients={() => navigate('/patients')}
          onNavigateReports={() => navigate('/reports')}
        />
      </Suspense>

      {/* ── 4. Bottom Two-Column Tables (Top Doctors & New Patients) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Doctors Table Card */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-foreground tracking-tight">Top Doctors</h3>
            <button
              type="button"
              onClick={() => navigate('/doctors')}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
              title="View All Doctors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">Doctors <ArrowDown className="w-3 h-3" /></span>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">Department <ArrowDown className="w-3 h-3" /></span>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {doctorsPag.totalItems === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                        {loading ? 'Loading doctors...' : 'No doctors found'}
                      </td>
                    </tr>
                  ) : (
                    doctorsPag.paginatedItems.map((doc) => {
                      const isActive = doc.is_available !== false;
                      return (
                        <tr key={doc.id} className="hover:bg-primary/[0.03] transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                                {getInitials(doc.first_name, doc.last_name)}
                              </div>
                              <span className="font-semibold text-foreground truncate max-w-[140px]">
                                Dr. {doc.first_name} {doc.last_name}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground truncate max-w-[150px]">
                            {doc.department_name || doc.specialization || 'General Medicine'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                isActive
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-primary' : 'bg-rose-500'}`} />
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate('/doctors')}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition cursor-pointer"
                              title="Open Doctor Directory"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={doctorsPag.page}
              limit={doctorsPag.limit}
              totalItems={doctorsPag.totalItems}
              onPageChange={doctorsPag.setPage}
              onLimitChange={doctorsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="doctors"
              roundedFooter={false}
            />
          </div>
        </div>

        {/* New Patients Table Card */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-foreground tracking-tight">New Patients</h3>
            <button
              type="button"
              onClick={() => navigate('/patients')}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
              title="View All Patients"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">Name <ArrowDown className="w-3 h-3" /></span>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">Blood / Info <ArrowDown className="w-3 h-3" /></span>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {patientsPag.totalItems === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                        {loading ? 'Loading patients...' : 'No recent patients found'}
                      </td>
                    </tr>
                  ) : (
                    patientsPag.paginatedItems.map((pat) => {
                      const isInactive = (pat.patient_status || '').toLowerCase() === 'inactive';
                      return (
                        <tr key={pat.id} className="hover:bg-primary/[0.03] transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                                {getInitials(pat.first_name, pat.last_name)}
                              </div>
                              <span className="font-semibold text-foreground truncate max-w-[140px]">
                                {pat.first_name} {pat.last_name}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground capitalize">
                            {[pat.gender, pat.blood_type].filter(Boolean).join(' · ') || `MRN #${pat.id}`}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                !isInactive
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${!isInactive ? 'bg-primary' : 'bg-rose-500'}`} />
                              {!isInactive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate('/patients')}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition cursor-pointer"
                              title="View Patient Record"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={patientsPag.page}
              limit={patientsPag.limit}
              totalItems={patientsPag.totalItems}
              onPageChange={patientsPag.setPage}
              onLimitChange={patientsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="patients"
              roundedFooter={false}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
