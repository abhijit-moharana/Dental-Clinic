import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, Mail, ShieldAlert } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/api';
import type { AuthUser } from '@/types/clinic';

export function AdminLoginPage() {
  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user?.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setUser(res.user);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to authenticate admin account.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoAdmin() {
    setError(null);
    setEmail('admin@luminadental.com');
    setPassword('DentistAdmin123!');
  }

  return (
    <div className="min-h-screen bg-[#0F292E] px-4 py-12 text-white sm:px-6 sm:py-20">
      <div className="mx-auto max-w-md">
        <Link
          to="/"
          className="hover-pop-nav inline-flex items-center gap-1.5 text-sm font-medium text-teal-200 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {clinicConfig.clinicName}</span>
        </Link>

        <div className="mt-6 rounded-3xl border border-white/10 bg-white p-7 text-[#132A2E] shadow-xl sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F292E] text-white">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F292E]">
                Dentist & Clinic Admin Portal
              </h1>
              <p className="text-xs text-slate-500">
                Restricted staff access only
              </p>
            </div>
          </div>

          {user?.role === 'patient' && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              You are currently signed in as a patient (<strong>{user.fullName}</strong>). Signing in here requires an authorized Dentist / Admin account.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-sm font-medium text-[#0F292E]"
              >
                Dentist Admin Email
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@luminadental.com"
                  className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-[#0F292E]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="hover-pop-btn flex h-12 w-full items-center justify-center rounded-xl bg-[#0F292E] px-5 text-sm font-semibold text-white hover:bg-[#193F46] disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Sign In to Dentist Dashboard'}
            </button>
          </form>

          {/* Demo Admin Hint */}
          <div className="mt-6 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Demo Dentist Admin Credentials
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Email: <code className="font-mono text-[#0F292E]">admin@luminadental.com</code>
              <br />
              Password: <code className="font-mono text-[#0F292E]">DentistAdmin123!</code>
            </p>
            <button
              type="button"
              onClick={fillDemoAdmin}
              className="hover-pop-btn mt-2.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F292E] hover:bg-stone-50"
            >
              Fill Demo Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
