import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { api } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import AttendanceCheckInCard from '../../components/AttendanceCheckInCard';
import {
  formatNPR,
  formatTimeFromSQL,
  formatDateReadable,
  formatMonthLabel,
} from '../../utils/formatters';

export default function StaffDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nowTime, setNowTime] = useState(new Date());

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/staff');
      setData(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const interval = setInterval(() => setNowTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  if (loading && !data) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
      </div>
    );
  }

  const ms = data?.monthSummary || {};

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Welcome, {user?.full_name}
          </h1>
          <p className="text-sm text-slate-500">
            {user?.emp_code} • {user?.designation} • {user?.dept_name || 'Unassigned'}
          </p>
        </div>
        <div className="card px-4 py-2 flex items-center gap-2.5 self-start sm:self-auto">
          <Clock className="h-4 w-4 text-blue-600" />
          <div>
            <p className="text-sm font-bold text-slate-900 tabular-nums leading-none">
              {nowTime.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {formatDateReadable(data?.today)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Shared GPS Check-In / Check-Out Card */}
        <AttendanceCheckInCard
          office={data?.office}
          todayRecord={data?.todayRecord}
          onSuccess={loadDashboard}
          className="lg:col-span-2"
        />

        {/* Monthly Summary & Links */}
        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold uppercase text-slate-600">
                {formatMonthLabel(data?.currentMonth)}
              </p>
              <Link to="/staff/attendance" className="text-xs text-blue-600 hover:underline">
                History
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-lg font-bold text-green-700 tabular-nums">{ms.present ?? 0}</p>
                <p className="text-slate-600">Present</p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-lg font-bold text-yellow-700 tabular-nums">{ms.late ?? 0}</p>
                <p className="text-slate-600">Late</p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-lg font-bold text-slate-800 tabular-nums">{ms.halfDay ?? 0}</p>
                <p className="text-slate-600">Half-Day</p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-lg font-bold text-blue-700 tabular-nums">{ms.onLeave ?? 0}</p>
                <p className="text-slate-600">On Leave</p>
              </div>
            </div>
            <p className="mt-2.5 text-xs text-slate-500 text-center">
              Overtime: <strong className="text-slate-800">{(ms.totalOvertimeHours ?? 0).toFixed(2)} hrs</strong>
            </p>
          </div>

          <Link to="/staff/payslips" className="card p-4 flex items-center justify-between hover:border-blue-500 transition-colors">
            <div>
              <p className="text-xs text-slate-500">Latest Payslip</p>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {data?.latestPayslip ? formatNPR(data.latestPayslip.net_salary) : 'None'}
              </p>
            </div>
            <span className="text-xs text-blue-600 font-medium">View</span>
          </Link>

          <Link to="/staff/leaves" className="card p-4 flex items-center justify-between hover:border-blue-500 transition-colors">
            <div>
              <p className="text-xs text-slate-500">Pending Leave Requests</p>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {data?.pendingLeavesCount ?? 0}
              </p>
            </div>
            <span className="text-xs text-blue-600 font-medium">Manage</span>
          </Link>
        </div>
      </div>

      {/* Recent Personal Attendance */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Recent Attendance</h2>
          <Link to="/staff/attendance" className="text-xs font-medium text-blue-600 hover:underline">
            View All
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5">Date</th>
                <th className="px-4 py-2.5">Check In</th>
                <th className="px-4 py-2.5">Check Out</th>
                <th className="px-4 py-2.5">Distance</th>
                <th className="px-4 py-2.5">Hours</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {(data?.recentAttendance || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No attendance records yet.
                  </td>
                </tr>
              ) : (
                data.recentAttendance.map((r) => (
                  <tr key={r.attendance_id} className="table-row">
                    <td className="px-5 py-2.5 font-medium text-slate-900 tabular-nums">{r.att_date}</td>
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums">{formatTimeFromSQL(r.check_in)}</td>
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums">{formatTimeFromSQL(r.check_out)}</td>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                      {r.distance_meters !== null ? `${Math.round(r.distance_meters)} m` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 tabular-nums">
                      {r.work_hours > 0 ? `${r.work_hours.toFixed(2)}h` : '—'}
                    </td>
                    <td className="px-5 py-2.5"><StatusBadge value={r.status} /></td>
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
