import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Users } from 'lucide-react';
import { ChartCard } from '../common/PremiumUI';

export interface RegistrationPoint {
  label: string;
  count: number;
}

interface PatientRegistrationChartProps {
  loading?: boolean;
  daily?: RegistrationPoint[];
  weekly?: RegistrationPoint[];
  monthly?: Array<{ month?: string; label?: string; count: number | string }>;
}

type TrendRange = 'daily' | 'weekly' | 'monthly';

export const PatientRegistrationChart: React.FC<PatientRegistrationChartProps> = ({
  loading = false,
  daily = [],
  weekly = [],
  monthly = [],
}) => {
  const [range, setRange] = useState<TrendRange>('monthly');

  const chartData = React.useMemo(() => {
    const raw =
      range === 'daily'
        ? daily
        : range === 'weekly'
        ? weekly
        : monthly.map((m) => ({
            label: m.label || m.month || '',
            count: Number(m.count) || 0,
          }));

    return raw.map((item) => ({
      label: item.label,
      count: Number(item.count) || 0,
    }));
  }, [range, daily, weekly, monthly]);

  return (
    <ChartCard
      title="Patient Registration Trend"
      subtitle="Verified intake volume over time"
      actions={
        <div className="flex items-center gap-1 bg-[#F4F7FA] dark:bg-slate-800 p-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          {(['daily', 'weekly', 'monthly'] as TrendRange[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setRange(opt)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition cursor-pointer ${
                range === opt
                  ? 'bg-[#123B5D] text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-white'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      }
    >
      <div className="h-64 w-full pt-2">
        {loading ? (
          <div className="h-full flex flex-col justify-end gap-3 px-2 animate-pulse">
            <div className="h-36 bg-[#EAF2F8] dark:bg-slate-800 rounded-xl" />
            <div className="h-3 bg-[#EAF2F8] dark:bg-slate-800 rounded w-2/3 mx-auto" />
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] dark:bg-slate-800 text-[#0D9488] flex items-center justify-center mb-2">
              <Users className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-200">
              No registrations recorded for this window
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              Switch range or register new patients to populate trends.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="regTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#123B5D',
                  borderColor: '#173E5B',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                }}
                formatter={(val: any) => [`${val} patients`, 'Registrations']}
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#0D9488"
                strokeWidth={2.5}
                fill="url(#regTrendFill)"
                isAnimationActive={false}
                activeDot={{ r: 5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </ChartCard>
  );
};

export default PatientRegistrationChart;
