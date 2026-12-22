import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import { Modal, ConfirmModal } from '../../components/Modal';

export default function Departments() {
  const { showToast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ dept_name: '', description: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDepartments = async () => {
    setLoading(true);
    try {
      const res = await api.get('/departments');
      setDepartments(res.data);
    } catch (err) {
      showToast(err.message || 'Failed to load departments.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  const openAdd = () => {
    setEditing(null);
    setForm({ dept_name: '', description: '' });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (dept) => {
    setEditing(dept);
    setForm({ dept_name: dept.dept_name, description: dept.description || '' });
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.dept_name.trim()) nextErrors.dept_name = 'Department name is required.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const res = editing
        ? await api.put(`/departments/${editing.dept_id}`, form)
        : await api.post('/departments', form);
      showToast(res.message, 'success');
      setModalOpen(false);
      fetchDepartments();
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      showToast(err.message || 'Failed to save department.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/departments/${deleteTarget.dept_id}`);
      showToast(res.message, 'success');
      setDeleteTarget(null);
      fetchDepartments();
    } catch (err) {
      showToast(err.message || 'Failed to delete department.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Departments</h1>
          <p className="text-sm text-slate-500">
            Add, edit, or delete company departments and view staff count.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Add Department
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Department Name</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-center">Active Staff</th>
                <th className="px-4 py-3 text-center">Total Assigned</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="table-body">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600 mx-auto" />
                  </td>
                </tr>
              ) : departments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No departments found. Click &quot;Add Department&quot; to create one.
                  </td>
                </tr>
              ) : (
                departments.map((dept) => (
                  <tr key={dept.dept_id} className="table-row">
                    <td className="px-5 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      {dept.dept_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-md">
                      {dept.description || '—'}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-900 tabular-nums">
                      {dept.active_staff}
                    </td>
                    <td className="px-4 py-3 text-center text-slate-600 tabular-nums">
                      {dept.total_staff}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(dept)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(dept)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-600 transition-colors"
                        title="Delete"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Department' : 'Add Department'}
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div>
            <label htmlFor="dept-name" className="form-label">
              Department Name *
            </label>
            <input
              id="dept-name"
              type="text"
              placeholder="e.g., Research & Development"
              value={form.dept_name}
              onChange={(e) => {
                setForm({ ...form, dept_name: e.target.value });
                if (errors.dept_name) setErrors({ ...errors, dept_name: '' });
              }}
              className={`input-field ${errors.dept_name ? 'input-error' : ''}`}
            />
            {errors.dept_name && (
              <p className="inline-error">
                <AlertCircle className="h-3.5 w-3.5" /> {errors.dept_name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="dept-desc" className="form-label">
              Description
            </label>
            <textarea
              id="dept-desc"
              rows={3}
              placeholder="Brief overview of responsibilities..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Department"
        message={`Are you sure you want to delete "${deleteTarget?.dept_name}"? Assigned staff will become unassigned.`}
      />
    </div>
  );
}
