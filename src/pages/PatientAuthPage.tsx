import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, Mail, Phone, User } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { ClinicHeader } from '@/components/ClinicHeader';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import {
  consumeGoogleRedirectError,
  loginPatientWithFirebase,
  loginPatientWithGoogle,
  mapFirebaseError,
  registerPatientWithFirebase,
} from '@/lib/firebaseService';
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

  useEffect(() => {
    const redirectErr = consumeGoogleRedirectError();
    if (redirectErr) {
      setError(redirectErr);
    }
  }, []);

  if (!loading && user?.role === 'patient') {
    return <Navigate to={redirectTarget} replace />;
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let signedInUser: AuthUser | null = null;

      try {
        signedInUser = await loginPatientWithFirebase({
          identifier,
          password: loginPassword,
        });
        // Best-effort backend session sync if server is running
        const backendRes = await apiRequest<{ user: AuthUser }>(
          '/api/auth/patient/login',
          {
            method: 'POST',
            body: JSON.stringify({ identifier, password: loginPassword }),
          }
        ).catch(() => null);
        if (backendRes?.user) {
          signedInUser = { ...signedInUser, id: backendRes.user.id };
        }
      } catch (fbErr) {
        // Fallback to local backend account (e.g., seeded demo patient)
        const backendRes = await apiRequest<{ user: AuthUser }>(
          '/api/auth/patient/login',
          {
            method: 'POST',
            body: JSON.stringify({
              identifier,
              password: loginPassword,
            }),
          }
        ).catch(() => {
          throw fbErr;
        });
        signedInUser = backendRes.user;
      }

      setUser(signedInUser);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let createdUser = await registerPatientWithFirebase({
        fullName,
        email,
        phone,
        password: registerPassword,
      });

      // Best-effort sync to Express backend so dentist SQLite dashboard stays synced
      const backendRes = await apiRequest<{ user: AuthUser }>(
        '/api/auth/patient/register',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            phone,
            password: registerPassword,
          }),
        }
      ).catch(() => null);

      if (backendRes?.user) {
        createdUser = { ...createdUser, id: backendRes.user.id };
      }

      setUser(createdUser);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleAuth() {
    setError(null);
    setSubmitting(true);
    try {
      const googleUser = await loginPatientWithGoogle();
      if (!googleUser) {
        // Redirect flow initiated (popup blocked or mobile browser)
        return;
      }
      setUser(googleUser);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(mapFirebaseError(err));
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

          {/* Google Sign-In Divider & Button */}
          <div className="mt-5">
            <div className="relative flex items-center py-2">
              <div className="flex-grow border-t border-stone-200" />
              <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
                or continue with
              </span>
              <div className="flex-grow border-t border-stone-200" />
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleAuth}
              className="hover-pop-btn mt-2 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium text-[#0F292E] hover:bg-stone-50 disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>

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
