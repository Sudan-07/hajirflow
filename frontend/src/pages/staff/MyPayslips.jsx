import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import PayslipModal from '../../components/PayslipModal';
import { formatNPR, formatPeriodLabel } from '../../utils/formatters';

export default function MyPayslips() {
  const { showToast } = useToast();
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api
      .get('/payrolls/my')
      .then((res) => setPayslips(res.data))
      .catch((err) => showToast(err.message || 'Failed to load payslips.', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const openPayslip = async (payrollId) => {
    try {
      const res = await api.get(`/payrolls/${payrollId}`);
      setSelected(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to open payslip.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Payslips</h1>
        <p className="text-sm text-slate-500">
          View and print your 15-day semi-monthly NPR salary slips.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
        </div>
      ) : payslips.length === 0 ? (
        <div className="card p-12 text-center text-slate-500">
          No payslips available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {payslips.map((p) => {
            const periodTitle = formatPeriodLabel(p.pay_month, p.pay_period);
            const periodBasic = p.period_basic_salary ?? p.basic_salary / 2;

            return (
              <div key={p.payroll_id} className="card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{periodTitle}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {p.period_start} to {p.period_end} ({p.working_days} working days)
                      </p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <StatusBadge value={p.contribution_scheme} />
                        {p.festival_allowance > 0 && (
                          <span className="rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 text-[10px] font-medium text-yellow-800">
                            Dashain Bonus
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusBadge value={p.payment_status} />
                  </div>

                  <div className="mt-3 space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Half-Month Basic</span>
                      <span className="tabular-nums font-medium">{formatNPR(periodBasic)}</span>
                    </div>
                    {p.overtime_pay > 0 && (
                      <div className="flex justify-between text-green-700">
                        <span>Overtime ({p.overtime_hours.toFixed(1)}h)</span>
                        <span className="tabular-nums font-medium">+{formatNPR(p.overtime_pay)}</span>
                      </div>
                    )}
                    {p.festival_allowance > 0 && (
                      <div className="flex justify-between text-slate-800">
                        <span>Festival Allowance</span>
                        <span className="tabular-nums font-medium">+{formatNPR(p.festival_allowance)}</span>
                      </div>
                    )}
                    {p.employee_pf_ssf > 0 && (
                      <div className="flex justify-between text-red-700">
                        <span>Emp. {p.contribution_scheme}</span>
                        <span className="tabular-nums font-medium">-{formatNPR(p.employee_pf_ssf)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-red-600">
                      <span>Attendance Ded.</span>
                      <span className="tabular-nums font-medium">-{formatNPR(p.deductions)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
                      <span>Net Payable</span>
                      <span className="tabular-nums">{formatNPR(p.net_salary)}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openPayslip(p.payroll_id)}
                  className="btn-secondary w-full mt-4"
                >
                  <FileText className="h-4 w-4" /> View / Print Payslip
                </button>
              </div>
            );
          })}
        </div>
      )}

      <PayslipModal payslip={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
