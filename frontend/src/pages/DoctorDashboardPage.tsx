import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  QrCode, CalendarDays, ClipboardList, Users,
  Pill, RefreshCw, Stethoscope, ArrowUpRight, LayoutGrid
} from 'lucide-react';
import WristbandScannerModal from '../components/WristbandScannerModal';
import { getRolePatientWorkflowUrl, getRoleWorkflowLabel } from '../utils/roleWorkflowRouting';
import { getUserDisplayName } from '../utils/format';
import RoleDashboardCharts from '../components/dashboard/RoleDashboardCharts';
import {
  StatisticCard,
  ErrorBanner
} from '../components/common/PremiumUI';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface DoctorDashboardData {
  stats: {
    todayAppointments: number;
    pendingAppointments: number;
    activePatients: number;
    prescriptions: number;
    labTests: number;
    vitalsCount: number;
  };
  appointmentBreakdown: Array<{ name: string; value: number }>;
  appointments: Array<{
    id: number;
    patient_name: string;
    appointment_date: string;
    status: string;
    reason: string;
  }>;
  labTests: Array<{
    id: number;
    patient_name: string;
    test_name: string;
    status: string;
  }>;
}

const DoctorDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const appointmentsPag = useClientPagination(data?.appointments || [], 5);
  const labTestsPag = useClientPagination(data?.labTests || [], 5);

  const handlePatientScanContinue = (result: any) => {
    setShowScannerModal(false);
    const patient = result?.patient;
    if (patient?.id) {
      navigate(getRolePatientWorkflowUrl(user?.role || 'doctor', patient.id));
    }
  };

  const fetchDoctorDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [appointmentsRes, vitalsRes, prescriptionsRes, labTestsRes] = await Promise.allSettled([
        api.get('/appointments'),
        api.get('/vitals'),
        api.get('/prescriptions'),
        api.get('/lab-tests'),
      ]);

      const appointments = appointmentsRes.status === 'fulfilled' ? (appointmentsRes.value.data?.data?.appointments || []) : [];
      const vitals = vitalsRes.status === 'fulfilled' ? (vitalsRes.value.data?.data?.vitals || []) : [];
      const prescriptions = prescriptionsRes.status === 'fulfilled' ? (prescriptionsRes.value.data?.data?.prescriptions || []) : [];
      const labTests = labTestsRes.status === 'fulfilled' ? (labTestsRes.value.data?.data?.lab_tests || []) : [];

      const appointmentSummary: Record<string, number> = appointments.reduce((acc: Record<string, number>, item: any) => {
        const status = item.status || 'scheduled';
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      }, {});

      const upcoming = appointments.filter((item: any) => ['scheduled', 'confirmed'].includes(item.status));
      const patientFocus = Array.from(new Set(vitals.map((item: any) => item.patient_name).filter(Boolean))).length;

      setData({
        stats: {
          todayAppointments: appointments.length,
          pendingAppointments: (appointmentSummary.confirmed || 0) + (appointmentSummary.scheduled || 0),
          activePatients: patientFocus,
          prescriptions: prescriptions.length,
          labTests: labTests.length,
          vitalsCount: vitals.length,
        },
        appointmentBreakdown: Object.entries(appointmentSummary).map(([status, count]) => ({
          name: status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' '),
          value: count,
        })),
        appointments: upcoming,
        labTests,
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load doctor dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctorDashboard();
  }, []);

  const activityBarData = useMemo(() => [
    { label: 'Appointments', count: data?.stats.todayAppointments ?? 0 },
    { label: 'Vitals', count: data?.stats.vitalsCount ?? 0 },
    { label: 'Prescriptions', count: data?.stats.prescriptions ?? 0 },
    { label: 'Lab Orders', count: data?.stats.labTests ?? 0 },
  ], [data]);

  const rawDoctorName = getUserDisplayName(user, 'Physician');
  const doctorName = rawDoctorName.replace(/^Dr\.?\s+/i, '');

  return (
    <div className="space-y-5">
      {/* ── 1. Welcome & Header Row ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-tight">
              Welcome, Dr. {doctorName}
            </h1>
            <p className="text-xs text-muted-foreground">Clinical Overview</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/consultation')}
            className="h-9 px-3.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Stethoscope className="w-4 h-4" />
            <span>Consultation Desk</span>
          </button>
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-9 px-3 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary border border-primary/25 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan QR</span>
          </button>
          <button
            type="button"
            onClick={fetchDoctorDashboard}
            disabled={loading}
            className="h-9 w-9 rounded-xl bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground disabled:opacity-50 flex items-center justify-center transition cursor-pointer"
            title="Refresh dashboard"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Clinical Dashboard Notice"
          message={error}
          variant="warning"
          onRetry={fetchDoctorDashboard}
          onDismiss={() => setError(null)}
        />
      )}

      {/* ── 2. 4 KPI Cards Row ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatisticCard
          title="Appointments"
          value={loading ? '—' : (data?.stats.todayAppointments ?? 0)}
          icon={CalendarDays}
          variant="blue"
          subtitle="Scheduled visits"
          onClick={() => navigate('/appointments')}
        />
        <StatisticCard
          title="Pending Review"
          value={loading ? '—' : (data?.stats.pendingAppointments ?? 0)}
          icon={ClipboardList}
          variant="blue"
          subtitle="Awaiting consultation"
          onClick={() => navigate('/consultation')}
        />
        <StatisticCard
          title="Active Patients"
          value={loading ? '—' : (data?.stats.activePatients ?? 0)}
          icon={Users}
          variant="blue"
          subtitle="With recorded vitals"
          onClick={() => navigate('/patients')}
        />
        <StatisticCard
          title="Prescriptions & Labs"
          value={loading ? '—' : ((data?.stats.prescriptions ?? 0) + (data?.stats.labTests ?? 0))}
          icon={Pill}
          variant="blue"
          subtitle={`${data?.stats.prescriptions ?? 0} Rx · ${data?.stats.labTests ?? 0} Labs`}
          onClick={() => navigate('/prescriptions')}
        />
      </div>

      {/* ── 3. Visual Charts Row ───────────────────────────────────── */}
      <RoleDashboardCharts
        loading={loading}
        donutTitle="Appointments Status"
        totalLabel="Total Visits"
        totalValue={data?.stats.todayAppointments ?? 0}
        donutData={data?.appointmentBreakdown || []}
        donutActionLabel="Schedule"
        onDonutAction={() => navigate('/appointments')}
        barTitle="Clinical Activity"
        barSubtitle="Appointments, vitals, prescriptions, and diagnostic orders"
        barTotalLabel="Total Records"
        barTotalValue={activityBarData.reduce((s, x) => s + x.count, 0)}
        barData={activityBarData}
        barSeriesName="Records"
      />

      {/* ── 4. Compact 5-Row Clinical Tables ───────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Upcoming Appointments */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Upcoming Appointments</h3>
            <button
              type="button"
              onClick={() => navigate('/appointments')}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Full Schedule</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Reason</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {appointmentsPag.totalItems === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                        {loading ? 'Loading appointments...' : 'No upcoming appointments'}
                      </td>
                    </tr>
                  ) : (
                    appointmentsPag.paginatedItems.map(item => (
                      <tr
                        key={item.id}
                        onClick={() => navigate('/consultation')}
                        className="hover:bg-primary/[0.03] transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 font-semibold text-foreground truncate max-w-[140px]">
                          {item.patient_name || 'Patient'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground truncate max-w-[150px]">
                          {item.reason || 'Consultation'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary capitalize">
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-muted-foreground font-mono">
                          {new Date(item.appointment_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={appointmentsPag.page}
              limit={appointmentsPag.limit}
              totalItems={appointmentsPag.totalItems}
              onPageChange={appointmentsPag.setPage}
              onLimitChange={appointmentsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="appointments"
              roundedFooter={false}
            />
          </div>
        </div>

        {/* Recent Laboratory Orders */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Recent Lab Orders</h3>
            <button
              type="button"
              onClick={() => navigate('/lab-tests')}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>All Orders</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Test</th>
                    <th className="px-4 py-3 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {labTestsPag.totalItems === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                        {loading ? 'Loading lab orders...' : 'No lab orders recorded'}
                      </td>
                    </tr>
                  ) : (
                    labTestsPag.paginatedItems.map(item => (
                      <tr key={item.id} className="hover:bg-primary/[0.03] transition-colors">
                        <td className="px-4 py-3 font-semibold text-foreground truncate max-w-[150px]">{item.test_name}</td>
                        <td className="px-4 py-3 text-muted-foreground truncate max-w-[140px]">{item.patient_name}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary uppercase">
                            {item.status || 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={labTestsPag.page}
              limit={labTestsPag.limit}
              totalItems={labTestsPag.totalItems}
              onPageChange={labTestsPag.setPage}
              onLimitChange={labTestsPag.setLimit}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="lab orders"
              roundedFooter={false}
            />
          </div>
        </div>
      </div>

      {/* ── 5. Wristband Scanner Modal ──────────────────────────────── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onContinue={handlePatientScanContinue}
          continueLabel={`Open in ${getRoleWorkflowLabel(user?.role || 'doctor')}`}
        />
      )}
    </div>
  );
};

export default DoctorDashboardPage;
