import React from 'react';
import { Eye, CreditCard } from 'lucide-react';
import InvoiceStatusBadge from './InvoiceStatusBadge';
import { fmt } from '../../utils/format';
import { TablePagination, useClientPagination } from '../../components/common/TablePagination';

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
}

interface InvoiceTableProps {
  invoices: Invoice[];
  onView: (invoice: Invoice) => void;
  onPay: (invoice: Invoice) => void;
  loading?: boolean;
}

const InvoiceTable: React.FC<InvoiceTableProps> = ({ invoices, onView, onPay, loading }) => {
  const invoicesPag = useClientPagination(invoices, 10);

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center">
        <div className="text-gray-400">Loading invoices...</div>
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-12 text-center">
        <div className="text-gray-400">No invoices found</div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-primary text-primary-foreground">
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Invoice #</th>
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Patient</th>
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Type</th>
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Amount</th>
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Date</th>
              <th className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">Status</th>
              <th className="px-4 py-3.5 text-right text-xs font-bold tracking-wide select-none whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-xs">
            {invoicesPag.paginatedItems.map((invoice) => {
              const normalizedStatus = (invoice.status || '').toUpperCase();
              const canPay = normalizedStatus !== 'PAID' && normalizedStatus !== 'CANCELLED';
              return (
                <tr key={invoice.id} className="hover:bg-primary/[0.03] transition-colors">
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-sm text-blue-600 dark:text-blue-400">{invoice.invoice_number}</div>
                    {invoice.encounter_number && (
                      <div className="text-xs text-gray-400">{invoice.encounter_number}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-sm text-gray-900 dark:text-white">{invoice.patient_name}</div>
                    <div className="text-xs text-gray-500">{invoice.patient_id}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-2 py-1 rounded-full capitalize">
                      {invoice.invoice_type}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-extrabold text-sm text-gray-900 dark:text-white">
                    {fmt(invoice.total_amount)} ETB
                  </td>
                  <td className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                    {new Date(invoice.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3.5">
                    <InvoiceStatusBadge status={invoice.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-2 relative">
                      <button
                        type="button"
                        onClick={() => onView(invoice)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>

                      {canPay && (
                        <button
                          type="button"
                          onClick={() => onPay(invoice)}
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
  );
};

export default InvoiceTable;
