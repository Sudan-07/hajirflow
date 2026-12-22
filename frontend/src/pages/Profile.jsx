import { useState, useEffect } from 'react';
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { useToast } from '../components/Toast';
import StatusBadge from '../components/StatusBadge';
import { formatNPR, formatDateReadable } from '../utils/formatters';

function PasswordInput({ id, label, value, onChange, error, show, onToggle, placeholder, autoComplete }) {
  return (
    <div>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          className={`input-field pr-10 ${error ? 'input-error' : ''}`}
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && (
        <p className="inline-error">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
    if (formError) setFormError('');
    if (successMsg) setSuccessMsg('');
  };

  const validate = () => {
    const next = {};
    if (!form.currentPassword) next.currentPassword = 'Current password is required.';
    if (!form.newPassword) {
      next.newPassword = 'New password is required.';
    } else if (form.newPassword.length < 6) {
      next.newPassword = 'New password must be at least 6 characters.';
    } else if (form.currentPassword && form.newPassword === form.currentPassword) {
      next.newPassword = 'New password must be different from your current password.';
    }
    if (!form.confirmPassword) {
      next.confirmPassword = 'Please confirm your new password.';
    } else if (form.newPassword !== form.confirmPassword) {
      next.confirmPassword = 'New passwords do not match.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');
    if (!validate()) return;

    setSaving(true);
    try {
      const res = await api.put('/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
        confirmPassword: form.confirmPassword,
      });
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSuccessMsg(res.message || 'Password updated successfully.');
      showToast(res.message || 'Password updated successfully.', 'success');
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      setFormError(err.message || 'Failed to update password.');
      showToast(err.message || 'Failed to update password.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const details = [
    { label: 'Employee Code', value: user?.emp_code || '—', mono: true },
    { label: 'Full Name', value: user?.full_name || '—' },
    { label: 'Email Address', value: user?.email || '—' },
    { label: 'Phone Number', value: user?.phone || 'Not provided' },
    { label: 'Gender', value: user?.gender || 'Male' },
    { label: 'Department', value: user?.dept_name || 'Unassigned' },
    { label: 'Designation', value: user?.designation || '—' },
    { label: 'Join Date', value: formatDateReadable(user?.join_date) },
    { label: 'Basic Salary (Monthly)', value: formatNPR(user?.basic_salary ?? 0), mono: true },
    { label: 'Contribution Scheme', value: user?.contribution_scheme || 'PF', badge: true },
    { label: 'Role', value: user?.role, badge: true },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Profile &amp; Change Password
        </h1>
        <p className="text-sm text-slate-500">
          View your account details and update your password.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* User Details */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {user?.full_name}
              </h2>
              <p className="text-xs text-slate-500">
                {user?.designation || 'Employee'} • {user?.dept_name || 'Unassigned'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge value={user?.role} />
              <StatusBadge value={user?.status} />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-200">
                {details.map((item) => (
                  <tr key={item.label}>
                    <td className="py-2.5 pr-4 text-slate-500 font-medium w-44">
                      {item.label}
                    </td>
                    <td
                      className={`py-2.5 text-slate-900 font-medium ${
                        item.mono ? 'font-mono tabular-nums' : ''
                      }`}
                    >
                      {item.badge ? <StatusBadge value={item.value} /> : item.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Change Password Form */}
        <div className="card p-5 h-fit">
          <h2 className="text-base font-bold text-slate-900">Change Password</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Minimum 6 characters. Must differ from current password.
          </p>

          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-green-300 bg-green-50 px-3 py-2.5 text-sm text-green-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {formError && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <PasswordInput
              id="current-password"
              label="Current Password"
              autoComplete="current-password"
              placeholder="Enter current password"
              value={form.currentPassword}
              onChange={(e) => setField('currentPassword', e.target.value)}
              error={errors.currentPassword}
              show={visible.current}
              onToggle={() => setVisible((v) => ({ ...v, current: !v.current }))}
            />

            <PasswordInput
              id="new-password"
              label="New Password"
              autoComplete="new-password"
              placeholder="Minimum 6 characters"
              value={form.newPassword}
              onChange={(e) => setField('newPassword', e.target.value)}
              error={errors.newPassword}
              show={visible.next}
              onToggle={() => setVisible((v) => ({ ...v, next: !v.next }))}
            />

            <PasswordInput
              id="confirm-password"
              label="Confirm New Password"
              autoComplete="new-password"
              placeholder="Re-enter new password"
              value={form.confirmPassword}
              onChange={(e) => setField('confirmPassword', e.target.value)}
              error={errors.confirmPassword}
              show={visible.confirm}
              onToggle={() => setVisible((v) => ({ ...v, confirm: !v.confirm }))}
            />

            <button type="submit" disabled={saving} className="btn-primary w-full">
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
