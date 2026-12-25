import { useEffect, useState, useCallback } from 'react';
import { Download, UserPlus, Search, AlertCircle, X } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { formatTimeFromSQL, getTodayYMD } from '../../utils/formatters';

export default function AttendanceMonitor() {
  const { showToast } = useToast();
  const [records, setRecords] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [dateFilter, setDateFilter] = useState(getTodayYMD());
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideForm, setOverrideForm] = useState({
    user_id: '',
    att_date: getTodayYMD(),
    status: 'Present',
    check_in_time: '09:55',
    check_out_time: '17:15',
  });
  const [overrideErrors, setOverrideErrors] = useState({});
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/departments'), api.get('/staff?status=active')])
      .then(([deptRes, staffRes]) => {
        setDepartments(deptRes.data);
        setStaffList(staffRes.data);
      })
      .catch(() => {});
  }, []);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (dateFilter) params.set('date', dateFilter);
    if (deptFilter) params.set('dept_id', deptFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  }, [dateFilter, deptFilter, statusFilter, search]);

  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await api.get(`/attendance${qs ? `?${qs}` : ''}`);
      setRecords(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load attendance logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    const timer = setTimeout(fetchAttendance, 180);
    return () => clearTimeout(timer);
  }, [fetchAttendance]);

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const qs = buildQueryString();
      await api.downloadFile(
        `/attendance/export${qs ? `?${qs}` : ''}`,
        `hajirflow-attendance-${dateFilter || 'all'}.csv`
      );
      showToast('CSV exported successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to export CSV.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const openManualModal = (prefill = null) => {
    if (prefill) {
      setOverrideForm({
        user_id: String(prefill.user_id),
        att_date: prefill.att_date,
        status: prefill.status,
        check_in_time: prefill.check_in ? prefill.check_in.slice(11, 16) : '09:55',
        check_out_time: prefill.check_out ? prefill.check_out.slice(11, 16) : '17:15',
      });
    } else {
      setOverrideForm({
        user_id: staffList[0] ? String(staffList[0].user_id) : '',
        att_date: dateFilter || getTodayYMD(),
        status: 'Present',
        check_in_time: '09:55',
        check_out_time: '17:15',
      });
    }
    setOverrideErrors({});
    setOverrideOpen(true);
  };

  const handleSaveOverride = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!overrideForm.user_id) errs.user_id = 'Select an employee.';
    if (!overrideForm.att_date) errs.att_date = 'Select a valid date.';
    if (Object.keys(errs).length > 0) {
      setOverrideErrors(errs);
      return;
    }

    setSavingOverride(true);
    try {
      const res = await api.post('/attendance/manual', {
        ...overrideForm,
        user_id: Number(overrideForm.user_id),
      });
      showToast(res.message, 'success');
      setOverrideOpen(false);
      fetchAttendance();
    } catch (err) {
      if (err.errors) setOverrideErrors(err.errors);
      showToast(err.message || 'Failed to save attendance.', 'error');
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Attendance Monitor</h1>
          <p className="text-sm text-slate-500">
            Filter daily attendance logs, record manual overrides, and export CSV reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button type="button" onClick={handleExportCSV} disabled={exporting} className="btn-secondary">
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button type="button" onClick={() => openManualModal()} className="btn-primary">
            <UserPlus className="h-4 w-4" /> Manual Entry
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="form-label">Date</label>
          <div className="relative">
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="input-field" />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                title="Show all dates"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="form-label">Department</label>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.dept_id} value={d.dept_id}>{d.dept_name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label">Status</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field">
            <option value="">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Late">Late</option>
            <option value="Half-Day">Half-Day</option>
            <option value="Absent">Absent</option>
            <option value="On Leave">On Leave</option>
          </select>
        </div>

        <div>
          <label className="form-label">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Name or EMP code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9"
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Showing <strong className="text-slate-800">{records.length}</strong> record(s)
        {dateFilter ? ` on ${dateFilter}` : ' across all dates'}.
      </p>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Check In</th>
                <th className="px-4 py-3">Check Out</th>
                <th className="px-4 py-3">Distance</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3">OT</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Edit</th>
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
                    No attendance records found.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.attendance_id} className="table-row">
                    <td className="px-5 py-2.5">
                      <p className="font-medium text-slate-900">{r.full_name}</p>
                      <p className="text-xs font-mono text-blue-600">{r.emp_code}</p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.dept_name || 'Unassigned'}</td>
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums whitespace-nowrap">{r.att_date}</td>
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums whitespace-nowrap">{formatTimeFromSQL(r.check_in)}</td>
                    <td className="px-4 py-2.5 text-slate-700 tabular-nums whitespace-nowrap">{formatTimeFromSQL(r.check_out)}</td>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                      {r.distance_meters !== null ? `${Math.round(r.distance_meters)} m` : 'Manual'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 tabular-nums whitespace-nowrap">
                      {r.work_hours > 0 ? `${r.work_hours.toFixed(2)}h` : '—'}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums whitespace-nowrap text-slate-600">
                      {r.overtime_hours > 0 ? `+${r.overtime_hours.toFixed(2)}h` : '—'}
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge value={r.status} /></td>
                    <td className="px-5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openManualModal(r)}
                        className="text-xs font-medium text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        title="Manual Attendance Entry"
        subtitle="Add or update an attendance record directly."
      >
        <form onSubmit={handleSaveOverride} noValidate className="space-y-4">
          <div>
            <label className="form-label">Employee *</label>
            <select
              value={overrideForm.user_id}
              onChange={(e) => setOverrideForm({ ...overrideForm, user_id: e.target.value })}
              className={`input-field ${overrideErrors.user_id ? 'input-error' : ''}`}
            >
              <option value="">Select staff member...</option>
              {staffList.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {s.emp_code} — {s.full_name}
                </option>
              ))}
            </select>
            {overrideErrors.user_id && (
              <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {overrideErrors.user_id}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Date *</label>
              <input
                type="date"
                value={overrideForm.att_date}
                onChange={(e) => setOverrideForm({ ...overrideForm, att_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="form-label">Status *</label>
              <select
                value={overrideForm.status}
                onChange={(e) => setOverrideForm({ ...overrideForm, status: e.target.value })}
                className="input-field"
              >
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Half-Day">Half-Day</option>
                <option value="Absent">Absent</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>

          {['Present', 'Late', 'Half-Day'].includes(overrideForm.status) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="form-label">Check-In Time</label>
                <input
                  type="time"
                  value={overrideForm.check_in_time}
                  onChange={(e) => setOverrideForm({ ...overrideForm, check_in_time: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="form-label">Check-Out Time</label>
                <input
                  type="time"
                  value={overrideForm.check_out_time}
                  onChange={(e) => setOverrideForm({ ...overrideForm, check_out_time: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOverrideOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={savingOverride} className="btn-primary">
              {savingOverride ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
