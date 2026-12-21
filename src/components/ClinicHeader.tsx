import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarPlus, LogOut, Menu, UserRound, X } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { useAuth } from '@/context/AuthContext';

interface ClinicHeaderProps {
  /** When true, positions the header over the full-bleed opening hero */
  fixedOverlay?: boolean;
  /** When true, switches navbar styling to frosted-dark with crisp white text */
  overHero?: boolean;
  /** Controls frosted-dark appearance over dark sections vs translucent over hero */
  darkContext?: 'none' | 'hero' | 'section';
}

export function ClinicHeader({
  fixedOverlay = false,
  overHero = false,
  darkContext = 'none',
}: ClinicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';

  const navItems = [
    { label: 'About', href: isHome ? '#about' : '/#about' },
    { label: 'Services', href: isHome ? '#services' : '/#services' },
    { label: 'Clinic', href: isHome ? '#clinic' : '/#clinic' },
    { label: 'Reviews', href: isHome ? '#reviews' : '/#reviews' },
    { label: 'Visit Us', href: isHome ? '#visit' : '/#visit' },
  ];

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    navigate('/');
  }

  function handleLogoClick() {
    setMobileOpen(false);
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const isDark = darkContext !== 'none' || overHero;
  const positionClasses = fixedOverlay ? 'fixed top-0 left-0 right-0' : 'sticky top-0';
  const surfaceClasses =
    darkContext === 'section'
      ? 'border-b border-white/12 bg-[#0E2220]/95'
      : isDark
      ? 'border-b border-white/15 bg-[#0E2220]/55 backdrop-blur-[4px]'
      : 'border-b border-stone-200/80 bg-[#FAF9F6]/96';

  return (
    <header
      className={`${positionClasses} z-40 transition-colors duration-300 ${surfaceClasses}`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={handleLogoClick}
          className={`hover-pop-nav group flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg py-1 pr-2 transition-colors ${
            isDark ? 'text-white' : 'text-[#0F292E]'
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-sm ${
              isDark
                ? 'bg-white/15 text-white ring-1 ring-white/25'
                : 'bg-[#0D6E6E] text-white'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.5c-2.6 0-4.8 1.5-5.3 4.2-.4 2.1.4 4.2 1 6.2.5 1.8.8 4.6 2 4.6 1 0 1.3-2.4 2.3-2.4s1.3 2.4 2.3 2.4c1.2 0 1.5-2.8 2-4.6.6-2 1.4-4.1 1-6.2-.5-2.7-2.7-4.2-5.3-4.2Z"
              />
            </svg>
          </span>
          <span className="font-display text-base font-semibold tracking-tight sm:text-lg">
            {clinicConfig.clinicName}
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Main navigation" className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => {
            const linkClass = `hover-pop-nav inline-block whitespace-nowrap text-sm font-medium ${
              isDark
                ? 'text-white/90 hover:text-white'
                : 'text-slate-600 hover:text-[#0D6E6E]'
            }`;
            return isHome ? (
              <a key={item.label} href={item.href} className={linkClass}>
                {item.label}
              </a>
            ) : (
              <Link key={item.label} to={item.href} className={linkClass}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden shrink-0 items-center gap-2.5 whitespace-nowrap md:flex">
          {user?.role === 'patient' ? (
            <>
              <Link
                to="/portal"
                className={`hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-medium ${
                  isDark
                    ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                    : 'border-stone-300 bg-white text-[#0F292E] hover:border-[#0D6E6E]/40 hover:bg-stone-50'
                }`}
              >
                <UserRound
                  className={`h-4 w-4 ${isDark ? 'text-white' : 'text-[#0D6E6E]'}`}
                  aria-hidden="true"
                />
                <span>My Portal</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`hover-pop-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ${
                  isDark
                    ? 'text-white/90 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-stone-100 hover:text-[#0F292E]'
                }`}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : user?.role === 'admin' ? (
            <>
              <Link
                to="/admin"
                className={`hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium ${
                  isDark
                    ? 'border border-white/25 bg-white/15 text-white hover:bg-white/25'
                    : 'bg-[#0F292E] text-white hover:bg-[#193F46]'
                }`}
              >
                <span>Dentist Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`hover-pop-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ${
                  isDark
                    ? 'text-white/90 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-stone-100'
                }`}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={`hover-pop-btn inline-flex h-10 items-center rounded-xl px-3.5 text-sm font-medium ${
                  isDark
                    ? 'text-white/95 hover:bg-white/10 hover:text-white'
                    : 'text-[#0F292E] hover:bg-stone-100'
                }`}
              >
                Patient Login
              </Link>
              <Link
                to="/portal"
                className={`hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-sm ${
                  isDark
                    ? 'bg-white text-[#0F292E] hover:bg-stone-100'
                    : 'bg-[#0D6E6E] text-white hover:bg-[#095252]'
                }`}
              >
                <CalendarPlus
                  className={`h-4 w-4 ${isDark ? 'text-[#0D6E6E]' : 'text-white'}`}
                  aria-hidden="true"
                />
                <span>Book Appointment</span>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={`hover-pop-btn inline-flex h-11 w-11 items-center justify-center rounded-xl border md:hidden ${
            isDark
              ? 'border-white/25 bg-[#0E2220]/40 text-white'
              : 'border-stone-200 bg-white text-[#0F292E]'
          }`}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 pb-6 pt-4 text-[#0F292E] shadow-xl md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) =>
              isHome ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-xl px-3 text-base font-medium text-slate-700 hover:bg-stone-50"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-xl px-3 text-base font-medium text-slate-700 hover:bg-stone-50"
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-stone-100 pt-4">
            {user?.role === 'patient' ? (
              <>
                <Link
                  to="/portal"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-4 text-base font-semibold text-white"
                >
                  <UserRound className="h-4 w-4" />
                  <span>Open Patient Portal</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-medium text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : user?.role === 'admin' ? (
              <>
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-12 items-center justify-center rounded-xl bg-[#0F292E] px-4 text-base font-semibold text-white"
                >
                  Dentist Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-medium text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/portal"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-4 text-base font-semibold text-white"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Book Free Appointment</span>
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-base font-medium text-[#0F292E]"
                >
                  Patient Login / Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
