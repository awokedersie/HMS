import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Banknote, Users, FileText, Clock, CreditCard, Smartphone,
  Building2, Shield, RefreshCw, Search, Filter, Printer,
  TrendingUp, CheckCircle2, AlertTriangle, Lock, Unlock, ShieldCheck, QrCode, X, Wallet
} from 'lucide-react';
import RoleDashboardCharts from '../components/dashboard/RoleDashboardCharts';
import { StatisticCard, StatusToast } from '../components/common/PremiumUI';
import { fmt, getUserDisplayName } from '../utils/format';
import StatCard from '../components/cashier/StatCard';
import InvoiceTable from '../components/cashier/InvoiceTable';
import ReceiptPreview, { ReceiptData, HospitalConfig } from '../components/cashier/ReceiptPreview';
import ShiftManagementModal from '../components/cashier/ShiftManagementModal';
import ZReportModal, { ZReportData } from '../components/cashier/ZReportModal';
import FinanceReconciliationTab from '../components/cashier/FinanceReconciliationTab';
import WristbandScannerModal from '../components/WristbandScannerModal';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface Invoice {
  id: number;
  invoice_number: string;
  patient_name: string;
  patient_id: string;
  invoice_type: string;
  encounter_number?: string;
  total_amount: number;
  amount_paid: number;
  created_at: string;
  status: string;
  items?: Array<{ service: string; quantity: number; unit_price: number; total: number }>;
}

interface Payment {
  id: number;
  receipt_number: string;
  invoice_number: string;
  patient_name: string;
  patient_id: string;
  amount: number;
  payment_method: string;
  provider_reference?: string;
  verification_status?: string;
  reprint_count?: number;
  shift_id?: number;
  payment_date: string;
  cashier_name: string;
  status: string;
}

interface DashboardStats {
  todayPayments: number;
  todayTransactions: number;
  unpaidInvoices: number;
  paidInvoices: number;
  outstandingAmount: number;
  cashPayments: number;
  cardPayments: number;
  telebirrPayments: number;
  bankPayments: number;
  insurancePayments: number;
  pendingDigitalCount?: number;
  pendingDigitalAmount?: number;
}

const CashierDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'unpaid' | 'payments' | 'receipts' | 'shift' | 'finance' | 'billing'>('dashboard');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modals
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [confirmPayInvoice, setConfirmPayInvoice] = useState<Invoice | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [fullReceiptData, setFullReceiptData] = useState<ReceiptData | null>(null);
  const [hospitalConfig, setHospitalConfig] = useState<HospitalConfig | undefined>(undefined);

  // Shift Management & Z-Report
  const [currentShift, setCurrentShift] = useState<any | null>(null);
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [showZReportModal, setShowZReportModal] = useState(false);
  const [currentZReport, setCurrentZReport] = useState<ZReportData | null>(null);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);

  const handlePatientScanVerified = (result: any) => {
    setShowScannerModal(false);
    const patient = result?.patient;
    if (!patient) return;
    const fullName = `${patient.first_name} ${patient.last_name}`;
    setSearch(fullName);
    setActiveTab('unpaid');
    showToast('success', `Identified patient: ${fullName} (${patient.mrn || 'ID #' + patient.id}). Filtering unpaid invoices.`);
  };

  useEffect(() => {
    fetchHospitalConfig();
    fetchCurrentShift();
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [activeTab, statusFilter]);

  const fetchHospitalConfig = async () => {
    try {
      const res = await api.get('/cashier/config');
      setHospitalConfig(res.data.data);
    } catch (err) {
      console.error('Failed to load hospital config:', err);
    }
  };

  const fetchCurrentShift = async () => {
    try {
      const res = await api.get('/cashier/shifts/current');
      setCurrentShift(res.data.data?.shift || null);
    } catch (err) {
      console.error('Failed to load active shift:', err);
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'dashboard') {
        const statsRes = await api.get('/cashier/stats');
        console.log('Stats response:', statsRes.data);
        setStats(statsRes.data.data);
      } else if (activeTab === 'unpaid') {
        const invoicesRes = await api.get('/cashier/invoices/unpaid');
        console.log('Invoices response:', invoicesRes.data);
        setInvoices(invoicesRes.data.data.invoices || []);
      } else if (activeTab === 'payments' || activeTab === 'receipts') {
        const paymentsRes = await api.get('/cashier/payments/history');
        console.log('Payments response:', paymentsRes.data);
        setPayments(paymentsRes.data.data.payments || []);
      } else if (activeTab === 'shift') {
        fetchCurrentShift();
      }
    } catch (error: any) {
      console.error('Fetch error:', error);
      showToast('error', error.response?.data?.message || 'Failed to load cashier data');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const handleViewInvoice = async (invoice: Invoice) => {
    try {
      const res = await api.get(`/invoices/${invoice.id}`);
      setSelectedInvoice({
        ...invoice,
        items: res.data.data.items || []
      });
      setShowDetailModal(true);
    } catch (error) {
      showToast('error', 'Failed to load invoice items');
    }
  };

  const handlePayInvoice = (invoice: Invoice) => {
    setConfirmPayInvoice(invoice);
  };

  const handleConfirmPay = async () => {
    if (!confirmPayInvoice || confirmingPayment) return;
    const balance = Math.max(0, Number(confirmPayInvoice.total_amount) - Number(confirmPayInvoice.amount_paid || 0));
    if (balance <= 0) {
      setConfirmPayInvoice(null);
      return;
    }

    setConfirmingPayment(true);
    try {
      const paymentData = {
        invoice_id: confirmPayInvoice.id,
        amount: balance,
        payment_method: 'cash',
        shift_id: currentShift?.id,
        notes: 'Marked paid upon confirmation'
      };

      const res = await api.post('/cashier/payments/process', paymentData);
      showToast('success', `Invoice marked as paid! Receipt: ${res.data.data.receipt_number}`);
      setConfirmPayInvoice(null);
      fetchDashboardData();
      fetchCurrentShift();

      // Automatically preview generated thermal receipt
      if (res.data.data.payment) {
        handleViewReceipt(res.data.data.payment);
      }
    } catch (error: any) {
      showToast('error', error.response?.data?.message || 'Failed to mark invoice as paid');
    } finally {
      setConfirmingPayment(false);
    }
  };

  const handleViewReceipt = async (payment: Payment | any) => {
    try {
      const identifier = payment.receipt_number || payment.id;
      const res = await api.get(`/cashier/receipt/${identifier}`);
      const data = res.data.data;
      setFullReceiptData({
        ...data.receipt,
        items: data.items || []
      });
      if (data.hospital) {
        setHospitalConfig(data.hospital);
      }
      setShowReceiptModal(true);
    } catch (err) {
      showToast('error', 'Failed to load receipt details');
    }
  };

  const handleReprintReceipt = async () => {
    if (!fullReceiptData?.id) return;
    try {
      const res = await api.post(`/cashier/receipts/${fullReceiptData.id}/reprint`, {
        reason: 'Authorized duplicate requested by patient/cashier'
      });
      const updated = res.data.data;
      setFullReceiptData({
        ...fullReceiptData,
        reprint_count: updated.reprint_count,
        is_reprint: true
      });
      showToast('success', `Reprint authorized (Copy #${updated.reprint_count})`);
      fetchDashboardData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Reprint authorization failed');
    }
  };

  const handleShiftClosed = async (shiftData: any) => {
    setCurrentShift(null);
    showToast('success', 'Shift finalized and closed successfully!');
    try {
      const res = await api.get(`/cashier/shifts/${shiftData.shift.id}/z-report`);
      setCurrentZReport(res.data.data);
      setShowZReportModal(true);
    } catch (err) {
      console.error(err);
    }
    fetchDashboardData();
  };

  const handleHandoverSubmit = async (shiftId: number, notes: string) => {
    try {
      await api.post(`/cashier/shifts/${shiftId}/handover`, { notes });
      showToast('success', 'Shift handover submitted to Finance successfully');
      fetchCurrentShift();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to submit handover');
    }
  };

  const filteredInvoices = invoices.filter(inv =>
    inv.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
    inv.invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
    inv.patient_id?.toLowerCase().includes(search.toLowerCase())
  );

  const filteredPayments = payments.filter(pay =>
    pay.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
    pay.receipt_number?.toLowerCase().includes(search.toLowerCase()) ||
    pay.invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
    pay.provider_reference?.toLowerCase().includes(search.toLowerCase())
  );

  const paymentsPag = useClientPagination(filteredPayments, 10);
  const receiptsPag = useClientPagination(filteredPayments, 10);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <StatusToast
          type={toast.type}
          message={toast.msg}
          onClose={() => setToast(null)}
        />
      )}

      {/* ── Active Cashier Shift Notification Bar ─────────────────────── */}
      <div className={`p-4 rounded-3xl border flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md ${currentShift
        ? 'bg-gradient-to-r from-emerald-950/80 via-slate-900 to-teal-950/80 border-emerald-800/40 text-white'
        : 'bg-gradient-to-r from-amber-950/80 via-slate-900 to-orange-950/80 border-amber-800/40 text-white'
        }`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black ${currentShift ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/30' : 'bg-amber-500/20 text-amber-400 border border-amber-400/30'
            }`}>
            {currentShift ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${currentShift ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                }`}>
                {currentShift ? `Active Shift: ${currentShift.shift_number}` : 'No Active Shift'}
              </span>
              <span className="text-xs text-slate-400 font-mono">Register: {currentShift?.register_id || 'REG-01'}</span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {currentShift
                ? `Opened at ${new Date(currentShift.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} with Opening Float: ${fmt(currentShift.opening_cash)} ETB`
                : 'Transactions require an open shift to maintain cash drawer reconciliation.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {currentShift ? (
            <button
              type="button"
              onClick={() => setShowCloseShiftModal(true)}
              className="px-4 py-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white text-xs font-black rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" /> End Shift & Z-Report
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowOpenShiftModal(true)}
              className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" /> Open Shift
            </button>
          )}
        </div>
      </div>

      {/* Clean Welcome & Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-tight">
              Welcome, {getUserDisplayName(user)}
            </h1>
            <p className="text-xs text-muted-foreground">Cashier & Billing Overview</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="h-9 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" /> Scan Patient QR
          </button>

          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="h-9 w-9 bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground rounded-xl transition-all disabled:opacity-50 flex items-center justify-center cursor-pointer"
            title="Refresh Cashier Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-navy-800 overflow-x-auto">
        {[
          { id: 'dashboard', label: 'Dashboard Overview', icon: TrendingUp },
          { id: 'unpaid', label: 'Unpaid Invoices', icon: FileText },
          { id: 'payments', label: 'Payment Ledger', icon: Wallet },
          { id: 'receipts', label: 'Thermal Receipts', icon: Printer },
          { id: 'shift', label: 'Shift & Z-Report', icon: Clock },
          { id: 'finance', label: 'Finance & Audit', icon: ShieldCheck },
          { id: 'billing', label: 'Patient Billing', icon: Users },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-5 py-3 text-xs font-bold rounded-t-2xl transition-all whitespace-nowrap cursor-pointer ${activeTab === tab.id
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800/80'
              }`}
          >
            <tab.icon className="w-4 h-4" /> {tab.label}
          </button>
        ))}
      </div>

      {/* Dashboard Tab */}
      {activeTab === 'dashboard' && stats && (
        <div className="space-y-5">
          {/* 4 Main KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatisticCard
              title="Today's Collections"
              value={`${fmt(stats.todayPayments)} ETB`}
              icon={Banknote}
              variant="blue"
              subtitle={`${stats.todayTransactions} transactions`}
            />
            <StatisticCard
              title="Paid Invoices"
              value={stats.paidInvoices}
              icon={CheckCircle2}
              variant="blue"
              subtitle="Settled receipts"
              onClick={() => setActiveTab('payments')}
            />
            <StatisticCard
              title="Unpaid Invoices"
              value={stats.unpaidInvoices}
              icon={FileText}
              variant="blue"
              subtitle="Awaiting payment"
              onClick={() => setActiveTab('unpaid')}
            />
            <StatisticCard
              title="Outstanding Balance"
              value={`${fmt(stats.outstandingAmount)} ETB`}
              icon={AlertTriangle}
              variant="blue"
              subtitle="Total receivable"
            />
          </div>

          {/* Visual Analytics Row */}
          <RoleDashboardCharts
            loading={loading}
            donutTitle="Collections by Channel"
            totalLabel="Today (ETB)"
            totalValue={fmt(stats.todayPayments)}
            donutData={[
              { name: 'Cash', value: Number(stats.cashPayments) || 0 },
              { name: 'Card', value: Number(stats.cardPayments) || 0 },
              { name: 'Telebirr', value: Number(stats.telebirrPayments) || 0 },
              { name: 'Bank', value: Number(stats.bankPayments) || 0 },
              { name: 'Insurance', value: Number(stats.insurancePayments) || 0 },
            ]}
            donutActionLabel="Ledger"
            onDonutAction={() => setActiveTab('payments')}
            barTitle="Invoice & Transaction Volume"
            barSubtitle="Paid vs unpaid invoices and today's settled payments"
            barTotalLabel="Transactions"
            barTotalValue={stats.todayTransactions}
            barData={[
              { label: 'Paid', count: stats.paidInvoices },
              { label: 'Unpaid', count: stats.unpaidInvoices },
              { label: 'Transactions', count: stats.todayTransactions },
            ]}
            barSeriesName="Count"
          />

          {/* Payment Method Breakdown */}
          <div className="bg-card rounded-2xl border border-border p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">Revenue Breakdown by Channel</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Settlements recorded in Ethiopian Birr (ETB)</p>
              </div>
              {stats.pendingDigitalCount && stats.pendingDigitalCount > 0 ? (
                <span className="text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 px-3 py-1 rounded-full border border-amber-200">
                  {stats.pendingDigitalCount} Digital Transactions Awaiting Verification
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
              <StatCard label="Cash (Drawer)" value={`${fmt(stats.cashPayments)} ETB`} icon={Banknote} color="bg-primary/10 text-primary" />
              <StatCard label="Card (POS)" value={`${fmt(stats.cardPayments)} ETB`} icon={CreditCard} color="bg-primary/10 text-primary" />
              <StatCard label="Telebirr (Till 654321)" value={`${fmt(stats.telebirrPayments)} ETB`} icon={Smartphone} color="bg-primary/10 text-primary" />
              <StatCard label="CBE Birr / Bank" value={`${fmt(stats.bankPayments)} ETB`} icon={Building2} color="bg-primary/10 text-primary" />
              <StatCard label="Insurance Claims" value={`${fmt(stats.insurancePayments)} ETB`} icon={Shield} color="bg-primary/10 text-primary" />
            </div>
          </div>
        </div>
      )}

      {/* Unpaid Invoices Tab */}
      {activeTab === 'unpaid' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-center bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by patient name, invoice number, or MRN..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">All Status</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
            </select>
          </div>

          <InvoiceTable
            invoices={filteredInvoices}
            onView={handleViewInvoice}
            onPay={handlePayInvoice}
            loading={loading}
          />
        </div>
      )}

      {/* Payments Tab */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search payments by patient name, receipt #, invoice #, or transaction code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Receipt #</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Invoice #</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Amount (ETB)</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Method</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Txn Ref</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Verification</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {loading ? (
                    <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">Loading payment ledger...</td></tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No payment records found</td></tr>
                  ) : paymentsPag.paginatedItems.map((payment) => (
                    <tr key={payment.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3.5 font-mono font-bold text-blue-600 dark:text-blue-400">{payment.receipt_number}</td>
                      <td className="px-4 py-3.5 font-mono text-gray-600 dark:text-gray-400">{payment.invoice_number}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-gray-900 dark:text-white">{payment.patient_name}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{payment.patient_id}</div>
                      </td>
                      <td className="px-4 py-3.5 font-black text-gray-900 dark:text-white font-mono text-sm">
                        {fmt(payment.amount)} ETB
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-2 py-0.5 rounded-full capitalize">
                          {payment.payment_method.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {payment.provider_reference || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${payment.verification_status === 'VERIFIED'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : payment.verification_status === 'REJECTED'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                          {payment.verification_status || 'VERIFIED'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-gray-500 dark:text-gray-400">{new Date(payment.payment_date).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={paymentsPag.page}
              limit={paymentsPag.limit}
              totalItems={paymentsPag.totalItems}
              onPageChange={paymentsPag.setPage}
              onLimitChange={paymentsPag.setLimit}
              itemLabel="payments"
            />
          </div>
        </div>
      )}

      {/* Receipts Tab */}
      {activeTab === 'receipts' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search receipts by receipt number, patient, or invoice..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Receipt #</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Amount</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Method</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Reprints</th>
                    <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Date</th>
                    <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {loading ? (
                    <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">Loading thermal receipts...</td></tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No receipts found</td></tr>
                  ) : receiptsPag.paginatedItems.map((payment) => (
                    <tr key={payment.id} className="hover:bg-primary/[0.03] transition-colors">
                      <td className="px-4 py-3.5 font-bold text-sm text-blue-600 dark:text-blue-400 font-mono">{payment.receipt_number}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-gray-900 dark:text-white">{payment.patient_name}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{payment.patient_id}</div>
                      </td>
                      <td className="px-4 py-3.5 font-black text-gray-900 dark:text-white font-mono">{fmt(payment.amount)} ETB</td>
                      <td className="px-4 py-3.5 capitalize">{payment.payment_method.replace('_', ' ')}</td>
                      <td className="px-4 py-3.5">
                        {payment.reprint_count && payment.reprint_count > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            {payment.reprint_count} copies
                          </span>
                        ) : (
                          <span className="text-gray-400">Original</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-gray-500 dark:text-gray-400">{new Date(payment.payment_date).toLocaleString()}</td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          onClick={() => handleViewReceipt(payment)}
                          className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5" /> Thermal Preview
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={receiptsPag.page}
              limit={receiptsPag.limit}
              totalItems={receiptsPag.totalItems}
              onPageChange={receiptsPag.setPage}
              onLimitChange={receiptsPag.setLimit}
              itemLabel="receipts"
            />
          </div>
        </div>
      )}

      {/* Shift & Z-Report Tab */}
      {activeTab === 'shift' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mb-2">
              Cashier Shift Lifecycle & End-of-Day Closeout
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              Manage your drawer float, perform midday/end-of-day cash reconciliation, and generate the official Z-Report.
            </p>

            {currentShift ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-750 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-black uppercase text-slate-400">Shift Number</span>
                    <p className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">{currentShift.shift_number}</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-750 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-black uppercase text-slate-400">Workstation</span>
                    <p className="text-base font-black text-slate-900 dark:text-white font-mono mt-1">{currentShift.register_id}</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-750 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-black uppercase text-slate-400">Opening Cash Float</span>
                    <p className="text-base font-black text-slate-900 dark:text-white font-mono mt-1">{fmt(currentShift.opening_cash)} ETB</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-750 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-black uppercase text-slate-400">Opened Timestamp</span>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1">{new Date(currentShift.opened_at).toLocaleString()}</p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCloseShiftModal(true)}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-2xl shadow-lg transition-all flex items-center gap-2"
                  >
                    <Lock className="w-4 h-4" /> Finalize Shift & Produce Z-Report
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-10 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                <Lock className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">No Register Shift Currently Active</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-4">
                  Open a shift and record your starting drawer cash float to start processing patient invoices and receipts.
                </p>
                <button
                  type="button"
                  onClick={() => setShowOpenShiftModal(true)}
                  className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs rounded-xl shadow transition-all"
                >
                  Open Cashier Shift
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Finance & Audit Tab */}
      {activeTab === 'finance' && (
        <FinanceReconciliationTab />
      )}

      {/* Patient Billing Tab */}
      {activeTab === 'billing' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center">
          <Users className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Patient Billing Search</h3>
          <p className="text-gray-500 dark:text-gray-400 mb-6">Search for a patient to view their complete billing history and outstanding balances.</p>
          <div className="relative max-w-md mx-auto">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Enter patient ID or name..."
              className="w-full pl-10 pr-4 py-3 border border-gray-200 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      )}

      {/* Read-only Invoice Details Modal */}
      {showDetailModal && selectedInvoice && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">
                  Invoice {selectedInvoice.invoice_number}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 capitalize">
                  {selectedInvoice.invoice_type} • Status: {selectedInvoice.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-gray-50 dark:bg-gray-900/40 rounded-xl p-4">
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Patient</p>
                  <p className="font-semibold text-gray-900 dark:text-white">{selectedInvoice.patient_name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Date</p>
                  <p className="font-semibold text-gray-900 dark:text-white">{new Date(selectedInvoice.created_at).toLocaleDateString()}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Total Amount</p>
                  <p className="font-bold text-gray-900 dark:text-white">{fmt(selectedInvoice.total_amount)} ETB</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Balance Due</p>
                  <p className="font-bold text-primary">
                    {fmt(Math.max(0, Number(selectedInvoice.total_amount) - Number(selectedInvoice.amount_paid || 0)))} ETB
                  </p>
                </div>
              </div>

              {selectedInvoice.items && selectedInvoice.items.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Invoice Items</h3>
                  <div className="divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                    {selectedInvoice.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3.5 py-2.5 text-xs bg-white dark:bg-gray-800">
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{item.service}</p>
                          <p className="text-gray-500 dark:text-gray-400">Qty: {item.quantity} × {fmt(item.unit_price)} ETB</p>
                        </div>
                        <span className="font-bold text-gray-900 dark:text-white">{fmt(item.total)} ETB</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Read-only Confirm Payment Modal */}
      {confirmPayInvoice && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-gray-900 dark:text-white">Confirm Payment</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Mark invoice as Paid</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPayInvoice(null)}
                disabled={confirmingPayment}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Invoice</span>
                  <span className="font-bold text-gray-900 dark:text-white">{confirmPayInvoice.invoice_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Patient</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{confirmPayInvoice.patient_name}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
                  <span className="font-semibold text-gray-700 dark:text-gray-300">Amount to Settle</span>
                  <span className="text-lg font-extrabold text-primary">
                    {fmt(Math.max(0, Number(confirmPayInvoice.total_amount) - Number(confirmPayInvoice.amount_paid || 0)))} ETB
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Confirm payment receipt to update this invoice status to <span className="font-bold text-gray-700 dark:text-gray-200">Paid</span>.
              </p>
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmPayInvoice(null)}
                  disabled={confirmingPayment}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPay}
                  disabled={confirmingPayment}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {confirmingPayment ? 'Confirming...' : 'Confirm & Mark Paid'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Preview Modal */}
      {showReceiptModal && fullReceiptData && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-700">
              <h2 className="text-base font-extrabold text-gray-900 dark:text-white">
                Thermal Receipt Slip
              </h2>
              <button onClick={() => setShowReceiptModal(false)} className="text-gray-400 hover:text-gray-600">
                <Filter className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <ReceiptPreview
                receipt={fullReceiptData}
                hospital={hospitalConfig}
                onPrint={() => window.print()}
                onReprint={handleReprintReceipt}
                onClose={() => setShowReceiptModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Open Shift Modal */}
      <ShiftManagementModal
        mode="open"
        isOpen={showOpenShiftModal}
        onClose={() => setShowOpenShiftModal(false)}
        onSuccess={(shift) => {
          setCurrentShift(shift);
          showToast('success', `Shift ${shift.shift_number} successfully opened!`);
        }}
      />

      {/* Close Shift Modal */}
      {currentShift && (
        <ShiftManagementModal
          mode="close"
          isOpen={showCloseShiftModal}
          onClose={() => setShowCloseShiftModal(false)}
          activeShift={currentShift}
          onSuccess={handleShiftClosed}
        />
      )}

      {/* Z-Report Modal */}
      {currentZReport && (
        <ZReportModal
          isOpen={showZReportModal}
          onClose={() => setShowZReportModal(false)}
          zReport={currentZReport}
          onHandover={handleHandoverSubmit}
        />
      )}
      {/* ── Cashier Patient QR Scanner Modal ── */}
      {showScannerModal && (
        <WristbandScannerModal
          isOpen={showScannerModal}
          onClose={() => setShowScannerModal(false)}
          onPatientVerified={handlePatientScanVerified}
          continueLabel="Filter Patient Invoices"
        />
      )}
    </div>
  );
};

export default CashierDashboard;