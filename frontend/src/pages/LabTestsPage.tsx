import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useRoleAccess } from '../hooks/useRoleAccess';
import { useAuth } from '../contexts/AuthContext';
import { Plus, Search, Trash2, X, FlaskConical, Upload, Eye, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { TablePagination, useClientPagination } from '../components/common/TablePagination';

interface LabTest {
  id: number; patient_id?: number; patient_name: string; doctor_name: string; test_name: string; test_type: string;
  status: string; priority: string; requested_date: string; notes: string;
  results?: string; reference_range?: string; is_abnormal?: boolean; result_date?: string; result_notes?: string;
}

const inp = 'w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white';
const lbl = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';
const STATUS_COLORS: Record<string,string> = {
  pending: 'bg-yellow-100 text-yellow-700', in_progress: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700', cancelled: 'bg-gray-100 text-gray-600',
};
const PRIORITY_COLORS: Record<string,string> = {
  low: 'bg-gray-100 text-gray-500', normal: 'bg-blue-50 text-blue-600',
  high: 'bg-orange-100 text-orange-700', urgent: 'bg-red-100 text-red-700',
};

const LabTestsPage: React.FC = () => {
  const { can } = useRoleAccess();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const patientIdFilter = searchParams.get('patient_id') || '';
  const openResultFlag = searchParams.get('open_result') === '1';

  const [tests, setTests] = useState<LabTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [selectedTest, setSelectedTest] = useState<LabTest | null>(null);
  const [detailTest, setDetailTest] = useState<LabTest | null>(null);
  const [orderForm, setOrderForm] = useState({ patient_id:'', test_name:'', test_type:'blood', priority:'normal', notes:'' });
  const [resultForm, setResultForm] = useState({ results:'', reference_range:'', is_abnormal:false, notes:'' });

  useEffect(() => { fetchTests(); }, [statusFilter, patientIdFilter]);

  const fetchTests = async () => {
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (patientIdFilter) qs.set('patient_id', patientIdFilter);
      const q = qs.toString();
      const r = await api.get(`/lab-tests${q ? `?${q}` : ''}`);
      const list: LabTest[] = r.data.data.labTests || [];
      setTests(list);
      if (openResultFlag && list.length > 0) {
        const latestCompleted = list.find(t => t.results) || list[0];
        if (latestCompleted) {
          setDetailTest(latestCompleted);
        }
        const next = new URLSearchParams(searchParams);
        next.delete('open_result');
        setSearchParams(next, { replace: true });
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/lab-tests', { ...orderForm, patient_id: parseInt(orderForm.patient_id) });
      setShowOrderModal(false); fetchTests();
    } catch (e: any) { alert(e.response?.data?.message || 'Failed'); }
  };

  const handleStatusUpdate = async (id: number, status: string) => {
    try { await api.put(`/lab-tests/${id}`, { status }); fetchTests(); }
    catch (e: any) { alert(e.response?.data?.message || 'Failed'); }
  };

  const handleUploadResult = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/lab-tests/${selectedTest?.id}/result`, resultForm);
      setShowResultModal(false); fetchTests();
    } catch (e: any) { alert(e.response?.data?.message || 'Failed'); }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this lab test?')) return;
    try { await api.delete(`/lab-tests/${id}`); fetchTests(); }
    catch (e: any) { alert(e.response?.data?.message || 'Failed'); }
  };

  const filtered = tests.filter(t =>
    t.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
    t.test_name?.toLowerCase().includes(search.toLowerCase())
  );

  const {
    page,
    limit,
    setPage,
    setLimit,
    totalItems,
    paginatedItems: paginatedTests,
  } = useClientPagination(filtered || []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <FlaskConical className="w-6 h-6 text-cyan-600" /> Lab Tests
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {user?.role === 'doctor' && 'Order lab tests for your patients'}
            {user?.role === 'lab_technician' && 'Process tests and upload results — you cannot order tests'}
            {user?.role === 'patient' && 'Your requested lab tests and results'}
            {(user?.role === 'super_admin' || user?.role === 'admin') && 'Manage all lab tests'}
            {user?.role === 'nurse' && 'View lab test orders for your patients'}
          </p>
        </div>
        {can('lab_tests:create') && (
          <button onClick={() => { setOrderForm({patient_id:'',test_name:'',test_type:'blood',priority:'normal',notes:''}); setShowOrderModal(true); }}
            className="flex items-center px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 text-sm font-semibold gap-2 transition-colors cursor-pointer">
            <Plus className="w-4 h-4" /> Order Test
          </button>
        )}
      </div>

      {patientIdFilter && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs">
          <span className="font-semibold text-blue-800 dark:text-blue-200">
            Showing lab tests for Patient #{patientIdFilter}
          </span>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="font-bold text-primary hover:underline cursor-pointer"
          >
            Show All Lab Tests
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input type="text" placeholder="Search by patient or test name..." value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl text-sm dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500">
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {['Patient', 'Test', 'Type', 'Priority', 'Status', 'Ordered', 'Result', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3.5 text-left text-xs font-bold tracking-wide select-none whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No lab tests found</td></tr>
              ) : paginatedTests.map(t => (
                <tr key={t.id} className="hover:bg-primary/[0.03] transition-colors">
                  <td className="px-4 py-3.5 text-sm font-medium text-foreground">{t.patient_name}</td>
                  <td className="px-4 py-3.5">
                    <div className="text-sm font-semibold text-foreground">{t.test_name}</div>
                    {t.doctor_name && <div className="text-xs text-muted-foreground">by {t.doctor_name}</div>}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-muted-foreground capitalize">{t.test_type}</td>
                  <td className="px-4 py-3.5">
                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full capitalize ${PRIORITY_COLORS[t.priority]||''}`}>{t.priority}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full capitalize ${STATUS_COLORS[t.status]||''}`}>{t.status.replace('_',' ')}</span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-muted-foreground">{new Date(t.requested_date).toLocaleDateString()}</td>
                  <td className="px-4 py-3.5">
                    {t.results ? (
                      <span className={`text-xs font-medium ${t.is_abnormal ? 'text-red-600' : 'text-green-600'}`}>
                        {t.is_abnormal ? '⚠ Abnormal' : '✓ Normal'}
                      </span>
                    ) : <span className="text-xs text-muted-foreground">Pending</span>}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      {/* View full lab result details */}
                      {(t.results || t.status === 'completed') && (
                        <button
                          type="button"
                          onClick={() => setDetailTest(t)}
                          title="View Lab Result Details"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-white hover:bg-accent text-primary text-xs font-semibold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      )}
                      {/* Lab tech: start processing */}
                      {can('lab_tests:update_status') && t.status === 'pending' && (
                        <button onClick={() => handleStatusUpdate(t.id, 'in_progress')} title="Start Processing"
                          className="text-blue-500 hover:text-blue-700 text-xs font-medium">Start</button>
                      )}
                      {/* Lab tech: upload result */}
                      {can('lab_tests:upload_result') && t.status === 'in_progress' && (
                        <button onClick={() => { setSelectedTest(t); setResultForm({results:'',reference_range:'',is_abnormal:false,notes:''}); setShowResultModal(true); }}
                          title="Upload Result" className="text-green-500 hover:text-green-700">
                          <Upload className="w-4 h-4" />
                        </button>
                      )}
                      {/* Doctor: cancel */}
                      {can('lab_tests:create') && t.status === 'pending' && (
                        <button onClick={() => handleStatusUpdate(t.id, 'cancelled')} title="Cancel" className="text-red-400 hover:text-red-600 text-xs">Cancel</button>
                      )}
                      {can('lab_tests:delete') && (
                        <button onClick={() => handleDelete(t.id)} title="Delete" className="text-red-500 hover:text-red-700"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          limit={limit}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="lab tests"
        />
      </div>

      {/* Order Test Modal (doctor only) */}
      {showOrderModal && can('lab_tests:create') && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Order Lab Test</h2>
              <button onClick={() => setShowOrderModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleOrder} className="p-6 space-y-4">
              <div><label className={lbl}>Patient ID *</label><input type="number" required value={orderForm.patient_id} onChange={e=>setOrderForm({...orderForm,patient_id:e.target.value})} className={inp} /></div>
              <div><label className={lbl}>Test Name *</label><input required value={orderForm.test_name} onChange={e=>setOrderForm({...orderForm,test_name:e.target.value})} className={inp} placeholder="e.g. Complete Blood Count" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className={lbl}>Test Type</label>
                  <select value={orderForm.test_type} onChange={e=>setOrderForm({...orderForm,test_type:e.target.value})} className={inp}>
                    {['blood','urine','stool','x-ray','mri','ct','ecg','ultrasound','culture','other'].map(t=><option key={t}>{t}</option>)}
                  </select>
                </div>
                <div><label className={lbl}>Priority</label>
                  <select value={orderForm.priority} onChange={e=>setOrderForm({...orderForm,priority:e.target.value})} className={inp}>
                    <option value="low">Low</option><option value="normal">Normal</option>
                    <option value="high">High</option><option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div><label className={lbl}>Notes</label><textarea value={orderForm.notes} onChange={e=>setOrderForm({...orderForm,notes:e.target.value})} rows={2} className={inp} /></div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowOrderModal(false)} className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-xl text-sm text-gray-700 dark:text-gray-300">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer">Order Test</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Result Modal (lab_technician only) */}
      {showResultModal && can('lab_tests:upload_result') && selectedTest && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Upload Result</h2>
              <button onClick={() => setShowResultModal(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleUploadResult} className="p-6 space-y-4">
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3 text-sm">
                <p className="font-medium text-blue-800 dark:text-blue-300">{selectedTest.test_name}</p>
                <p className="text-blue-600 dark:text-blue-400 text-xs">Patient: {selectedTest.patient_name}</p>
              </div>
              <div><label className={lbl}>Results *</label><textarea required value={resultForm.results} onChange={e=>setResultForm({...resultForm,results:e.target.value})} rows={4} className={inp} placeholder="Enter test results..." /></div>
              <div><label className={lbl}>Reference Range</label><input value={resultForm.reference_range} onChange={e=>setResultForm({...resultForm,reference_range:e.target.value})} className={inp} placeholder="e.g. 4.5–11 x10⁹/L" /></div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="abnormal" checked={resultForm.is_abnormal} onChange={e=>setResultForm({...resultForm,is_abnormal:e.target.checked})} className="w-4 h-4 rounded" />
                <label htmlFor="abnormal" className="text-sm font-medium text-gray-700 dark:text-gray-300">Mark as Abnormal</label>
              </div>
              <div><label className={lbl}>Notes</label><textarea value={resultForm.notes} onChange={e=>setResultForm({...resultForm,notes:e.target.value})} rows={2} className={inp} /></div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowResultModal(false)} className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-xl text-sm text-gray-700 dark:text-gray-300">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer">Submit Result</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lab Result Detail Modal */}
      {detailTest && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center">
                  <FlaskConical className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    {detailTest.test_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Patient: {detailTest.patient_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTest(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold ${
                  detailTest.is_abnormal
                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                    : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}>
                  {detailTest.is_abnormal ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  {detailTest.is_abnormal ? 'Abnormal / Critical Result' : 'Normal Result'}
                </span>
                {detailTest.result_date && (
                  <span className="text-slate-500">
                    Reported: {new Date(detailTest.result_date).toLocaleString()}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5">
                <div>
                  <div className="text-[11px] text-slate-400">Test Type</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 capitalize mt-0.5">{detailTest.test_type}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Ordered By</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{detailTest.doctor_name || 'Attending Physician'}</div>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">Findings &amp; Results</div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-white whitespace-pre-wrap">
                  {detailTest.results || 'No result text recorded yet.'}
                </div>
              </div>

              {detailTest.reference_range && (
                <div>
                  <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">Reference Range</div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 px-3.5 py-2 text-slate-700 dark:text-slate-200">
                    {detailTest.reference_range}
                  </div>
                </div>
              )}

              {(detailTest.result_notes || detailTest.notes) && (
                <div>
                  <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">Notes</div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 px-3.5 py-2 text-slate-600 dark:text-slate-300">
                    {detailTest.result_notes || detailTest.notes}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetailTest(null)}
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LabTestsPage;
