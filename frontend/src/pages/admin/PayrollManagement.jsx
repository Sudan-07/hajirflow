import { useEffect, useState, useCallback } from 'react';
import { FileText, CheckCircle2, Clock, Lock } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import PayslipModal from '../../components/PayslipModal';
import {
  formatNPR,
  formatDateReadable,
  formatPeriodLabel,
  getPayPeriodRange,
  getNepalTodayYMD,
} from '../../utils/formatters';

export default function PayrollManagement() {
  const { showToast } = useToast();
  const [payMonth, setPayMonth] = useState('2026-12');
  const [payPeriod, setPayPeriod] = useState('H1');
  const [includeFestivalAllowance, setIncludeFestivalAllowance] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    count: 0,
    paidCount: 0,
    pendingCount: 0,
    totalBasic: 0,
    totalOvertimePay: 0,
    totalFestivalAllowance: 0,
    totalEmployeePfSsf: 0,
    totalEmployerContributions: 0,
    totalDeductions: 0,
    totalAllDeductions: 0,
    totalNet: 0,
  });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  const periodInfo = getPayPeriodRange(payMonth, payPeriod);
  const nepalToday = getNepalTodayYMD();
  const isPeriodLocked = payMonth && nepalToday < periodInfo.period_end;

  const fetchPayrolls = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (payMonth) params.set('month', payMonth);
      if (payPeriod) params.set('period', payPeriod);
      if (statusFilter) params.set('payment_status', statusFilter);
      const res = await api.get(`/payrolls?${params.toString()}`);
      setRecords(res.data.records);
      setSummary(res.data.summary);
    } catch (err) {
      showToast(err.message || 'Failed to load payroll records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [payMonth, payPeriod, statusFilter, showToast]);

  useEffect(() => {
    fetchPayrolls();
  }, [fetchPayrolls]);

  const handleGenerate = async () => {
    if (!payMonth) {
      showToast('Please select a month (YYYY-MM).', 'error');
      return;
    }
    if (isPeriodLocked) {
      showToast(
        `Unlocks on ${formatDateReadable(periodInfo.period_end)} — payslips can only be generated on the 15th and last day of the month.`,
        'error'
      );
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post('/payrolls/generate', {
        pay_month: payMonth,
        pay_period: payPeriod,
        includeFestivalAllowance,
      });
      showToast(res.message, 'success', 6000);
      fetchPayrolls();
    } catch (err) {
      showToast(err.message || 'Payroll generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleStatus = async (row) => {
    const nextStatus = row.payment_status === 'Paid' ? 'Pending' : 'Paid';
    setUpdatingId(row.payroll_id);
    try {
      const res = await api.put(`/payrolls/${row.payroll_id}/status`, {
        payment_status: nextStatus,
      });
      showToast(res.message, 'success');
      fetchPayrolls();
    } catch (err) {
      showToast(err.message || 'Failed to update status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const openPayslip = async (payrollId) => {
    try {
      const res = await api.get(`/payrolls/${payrollId}`);
      setSelectedPayslip(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load payslip.', 'error');
    }
  };

  const quickSelect = (month, period, festival = false) => {
    setPayMonth(month);
    setPayPeriod(period);
    setIncludeFestivalAllowance(festival);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bi-Monthly Payroll Management</h1>
          <p className="text-sm text-slate-500">
            15-day semi-monthly NPR payroll (1st–15th &amp; 16th–Month End) with PF, SSF, Gratuity &amp; Dashain Bonus.
          </p>
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button
              type="button"
              onClick={() => quickSelect('2026-12', 'H1', false)}
              className={`rounded-md px-3 py-1 text-xs font-medium border transition-colors ${
                payMonth === '2026-12' && payPeriod === 'H1'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Dec 2026 • 1st–15th
            </button>
            <button
              type="button"
              onClick={() => quickSelect('2026-11', 'H2', false)}
              className={`rounded-md px-3 py-1 text-xs font-medium border transition-colors ${
                payMonth === '2026-11' && payPeriod === 'H2'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Nov 2026 • 16th–30th
            </button>
            <button
              type="button"
              onClick={() => quickSelect('2026-10', 'H2', true)}
              className={`rounded-md px-3 py-1 text-xs font-medium border transition-colors ${
                payMonth === '2026-10' && payPeriod === 'H2'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Oct 2026 • 16th–31st (Dashain)
            </button>
          </div>
        </div>

        {/* Generation Controls */}
        <div className="card p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="month"
              value={payMonth}
              onChange={(e) => setPayMonth(e.target.value)}
              className="input-field w-full sm:w-40"
            />
            <select
              value={payPeriod}
              onChange={(e) => setPayPeriod(e.target.value)}
              className="input-field w-full sm:w-52"
            >
              <option value="H1">1st Half (1st – 15th)</option>
              <option value="H2">2nd Half (16th – Month End)</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-full sm:w-28"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || isPeriodLocked}
              className="btn-primary w-full sm:w-auto"
              title={
                isPeriodLocked
                  ? `Unlocks on ${formatDateReadable(periodInfo.period_end)}`
                  : 'Generate payroll for this completed 15-day period'
              }
            >
              {isPeriodLocked && <Lock className="h-4 w-4" />}
              {generating ? 'Generating...' : 'Generate Payroll'}
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeFestivalAllowance}
              onChange={(e) => setIncludeFestivalAllowance(e.target.checked)}
              disabled={isPeriodLocked}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Include Festival Allowance (Dashain Bonus — 1 Month Basic / Pro-Rata)</span>
          </label>
        </div>
      </div>

      {/* Period Lock Warning Banner */}
      {isPeriodLocked && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <p>
            <strong>Period Not Yet Completed:</strong> Unlocks on{' '}
            <strong>{formatDateReadable(periodInfo.period_end)}</strong> — payslips can only be
            generated on the 15th and last day of the month to prevent future days from being
            counted as absent.
          </p>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs font-medium text-slate-500">Total Net Payable</p>
          <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            {formatNPR(summary.totalNet)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatPeriodLabel(payMonth, payPeriod)} ({summary.paidCount}/{summary.count} Paid)
          </p>
        </div>

        <div className="card p-4">
          <p className="text-xs font-medium text-slate-500">Dashain Festival Bonus</p>
          <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            {formatNPR(summary.totalFestivalAllowance)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Labour Act Sec. 37 (once/year)</p>
        </div>

        <div className="card p-4">
          <p className="text-xs font-medium text-slate-500">Employee PF / SSF Ded.</p>
          <p className="mt-1 text-xl font-bold text-red-700 tabular-nums">
            {formatNPR(summary.totalEmployeePfSsf)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            + Att. Ded: {formatNPR(summary.totalDeductions)}
          </p>
        </div>

        <div className="card p-4">
          <p className="text-xs font-medium text-slate-500">Employer PF / SSF / Gratuity</p>
          <p className="mt-1 text-xl font-bold text-green-700 tabular-nums">
            {formatNPR(summary.totalEmployerContributions)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">On half-month basic (non-deducted)</p>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-3 py-3">Scheme</th>
                <th className="px-3 py-3 text-right">Half-Month Basic</th>
                <th className="px-3 py-3 text-right">OT Pay</th>
                <th className="px-3 py-3 text-right">Festival Bonus</th>
                <th className="px-3 py-3 text-right">Emp PF/SSF</th>
                <th className="px-3 py-3 text-right">Att. Ded.</th>
                <th className="px-3 py-3 text-right">Net Pay (Rs.)</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    {isPeriodLocked
                      ? `Locked until ${formatDateReadable(periodInfo.period_end)}. No payslips generated for ${formatPeriodLabel(payMonth, payPeriod)}.`
                      : `No payroll generated for ${formatPeriodLabel(payMonth, payPeriod)}.`}
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.payroll_id} className="table-row">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900 whitespace-nowrap">{r.full_name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono text-blue-600">{r.emp_code}</span> • {r.dept_name || 'Unassigned'}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge value={r.contribution_scheme} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                      <div>{formatNPR(r.period_basic_salary, false)}</div>
                      <div className="text-[11px] text-slate-400">
                        ({r.working_days} work days)
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-green-700 whitespace-nowrap">
                      {r.overtime_pay > 0 ? `+${formatNPR(r.overtime_pay, false)}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-800 whitespace-nowrap">
                      {r.festival_allowance > 0 ? `+${formatNPR(r.festival_allowance, false)}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-red-700 whitespace-nowrap">
                      {r.employee_pf_ssf > 0 ? `-${formatNPR(r.employee_pf_ssf, false)}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-red-600 whitespace-nowrap">
                      {r.deductions > 0 ? `-${formatNPR(r.deductions, false)}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatNPR(r.net_salary)}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge value={r.payment_status} />
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPayslip(r.payroll_id)}
                          className="btn-secondary py-1 px-2 text-xs"
                        >
                          <FileText className="h-3.5 w-3.5" /> Payslip
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === r.payroll_id}
                          onClick={() => handleToggleStatus(r)}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            r.payment_status === 'Paid'
                              ? 'border border-yellow-300 bg-yellow-50 text-yellow-800 hover:bg-yellow-100'
                              : 'bg-green-600 text-white hover:bg-green-700'
                          }`}
                        >
                          {r.payment_status === 'Paid' ? (
                            <>
                              <Clock className="h-3 w-3" /> Undo
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Pay
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PayslipModal payslip={selectedPayslip} onClose={() => setSelectedPayslip(null)} />
    </div>
  );
}
