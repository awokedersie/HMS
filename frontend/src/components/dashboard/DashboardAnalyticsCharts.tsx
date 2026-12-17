import React from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { Activity, Calendar, Users, MoreHorizontal } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

interface RevenuePoint {
  period: string;
  revenue: number;
}

interface DistributionItem {
  name: string;
  value: number;
}

interface MonthlyIntakeItem {
  month: string;
  count: number;
}

interface DashboardAnalyticsChartsProps {
  loading: boolean;
  revenuePeriod: 'week' | 'month' | 'year';
  onPeriodChange: (period: 'week' | 'month' | 'year') => void;
  revenueData: RevenuePoint[];
  appointmentData: DistributionItem[];
  patientMonthly: MonthlyIntakeItem[];
  totalPatients?: number;
  totalStaff?: number;
  onNavigatePatients?: () => void;
  onNavigateReports?: () => void;
}

const DONUT_COLORS = ['#94A3B8', '#7B93DB', '#2553D6', '#4F78F2', '#CBD5E1', '#1D42B8'];

export const DashboardAnalyticsCharts: React.FC<DashboardAnalyticsChartsProps> = ({
  loading,
  revenuePeriod,
  onPeriodChange,
  revenueData,
  appointmentData,
  patientMonthly,
  totalPatients = 0,
  totalStaff = 0,
  onNavigatePatients,
  onNavigateReports,
}) => {
  const { brandConfig, isDark } = useTheme();
  const primaryColor = brandConfig.chartColors[0];
  const secondaryColor = brandConfig.chartColors[1];

  const gridStroke = isDark ? '#334155' : '#e5ebf3';
  const axisTickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f1d38' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
    borderRadius: '12px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
  };

  const monthlyTotal = patientMonthly.reduce((acc, item) => acc + (Number(item.count) || 0), 0);
  const donutTotal = appointmentData.reduce((acc, item) => acc + (Number(item.value) || 0), 0) || totalPatients;

  return (
    <div className="space-y-5">
      {/* ── Primary 2-Column Row Matching Reference Screenshot (Donut + Bar) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Card (5 cols): Patients / Clinical Distribution Donut */}
        <div className="lg:col-span-5 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Patients</h3>
            <button
              type="button"
              onClick={onNavigatePatients}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
              title="View Patient Directory"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          {loading || appointmentData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-muted-foreground text-xs">
              <div className="text-center">
                <Calendar className="w-8 h-8 mx-auto opacity-30 mb-2 text-primary" />
                <p>{loading ? 'Loading patient analytics...' : 'No appointment breakdown recorded'}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 my-auto py-2">
              <div className="sm:col-span-7 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={appointmentData}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {appointmentData.map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-5 space-y-4">
                <div>
                  <span className="block text-xs font-medium text-muted-foreground">Total Patients</span>
                  <span className="block text-xl font-extrabold text-foreground mt-0.5">
                    {donutTotal.toLocaleString()}
                  </span>
                </div>

                <div className="space-y-2">
                  {appointmentData.slice(0, 5).map((item, idx) => (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        />
                        <span className="text-muted-foreground truncate">{item.name}</span>
                      </div>
                      <span className="font-semibold text-foreground tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Card (7 cols): Monthly Patient Intake Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <h3 className="text-base font-bold text-foreground tracking-tight">Patient Intake</h3>
              <p className="text-xs text-muted-foreground">Monthly registrations across hospital pathways</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  {totalStaff > 0 ? 'Active Staff / Total' : 'Total Intake'}
                </span>
                <span className="block text-lg font-extrabold text-foreground leading-tight">
                  {(monthlyTotal || totalPatients).toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={onNavigateReports}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                title="View Detailed Reports"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="h-56 w-full pt-2">
            {loading || patientMonthly.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
                <div className="text-center">
                  <Users className="w-8 h-8 mx-auto opacity-30 mb-2 text-primary" />
                  <p>{loading ? 'Aggregating monthly intake...' : 'No monthly registration records'}</p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={patientMonthly} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barSize={38}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.7} vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(37,83,214,0.05)' }} />
                  <Bar dataKey="count" name="Patients" fill={primaryColor} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* ── Revenue Stream Card ── */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-border/70">
          <div>
            <h3 className="text-base font-bold text-foreground tracking-tight">
              Financial Performance & Revenue Stream
            </h3>
            <p className="text-xs text-muted-foreground">
              Consolidated outpatient, pharmacy, lab, and inpatient service receipts (ETB)
            </p>
          </div>
          <div className="flex items-center gap-1 bg-secondary p-1 rounded-xl border border-border self-start sm:self-auto">
            {(['week', 'month', 'year'] as const).map(period => (
              <button
                key={period}
                type="button"
                onClick={() => onPeriodChange(period)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition capitalize cursor-pointer ${
                  revenuePeriod === period
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {period}
              </button>
            ))}
          </div>
        </div>

        <div className="h-60 w-full pt-1">
          {loading || revenueData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
              <div className="text-center space-y-2">
                <Activity className="w-8 h-8 mx-auto opacity-30 animate-pulse text-primary" />
                <p>{loading ? 'Aggregating financial telemetry...' : 'No revenue records for this window'}</p>
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="premiumRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={primaryColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={secondaryColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.7} vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: any) => [`ETB ${parseFloat(v).toLocaleString()}`, 'Collections']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke={primaryColor}
                  strokeWidth={2.5}
                  fill="url(#premiumRevenueGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardAnalyticsCharts;
