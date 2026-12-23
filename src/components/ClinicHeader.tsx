import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarPlus, LogOut, Menu, UserRound, X } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { useAuth } from '@/context/AuthContext';

interface ClinicHeaderProps {
  /** When true, positions the header over the full-bleed opening hero */
  fixedOverlay?: boolean;
  /** Backwards-compatible flag indicating header sits over the opening hero */
  overHero?: boolean;
  /** Adapts header translucency and contrast to the underlying section */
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

  const isHeroTransparent = darkContext === 'hero' || (overHero && darkContext !== 'section');
  const isDarkSection = darkContext === 'section';
  const positionClasses = fixedOverlay ? 'fixed top-0 left-0 right-0' : 'sticky top-0';

  const surfaceClasses = isDarkSection
    ? 'border-b border-white/12 bg-[#0E2220]/90 backdrop-blur-md shadow-[0_8px_28px_-12px_rgba(8,20,17,0.45)]'
    : isHeroTransparent
    ? 'border-b border-[#292C28]/10 bg-[#FAF9F6]/20 backdrop-blur-[6px]'
    : 'border-b border-stone-200/80 bg-[#FAF9F6]/92 backdrop-blur-md shadow-[0_6px_20px_-12px_rgba(15,41,46,0.14)]';

  return (
    <header
      className={`${positionClasses} z-40 transition-all duration-300 ${surfaceClasses}`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Prominent Balanced Brand Emblem & Clinic Name */}
        <Link
          to="/"
          onClick={handleLogoClick}
          className={`hover-pop-nav group flex min-w-0 shrink-0 items-center gap-3 whitespace-nowrap rounded-xl py-1 pr-2 transition-colors ${
            isDarkSection ? 'text-[#FAF9F6]' : 'text-[#0F292E]'
          }`}
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-xs transition-colors ${
              isDarkSection
                ? 'bg-white/12 text-[#A7E3D1] ring-1 ring-white/20 group-hover:bg-white/18 group-hover:text-white'
                : 'bg-[#0D6E6E] text-white group-hover:bg-[#095252]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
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
          <span className="truncate font-display text-[15px] font-semibold tracking-[-0.015em] sm:text-[17px]">
            {clinicConfig.clinicName}
          </span>
        </Link>

        {/* Desktop Navigation Links (DM Sans Medium, Consistent Spacing) */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-6 lg:flex xl:gap-8"
        >
          {navItems.map((item) => {
            const linkClass = `hover-pop-nav font-hero-sans relative inline-block whitespace-nowrap py-1 text-[14px] font-medium tracking-[0.005em] transition-colors duration-200 after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:origin-center after:scale-x-0 after:rounded-full after:transition-transform after:duration-200 hover:after:scale-x-100 ${
              isDarkSection
                ? 'text-[#DCE7E3] hover:text-white after:bg-[#8ED8C3]'
                : isHeroTransparent
                ? 'text-[#292C28] hover:text-[#0D6E6E] after:bg-[#0D6E6E]'
                : 'text-slate-700 hover:text-[#0D6E6E] after:bg-[#0D6E6E]'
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
        <div className="hidden shrink-0 items-center gap-2.5 whitespace-nowrap lg:flex">
          {user?.role === 'patient' ? (
            <>
              <Link
                to="/portal"
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition-colors ${
                  isDarkSection
                    ? 'border-white/22 bg-white/10 text-[#FAF9F6] hover:bg-white/18 hover:text-white'
                    : 'border-stone-300/90 bg-white/85 text-[#0F292E] hover:border-[#0D6E6E]/40 hover:bg-white'
                }`}
              >
                <UserRound
                  className={`h-4 w-4 ${isDarkSection ? 'text-[#9ADBC8]' : 'text-[#0D6E6E]'}`}
                  aria-hidden="true"
                />
                <span>My Portal</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-colors ${
                  isDarkSection
                    ? 'text-[#D5E2DD] hover:bg-white/10 hover:text-white'
                    : 'text-[#292C28]/85 hover:bg-[#0F292E]/8 hover:text-[#0F292E]'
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
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                  isDarkSection
                    ? 'border border-white/22 bg-white/12 text-[#FAF9F6] hover:bg-white/20'
                    : 'bg-[#0F292E] text-white hover:bg-[#193F46]'
                }`}
              >
                <span>Dentist Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-colors ${
                  isDarkSection
                    ? 'text-[#D5E2DD] hover:bg-white/10 hover:text-white'
                    : 'text-[#292C28]/85 hover:bg-[#0F292E]/8 hover:text-[#0F292E]'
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
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                  isDarkSection
                    ? 'text-[#DCE7E3] hover:bg-white/10 hover:text-white'
                    : 'text-[#292C28] hover:bg-[#0F292E]/8 hover:text-[#0D6E6E]'
                }`}
              >
                Patient Login
              </Link>
              <Link
                to="/portal"
                className={`hover-pop-btn font-hero-sans inline-flex h-10 items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold shadow-sm transition-colors ${
                  isDarkSection
                    ? 'bg-[#FAF9F6] text-[#112420] ring-1 ring-white/25 hover:bg-[#E7F2EE]'
                    : 'bg-[#0D6E6E] text-white hover:bg-[#095252]'
                }`}
              >
                <CalendarPlus
                  className={`h-4 w-4 ${isDarkSection ? 'text-[#0D6E6E]' : 'text-white'}`}
                  aria-hidden="true"
                />
                <span>Book Appointment</span>
              </Link>
            </>
          )}
        </div>

        {/* Mobile / Tablet Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={`hover-pop-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors lg:hidden ${
            isDarkSection
              ? 'border-white/22 bg-white/10 text-[#FAF9F6] hover:bg-white/18'
              : 'border-[#292C28]/18 bg-white/65 text-[#0F292E] hover:bg-white/90'
          }`}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Polished Mobile / Tablet Drawer (Adapts to light or dark page surface) */}
      {mobileOpen && (
        <div
          className={`border-t px-4 pb-6 pt-4 shadow-2xl backdrop-blur-lg lg:hidden ${
            isDarkSection
              ? 'border-white/10 bg-[#0E2220]/98 text-[#FAF9F6]'
              : 'border-stone-200 bg-[#FAF9F6]/98 text-[#0F292E]'
          }`}
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const mobileLinkClass = `font-hero-sans flex h-11 items-center rounded-xl px-3.5 text-[15px] font-medium transition-colors ${
                isDarkSection
                  ? 'text-[#DCE7E3] hover:bg-white/8 hover:text-white'
                  : 'text-slate-700 hover:bg-stone-200/60 hover:text-[#0D6E6E]'
              }`;
              return isHome ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={mobileLinkClass}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={mobileLinkClass}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div
            className={`mt-4 flex flex-col gap-2.5 border-t pt-4 ${
              isDarkSection ? 'border-white/10' : 'border-stone-200/80'
            }`}
          >
            {user?.role === 'patient' ? (
              <>
                <Link
                  to="/portal"
                  onClick={() => setMobileOpen(false)}
                  className={`font-hero-sans flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-xs ${
                    isDarkSection
                      ? 'bg-[#FAF9F6] text-[#112420]'
                      : 'bg-[#0D6E6E] text-white'
                  }`}
                >
                  <UserRound
                    className={`h-4 w-4 ${isDarkSection ? 'text-[#0D6E6E]' : 'text-white'}`}
                  />
                  <span>Open Patient Portal</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`font-hero-sans flex h-11 items-center justify-center gap-2 rounded-full border text-sm font-medium ${
                    isDarkSection
                      ? 'border-white/20 text-[#DCE7E3] hover:bg-white/8'
                      : 'border-stone-300 bg-white text-slate-700 hover:bg-stone-50'
                  }`}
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
                  className={`font-hero-sans flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold shadow-xs ${
                    isDarkSection
                      ? 'bg-[#FAF9F6] text-[#112420]'
                      : 'bg-[#0F292E] text-white'
                  }`}
                >
                  Dentist Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`font-hero-sans flex h-11 items-center justify-center gap-2 rounded-full border text-sm font-medium ${
                    isDarkSection
                      ? 'border-white/20 text-[#DCE7E3] hover:bg-white/8'
                      : 'border-stone-300 bg-white text-slate-700 hover:bg-stone-50'
                  }`}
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
                  className={`font-hero-sans flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-xs ${
                    isDarkSection
                      ? 'bg-[#FAF9F6] text-[#112420]'
                      : 'bg-[#0D6E6E] text-white'
                  }`}
                >
                  <CalendarPlus
                    className={`h-4 w-4 ${isDarkSection ? 'text-[#0D6E6E]' : 'text-white'}`}
                  />
                  <span>Book Appointment</span>
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className={`font-hero-sans flex h-11 items-center justify-center rounded-full border px-5 text-sm font-medium ${
                    isDarkSection
                      ? 'border-white/22 text-[#DCE7E3] hover:bg-white/8'
                      : 'border-stone-300 bg-white text-[#0F292E] hover:bg-stone-50'
                  }`}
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
