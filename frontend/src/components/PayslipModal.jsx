import { Printer, X } from 'lucide-react';
import {
  formatNPR,
  formatDateReadable,
  formatPeriodLabel,
  getPayPeriodRange,
  getNepalTodayYMD,
} from '../utils/formatters';
import StatusBadge from './StatusBadge';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function PayslipModal({ payslip, onClose }) {
  if (!payslip) return null;

  const payPeriod = payslip.pay_period || 'H1';
  const periodRange = getPayPeriodRange(payslip.pay_month, payPeriod);
  const periodStart = payslip.period_start || periodRange.period_start;
  const periodEnd = payslip.period_end || periodRange.period_end;
  const periodTitle = formatPeriodLabel(payslip.pay_month, payPeriod);
  const periodLabelShort = periodRange.label;

  const fullBasic = Number(payslip.basic_salary) || 0;
  const periodBasic = Number(payslip.period_basic_salary) || fullBasic / 2;
  const workingDays = Number(payslip.working_days) || 13;
  const dailyRate = periodBasic / workingDays;
  const hourlyRate = dailyRate / 8;

  const scheme = payslip.contribution_scheme || 'PF';
  const rates = payslip.rates || {
    pf_employee_rate: 10,
    pf_employer_rate: 10,
    gratuity_rate: 8.33,
    ssf_employee_rate: 11,
    ssf_employer_rate: 20,
  };

  const grossEarnings =
    Number(payslip.gross_earnings) ||
    periodBasic +
      Number(payslip.overtime_pay) +
      Number(payslip.festival_allowance || 0);

  const totalDeductions =
    Number(payslip.total_deductions) ||
    Number(payslip.deductions) + Number(payslip.employee_pf_ssf || 0);

  const totalEmployerBenefit =
    Number(payslip.employer_pf_ssf || 0) + Number(payslip.employer_gratuity || 0);

  const handleDownloadPdf = () => {
    const companyName = payslip.office_name || 'Himalayan Tech Solutions Pvt. Ltd. — Putalisadak HQ';
    const schemeLabel = scheme === 'NONE' ? 'None' : scheme;
    const empContributionLabel =
      scheme === 'PF'
        ? `Employee PF (${rates.pf_employee_rate}% of Half-Month Basic)`
        : scheme === 'SSF'
          ? `Employee SSF (${rates.ssf_employee_rate}% of Half-Month Basic)`
          : 'Employee PF / SSF (0%)';

    const festivalRow =
      Number(payslip.festival_allowance) > 0
        ? `<tr>
            <td>Dashain / Festival Allowance (Labour Act Sec. 37)</td>
            <td class="num">${escapeHtml(formatNPR(payslip.festival_allowance))}</td>
          </tr>`
        : '';

    const employerRows =
      scheme === 'PF'
        ? `<tr>
            <td>Employer Provident Fund (${escapeHtml(rates.pf_employer_rate)}% of Basic)</td>
            <td class="num">${escapeHtml(formatNPR(payslip.employer_pf_ssf || 0))}</td>
          </tr>
          <tr>
            <td>Employer Gratuity (${escapeHtml(rates.gratuity_rate)}% of Basic)</td>
            <td class="num">${escapeHtml(formatNPR(payslip.employer_gratuity || 0))}</td>
          </tr>
          <tr class="total-row">
            <td>Total Employer Contribution</td>
            <td class="num">${escapeHtml(formatNPR(totalEmployerBenefit))}</td>
          </tr>`
        : scheme === 'SSF'
          ? `<tr>
              <td>Employer Social Security Fund (${escapeHtml(rates.ssf_employer_rate)}% of Basic)</td>
              <td class="num">${escapeHtml(formatNPR(payslip.employer_pf_ssf || 0))}</td>
            </tr>
            <tr class="total-row">
              <td>Total Employer Contribution</td>
              <td class="num">${escapeHtml(formatNPR(totalEmployerBenefit))}</td>
            </tr>`
          : `<tr>
              <td colspan="2" class="muted">No statutory PF/SSF employer contribution scheme assigned.</td>
            </tr>`;

    const generatedDate = payslip.generated_at
      ? formatDateReadable(payslip.generated_at)
      : formatDateReadable(getNepalTodayYMD());

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Payslip - ${escapeHtml(payslip.emp_code)} - ${escapeHtml(payslip.pay_month)}-${escapeHtml(payPeriod)}</title>
  <style>
    @page {
      size: A4;
      margin: 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 12px;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1d4ed8;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
    .company {
      font-size: 12px;
      color: #334155;
      margin: 3px 0 0;
    }
    .compliance {
      font-size: 10.5px;
      color: #475569;
      margin: 3px 0 0;
    }
    .doc-title {
      text-align: right;
    }
    .doc-title .label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #1d4ed8;
      letter-spacing: 0.5px;
      margin: 0;
    }
    .doc-title .month {
      font-size: 15px;
      font-weight: 700;
      margin: 2px 0;
      color: #0f172a;
    }
    .doc-title .status {
      font-size: 11px;
      font-weight: 600;
      color: #334155;
      margin: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 10px;
      text-align: left;
      vertical-align: middle;
    }
    th {
      background: #f1f5f9;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #1e293b;
      letter-spacing: 0.3px;
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #1e293b;
      letter-spacing: 0.4px;
      margin: 14px 0 6px;
    }
    .info-table td.lbl {
      width: 18%;
      background: #f8fafc;
      color: #475569;
      font-weight: 600;
      font-size: 11px;
    }
    .info-table td.val {
      width: 32%;
      color: #0f172a;
      font-weight: 600;
    }
    .att-table th, .att-table td {
      text-align: center;
      padding: 6px;
    }
    .att-table td {
      font-weight: 700;
      font-size: 12.5px;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      width: 30%;
    }
    .total-row td {
      background: #f8fafc;
      font-weight: 700;
      color: #0f172a;
    }
    .muted {
      color: #64748b;
      font-style: italic;
    }
    .net-box {
      border: 2px solid #1d4ed8;
      background: #eff6ff;
      padding: 12px 16px;
      margin-top: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .net-box .net-label {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      color: #1e3a8a;
      margin: 0;
    }
    .net-box .net-sub {
      font-size: 10.5px;
      color: #334155;
      margin: 3px 0 0;
    }
    .net-box .net-amount {
      font-size: 20px;
      font-weight: 700;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
      margin: 0;
    }
    .meta {
      margin-top: 10px;
      font-size: 10.5px;
      color: #475569;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 48px;
      padding-top: 10px;
    }
    .sig-box {
      width: 40%;
      text-align: center;
      border-top: 1px solid #334155;
      padding-top: 6px;
      font-size: 11px;
      font-weight: 600;
      color: #1e293b;
    }
    .footer {
      margin-top: 22px;
      text-align: center;
      font-size: 10px;
      color: #64748b;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand">HajirFlow</p>
      <p class="company">${escapeHtml(companyName)}</p>
      <p class="compliance">Nepal Labour Act, 2074 (2017) Compliant Salary Slip</p>
    </div>
    <div class="doc-title">
      <p class="label">Payslip &mdash; ${escapeHtml(periodTitle)}</p>
      <p class="month">${escapeHtml(periodLabelShort)}</p>
      <p class="status">${escapeHtml(periodStart)} to ${escapeHtml(periodEnd)} &nbsp;|&nbsp; ${escapeHtml(payslip.payment_status)}</p>
    </div>
  </div>

  <p class="section-title">Employee Details</p>
  <table class="info-table">
    <tbody>
      <tr>
        <td class="lbl">Employee Name</td>
        <td class="val">${escapeHtml(payslip.full_name)}</td>
        <td class="lbl">Employee Code</td>
        <td class="val">${escapeHtml(payslip.emp_code)}</td>
      </tr>
      <tr>
        <td class="lbl">Department</td>
        <td class="val">${escapeHtml(payslip.dept_name || 'Unassigned')}</td>
        <td class="lbl">Designation</td>
        <td class="val">${escapeHtml(payslip.designation || '—')}</td>
      </tr>
      <tr>
        <td class="lbl">Join Date</td>
        <td class="val">${escapeHtml(formatDateReadable(payslip.join_date))}</td>
        <td class="lbl">Contribution Scheme</td>
        <td class="val">${escapeHtml(schemeLabel)}</td>
      </tr>
      <tr>
        <td class="lbl">Pay Period</td>
        <td class="val">${escapeHtml(periodStart)} to ${escapeHtml(periodEnd)}</td>
        <td class="lbl">Monthly Basic</td>
        <td class="val">${escapeHtml(formatNPR(fullBasic))}</td>
      </tr>
    </tbody>
  </table>

  <p class="section-title">Attendance Summary</p>
  <table class="att-table">
    <thead>
      <tr>
        <th>Working Days</th>
        <th>Present</th>
        <th>Late</th>
        <th>Half-Days</th>
        <th>Paid Leave</th>
        <th>Absent</th>
        <th>Overtime Hrs</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${escapeHtml(payslip.working_days)}</td>
        <td>${escapeHtml(payslip.present_days)}</td>
        <td>${escapeHtml(payslip.late_days)}</td>
        <td>${escapeHtml(payslip.half_days)}</td>
        <td>${escapeHtml(payslip.paid_leave_days)}</td>
        <td>${escapeHtml(payslip.absent_days)}</td>
        <td>${escapeHtml(Number(payslip.overtime_hours).toFixed(2))}</td>
      </tr>
    </tbody>
  </table>

  <p class="section-title">Section 1: Earnings (NPR / Rs.)</p>
  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th class="num">Amount (Rs.)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Half-Month Basic Salary (${escapeHtml(periodRange.shortRange)})</td>
        <td class="num">${escapeHtml(formatNPR(periodBasic))}</td>
      </tr>
      <tr>
        <td>Overtime Pay (${escapeHtml(Number(payslip.overtime_hours).toFixed(2))} hrs &times; 1.5x)</td>
        <td class="num">${escapeHtml(formatNPR(payslip.overtime_pay))}</td>
      </tr>
      ${festivalRow}
      <tr class="total-row">
        <td>Gross Earnings</td>
        <td class="num">${escapeHtml(formatNPR(grossEarnings))}</td>
      </tr>
    </tbody>
  </table>

  <p class="section-title">Section 2: Deductions (NPR / Rs.)</p>
  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th class="num">Amount (Rs.)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Attendance / Unpaid Leave Deductions (${escapeHtml(payslip.absent_days)} Absent, ${escapeHtml(payslip.half_days)} Half-Day)</td>
        <td class="num">${escapeHtml(formatNPR(payslip.deductions))}</td>
      </tr>
      <tr>
        <td>${escapeHtml(empContributionLabel)}</td>
        <td class="num">${escapeHtml(formatNPR(payslip.employee_pf_ssf || 0))}</td>
      </tr>
      <tr class="total-row">
        <td>Total Deductions</td>
        <td class="num">${escapeHtml(formatNPR(totalDeductions))}</td>
      </tr>
    </tbody>
  </table>

  <p class="section-title">Section 3: Employer Statutory Contributions (Non-Deducted Benefits)</p>
  <table>
    <thead>
      <tr>
        <th>Benefit Description (Deposited by Employer on Employee&rsquo;s Behalf)</th>
        <th class="num">Amount (Rs.)</th>
      </tr>
    </thead>
    <tbody>
      ${employerRows}
    </tbody>
  </table>

  <div class="net-box">
    <div>
      <p class="net-label">Net Payable Salary (Rs.)</p>
      <p class="net-sub">Daily Rate: ${escapeHtml(formatNPR(dailyRate))} &nbsp;|&nbsp; Hourly Rate: ${escapeHtml(formatNPR(hourlyRate))}</p>
    </div>
    <p class="net-amount">${escapeHtml(formatNPR(payslip.net_salary))}</p>
  </div>

  <p class="meta">Generated Date: <strong>${escapeHtml(generatedDate)}</strong> &nbsp;|&nbsp; Currency: Nepalese Rupee (NPR / Rs.)</p>

  <div class="signatures">
    <div class="sig-box">HR / Authorized Signatory</div>
    <div class="sig-box">Employee Signature</div>
  </div>

  <div class="footer">
    Computer-generated payslip from HajirFlow &mdash; Staff Attendance and HR Management System.
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const win = iframe.contentWindow;
    const doc = win.document;
    doc.open();
    doc.write(html);
    doc.close();

    win.onafterprint = cleanup;
    // Fallback cleanup after print dialog lifecycle
    setTimeout(cleanup, 60000);

    // Give the iframe document a tick to finish layout before opening print dialog
    setTimeout(() => {
      win.focus();
      win.print();
    }, 100);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg bg-white border border-slate-200 shadow-lg">
        {/* Top Action Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Payslip — {periodTitle}
            </h3>
            <StatusBadge value={scheme} />
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDownloadPdf} className="btn-primary py-1.5 text-xs">
              <Printer className="h-4 w-4" /> Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              aria-label="Close payslip"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Payslip Content — always white with dark text when printed */}
        <div id="printable-payslip" className="p-6 bg-white text-slate-900">
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-blue-600 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 print:text-black">
                HajirFlow
              </h2>
              <p className="text-xs text-slate-600 print:text-slate-700 mt-0.5">
                {payslip.office_name || 'Himalayan Tech Solutions Pvt. Ltd. — Putalisadak HQ'}
              </p>
              <p className="text-[11px] text-slate-500 print:text-slate-600 mt-1">
                Nepal Labour Act, 2074 (2017) Compliant Salary Slip
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase text-blue-700 print:text-blue-700">
                15-Day Semi-Monthly Payslip
              </p>
              <p className="text-base font-bold text-slate-900 print:text-black">
                {periodTitle}
              </p>
              <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                {periodStart} to {periodEnd}
              </p>
              <p className="text-xs mt-1 font-medium text-slate-700 print:text-black">
                Status: {payslip.payment_status}
              </p>
            </div>
          </div>

          {/* Employee Info */}
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Employee:</span>
              <span className="font-semibold">{payslip.full_name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Emp Code:</span>
              <span className="font-mono font-semibold">{payslip.emp_code}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Department:</span>
              <span className="font-medium">{payslip.dept_name || 'Unassigned'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Designation:</span>
              <span className="font-medium">{payslip.designation || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Join Date:</span>
              <span className="font-medium">{formatDateReadable(payslip.join_date)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Scheme:</span>
              <span className="font-semibold">{scheme === 'NONE' ? 'None' : scheme}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Pay Period:</span>
              <span className="font-medium tabular-nums">{periodLabelShort}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 print:text-slate-600">Monthly Basic:</span>
              <span className="font-medium tabular-nums">{formatNPR(fullBasic)}</span>
            </div>
          </div>

          {/* Attendance Summary */}
          <h4 className="mt-4 mb-2 text-xs font-semibold uppercase text-slate-600 print:text-slate-700">
            Attendance Summary ({payslip.working_days} Working Days)
          </h4>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
            {[
              { label: 'Present', val: payslip.present_days },
              { label: 'Late', val: payslip.late_days },
              { label: 'Half-Day', val: payslip.half_days },
              { label: 'Paid Leave', val: payslip.paid_leave_days },
              { label: 'Absent', val: payslip.absent_days },
              { label: 'OT Hours', val: Number(payslip.overtime_hours).toFixed(1) },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded border border-slate-200 bg-slate-50 p-2"
              >
                <p className="text-sm font-bold tabular-nums">{item.val}</p>
                <p className="text-[11px] text-slate-500 print:text-slate-600">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          {/* 1. Earnings & 2. Deductions */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="rounded-md border border-slate-200 print:border-slate-300 overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200">
                  <h4 className="text-xs font-bold uppercase text-slate-800">
                    1. Earnings (Rs.)
                  </h4>
                </div>
                <div className="p-3.5 space-y-2 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      Half-Month Basic
                    </span>
                    <span className="font-medium tabular-nums">{formatNPR(periodBasic)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      Overtime ({Number(payslip.overtime_hours).toFixed(1)}h × 1.5)
                    </span>
                    <span className="font-medium tabular-nums">{formatNPR(payslip.overtime_pay)}</span>
                  </div>
                  {Number(payslip.festival_allowance) > 0 && (
                    <div className="flex justify-between font-medium">
                      <span>Dashain / Festival Bonus</span>
                      <span className="tabular-nums">{formatNPR(payslip.festival_allowance)}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-between font-bold text-xs sm:text-sm">
                <span>Gross Earnings</span>
                <span className="tabular-nums">{formatNPR(grossEarnings)}</span>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 print:border-slate-300 overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200">
                  <h4 className="text-xs font-bold uppercase text-slate-800">
                    2. Deductions (Rs.)
                  </h4>
                </div>
                <div className="p-3.5 space-y-2 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      Attendance / Unpaid ({payslip.absent_days}A, {payslip.half_days}HD)
                    </span>
                    <span className="font-medium tabular-nums">{formatNPR(payslip.deductions)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      {scheme === 'PF'
                        ? `Employee PF (${rates.pf_employee_rate}%)`
                        : scheme === 'SSF'
                          ? `Employee SSF (${rates.ssf_employee_rate}%)`
                          : 'Employee PF / SSF (0%)'}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatNPR(payslip.employee_pf_ssf || 0)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-between font-bold text-xs sm:text-sm">
                <span>Total Deductions</span>
                <span className="tabular-nums">{formatNPR(totalDeductions)}</span>
              </div>
            </div>
          </div>

          {/* 3. Employer Statutory Contributions */}
          <div className="mt-4 rounded-md border border-slate-200 overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase text-slate-800 print:text-black">
                3. Employer Statutory Contributions (Non-Deducted Benefits)
              </h4>
              <span className="text-[11px] text-slate-600 print:text-slate-700">
                Deposited on employee&apos;s behalf
              </span>
            </div>
            <div className="p-3.5 text-xs sm:text-sm space-y-2">
              {scheme === 'PF' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      Employer Provident Fund ({rates.pf_employer_rate}% of Basic)
                    </span>
                    <span className="font-medium tabular-nums">{formatNPR(payslip.employer_pf_ssf || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 print:text-slate-700">
                      Employer Gratuity ({rates.gratuity_rate}% of Basic)
                    </span>
                    <span className="font-medium tabular-nums">{formatNPR(payslip.employer_gratuity || 0)}</span>
                  </div>
                </>
              )}
              {scheme === 'SSF' && (
                <div className="flex justify-between">
                  <span className="text-slate-600 print:text-slate-700">
                    Employer Social Security Fund ({rates.ssf_employer_rate}% of Basic)
                  </span>
                  <span className="font-medium tabular-nums">{formatNPR(payslip.employer_pf_ssf || 0)}</span>
                </div>
              )}
              {scheme === 'NONE' && (
                <p className="text-xs text-slate-500 print:text-slate-600">
                  No statutory PF/SSF employer contribution scheme assigned.
                </p>
              )}
              {scheme !== 'NONE' && (
                <div className="pt-2 border-t border-slate-200 print:border-slate-300 flex justify-between font-bold">
                  <span>Total Employer Benefit</span>
                  <span className="tabular-nums">{formatNPR(totalEmployerBenefit)}</span>
                </div>
              )}
            </div>
          </div>

          {/* 4. Net Payable */}
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md border-2 border-blue-600 bg-blue-50 px-5 py-3.5">
            <div>
              <p className="text-xs font-bold uppercase text-blue-800 print:text-blue-900">
                4. Net Payable Salary (Rs.)
              </p>
              <p className="text-[11px] text-slate-600 print:text-slate-700 mt-0.5">
                Daily Rate: {formatNPR(dailyRate)} | Hourly Rate: {formatNPR(hourlyRate)}
              </p>
            </div>
            <p className="text-2xl font-bold tabular-nums text-blue-900 print:text-black">
              {formatNPR(payslip.net_salary)}
            </p>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-500 print:text-slate-600">
            Generated by HajirFlow — BCA 4th Semester Project • Currency: NPR (Rs.)
          </p>
        </div>
      </div>
    </div>
  );
}
