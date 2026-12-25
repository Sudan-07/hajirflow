import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, Trash2, FileWarning } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import { formatDateReadable, getTodayYMD } from '../../utils/formatters';

export default function MyLeaves() {
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState([]);
  const [balanceData, setBalanceData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  const [form, setForm] = useState({
    leave_type: 'Home',
    start_date: getTodayYMD(),
    end_date: getTodayYMD(),
    reason: '',
  });
  const [errors, setErrors] = useState({});

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [leavesRes, balRes] = await Promise.all([
        api.get('/leaves/my'),
        api.get('/leaves/balance'),
      ]);
      setLeaves(leavesRes.data);
      setBalanceData(balRes.data);
    } catch (err) {
      showToast(err.message || 'Failed to load leave information.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const calcPreviewDays = () => {
    if (!form.start_date || !form.end_date || form.end_date < form.start_date) return 0;
    const [sy, sm, sd] = form.start_date.split('-').map(Number);
    const [ey, em, ed] = form.end_date.split('-').map(Number);
    return Math.floor((new Date(ey, em - 1, ed) - new Date(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24)) + 1;
  };

  const setField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const previewDays = calcPreviewDays();
  const showMedicalWarning = form.leave_type === 'Sick' && previewDays > 3;

  const paidBalanceCards = (balanceData?.list || []).filter((item) => item.leave_type !== 'Unpaid');
  const dropdownOptions = balanceData?.list || [
    { leave_type: 'Home', label: 'Home (Annual) Leave', paid: true },
    { leave_type: 'Sick', label: 'Sick Leave', paid: true },
    { leave_type: 'Mourning', label: 'Mourning (Kriya) Leave', paid: true },
    { leave_type: 'Unpaid', label: 'Unpaid Leave', paid: false },
  ];

  const validate = () => {
    const next = {};
    if (!form.leave_type) next.leave_type = 'Select a leave type.';
    if (!form.start_date) next.start_date = 'Start date is required.';
    if (!form.end_date) {
      next.end_date = 'End date is required.';
    } else if (form.start_date && form.end_date < form.start_date) {
      next.end_date = 'End date cannot be before start date.';
    }
    if (!form.reason.trim()) next.reason = 'Please provide a reason.';
    else if (form.reason.trim().length < 5) next.reason = 'Reason must be at least 5 characters.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/leaves', form);
      showToast(res.message, 'success', 5500);
      setForm({ leave_type: 'Home', start_date: getTodayYMD(), end_date: getTodayYMD(), reason: '' });
      setErrors({});
      fetchAll();
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      showToast(err.message || 'Failed to submit leave request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (leaveId) => {
    setCancellingId(leaveId);
    try {
      const res = await api.delete(`/leaves/${leaveId}`);
      showToast(res.message, 'info');
      fetchAll();
    } catch (err) {
      showToast(err.message || 'Failed to cancel request.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Leaves</h1>
        <p className="text-sm text-slate-500">
          Leave balances and applications under Nepal Labour Act, 2074 (2017).
        </p>
      </div>

      {/* Balance Cards */}
      {paidBalanceCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {paidBalanceCards.map((item) => {
            const pct =
              item.entitled > 0 ? Math.min(100, Math.round((item.remaining / item.entitled) * 100)) : 0;
            return (
              <div key={item.leave_type} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{item.label}</p>
                    <p className="text-[11px] text-slate-500">Labour Act {item.section}</p>
                  </div>
                  <StatusBadge value={item.leave_type} />
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {item.remaining}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    / {item.entitled} days left
                  </span>
                </div>

                <div className="mt-2.5 h-1.5 w-full rounded bg-slate-200 overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                </div>

                <div className="mt-2 flex justify-between text-[11px] text-slate-500">
                  <span>Used: {item.used}</span>
                  <span>Pending: {item.pending}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Apply Leave Form */}
        <div className="card p-5 h-fit">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            Apply for Leave
          </h2>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="form-label">Leave Type *</label>
              <select
                value={form.leave_type}
                onChange={(e) => setField('leave_type', e.target.value)}
                className={`input-field ${errors.leave_type ? 'input-error' : ''}`}
              >
                {dropdownOptions.map((opt) => (
                  <option key={opt.leave_type} value={opt.leave_type}>
                    {opt.label} {opt.paid ? '(Paid)' : '(Unpaid)'}
                    {opt.remaining !== null && opt.remaining !== undefined ? ` — ${opt.remaining} left` : ''}
                  </option>
                ))}
              </select>
              {errors.leave_type && (
                <p className="inline-error"><AlertCircle className="h-3.5 w-3.5 shrink-0" /> {errors.leave_type}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label">Start Date *</label>
                <input type="date" value={form.start_date} onChange={(e) => setField('start_date', e.target.value)} className={`input-field ${errors.start_date ? 'input-error' : ''}`} />
                {errors.start_date && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.start_date}</p>}
              </div>
              <div>
                <label className="form-label">End Date *</label>
                <input type="date" value={form.end_date} onChange={(e) => setField('end_date', e.target.value)} className={`input-field ${errors.end_date ? 'input-error' : ''}`} />
                {errors.end_date && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.end_date}</p>}
              </div>
            </div>

            {previewDays > 0 && (
              <p className="text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md px-3 py-1.5">
                Total duration: {previewDays} day{previewDays > 1 ? 's' : ''}
              </p>
            )}

            {showMedicalWarning && (
              <div className="flex items-start gap-2 rounded-md border border-yellow-300 bg-yellow-50 p-3 text-xs text-yellow-800">
                <FileWarning className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  <strong>Nepal Labour Act Sec. 44(2):</strong> Medical certificate required for more than 3 consecutive sick days.
                </p>
              </div>
            )}

            <div>
              <label className="form-label">Reason *</label>
              <textarea
                rows={3}
                placeholder="Write the reason for leave..."
                value={form.reason}
                onChange={(e) => setField('reason', e.target.value)}
                className={`input-field resize-none ${errors.reason ? 'input-error' : ''}`}
              />
              {errors.reason && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.reason}</p>}
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </form>
        </div>

        {/* History Table */}
        <div className="card overflow-hidden lg:col-span-2">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Leave History</h2>
            {balanceData?.user?.gender && (
              <span className="text-xs text-slate-500">
                Gender: {balanceData.user.gender}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Dates</th>
                  <th className="px-4 py-2.5 text-center">Days</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                    </td>
                  </tr>
                ) : leaves.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No leave requests found.
                    </td>
                  </tr>
                ) : (
                  leaves.map((lv) => (
                    <tr key={lv.leave_id} className="table-row">
                      <td className="px-5 py-3"><StatusBadge value={lv.leave_type} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700">
                        <div>{formatDateReadable(lv.start_date)}</div>
                        {lv.start_date !== lv.end_date && (
                          <div className="text-slate-500">to {formatDateReadable(lv.end_date)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold tabular-nums">{lv.total_days}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-[210px]">
                        <p className="line-clamp-2">{lv.reason}</p>
                        {lv.medical_note_required && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 text-[10px] font-medium text-yellow-800">
                            <FileWarning className="h-3 w-3" /> Medical Cert. Required
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={lv.status} /></td>
                      <td className="px-5 py-3 text-right">
                        {lv.status === 'Pending' ? (
                          <button
                            type="button"
                            disabled={cancellingId === lv.leave_id}
                            onClick={() => handleCancel(lv.leave_id)}
                            className="inline-flex items-center gap-1 rounded p-1 text-red-600 hover:bg-red-50 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {cancellingId === lv.leave_id ? 'Cancelling...' : 'Cancel'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {lv.reviewer_name ? `by ${lv.reviewer_name.split(' ')[0]}` : '—'}
                          </span>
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
    </div>
  );
}
