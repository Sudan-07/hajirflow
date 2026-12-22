import { useEffect, useState } from 'react';
import { Save, Navigation, AlertCircle } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';

export default function OfficeSettings() {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    office_name: '',
    latitude: '',
    longitude: '',
    allowed_radius_meters: '200',
    shift_start: '10:00',
    shift_end: '17:00',
    grace_minutes: '15',
    default_contribution_scheme: 'PF',
    pf_employee_rate: '10.00',
    pf_employer_rate: '10.00',
    gratuity_rate: '8.33',
    ssf_employee_rate: '11.00',
    ssf_employer_rate: '20.00',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => {
        const s = res.data;
        setForm({
          office_name: s.office_name || '',
          latitude: String(s.latitude ?? ''),
          longitude: String(s.longitude ?? ''),
          allowed_radius_meters: String(s.allowed_radius_meters ?? 200),
          shift_start: String(s.shift_start || '10:00:00').slice(0, 5),
          shift_end: String(s.shift_end || '17:00:00').slice(0, 5),
          grace_minutes: String(s.grace_minutes ?? 15),
          default_contribution_scheme: s.default_contribution_scheme || 'PF',
          pf_employee_rate: String(s.pf_employee_rate ?? 10),
          pf_employer_rate: String(s.pf_employer_rate ?? 10),
          gratuity_rate: String(s.gratuity_rate ?? 8.33),
          ssf_employee_rate: String(s.ssf_employee_rate ?? 11),
          ssf_employer_rate: String(s.ssf_employer_rate ?? 20),
        });
      })
      .catch((err) => showToast(err.message || 'Failed to load office settings.', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const setField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setField('latitude', pos.coords.latitude.toFixed(7));
        setField('longitude', pos.coords.longitude.toFixed(7));
        setLocating(false);
        showToast('Current GPS coordinates loaded.', 'info');
      },
      (err) => {
        setLocating(false);
        showToast(`GPS error: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const validate = () => {
    const next = {};
    if (!form.office_name.trim()) next.office_name = 'Office name is required.';
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    const rad = Number(form.allowed_radius_meters);
    const grace = Number(form.grace_minutes);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) next.latitude = 'Must be between -90 and 90.';
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) next.longitude = 'Must be between -180 and 180.';
    if (!Number.isFinite(rad) || rad < 10 || rad > 50000) next.allowed_radius_meters = 'Must be 10–50,000 m.';
    if (!form.shift_start) next.shift_start = 'Required.';
    if (!form.shift_end) next.shift_end = 'Required.';
    if (!Number.isFinite(grace) || grace < 0 || grace > 120) next.grace_minutes = 'Must be 0–120 min.';
    ['pf_employee_rate', 'pf_employer_rate', 'gratuity_rate', 'ssf_employee_rate', 'ssf_employer_rate'].forEach((k) => {
      const v = Number(form[k]);
      if (!Number.isFinite(v) || v < 0 || v > 50) next[k] = 'Must be 0–50%.';
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const res = await api.put('/settings', {
        office_name: form.office_name.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        allowed_radius_meters: Number(form.allowed_radius_meters),
        shift_start: form.shift_start,
        shift_end: form.shift_end,
        grace_minutes: Number(form.grace_minutes),
        default_contribution_scheme: form.default_contribution_scheme,
        pf_employee_rate: Number(form.pf_employee_rate),
        pf_employer_rate: Number(form.pf_employer_rate),
        gratuity_rate: Number(form.gratuity_rate),
        ssf_employee_rate: Number(form.ssf_employee_rate),
        ssf_employer_rate: Number(form.ssf_employer_rate),
      });
      showToast(res.message, 'success');
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      showToast(err.message || 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Office &amp; Statutory Settings
        </h1>
        <p className="text-sm text-slate-500">
          Configure office geofence coordinates, shift hours, and Nepal Labour Act statutory rates.
        </p>
      </div>

      <form onSubmit={handleSave} noValidate className="space-y-5">
        <div className="card p-5 space-y-5">
          <div>
            <label className="form-label">Office Name *</label>
            <input
              type="text"
              value={form.office_name}
              onChange={(e) => setField('office_name', e.target.value)}
              className={`input-field ${errors.office_name ? 'input-error' : ''}`}
            />
            {errors.office_name && (
              <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.office_name}</p>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                GPS Geofence (Haversine, R = 6,371,000 m)
              </h2>
              <button type="button" onClick={handleUseCurrentGPS} disabled={locating} className="btn-secondary py-1.5 text-xs">
                <Navigation className="h-3.5 w-3.5" />
                {locating ? 'Locating...' : 'Use Current GPS'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="form-label">Latitude *</label>
                <input type="number" step="0.0000001" value={form.latitude} onChange={(e) => setField('latitude', e.target.value)} className={`input-field tabular-nums ${errors.latitude ? 'input-error' : ''}`} />
                {errors.latitude && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.latitude}</p>}
              </div>
              <div>
                <label className="form-label">Longitude *</label>
                <input type="number" step="0.0000001" value={form.longitude} onChange={(e) => setField('longitude', e.target.value)} className={`input-field tabular-nums ${errors.longitude ? 'input-error' : ''}`} />
                {errors.longitude && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.longitude}</p>}
              </div>
              <div>
                <label className="form-label">Allowed Radius (m) *</label>
                <input type="number" min="10" max="50000" value={form.allowed_radius_meters} onChange={(e) => setField('allowed_radius_meters', e.target.value)} className={`input-field tabular-nums ${errors.allowed_radius_meters ? 'input-error' : ''}`} />
                {errors.allowed_radius_meters && <p className="inline-error"><AlertCircle className="h-3.5 w-3.5" /> {errors.allowed_radius_meters}</p>}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Shift Schedule</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="form-label">Shift Start *</label>
                <input type="time" value={form.shift_start} onChange={(e) => setField('shift_start', e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="form-label">Shift End *</label>
                <input type="time" value={form.shift_end} onChange={(e) => setField('shift_end', e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="form-label">Grace Minutes *</label>
                <input type="number" min="0" max="120" value={form.grace_minutes} onChange={(e) => setField('grace_minutes', e.target.value)} className="input-field tabular-nums" />
              </div>
            </div>
          </div>
        </div>

        {/* Statutory Rates */}
        <div className="card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Nepal Labour Act Statutory Rates
              </h2>
              <p className="text-xs text-slate-500">
                Calculated strictly on basic salary (not on festival allowance).
              </p>
            </div>
            <div className="w-full sm:w-48">
              <label className="form-label">Default Scheme</label>
              <select value={form.default_contribution_scheme} onChange={(e) => setField('default_contribution_scheme', e.target.value)} className="input-field">
                <option value="PF">PF</option>
                <option value="SSF">SSF</option>
                <option value="NONE">None</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
              <p className="text-xs font-bold uppercase text-slate-700">PF + Gratuity Mode</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="form-label">Emp PF (%)</label>
                  <input type="number" step="0.01" min="0" max="50" value={form.pf_employee_rate} onChange={(e) => setField('pf_employee_rate', e.target.value)} className="input-field tabular-nums" />
                </div>
                <div>
                  <label className="form-label">Empr PF (%)</label>
                  <input type="number" step="0.01" min="0" max="50" value={form.pf_employer_rate} onChange={(e) => setField('pf_employer_rate', e.target.value)} className="input-field tabular-nums" />
                </div>
                <div>
                  <label className="form-label">Gratuity (%)</label>
                  <input type="number" step="0.01" min="0" max="50" value={form.gratuity_rate} onChange={(e) => setField('gratuity_rate', e.target.value)} className="input-field tabular-nums" />
                </div>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
              <p className="text-xs font-bold uppercase text-slate-700">SSF Mode</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Emp SSF (%)</label>
                  <input type="number" step="0.01" min="0" max="50" value={form.ssf_employee_rate} onChange={(e) => setField('ssf_employee_rate', e.target.value)} className="input-field tabular-nums" />
                </div>
                <div>
                  <label className="form-label">Empr SSF (%)</label>
                  <input type="number" step="0.01" min="0" max="50" value={form.ssf_employer_rate} onChange={(e) => setField('ssf_employer_rate', e.target.value)} className="input-field tabular-nums" />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
