import { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { api } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import StatusBadge from '../../components/StatusBadge';
import { Modal, ConfirmModal } from '../../components/Modal';
import { formatNPR, getTodayYMD, formatDateReadable } from '../../utils/formatters';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  phone: '',
  gender: 'Male',
  role: 'staff',
  dept_id: '',
  designation: '',
  basic_salary: '',
  contribution_scheme: 'PF',
  join_date: getTodayYMD(),
  status: 'active',
};

export default function StaffManagement() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [schemeFilter, setSchemeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [emailReadOnly, setEmailReadOnly] = useState(false);
  const [passwordReadOnly, setPasswordReadOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isSelfRow = (member) =>
    Boolean(currentUser && member && Number(member.user_id) === Number(currentUser.user_id));
  const isEditingSelf = editing ? isSelfRow(editing) : false;

  useEffect(() => {
    api
      .get('/departments')
      .then((res) => setDepartments(res.data))
      .catch(() => {});
  }, []);

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (deptFilter) params.set('dept_id', deptFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (schemeFilter) params.set('contribution_scheme', schemeFilter);
      const res = await api.get(`/staff?${params.toString()}`);
      setStaff(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load staff list.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, statusFilter, schemeFilter, showToast]);

  useEffect(() => {
    const timer = setTimeout(fetchStaff, 200);
    return () => clearTimeout(timer);
  }, [fetchStaff]);

  const resetFormState = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, email: '', password: '', join_date: getTodayYMD() });
    setErrors({});
    setFormError('');
    setEmailReadOnly(true);
    setPasswordReadOnly(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    resetFormState();
  };

  const openAdd = () => {
    resetFormState();
    setModalOpen(true);
  };

  const openEdit = (member) => {
    setEditing(member);
    setForm({
      full_name: member.full_name,
      email: member.email,
      password: '',
      phone: member.phone || '',
      gender: member.gender || 'Male',
      role: member.role,
      dept_id: member.dept_id ? String(member.dept_id) : '',
      designation: member.designation || '',
      basic_salary: String(member.basic_salary ?? ''),
      contribution_scheme: member.contribution_scheme || 'PF',
      join_date: member.join_date || getTodayYMD(),
      status: member.status,
    });
    setErrors({});
    setFormError('');
    setEmailReadOnly(false);
    setPasswordReadOnly(false);
    setModalOpen(true);
  };

  const validate = () => {
    const next = {};
    if (!form.full_name.trim()) next.full_name = 'Full name is required.';
    if (!form.email.trim()) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!editing && !form.password) {
      next.password = 'Initial password is required.';
    } else if (form.password && form.password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    if (!form.designation.trim()) next.designation = 'Designation is required.';
    if (form.basic_salary === '' || Number.isNaN(Number(form.basic_salary)) || Number(form.basic_salary) < 0) {
      next.basic_salary = 'Enter a valid non-negative salary in NPR.';
    }
    if (!form.join_date) next.join_date = 'Join date is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        ...form,
        dept_id: form.dept_id ? Number(form.dept_id) : null,
        basic_salary: Number(form.basic_salary),
      };
      if (editing && !payload.password) delete payload.password;

      const res = editing
        ? await api.put(`/staff/${editing.user_id}`, payload)
        : await api.post('/staff', payload);
      showToast(res.message, 'success');
      closeModal();
      fetchStaff();
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      setFormError(err.message || 'Failed to save staff member.');
      showToast(err.message || 'Failed to save staff member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (isSelfRow(deleteTarget)) {
      showToast('You cannot delete your own logged-in account.', 'error');
      setDeleteTarget(null);
      return;
    }
    setDeleting(true);
    try {
      const res = await api.delete(`/staff/${deleteTarget.user_id}`);
      showToast(res.message, 'success');
      setDeleteTarget(null);
      fetchStaff();
    } catch (err) {
      showToast(err.message || 'Failed to delete staff member.', 'error');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const setField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
    if (formError) setFormError('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff Management</h1>
          <p className="text-sm text-slate-500">
            Add, edit, or remove employees and manage roles, salaries, and PF/SSF schemes.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Add Staff
        </button>
      </div>

      {/* Filters */}
      <div className="card p-3.5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, EMP code, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field w-full sm:w-44">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.dept_id} value={d.dept_id}>
                {d.dept_name}
              </option>
            ))}
          </select>
          <select value={schemeFilter} onChange={(e) => setSchemeFilter(e.target.value)} className="input-field w-full sm:w-32">
            <option value="">All Schemes</option>
            <option value="PF">PF</option>
            <option value="SSF">SSF</option>
            <option value="NONE">None</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-full sm:w-32">
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Staff Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Department / Role</th>
                <th className="px-4 py-3">Scheme</th>
                <th className="px-4 py-3">Basic Salary (Rs.)</th>
                <th className="px-4 py-3">Join Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No staff members match your filters.
                  </td>
                </tr>
              ) : (
                staff.map((m) => (
                  <tr key={m.user_id} className="table-row">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{m.full_name}</p>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                        <span className="font-mono text-blue-600">{m.emp_code}</span>
                        <span>• {m.gender || 'Male'}</span>
                        <StatusBadge value={m.role} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs sm:text-sm">
                      <p className="text-slate-800">{m.email}</p>
                      <p className="text-xs text-slate-500">{m.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{m.dept_name || 'Unassigned'}</p>
                      <p className="text-xs text-slate-500">{m.designation || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={m.contribution_scheme || 'PF'} />
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatNPR(m.basic_salary)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatDateReadable(m.join_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={m.status} />
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(m)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
                        disabled={isSelfRow(m)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-500"
                        title={isSelfRow(m) ? 'You cannot delete your own account' : 'Delete'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? `Edit Staff (${editing.emp_code})` : 'Add New Staff'}
        subtitle={editing ? 'Leave password blank to keep current.' : 'EMP code is auto-generated.'}
        size="lg"
      >
        <form onSubmit={handleSave} noValidate autoComplete="off" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div>
            <label className="form-label">Full Name *</label>
            <input type="text" value={form.full_name} onChange={(e) => setField('full_name', e.target.value)} className={`input-field ${errors.full_name ? 'input-error' : ''}`} />
            {errors.full_name && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.full_name}</p>}
          </div>

          <div>
            <label htmlFor={editing ? 'edit-staff-email' : 'new-staff-email'} className="form-label">Email *</label>
            <input
              id={editing ? 'edit-staff-email' : 'new-staff-email'}
              name={editing ? 'edit_staff_email' : 'new_staff_email'}
              type="email"
              autoComplete="off"
              readOnly={!editing && emailReadOnly}
              onFocus={() => setEmailReadOnly(false)}
              onPointerDown={() => setEmailReadOnly(false)}
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              className={`input-field ${errors.email ? 'input-error' : ''}`}
            />
            {errors.email && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.email}</p>}
          </div>

          <div>
            <label htmlFor={editing ? 'edit-staff-password' : 'new-staff-initial-password'} className="form-label">{editing ? 'New Password (optional)' : 'Initial Password *'}</label>
            <input
              id={editing ? 'edit-staff-password' : 'new-staff-initial-password'}
              name={editing ? 'edit_staff_password' : 'new_staff_initial_password'}
              type="password"
              autoComplete="new-password"
              readOnly={!editing && passwordReadOnly}
              onFocus={() => setPasswordReadOnly(false)}
              onPointerDown={() => setPasswordReadOnly(false)}
              placeholder={editing ? 'Leave blank to keep' : 'Min 6 characters'}
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              className={`input-field ${errors.password ? 'input-error' : ''}`}
            />
            {errors.password && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.password}</p>}
          </div>

          <div>
            <label className="form-label">Phone</label>
            <input type="text" value={form.phone} onChange={(e) => setField('phone', e.target.value)} className="input-field" />
          </div>

          <div>
            <label className="form-label">Gender *</label>
            <select value={form.gender} onChange={(e) => setField('gender', e.target.value)} className="input-field">
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="form-label">Contribution Scheme *</label>
            <select value={form.contribution_scheme} onChange={(e) => setField('contribution_scheme', e.target.value)} className="input-field">
              <option value="PF">PF (10% + 10% + 8.33% Gratuity)</option>
              <option value="SSF">SSF (11% + 20%)</option>
              <option value="NONE">None</option>
            </select>
          </div>

          <div>
            <label className="form-label">Department</label>
            <select value={form.dept_id} onChange={(e) => setField('dept_id', e.target.value)} className="input-field">
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d.dept_id} value={d.dept_id}>{d.dept_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Designation *</label>
            <input type="text" value={form.designation} onChange={(e) => setField('designation', e.target.value)} className={`input-field ${errors.designation ? 'input-error' : ''}`} />
            {errors.designation && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.designation}</p>}
          </div>

          <div>
            <label className="form-label">Basic Salary (Rs.) *</label>
            <input type="number" step="0.01" min="0" value={form.basic_salary} onChange={(e) => setField('basic_salary', e.target.value)} className={`input-field tabular-nums ${errors.basic_salary ? 'input-error' : ''}`} />
            {errors.basic_salary && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.basic_salary}</p>}
          </div>

          <div>
            <label className="form-label">Join Date *</label>
            <input type="date" value={form.join_date} onChange={(e) => setField('join_date', e.target.value)} className={`input-field ${errors.join_date ? 'input-error' : ''}`} />
            {errors.join_date && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.join_date}</p>}
          </div>

          <div>
            <label className="form-label">Role</label>
            <select
              value={form.role}
              onChange={(e) => setField('role', e.target.value)}
              disabled={isEditingSelf}
              className={`input-field ${errors.role ? 'input-error' : ''}`}
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            {isEditingSelf && (
              <p className="mt-1 text-xs text-slate-500">You cannot change your own role.</p>
            )}
            {errors.role && (
              <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.role}</p>
            )}
          </div>

          <div>
            <label className="form-label">Status</label>
            <select
              value={form.status}
              onChange={(e) => setField('status', e.target.value)}
              disabled={isEditingSelf}
              className={`input-field ${errors.status ? 'input-error' : ''}`}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            {isEditingSelf && (
              <p className="mt-1 text-xs text-slate-500">You cannot deactivate your own account.</p>
            )}
            {errors.status && (
              <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.status}</p>
            )}
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200 mt-1">
            <button type="button" onClick={closeModal} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Staff'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Staff Member"
        message={`Delete ${deleteTarget?.full_name} (${deleteTarget?.emp_code}) and all associated records?`}
      />
    </div>
  );
}
