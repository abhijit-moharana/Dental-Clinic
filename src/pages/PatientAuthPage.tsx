import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, Mail, Phone, User } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { ClinicHeader } from '@/components/ClinicHeader';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/api';
import type { AuthUser } from '@/types/clinic';

export function PatientAuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/portal';

  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user?.role === 'patient') {
    return <Navigate to={redirectTarget} replace />;
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/patient/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password: loginPassword,
        }),
      });
      setUser(res.user);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/patient/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          phone,
          password: registerPassword,
        }),
      });
      setUser(res.user);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to create account right now.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoPatient(usePhone: boolean) {
    setMode('login');
    setError(null);
    setIdentifier(usePhone ? '5550192834' : 'patient@example.com');
    setLoginPassword('Patient123!');
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF9F6] text-[#132A2E]">
      <ClinicHeader />

      <main className="mx-auto max-w-lg px-4 py-10 sm:px-6 sm:py-16">
        <Link
          to="/"
          className="hover-pop-nav inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0D6E6E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {clinicConfig.clinicShortName}</span>
        </Link>

        <div className="mt-5 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-8">
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F292E]">
              {mode === 'login' ? 'Patient Portal Sign In' : 'Create Your Patient Account'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {mode === 'login'
                ? 'Sign in with your email address or phone number to book and manage visits.'
                : 'Register using your email or phone number—booking is always 100% free.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div
            role="tablist"
            aria-label="Patient authentication mode"
            className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-10 rounded-lg text-sm font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-white text-[#0F292E] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F292E]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-10 rounded-lg text-sm font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-white text-[#0F292E] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F292E]'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="patient-identifier"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Email or Phone Number
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="patient-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or (555) 019-2834"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="patient-password"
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
                    id="patient-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="hover-pop-btn flex h-12 w-full items-center justify-center rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#095252] disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In to Patient Portal'}
              </button>

              {/* Demo Helper Box */}
              <div className="mt-5 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Demo Patient Account
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Email: <code className="font-mono text-[#0F292E]">patient@example.com</code>{' '}
                  &middot; Phone: <code className="font-mono text-[#0F292E]">5550192834</code>{' '}
                  &middot; Password: <code className="font-mono text-[#0F292E]">Patient123!</code>
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemoPatient(false)}
                    className="hover-pop-btn rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F292E] hover:bg-stone-50"
                  >
                    Fill with Email
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemoPatient(true)}
                    className="hover-pop-btn rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F292E] hover:bg-stone-50"
                  >
                    Fill with Phone
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#E8F3F1]/60 px-3.5 py-2.5 text-xs text-[#095252]">
                Provide your <strong>Email</strong>, <strong>Phone Number</strong>, or both. You can sign in with whichever you prefer.
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Email Address <span className="font-normal text-slate-400">(optional if phone provided)</span>
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jordan@example.com"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Phone Number <span className="font-normal text-slate-400">(optional if email provided)</span>
                </label>
                <div className="relative mt-1.5">
                  <Phone
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 234-5678"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Password <span className="font-normal text-slate-400">(min. 6 characters)</span>
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="hover-pop-btn flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#095252] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Creating Account...' : 'Create Free Patient Account'}</span>
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-stone-100 pt-4 text-center text-xs text-slate-500">
            Are you the clinic dentist?{' '}
            <Link to="/admin/login" className="font-semibold text-[#0D6E6E] hover:underline">
              Dentist / Admin Login
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
