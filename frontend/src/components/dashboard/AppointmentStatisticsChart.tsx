import React from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { CalendarDays } from 'lucide-react';
import { ChartCard } from '../common/PremiumUI';

export interface AppointmentStatusSlice {
  name: string;
  value: number;
}

interface AppointmentStatisticsChartProps {
  loading?: boolean;
  data: AppointmentStatusSlice[];
}

const SLICE_COLOR_MAP: Record<string, string> = {
  Completed: '#2563EB', // Blue for completed
  Pending: '#0D9488',   // Teal for pending
  Cancelled: '#F59E0B', // Orange for cancelled
};

export const AppointmentStatisticsChart: React.FC<AppointmentStatisticsChartProps> = ({
  loading = false,
  data,
}) => {
  const { normalizedSlices, totalAppointments } = React.useMemo(() => {
    let completed = 0;
    let pending = 0;
    let cancelled = 0;

    for (const item of data) {
      const key = item.name.toLowerCase();
      const val = Number(item.value) || 0;
      if (key.includes('complete')) {
        completed += val;
      } else if (key.includes('cancel') || key.includes('no_show') || key.includes('no-show')) {
        cancelled += val;
      } else {
        pending += val;
      }
    }

    const slices = [
      { name: 'Completed', value: completed },
      { name: 'Pending', value: pending },
      { name: 'Cancelled', value: cancelled },
    ].filter((s) => s.value > 0);

    return {
      normalizedSlices: slices,
      totalAppointments: completed + pending + cancelled,
    };
  }, [data]);

  return (
    <ChartCard
      title="Appointment Statistics"
      subtitle="Completed, pending, and cancelled breakdown"
    >
      <div className="h-64 flex flex-col justify-between pt-1">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <div className="w-36 h-36 rounded-full border-[14px] border-[#EAF2F8] dark:border-slate-800 animate-pulse" />
          </div>
        ) : normalizedSlices.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] dark:bg-slate-800 text-[#2563EB] flex items-center justify-center mb-2">
              <CalendarDays className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-200">
              No appointment statistics yet
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
              Scheduled bookings will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            <div className="relative h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={normalizedSlices}
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    isAnimationActive={false}
                  >
                    {normalizedSlices.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={SLICE_COLOR_MAP[entry.name] || '#0D9488'}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#123B5D',
                      borderColor: '#173E5B',
                      borderRadius: '12px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    formatter={(value: any, name: any) => [`${value} visits`, name]}
                  />
                </PieChart>
              </ResponsiveContainer>

              {/* Centered Total Label */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold text-[#1E293B] dark:text-white font-mono leading-none">
                  {totalAppointments}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mt-1">
                  Total
                </span>
              </div>
            </div>

            {/* Clean Color Legend */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-800 text-center">
              {[
                { label: 'Completed', color: '#2563EB', val: normalizedSlices.find((s) => s.name === 'Completed')?.value ?? 0 },
                { label: 'Pending', color: '#0D9488', val: normalizedSlices.find((s) => s.name === 'Pending')?.value ?? 0 },
                { label: 'Cancelled', color: '#F59E0B', val: normalizedSlices.find((s) => s.name === 'Cancelled')?.value ?? 0 },
              ].map((item) => (
                <div key={item.label} className="flex flex-col items-center">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span>{item.label}</span>
                  </div>
                  <span className="text-xs font-bold text-[#1E293B] dark:text-white font-mono">
                    {item.val}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </ChartCard>
  );
};

export default AppointmentStatisticsChart;
