import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, Mail, ShieldCheck } from 'lucide-react';
import { ClinicHeader } from '@/components/ClinicHeader';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { loginAdminWithFirebase, mapFirebaseError } from '@/lib/firebaseService';
import { clinicConfig } from '@shared/clinicConfig';

interface AdminStatusResponse {
  firebaseAdminConfigured: boolean;
  initError?: string | null;
}

export function AdminLoginPage() {
  const { user, setUser, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminSdkStatus, setAdminSdkStatus] = useState<AdminStatusResponse | null>(null);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    let active = true;
    apiRequest<AdminStatusResponse>('/api/auth/admin/status')
      .then((res) => {
        if (active) setAdminSdkStatus(res);
      })
      .catch(() => {
        // Ignore network check error until submit
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const adminUser = await loginAdminWithFirebase({
        email: email.trim(),
        password,
      });
      setUser(adminUser);
      await refreshUser();
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900">
      <ClinicHeader />

      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6 lg:py-16">
        <Link
          to="/"
          className="hover-pop-link mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to clinic website
        </Link>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-medium tracking-tight text-slate-900">
                Dentist & Admin Portal
              </h1>
              <p className="text-sm text-slate-500">
                {clinicConfig.clinicName} · Authorized Administrator Access
              </p>
            </div>
          </div>

          {adminSdkStatus && !adminSdkStatus.firebaseAdminConfigured && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900"
            >
              <p className="font-semibold">Firebase Admin SDK Setup Pending on Server</p>
              <p className="mt-1 text-amber-800">
                Admin login requires a Firebase Service Account JSON (`server/serviceAccountKey.json` or
                `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env`) and the `admin: true` custom claim assigned via{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                  npm run set-admin
                </code>
                .
              </p>
            </div>
          )}

          {user && user.role !== 'admin' && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900"
            >
              You are currently signed in as a patient ({user.fullName}). Signing in below with an authorized
              administrator account will switch your active session.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Admin Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@clinic.com"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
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
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="hover-pop-btn inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Verifying administrator...' : 'Sign In with Firebase Admin'}
            </button>
          </form>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">Role-Based Access Control</p>
            <p className="mt-1">
              Administrator access is verified exclusively through Firebase Authentication and custom{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">admin</code>{' '}
              security claims. Patient accounts cannot access the clinic management portal.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
