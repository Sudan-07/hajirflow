import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserCheck, CalendarClock, Wallet, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import {
  formatNPR,
  formatDateReadable,
  formatMonthLabel,
} from '../../utils/formatters';

function formatPayrollSubtitle(kpis) {
  if (!kpis.payrollMonth || !kpis.payrollPeriodCount) {
    return 'Not generated yet';
  }
  const monthText = formatMonthLabel(kpis.payrollMonth);
  const periods = kpis.payrollPeriods || [];
  if (periods.length === 2 || (periods.includes('H1') && periods.includes('H2'))) {
    return `${monthText} (1st + 2nd half)`;
  }
  if (periods[0] === 'H1') {
    return `${monthText} (1st half only)`;
  }
  if (periods[0] === 'H2') {
    return `${monthText} (2nd half only)`;
  }
  return `${monthText} (${kpis.payrollPeriodCount} period${kpis.payrollPeriodCount > 1 ? 's' : ''})`;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm text-xs">
      <p className="font-bold text-slate-900 mb-1.5">{label}</p>
      <div className="space-y-1 text-slate-700">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
            Total Employees
          </span>
          <span className="font-semibold tabular-nums">{row.total_staff ?? 0}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-green-600" />
            Present Today
          </span>
          <span className="font-semibold tabular-nums">{row.present_today ?? 0}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Late Today
          </span>
          <span className="font-semibold tabular-nums">{row.late_today ?? 0}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-purple-600" />
            On Leave
          </span>
          <span className="font-semibold tabular-nums">{row.on_leave_today ?? 0}</span>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/admin');
      setData(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const chartData = data?.departmentChart || [];

  const statCards = [
    {
      label: 'Total Active Employees',
      value: kpis.totalActiveStaff ?? 0,
      sub: 'Active staff & admins across departments',
      icon: Users,
      link: '/admin/staff',
    },
    {
      label: 'Present + Late Today',
      value: kpis.todayPresentOrLate ?? 0,
      sub: `${kpis.todayPresent ?? 0} Present • ${kpis.todayLate ?? 0} Late • ${kpis.todayOnLeave ?? 0} On Leave`,
      icon: UserCheck,
      link: '/admin/attendance',
    },
    {
      label: 'Pending Leave Requests',
      value: kpis.pendingLeaves ?? 0,
      sub: 'Awaiting approval',
      icon: CalendarClock,
      link: '/admin/leaves',
    },
    {
      label: 'Monthly Payroll Total',
      value: formatNPR(kpis.monthlyPayrollTotal ?? 0, false),
      sub: formatPayrollSubtitle(kpis),
      icon: Wallet,
      link: '/admin/payroll',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Overview</h1>
          <p className="text-sm text-slate-600">
            Attendance, leaves, and payroll summary for {formatDateReadable(data?.today)}.
          </p>
        </div>
        <button type="button" onClick={loadDashboard} className="btn-secondary self-start sm:self-auto">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.link}
              className="card p-5 hover:border-blue-400 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums truncate">
                    {card.value}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-2.5 text-xs text-slate-600 truncate" title={card.sub}>
                {card.sub}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Chart + Department Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">
            Department-wise Staff &amp; Today&apos;s Attendance
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Active employees (staff &amp; admins) compared with today&apos;s stacked status counts.
          </p>

          {chartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No department data available.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 24 }}
                  barGap={6}
                  barCategoryGap="28%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="dept_name"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    interval={0}
                    height={56}
                    tickMargin={8}
                    tickFormatter={(val) =>
                      val.length > 16 ? `${val.slice(0, 15)}…` : val
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    width={32}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={32}
                    wrapperStyle={{ fontSize: '12px', color: '#334155' }}
                  />
                  <Bar
                    dataKey="total_staff"
                    name="Total Employees"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="present_today"
                    name="Present Today"
                    stackId="attendance"
                    fill="#16a34a"
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="late_today"
                    name="Late Today"
                    stackId="attendance"
                    fill="#f59e0b"
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="on_leave_today"
                    name="On Leave"
                    stackId="attendance"
                    fill="#9333ea"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Department Attendance Summary */}
        <div className="card p-5 flex flex-col">
          <h2 className="text-base font-bold text-slate-900">Department Attendance Summary</h2>
          <p className="text-xs text-slate-500 mb-3">
            Today&apos;s staff status breakdown per department.
          </p>

          {/* Compact color legend */}
          <div className="flex flex-wrap items-center gap-3 mb-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-green-600" /> Present
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Late
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-purple-600" /> On Leave
            </span>
          </div>

          <div className="space-y-4 flex-1">
            {chartData.map((d) => {
              const total = d.total_staff || 0;
              const present = d.present_today || 0;
              const late = d.late_today || 0;
              const onLeave = d.on_leave_today || 0;
              const attended = present + late;

              const presentPct = total > 0 ? Math.min(100, (present / total) * 100) : 0;
              const latePct = total > 0 ? Math.min(100 - presentPct, (late / total) * 100) : 0;
              const leavePct =
                total > 0 ? Math.min(100 - presentPct - latePct, (onLeave / total) * 100) : 0;
              const attendedRate = total > 0 ? Math.round((attended / total) * 100) : 0;

              const summaryTitle = `${present} Present, ${late} Late, ${onLeave} On Leave out of ${total} staff`;

              return (
                <div key={d.dept_name} title={summaryTitle}>
                  <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                    <span className="font-semibold text-slate-800 truncate">{d.dept_name}</span>
                    <span className="text-slate-600 tabular-nums shrink-0">
                      {attended}/{total} ({attendedRate}%)
                    </span>
                  </div>

                  {/* Segmented status progress bar */}
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden flex">
                    {presentPct > 0 && (
                      <div
                        className="h-full bg-green-600 transition-all duration-300"
                        style={{ width: `${presentPct}%` }}
                      />
                    )}
                    {latePct > 0 && (
                      <div
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${latePct}%` }}
                      />
                    )}
                    {leavePct > 0 && (
                      <div
                        className="h-full bg-purple-600 transition-all duration-300"
                        style={{ width: `${leavePct}%` }}
                      />
                    )}
                  </div>

                  {/* Small per-status counts */}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                    {present > 0 && <span className="text-green-700 font-medium">{present} Present</span>}
                    {late > 0 && <span className="text-amber-700 font-medium">{late} Late</span>}
                    {onLeave > 0 && <span className="text-purple-700 font-medium">{onLeave} On Leave</span>}
                    {present === 0 && late === 0 && onLeave === 0 && (
                      <span>{total > 0 ? 'No activity today' : 'No active staff'}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <Link to="/admin/settings" className="mt-5 btn-secondary text-xs w-full py-2">
            Office Settings
          </Link>
        </div>
      </div>
    </div>
  );
}
