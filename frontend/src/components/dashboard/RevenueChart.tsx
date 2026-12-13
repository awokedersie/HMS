import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Wallet } from 'lucide-react';
import { ChartCard } from '../common/PremiumUI';

export type RevenuePeriod = 'today' | 'week' | 'month' | 'year';

export interface RevenuePoint {
  period: string;
  revenue: number;
}

interface RevenueChartProps {
  loading?: boolean;
  period: RevenuePeriod;
  onPeriodChange: (period: RevenuePeriod) => void;
  data: RevenuePoint[];
}

const PERIOD_OPTIONS: Array<{ id: RevenuePeriod; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: '7 Days' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

export const RevenueChart: React.FC<RevenueChartProps> = ({
  loading = false,
  period,
  onPeriodChange,
  data,
}) => {
  const chartData = React.useMemo(
    () =>
      data.map((d) => ({
        period: d.period,
        revenue: Number(d.revenue) || 0,
      })),
    [data]
  );

  return (
    <ChartCard
      title="Revenue Overview"
      subtitle="Verified collections (ETB)"
      actions={
        <div className="flex items-center gap-1 bg-[#F4F7FA] dark:bg-slate-800 p-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPeriodChange(opt.id)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                period === opt.id
                  ? 'bg-[#0D9488] text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="h-64 w-full pt-2">
        {loading ? (
          <div className="h-full flex items-end justify-around gap-2 px-4 pb-4 animate-pulse">
            {[45, 70, 55, 85, 60, 75].map((h, i) => (
              <div
                key={i}
                className="w-8 bg-[#EAF2F8] dark:bg-slate-800 rounded-t-md"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] dark:bg-slate-800 text-[#123B5D] dark:text-teal-400 flex items-center justify-center mb-2">
              <Wallet className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-200">
              No collections recorded for this period
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              Choose another date range to inspect revenue history.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#123B5D',
                  borderColor: '#173E5B',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                }}
                formatter={(v: any) => [`ETB ${Number(v).toLocaleString()}`, 'Revenue']}
              />
              <Bar dataKey="revenue" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </ChartCard>
  );
};

export default RevenueChart;
