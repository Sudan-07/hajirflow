import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export default function Login() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!email.trim()) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
    } else if (password.length < 4) {
      next.password = 'Password must be at least 4 characters.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      showToast(`Welcome back, ${user.full_name}.`, 'success');
      navigate(user.role === 'admin' ? '/admin' : '/staff', { replace: true });
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      setFormError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role) => {
    setErrors({});
    setFormError('');
    if (role === 'admin') {
      setEmail('admin@hajirflow.com.np');
      setPassword('admin123');
    } else {
      setEmail('aarav.shrestha@hajirflow.com.np');
      setPassword('staff123');
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      {/* Left Panel — Clean Blue Branding */}
      <div className="lg:w-5/12 bg-blue-700 text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-blue-700 font-bold text-sm">
              HF
            </div>
            <span className="text-xl font-bold tracking-tight">HajirFlow</span>
          </div>

          <h1 className="mt-10 text-2xl lg:text-3xl font-bold leading-snug">
            Staff Attendance &amp; HR Management System
          </h1>

          <ul className="mt-6 space-y-2.5 text-sm text-blue-100 list-disc list-inside">
            <li>Geo-Verified Attendance (Haversine GPS Check-In)</li>
            <li>Leave Management &amp; Balance Tracking</li>
            <li>Nepal Labour Act Payroll (PF, SSF, Gratuity &amp; Dashain Bonus)</li>
            <li>Role-Based Admin and Staff Portals</li>
          </ul>
        </div>

        <p className="mt-10 text-xs text-blue-200">
          Tribhuvan University • BCA 4th Semester Project
        </p>
      </div>

      {/* Right Panel — Bright White Login Form */}
      <div className="flex-1 flex items-center justify-center bg-slate-50 p-6 sm:p-10">
        <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-slate-900">Sign In</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your email and password to access HajirFlow.
          </p>

          {formError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@hajirflow.com.np"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
                className={`input-field ${errors.email ? 'input-error' : ''}`}
              />
              {errors.email && (
                <p className="inline-error">
                  <AlertCircle className="h-3.5 w-3.5" /> {errors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                  }}
                  className={`input-field pr-10 ${errors.password ? 'input-error' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="inline-error">
                  <AlertCircle className="h-3.5 w-3.5" /> {errors.password}
                </p>
              )}
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {/* Demo Credentials */}
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-2">
            <p className="font-semibold text-slate-800">Demo Credentials:</p>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">Admin: admin@hajirflow.com.np / admin123</span>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="text-blue-600 hover:underline font-semibold shrink-0"
              >
                Fill
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">Staff: aarav.shrestha@hajirflow.com.np / staff123</span>
              <button
                type="button"
                onClick={() => fillDemo('staff')}
                className="text-blue-600 hover:underline font-semibold shrink-0"
              >
                Fill
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
