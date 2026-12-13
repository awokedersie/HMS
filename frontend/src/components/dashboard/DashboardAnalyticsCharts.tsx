import React from 'react';
import PatientRegistrationChart, { RegistrationPoint } from './PatientRegistrationChart';
import AppointmentStatisticsChart, { AppointmentStatusSlice } from './AppointmentStatisticsChart';
import RevenueChart, { RevenuePeriod, RevenuePoint } from './RevenueChart';

interface DashboardAnalyticsChartsProps {
  loading: boolean;
  revenuePeriod: RevenuePeriod;
  onPeriodChange: (period: RevenuePeriod) => void;
  revenueData: RevenuePoint[];
  appointmentData: AppointmentStatusSlice[];
  patientDaily?: RegistrationPoint[];
  patientWeekly?: RegistrationPoint[];
  patientMonthly: Array<{ month?: string; label?: string; count: number | string }>;
}

export const DashboardAnalyticsCharts: React.FC<DashboardAnalyticsChartsProps> = ({
  loading,
  revenuePeriod,
  onPeriodChange,
  revenueData,
  appointmentData,
  patientDaily = [],
  patientWeekly = [],
  patientMonthly,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      <PatientRegistrationChart
        loading={loading}
        daily={patientDaily}
        weekly={patientWeekly}
        monthly={patientMonthly}
      />
      <AppointmentStatisticsChart
        loading={loading}
        data={appointmentData}
      />
      <RevenueChart
        loading={loading}
        period={revenuePeriod}
        onPeriodChange={onPeriodChange}
        data={revenueData}
      />
    </div>
  );
};

export default DashboardAnalyticsCharts;
