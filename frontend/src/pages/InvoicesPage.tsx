import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { Plus, Search, X, Eye, CreditCard, CheckCircle2 } from 'lucide-react';
import { useRoleAccess } from '../hooks/useRoleAccess';
import { fmt } from '../utils/format';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface Invoice {
  id: number;
  patient_id: number;
  patient_name: string;
  patient_phone: string;
  invoice_date: string;
  due_date: string;
  subtotal: number;
  tax: number;
  discount: number;
  total_amount: number;
  amount_paid: number;
  status: string;
  notes: string;
}

interface Payment {
  id: number;
  amount: number;
  payment_method: string;
  payment_date: string;
  transaction_id: string;
  received_by_email: string;
}

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  partial: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  paid: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  overdue: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  cancelled: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const InvoicesPage: React.FC = () => {
  const { can } = useRoleAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [confirmPayInvoice, setConfirmPayInvoice] = useState<Invoice | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [invoicePayments, setInvoicePayments] = useState<Payment[]>([]);
  const [formData, setFormData] = useState({
    patient_id: '', subtotal: '', tax: '0', discount: '0',
    due_date: '', notes: '', admission_id: ''
  });

  useEffect(() => { fetchInvoices(); }, [statusFilter]);

  const fetchInvoices = async () => {
    try {
      const params = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/invoices${params}`);
      setInvoices(res.data.data.invoices || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleViewInvoice = async (inv: Invoice) => {
    setSelectedInvoice(inv);
    try {
      const res = await api.get(`/invoices/${inv.id}`);
      setInvoicePayments(res.data.data.payments || []);
    } catch (e) { setInvoicePayments([]); }
    setShowDetailModal(true);
  };

  const handlePayment = (inv: Invoice) => {
    setConfirmPayInvoice(inv);
  };

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/invoices', {
        ...formData,
        patient_id: parseInt(formData.patient_id),
        subtotal: parseFloat(formData.subtotal),
        tax: parseFloat(formData.tax),
        discount: parseFloat(formData.discount),
      });
      setShowModal(false);
      if (location.pathname.endsWith('/new')) navigate('/invoices');
      fetchInvoices();
    } catch (e) { alert('Failed to create invoice'); }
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
      await api.post('/payments', {
        invoice_id: confirmPayInvoice.id,
        amount: balance,
        payment_method: 'cash',
        notes: 'Marked paid upon confirmation',
      });
      setConfirmPayInvoice(null);
      fetchInvoices();
    } catch (e) {
      alert('Failed to mark invoice as paid');
    } finally {
      setConfirmingPayment(false);
    }
  };

  React.useEffect(() => {
    if (location.pathname.endsWith('/new')) {
      setFormData({ patient_id: searchParams.get('patient') || '', subtotal: '', tax: '0', discount: '0', due_date: '', notes: '', admission_id: '' });
      setShowModal(true);
    } else {
      setShowModal(false);
    }
  }, [location.pathname, searchParams]);

  const filtered = invoices.filter(inv =>
    inv.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
    String(inv.patient_id).includes(search) ||
    String(inv.id).includes(search)
  );

  const invoicesPag = useClientPagination(filtered, 10);

  React.useEffect(() => {
    const patientId = searchParams.get('patient_id');
    if (patientId) setSearch(patientId);
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Invoices</h1>
          <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400">Manage billing and invoices</p>
        </div>
        {can('invoices:create') && (
          <button onClick={() => {
              navigate('/invoices/new');
              setFormData({ patient_id: '', subtotal: '', tax: '0', discount: '0', due_date: '', notes: '', admission_id: '' });
            }}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-xs sm:text-sm font-semibold self-start sm:self-auto">
            <Plus className="w-4 h-4 mr-2" /> New Invoice
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input type="text" placeholder="Search by patient name or invoice ID..."
            value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500">
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {['Invoice #', 'Patient', 'Date', 'Due Date', 'Total', 'Paid', 'Balance', 'Status', 'Actions'].map(h => (
                  <th key={h} className={`px-4 py-3.5 text-xs font-bold tracking-wide select-none whitespace-nowrap ${h === 'Actions' ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">No invoices found</td></tr>
              ) : invoicesPag.paginatedItems.map((inv) => {
                return (
                <tr key={inv.id} className="hover:bg-primary/[0.03] transition-colors">
                  <td className="px-4 py-3.5 text-sm font-medium text-blue-600 dark:text-blue-400">#{inv.id}</td>
                  <td className="px-4 py-3.5">
                    <div className="text-sm font-medium text-gray-900 dark:text-white">{inv.patient_name}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">{inv.patient_phone}</div>
                  </td>
                  <td className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-400">{new Date(inv.invoice_date).toLocaleDateString()}</td>
                  <td className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-400">{inv.due_date ? new Date(inv.due_date).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-3.5 text-sm font-medium text-gray-900 dark:text-white">{fmt(inv.total_amount)} ETB</td>
                  <td className="px-4 py-3.5 text-sm text-green-600 dark:text-green-400">{fmt(inv.amount_paid || 0)} ETB</td>
                  <td className="px-4 py-3.5 text-sm font-medium text-red-600 dark:text-red-400">
                    {fmt(Math.max(0, parseFloat(String(inv.total_amount)) - parseFloat(String(inv.amount_paid || 0))))} ETB
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`px-2 py-1 text-xs font-medium rounded-full capitalize ${statusColors[inv.status] || statusColors.pending}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-2 relative">
                      <button
                        type="button"
                        onClick={() => handleViewInvoice(inv)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>

                      {can('payments:create') && inv.status !== 'paid' && inv.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => handlePayment(inv)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-xs transition-all cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={invoicesPag.page}
          limit={invoicesPag.limit}
          totalItems={invoicesPag.totalItems}
          onPageChange={invoicesPag.setPage}
          onLimitChange={invoicesPag.setLimit}
          itemLabel="invoices"
        />
      </div>

      {/* Create Invoice Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white">New Invoice</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5 sm:w-6 sm:h-6" /></button>
            </div>
            <form onSubmit={handleSubmitInvoice} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Patient ID *</label>
                <input type="number" required value={formData.patient_id} onChange={e => setFormData({ ...formData, patient_id: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" placeholder="Enter patient ID" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Subtotal (ETB) *</label>
                  <input type="number" step="0.01" required value={formData.subtotal} onChange={e => setFormData({ ...formData, subtotal: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tax (ETB)</label>
                  <input type="number" step="0.01" value={formData.tax} onChange={e => setFormData({ ...formData, tax: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Discount (ETB)</label>
                  <input type="number" step="0.01" value={formData.discount} onChange={e => setFormData({ ...formData, discount: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              {formData.subtotal && (
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 text-sm text-blue-800 dark:text-blue-300">
                  Total: {fmt(parseFloat(formData.subtotal || '0') + parseFloat(formData.tax || '0') - parseFloat(formData.discount || '0'))} ETB
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Due Date</label>
                <input type="date" value={formData.due_date} onChange={e => setFormData({ ...formData, due_date: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Notes</label>
                <textarea value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} rows={2}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Create Invoice</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      {showDetailModal && selectedInvoice && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Invoice #{selectedInvoice.id}</h2>
                <span className={`mt-1 px-2 py-0.5 text-xs font-medium rounded-full inline-block capitalize ${statusColors[selectedInvoice.status]}`}>{selectedInvoice.status}</span>
              </div>
              <button onClick={() => setShowDetailModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-6 h-6" /></button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Patient</p><p className="font-medium text-gray-900 dark:text-white">{selectedInvoice.patient_name}</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Invoice Date</p><p className="font-medium text-gray-900 dark:text-white">{new Date(selectedInvoice.invoice_date).toLocaleDateString()}</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Subtotal</p><p className="font-medium text-gray-900 dark:text-white">{fmt(selectedInvoice.subtotal)} ETB</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Tax</p><p className="font-medium text-gray-900 dark:text-white">{fmt(selectedInvoice.tax)} ETB</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Discount</p><p className="font-medium text-gray-900 dark:text-white">{fmt(selectedInvoice.discount)} ETB</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Total</p><p className="text-lg font-bold text-gray-900 dark:text-white">{fmt(selectedInvoice.total_amount)} ETB</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Amount Paid</p><p className="font-medium text-green-600 dark:text-green-400">{fmt(selectedInvoice.amount_paid || 0)} ETB</p></div>
                <div><p className="text-xs text-gray-500 dark:text-gray-400">Balance Due</p><p className="font-bold text-red-600 dark:text-red-400">{fmt(Math.max(0, parseFloat(String(selectedInvoice.total_amount)) - parseFloat(String(selectedInvoice.amount_paid || 0))))} ETB</p></div>
              </div>
              {selectedInvoice.notes && <div><p className="text-xs text-gray-500 dark:text-gray-400">Notes</p><p className="text-sm text-gray-700 dark:text-gray-300 mt-1">{selectedInvoice.notes}</p></div>}

              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">Payment History</h3>
                {invoicePayments.length === 0 ? (
                  <p className="text-sm text-gray-400 dark:text-gray-500">No payments recorded yet</p>
                ) : (
                  <div className="space-y-2">
                    {invoicePayments.map(p => (
                      <div key={p.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg text-sm">
                        <div>
                          <span className="font-medium text-gray-900 dark:text-white">{fmt(p.amount)} ETB</span>
                          <span className="text-gray-500 dark:text-gray-400 ml-2 capitalize">{p.payment_method}</span>
                        </div>
                        <span className="text-gray-400 dark:text-gray-500 text-xs">{new Date(p.payment_date).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Payment Modal */}
      {confirmPayInvoice && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Confirm Payment</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Mark invoice status as Paid</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPayInvoice(null)}
                disabled={confirmingPayment}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Invoice</span>
                  <span className="font-semibold text-gray-900 dark:text-white">#{confirmPayInvoice.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Patient</span>
                  <span className="font-medium text-gray-900 dark:text-white">{confirmPayInvoice.patient_name}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Balance Due</span>
                  <span className="text-base font-bold text-primary">
                    {fmt(Math.max(0, parseFloat(String(confirmPayInvoice.total_amount)) - parseFloat(String(confirmPayInvoice.amount_paid || 0))))} ETB
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Confirming will settle the remaining balance and change this invoice status to <span className="font-semibold text-gray-700 dark:text-gray-200">Paid</span>.
              </p>
              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmPayInvoice(null)}
                  disabled={confirmingPayment}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPay}
                  disabled={confirmingPayment}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                >
                  {confirmingPayment ? 'Confirming...' : 'Confirm & Mark Paid'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoicesPage;
