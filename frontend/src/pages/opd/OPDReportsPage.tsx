import React, { useEffect, useState } from 'react';
import { FileText, Download, Printer, RefreshCw } from 'lucide-react';
import { opdApi, downloadAuthorizedExport } from './opdApi';
import { useToast } from '../../contexts/ToastContext';
import { TablePagination, useClientPagination } from '../../components/common/TablePagination';

const REPORT_TYPES = [
  { id: 'daily', label: 'Daily OPD Activity Report' },
  { id: 'weekly', label: 'Weekly OPD Report' },
  { id: 'monthly', label: 'Monthly OPD Report' },
  { id: 'department', label: 'Department Performance Report' },
  { id: 'doctor_workload', label: 'Doctor Workload Report' },
  { id: 'waiting_time', label: 'Patient Waiting-Time Report' },
  { id: 'assignment', label: 'Patient Assignment Report' },
  { id: 'emergency', label: 'Emergency Activity Report' },
  { id: 'staff_coverage', label: 'Staff Coverage Report' },
];

const OPDReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const today = new Date().toISOString().slice(0, 10);

  const [reportType, setReportType] = useState('daily');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState('');

  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [report, setReport] = useState<{ title: string; columns: any[]; rows: any[] }>({
    title: 'Daily OPD Activity Report',
    columns: [],
    rows: []
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadFilters = async () => {
    try {
      const res = await opdApi.getAssignmentOptions();
      if (res.data?.success) {
        setDepartments(res.data.data.departments || []);
        setDoctors(res.data.data.allDoctors || []);
      }
    } catch {}
  };

  const loadReport = async () => {
    try {
      setLoading(true);
      const res = await opdApi.getReports({
        reportType,
        startDate,
        endDate,
        departmentId: departmentId || undefined,
        doctorId: doctorId || undefined,
        status: status || undefined
      });
      if (res.data?.success) {
        setReport({
          title: res.data.data.title,
          columns: res.data.data.columns || [],
          rows: res.data.data.rows || []
        });
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to generate OPD report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFilters();
  }, []);

  useEffect(() => {
    if (reportType === 'weekly') {
      setStartDate(new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
      setEndDate(today);
    } else if (reportType === 'monthly') {
      setStartDate(new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
      setEndDate(today);
    }
  }, [reportType]);

  useEffect(() => {
    loadReport();
  }, [reportType, startDate, endDate, departmentId, doctorId, status]);

  const { page, setPage, limit, setLimit, totalItems, paginatedItems } = useClientPagination(report.rows, 15);

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      await downloadAuthorizedExport(
        '/opd-coordinator/reports/export',
        { reportType, startDate, endDate, departmentId: departmentId || undefined, doctorId: doctorId || undefined, status: status || undefined },
        `akeh-${reportType}-${startDate}.csv`
      );
      showToast('success', 'Report exported as Excel-compatible CSV');
    } catch {
      showToast('error', 'Failed to export CSV report');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <FileText className="w-4 h-4" />
            Database-Driven Operational Reporting Suite
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">OPD Reports</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Generate, filter, print (PDF), and export verified outpatient operational reports directly from PostgreSQL records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting...' : 'Export Excel (CSV)'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.id}
            type="button"
            onClick={() => setReportType(rt.id)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              reportType === rt.id
                ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                : 'bg-card text-foreground border-border hover:bg-muted'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 print:hidden">
        <div>
          <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">Department</label>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">Doctor</label>
          <select
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Doctors</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.first_name} {d.last_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">Patient Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
          >
            <option value="">All Statuses</option>
            <option value="WAITING_FOR_OPD_COORDINATOR">Ready for Assignment</option>
            <option value="WAITING_FOR_CONSULTATION">Waiting Consultation</option>
            <option value="IN_CONSULTATION">In Consultation</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={loadReport}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Run Report
          </button>
        </div>
      </div>

      {/* Report Data Card */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-foreground">{report.title}</h2>
            <p className="text-xs text-muted-foreground">
              Alem Ketema Enat General Hospital • Period: {startDate} to {endDate} • {report.rows.length} record(s)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {report.columns.map((col) => (
                  <th key={col.key} className="py-3 px-4 font-bold whitespace-nowrap">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={Math.max(1, report.columns.length)} className="py-10 text-center text-muted-foreground">Generating report from database...</td></tr>
              ) : paginatedItems.length === 0 ? (
                <tr><td colSpan={Math.max(1, report.columns.length)} className="py-10 text-center text-muted-foreground">No records found for this date range and filter selection.</td></tr>
              ) : (
                paginatedItems.map((row, idx) => (
                  <tr key={idx} className="hover:bg-muted/30">
                    {report.columns.map((col) => (
                      <td key={col.key} className="py-2.5 px-4 text-foreground">
                        {row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== '' ? String(row[col.key]) : '—'}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="print:hidden">
          <TablePagination
            page={page}
            limit={limit}
            totalItems={totalItems}
            onPageChange={setPage}
            onLimitChange={setLimit}
            itemLabel="rows"
          />
        </div>
      </div>
    </div>
  );
};

export default OPDReportsPage;
