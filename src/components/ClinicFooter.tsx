import { Link } from 'react-router-dom';
import { Clock, ExternalLink, LockKeyhole, Mail, MapPin, Phone } from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';

export function ClinicFooter() {
  const { contact, clinicName, tagline, copyrightYear } = clinicConfig;

  return (
    <footer id="visit" className="scroll-mt-16 border-t border-stone-200/80">
      {/* Location & Hours Band — Soft Secondary Tint */}
      <div className="bg-[#F1EFE9]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Location & Contact Details */}
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6E6E]">
                {contact.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F292E] sm:text-3xl">
                {contact.headline}
              </h2>

              <div className="mt-6 space-y-4 text-sm text-slate-600">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#0D6E6E]" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-[#0F292E]">{contact.addressLine1}</p>
                    <p>{contact.addressLine2}</p>
                    <p>{contact.cityStateZip}</p>
                    <p className="mt-1 text-xs text-slate-500">{contact.accessibilityNote}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Phone className="h-5 w-5 shrink-0 text-[#0D6E6E]" aria-hidden="true" />
                  <a
                    href={contact.phoneHref}
                    className="hover-pop-nav inline-block font-medium text-[#0F292E] hover:text-[#0D6E6E]"
                  >
                    {contact.phoneDisplay}
                  </a>
                </div>

                <div className="flex items-center gap-3">
                  <Mail className="h-5 w-5 shrink-0 text-[#0D6E6E]" aria-hidden="true" />
                  <a
                    href={`mailto:${contact.email}`}
                    className="hover-pop-nav inline-block font-medium text-[#0F292E] hover:text-[#0D6E6E]"
                  >
                    {contact.email}
                  </a>
                </div>
              </div>
            </div>

            {/* Clinic Timings */}
            <div className="lg:col-span-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F292E]">
                <Clock className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                <span>Clinic Hours</span>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                {contact.hours.map((row) => (
                  <div
                    key={row.days}
                    className="flex items-center justify-between border-b border-stone-300/70 pb-2.5 last:border-b-0"
                  >
                    <dt className="text-slate-600">{row.days}</dt>
                    <dd
                      className={
                        row.isClosed
                          ? 'font-medium text-slate-500'
                          : 'font-medium text-[#0F292E]'
                      }
                    >
                      {row.time}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Clean Architectural Map Placeholder */}
            <div className="lg:col-span-4">
              <div className="hover-pop-card relative flex h-full min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl border border-stone-300/70 bg-[#FAF9F6] p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-45"
                  style={{
                    backgroundImage:
                      'radial-gradient(#0D6E6E 1px, transparent 1px), linear-gradient(to right, rgba(13,110,110,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(13,110,110,0.06) 1px, transparent 1px)',
                    backgroundSize: '24px 24px, 48px 48px, 48px 48px',
                  }}
                />
                <div className="relative z-10 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0D6E6E] text-white shadow-sm">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0D6E6E]">
                      Midtown Medical Pavilion
                    </p>
                    <p className="text-sm font-semibold text-[#0F292E]">
                      {contact.addressLine1}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 mt-8 flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
                    P1 Validated Parking
                  </span>
                  <a
                    href={contact.directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover-pop-btn inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-semibold text-[#0F292E] shadow-xs ring-1 ring-stone-200 hover:bg-stone-50"
                  >
                    <span>Open in Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Deep Teal-Charcoal Footer Anchor */}
      <div
        data-dark-section="section"
        className="bg-[#0E2220] text-[#FAF9F6]"
      >
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-sm font-semibold text-white">{clinicName}</p>
            <p className="mt-0.5 text-xs text-[#9FB8B3]">
              {tagline} &copy; {copyrightYear}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#B8CCC8]">
            <Link to="/portal" className="hover-pop-nav inline-block hover:text-white">
              Book Appointment
            </Link>
            <Link to="/login" className="hover-pop-nav inline-block hover:text-white">
              Patient Portal
            </Link>
            <Link
              to="/admin/login"
              className="hover-pop-nav inline-flex items-center gap-1 text-[#9FB8B3] hover:text-white"
            >
              <LockKeyhole className="h-3 w-3" aria-hidden="true" />
              <span>Dentist / Admin</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
