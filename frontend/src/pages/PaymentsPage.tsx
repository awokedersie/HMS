import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { Search, CreditCard, RefreshCw, FileText, X } from 'lucide-react';
import { fmt } from '../utils/format';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface Payment {
  id: number;
  invoice_id: number;
  patient_name: string;
  amount: number;
  invoice_total: number;
  payment_method: string;
  payment_date: string;
  receipt_number?: string;
  transaction_id?: string;
  received_by_email?: string;
  notes?: string;
}

const methodColors: Record<string, string> = {
  cash: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  card: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  insurance: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
  online: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300',
  check: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  mobile_money: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  bank_transfer: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300',
};

const PaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [selectedPaymentForRefund, setSelectedPaymentForRefund] = useState<Payment | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  useEffect(() => {
    fetchPayments();
  }, []);

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const res = await api.get('/payments?limit=200');
      setPayments(res.data.data.payments || []);
    } catch (e) {
      console.error('Failed to fetch payments:', e);
    } finally {
      setLoading(false);
    }
  };

  const openRefundModal = (payment: Payment) => {
    setSelectedPaymentForRefund(payment);
    setRefundAmount(fmt(payment.amount));
    setRefundReason('');
    setShowRefundModal(true);
  };

  const closeRefundModal = () => {
    setShowRefundModal(false);
    setSelectedPaymentForRefund(null);
    setRefundAmount('');
    setRefundReason('');
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPaymentForRefund || submittingRefund) return;

    if (!selectedPaymentForRefund.transaction_id) {
      alert('Refund cannot be processed because this payment has no gateway transaction ID.');
      return;
    }

    setSubmittingRefund(true);
    try {
      await api.post('/payments/refund', {
        paymentIntentId: selectedPaymentForRefund.transaction_id,
        amount: parseFloat(refundAmount),
      });
      closeRefundModal();
      fetchPayments();
      alert('Refund request submitted successfully.');
    } catch (error) {
      console.error(error);
      alert('Failed to submit refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const filteredPayments = payments.filter((p) => {
    const matchesMethod = !methodFilter || (p.payment_method || '').toLowerCase() === methodFilter;
    const q = search.trim().toLowerCase();
    if (!q) return matchesMethod;
    return (
      matchesMethod &&
      (p.patient_name?.toLowerCase().includes(q) ||
        String(p.invoice_id).includes(q) ||
        String(p.id).includes(q) ||
        (p.receipt_number || '').toLowerCase().includes(q) ||
        (p.transaction_id || '').toLowerCase().includes(q))
    );
  });

  const paymentHistoryPag = useClientPagination(filteredPayments, 10);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Payment Transactions</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
              Audit ledger of completed patient payments, receipts, and refunds
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/invoices"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl border border-border bg-card hover:bg-secondary text-foreground transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Patient Invoices</span>
          </Link>
          <button
            type="button"
            onClick={fetchPayments}
            disabled={loading}
            title="Refresh Transactions"
            className="h-9 w-9 bg-card hover:bg-secondary border border-border text-muted-foreground hover:text-foreground rounded-xl transition-all disabled:opacity-50 flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search by patient, invoice #, receipt #, or transaction ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white text-sm focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white text-sm focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Payment Methods</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="mobile_money">Mobile Money</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="insurance">Insurance</option>
          <option value="online">Online</option>
          <option value="check">Check</option>
        </select>
      </div>

      {/* Payment Transactions Table */}
      <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {['Payment #', 'Invoice #', 'Patient', 'Amount', 'Method', 'Receipt / Ref', 'Date', 'Received By', 'Actions'].map((h) => (
                  <th
                    key={h}
                    className={`px-4 py-3.5 text-xs font-bold tracking-wide select-none whitespace-nowrap ${
                      h === 'Actions' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-400">
                    Loading payment transactions...
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-400">
                    No payment transactions found
                  </td>
                </tr>
              ) : (
                paymentHistoryPag.paginatedItems.map((p) => (
                  <tr key={p.id} className="hover:bg-primary/[0.03] transition-colors">
                    <td className="px-4 py-3.5 text-sm font-medium text-gray-600 dark:text-gray-300">#{p.id}</td>
                    <td className="px-4 py-3.5 text-sm font-bold text-blue-600 dark:text-blue-400">#{p.invoice_id}</td>
                    <td className="px-4 py-3.5 text-sm font-medium text-gray-900 dark:text-white">{p.patient_name}</td>
                    <td className="px-4 py-3.5 text-sm font-bold text-gray-900 dark:text-white">
                      {fmt(p.amount)} ETB
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                          methodColors[(p.payment_method || '').toLowerCase()] || 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {(p.payment_method || '').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-gray-600 dark:text-gray-400">
                      {p.receipt_number || p.transaction_id || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-400 whitespace-nowrap">
                      {new Date(p.payment_date).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-400">
                      {p.received_by_email || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {p.transaction_id ? (
                        <button
                          type="button"
                          onClick={() => openRefundModal(p)}
                          className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        >
                          Refund
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={paymentHistoryPag.page}
          limit={paymentHistoryPag.limit}
          totalItems={paymentHistoryPag.totalItems}
          onPageChange={paymentHistoryPag.setPage}
          onLimitChange={paymentHistoryPag.setLimit}
          itemLabel="transactions"
        />
      </div>

      {/* Refund Modal */}
      {showRefundModal && selectedPaymentForRefund && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Refund Payment</h3>
              <button
                type="button"
                onClick={closeRefundModal}
                disabled={submittingRefund}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitRefund} className="px-6 py-5 space-y-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Refunding payment for <strong className="text-gray-900 dark:text-white">{selectedPaymentForRefund.patient_name}</strong> on invoice #{selectedPaymentForRefund.invoice_id}.
              </p>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Amount</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Transaction ID</label>
                <input
                  type="text"
                  value={selectedPaymentForRefund.transaction_id || ''}
                  disabled
                  className="w-full px-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl text-sm bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Reason</label>
                <textarea
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white"
                  placeholder="Optional refund reason"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeRefundModal}
                  disabled={submittingRefund}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm hover:bg-red-700 disabled:opacity-60"
                >
                  {submittingRefund ? 'Submitting...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentsPage;
