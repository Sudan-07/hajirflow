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
      label: 'Total Active Staff',
      value: kpis.totalActiveStaff ?? 0,
      sub: 'Across all departments',
      icon: Users,
      link: '/admin/staff',
    },
    {
      label: "Today's Present / Late",
      value: kpis.todayPresentOrLate ?? 0,
      sub: `${kpis.todayPresent ?? 0} Present, ${kpis.todayLate ?? 0} Late, ${kpis.todayOnLeave ?? 0} On Leave`,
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
      sub: kpis.payrollMonth ? `Month: ${formatMonthLabel(kpis.payrollMonth)}` : 'Not generated',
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
              <p className="mt-2.5 text-xs text-slate-600 truncate">{card.sub}</p>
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
            Total active staff compared with present and late check-ins today.
          </p>

          {chartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No department data available.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="dept_name"
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={{ stroke: '#e2e8f0' }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={64}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      color: '#0f172a',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#0f172a', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={30}
                    wrapperStyle={{ fontSize: '12px', color: '#334155' }}
                  />
                  <Bar dataKey="total_staff" name="Total Staff" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={34} />
                  <Bar dataKey="present_today" name="Present Today" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={34} />
                  <Bar dataKey="late_today" name="Late Today" fill="#ca8a04" radius={[4, 4, 0, 0]} maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Department Attendance Summary */}
        <div className="card p-5 flex flex-col">
          <h2 className="text-base font-bold text-slate-900">Department Attendance Summary</h2>
          <p className="text-xs text-slate-500 mb-4">Today&apos;s attendance count per department.</p>

          <div className="space-y-4 flex-1">
            {chartData.map((d) => {
              const rate =
                d.total_staff > 0 ? Math.round((d.attended_today / d.total_staff) * 100) : 0;
              return (
                <div key={d.dept_name}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800 truncate">{d.dept_name}</span>
                    <span className="text-slate-600 tabular-nums">
                      {d.attended_today}/{d.total_staff} ({rate}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.min(100, rate)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <Link to="/admin/settings" className="mt-5 btn-secondary text-xs w-full py-2">
            Office &amp; Statutory Settings
          </Link>
        </div>
      </div>
    </div>
  );
}
