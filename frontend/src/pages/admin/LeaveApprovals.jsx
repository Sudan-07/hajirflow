import { useEffect, useState, useCallback } from 'react';
import { Check, X, FileWarning } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import { formatDateReadable } from '../../utils/formatters';

export default function LeaveApprovals() {
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState([]);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/leaves${qs}`);
      setLeaves(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load leave requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const handleReview = async (leaveId, decision) => {
    setProcessingId(leaveId);
    try {
      const res = await api.put(`/leaves/${leaveId}/review`, { status: decision });
      showToast(res.message, decision === 'Approved' ? 'success' : 'info', 5000);
      fetchLeaves();
    } catch (err) {
      showToast(err.message || 'Failed to update leave status.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const tabs = [
    { key: 'Pending', label: 'Pending' },
    { key: 'Approved', label: 'Approved' },
    { key: 'Rejected', label: 'Rejected' },
    { key: '', label: 'All Requests' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Leave Approvals</h1>
        <p className="text-sm text-slate-500">
          Approving a leave automatically inserts &quot;On Leave&quot; rows in attendance.
        </p>
      </div>

      {/* Info Box */}
      <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
        Paid leaves (Nepal Labour Act, 2074): <strong>Home</strong>, <strong>Sick</strong>,{' '}
        <strong>Mourning</strong>, <strong>Paternity</strong>, and up to 60 days{' '}
        <strong>Maternity</strong>. <strong>Unpaid</strong> leaves are deducted from salary.
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium border transition-colors ${
              statusFilter === tab.key
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Date Range</th>
                <th className="px-4 py-3 text-center">Days</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                  </td>
                </tr>
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No {statusFilter ? statusFilter.toLowerCase() : ''} leave requests found.
                  </td>
                </tr>
              ) : (
                leaves.map((lv) => (
                  <tr key={lv.leave_id} className="table-row">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{lv.full_name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono text-blue-600">{lv.emp_code}</span> • {lv.gender || 'Male'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={lv.leave_type} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700">
                      {formatDateReadable(lv.start_date)}
                      {lv.start_date !== lv.end_date && (
                        <> to {formatDateReadable(lv.end_date)}</>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-900 tabular-nums">
                      {lv.total_days}
                    </td>
                    <td className="px-4 py-3 max-w-xs text-xs text-slate-600">
                      <p className="line-clamp-2">{lv.reason}</p>
                      {lv.medical_note_required && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 text-[11px] font-medium text-yellow-800">
                          <FileWarning className="h-3 w-3" /> Medical Cert. Required (Sec. 44(2))
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={lv.status} />
                      {lv.reviewer_name && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          by {lv.reviewer_name}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {lv.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={processingId === lv.leave_id}
                            onClick={() => handleReview(lv.leave_id, 'Approved')}
                            className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={processingId === lv.leave_id}
                            onClick={() => handleReview(lv.leave_id, 'Rejected')}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
