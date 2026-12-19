import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, RefreshCw, ArrowRight } from 'lucide-react';
import api from '../services/api';
import VisitHistoryPanel, { VisitEncounterSummary, VisitPatientSummary } from '../components/reception/VisitHistoryPanel';
import { useToast } from '../contexts/ToastContext';
import { useRoleAccess } from '../hooks/useRoleAccess';

const ReceptionVisitHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { can } = useRoleAccess();
  const [patients, setPatients] = useState<VisitPatientSummary[]>([]);
  const [encounters, setEncounters] = useState<VisitEncounterSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const [patRes, encRes] = await Promise.all([
        api.get('/patients?limit=200'),
        api.get('/encounters?limit=200')
      ]);
      setPatients(patRes.data?.data?.patients || []);
      setEncounters(encRes.data?.data?.encounters || []);
    } catch {
      showToast('error', 'Failed to load hospital visit history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <History className="w-4 h-4" />
            Returning Patient Intake Reference
          </div>
          <h1 className="text-xl font-extrabold text-foreground mt-1">Visit History</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            View previous hospital visit dates, visit types, departments, and status for returning patients without unrestricted clinical notes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {can('reception:view') && (
            <button
              type="button"
              onClick={() => navigate('/reception-workflow')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold cursor-pointer"
            >
              <span>Reception Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <VisitHistoryPanel
        patients={patients}
        encounters={encounters}
        onStartCheckIn={can('reception:view') ? (patient) => navigate(`/reception-workflow?patient_id=${patient.id}`) : undefined}
      />
    </div>
  );
};

export default ReceptionVisitHistoryPage;
