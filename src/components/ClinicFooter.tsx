import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  LockKeyhole,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  X,
} from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { ApiError, apiRequest } from '@/lib/api';
import { submitFirestoreEnquiryFallback } from '@/lib/firebaseService';

export function ClinicFooter() {
  const { contact, clinicName, tagline, copyrightYear } = clinicConfig;
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqSending, setEnqSending] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);
  const [enqSent, setEnqSent] = useState(false);

  async function handleEnquirySubmit(e: FormEvent) {
    e.preventDefault();
    setEnqError(null);
    setEnqSending(true);
    const payload = {
      name: enqName.trim(),
      phone: enqPhone.trim(),
      email: enqEmail.trim(),
      message: enqMessage.trim(),
    };
    try {
      await apiRequest('/api/enquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setEnqSent(true);
      setEnqName('');
      setEnqPhone('');
      setEnqEmail('');
      setEnqMessage('');
    } catch (err) {
      // Fallback to Firestore if local Express API is offline
      try {
        await submitFirestoreEnquiryFallback(payload);
        setEnqSent(true);
        setEnqName('');
        setEnqPhone('');
        setEnqEmail('');
        setEnqMessage('');
      } catch {
        setEnqError(
          err instanceof ApiError ? err.message : 'Unable to send your enquiry right now.'
        );
      }
    } finally {
      setEnqSending(false);
    }
  }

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

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEnqSent(false);
                      setEnqError(null);
                      setEnquiryOpen(true);
                    }}
                    className="hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-xs font-semibold text-[#0F292E] shadow-xs hover:border-[#0D6E6E]/50 hover:bg-stone-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-[#0D6E6E]" aria-hidden="true" />
                    <span>Send an Enquiry</span>
                  </button>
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
                    className="flex items-center justify-between gap-3 border-b border-stone-300/70 pb-2.5 last:border-b-0"
                  >
                    <dt className="text-slate-600">{row.days}</dt>
                    <dd
                      className={
                        row.isClosed
                          ? 'whitespace-nowrap font-medium text-slate-500'
                          : 'whitespace-nowrap font-medium text-[#0F292E]'
                      }
                    >
                      {row.time}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Interactive Google Map Card */}
            <div className="lg:col-span-4">
              <div className="hover-pop-card flex h-full flex-col overflow-hidden rounded-2xl border border-stone-300/80 bg-[#FAF9F6] shadow-xs">
                <div className="relative h-52 w-full bg-stone-200 sm:h-56">
                  <iframe
                    title={`${clinicName} Location Map`}
                    src={contact.mapEmbedUrl}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-white px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#0F292E]">
                      {clinicName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {contact.cityStateZip}
                    </p>
                  </div>
                  <a
                    href={contact.directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover-pop-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0D6E6E] px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-[#095252]"
                  >
                    <span>Directions</span>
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

      {/* Patient / Visitor Enquiry Modal */}
      {enquiryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clinic-enquiry-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="w-full rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-md sm:rounded-3xl">
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <h3
                  id="clinic-enquiry-title"
                  className="font-display text-lg font-bold text-[#0F292E]"
                >
                  Send a Clinic Enquiry
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Have a question before booking? Our care team will follow up shortly.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close enquiry dialog"
                onClick={() => setEnquiryOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 text-slate-500 hover:bg-stone-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {enqSent ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Enquiry received</p>
                    <p className="mt-1 text-xs text-emerald-900">
                      Thank you for reaching out to {clinicName}. Our clinic team will contact you soon.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(false)}
                  className="hover-pop-btn inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white hover:bg-[#095252]"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnquirySubmit} className="mt-5 space-y-3.5">
                {enqError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{enqError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="enq-name" className="mb-1 block text-xs font-semibold text-[#0F292E]">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="enq-name"
                    type="text"
                    required
                    value={enqName}
                    onChange={(e) => setEnqName(e.target.value)}
                    placeholder="Your name"
                    className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm text-[#0F292E] outline-none focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="enq-phone" className="mb-1 block text-xs font-semibold text-[#0F292E]">
                      Phone
                    </label>
                    <input
                      id="enq-phone"
                      type="tel"
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 ..."
                      className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm text-[#0F292E] outline-none focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="enq-email" className="mb-1 block text-xs font-semibold text-[#0F292E]">
                      Email
                    </label>
                    <input
                      id="enq-email"
                      type="email"
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm text-[#0F292E] outline-none focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="enq-message" className="mb-1 block text-xs font-semibold text-[#0F292E]">
                    Question or Message <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="enq-message"
                    rows={3}
                    required
                    value={enqMessage}
                    onChange={(e) => setEnqMessage(e.target.value)}
                    placeholder="Ask about a treatment, timings, or dental care..."
                    className="w-full rounded-xl border border-stone-300 p-3 text-sm text-[#0F292E] outline-none focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEnquiryOpen(false)}
                    className="h-10 rounded-xl border border-stone-300 px-4 text-xs font-semibold text-slate-600 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={enqSending}
                    className="hover-pop-btn inline-flex h-10 items-center justify-center rounded-xl bg-[#0D6E6E] px-5 text-xs font-semibold text-white hover:bg-[#095252] disabled:opacity-60"
                  >
                    {enqSending ? 'Sending...' : 'Submit Enquiry'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </footer>
  );
}
