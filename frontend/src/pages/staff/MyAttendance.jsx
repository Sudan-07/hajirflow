import { useEffect, useState, useCallback } from 'react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import AttendanceCheckInCard from '../../components/AttendanceCheckInCard';
import { formatTimeFromSQL, formatMonthLabel, getCurrentYearMonth } from '../../utils/formatters';

export default function MyAttendance({ showCheckIn = false }) {
  const { showToast } = useToast();
  const [month, setMonth] = useState(getCurrentYearMonth());
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    present: 0,
    late: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    totalWorkHours: 0,
    totalOvertimeHours: 0,
  });
  const [todayData, setTodayData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAttendance = useCallback(() => {
    setLoading(true);
    api
      .get(`/attendance/my?month=${month}`)
      .then((res) => {
        setRecords(res.data.records);
        setSummary(res.data.summary);
      })
      .catch((err) => showToast(err.message || 'Failed to load attendance.', 'error'))
      .finally(() => setLoading(false));
  }, [month, showToast]);

  const loadTodayStatus = useCallback(() => {
    if (!showCheckIn) return;
    api
      .get('/attendance/today')
      .then((res) => setTodayData(res.data))
      .catch((err) => showToast(err.message || "Failed to load today's attendance status.", 'error'));
  }, [showCheckIn, showToast]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    loadTodayStatus();
  }, [loadTodayStatus]);

  const handleCheckInOutSuccess = () => {
    loadTodayStatus();
    loadAttendance();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Attendance</h1>
          <p className="text-sm text-slate-500">
            {showCheckIn
              ? `Check in/out with GPS verification and view your records for ${formatMonthLabel(month)}.`
              : `Records for ${formatMonthLabel(month)}.`}
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="input-field w-full sm:w-48 self-start sm:self-auto"
        />
      </div>

      {/* Reusable GPS Check-In / Check-Out Card (shown on Admin /admin/my-attendance) */}
      {showCheckIn && (
        <AttendanceCheckInCard
          office={todayData?.office}
          todayRecord={todayData?.record}
          onSuccess={handleCheckInOutSuccess}
        />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Present', val: summary.present },
          { label: 'Late', val: summary.late },
          { label: 'Half-Day', val: summary.halfDay },
          { label: 'On Leave', val: summary.onLeave },
          { label: 'Work Hours', val: `${summary.totalWorkHours.toFixed(1)}h` },
          { label: 'Overtime', val: `${summary.totalOvertimeHours.toFixed(1)}h` },
        ].map((item) => (
          <div key={item.label} className="card p-3.5 text-center">
            <p className="text-lg font-bold text-slate-900 tabular-nums">{item.val}</p>
            <p className="text-xs text-slate-500 mt-0.5">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Check In</th>
                <th className="px-4 py-3">Check Out</th>
                <th className="px-4 py-3">Distance</th>
                <th className="px-4 py-3">Work Hours</th>
                <th className="px-4 py-3">Overtime</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No attendance logs found for {formatMonthLabel(month)}.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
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
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                      {r.overtime_hours > 0 ? `+${r.overtime_hours.toFixed(2)}h` : '—'}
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
