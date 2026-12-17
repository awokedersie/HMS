import React from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

const DONUT_COLORS = ['#2553D6', '#5B82F3', '#93B0FA', '#64748B', '#0EA5E9', '#10B981'];

export interface DonutSlice {
  name: string;
  value: number;
}

export interface BarDatum {
  label: string;
  count: number;
}

interface RoleDashboardChartsProps {
  loading?: boolean;
  donutTitle: string;
  totalLabel: string;
  totalValue: number | string;
  donutData: DonutSlice[];
  donutActionLabel?: string;
  onDonutAction?: () => void;
  barTitle: string;
  barSubtitle?: string;
  barTotalLabel?: string;
  barTotalValue?: number | string;
  barData: BarDatum[];
  barSeriesName?: string;
}

/**
 * Shared 2-column visual analytics row (Donut + Bar chart) matching the
 * Modern Healthcare Blue dashboard design across all role dashboards.
 */
export const RoleDashboardCharts: React.FC<RoleDashboardChartsProps> = ({
  loading = false,
  donutTitle,
  totalLabel,
  totalValue,
  donutData,
  donutActionLabel,
  onDonutAction,
  barTitle,
  barSubtitle,
  barTotalLabel = 'Total',
  barTotalValue,
  barData,
  barSeriesName = 'Count',
}) => {
  const { brandConfig, isDark } = useTheme();
  const primaryColor = brandConfig.chartColors[0];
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

  const visibleDonut = donutData.filter(d => d.value > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left (5 cols): Status / Distribution Donut */}
      <div className="lg:col-span-5 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-foreground tracking-tight">{donutTitle}</h3>
          {donutActionLabel && onDonutAction && (
            <button
              type="button"
              onClick={onDonutAction}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>{donutActionLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-52 flex items-center justify-center text-muted-foreground text-xs">
            Loading chart...
          </div>
        ) : visibleDonut.length === 0 ? (
          <div className="h-52 flex items-center justify-center text-muted-foreground text-xs">
            No distribution data recorded yet
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 my-auto py-1">
            <div className="sm:col-span-7 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={visibleDonut}
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2}
                    dataKey="value"
                    stroke="none"
                  >
                    {visibleDonut.map((_, i) => (
                      <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-5 space-y-3">
              <div>
                <span className="block text-xs font-medium text-muted-foreground">{totalLabel}</span>
                <span className="block text-xl font-extrabold text-foreground mt-0.5">
                  {typeof totalValue === 'number' ? totalValue.toLocaleString() : totalValue}
                </span>
              </div>
              <div className="space-y-2">
                {visibleDonut.slice(0, 5).map((item, idx) => (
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

      {/* Right (7 cols): Activity / Breakdown Bar Chart */}
      <div className="lg:col-span-7 rounded-2xl bg-card border border-border p-5 shadow-2xs flex flex-col justify-between">
        <div className="flex items-start justify-between gap-4 mb-2">
          <div>
            <h3 className="text-base font-bold text-foreground tracking-tight">{barTitle}</h3>
            {barSubtitle && <p className="text-xs text-muted-foreground">{barSubtitle}</p>}
          </div>
          {barTotalValue !== undefined && (
            <div className="text-right shrink-0">
              <span className="block text-[11px] font-medium text-muted-foreground">{barTotalLabel}</span>
              <span className="block text-lg font-extrabold text-foreground leading-tight">
                {typeof barTotalValue === 'number' ? barTotalValue.toLocaleString() : barTotalValue}
              </span>
            </div>
          )}
        </div>

        <div className="h-52 w-full pt-2">
          {loading ? (
            <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
              Loading activity chart...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barSize={40}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.7} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(37,83,214,0.05)' }}
                />
                <Bar dataKey="count" name={barSeriesName} fill={primaryColor} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoleDashboardCharts;
