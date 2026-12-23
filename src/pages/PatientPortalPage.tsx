import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { clinicConfig, type DentalService, type ServiceIconName } from '@shared/clinicConfig';
import { ClinicHeader } from '@/components/ClinicHeader';
import { ServiceIcon } from '@/components/ServiceIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/api';
import {
  cancelFirestoreAppointment,
  createFirestoreAppointment,
  getFirestoreAppointmentsForPatient,
  getFirestoreBookedSlots,
  mapFirebaseError,
} from '@/lib/firebaseService';
import {
  formatReadableDate,
  getDefaultOpenDateIso,
  getMaxBookingIso,
  getTodayIso,
  isClinicOpenDate,
} from '@/lib/dateUtils';
import type { AvailabilityResponse, ManagedServiceItem, PatientAppointment } from '@/types/clinic';

export function PatientPortalPage() {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const initialServiceParam = searchParams.get('service');

  const [servicesList, setServicesList] = useState<DentalService[]>(
    clinicConfig.servicesSection.items
  );

  const validInitialService = clinicConfig.servicesSection.items.some(
    (s) => s.id === initialServiceParam
  )
    ? initialServiceParam!
    : clinicConfig.servicesSection.items[0].id;

  const [activeTab, setActiveTab] = useState<'book' | 'appointments'>('book');

  // Booking form state
  const [serviceId, setServiceId] = useState(validInitialService);

  useEffect(() => {
    let active = true;
    apiRequest<{ services: ManagedServiceItem[] }>('/api/services')
      .then((res) => {
        if (!active || !Array.isArray(res.services) || res.services.length === 0) return;
        const mapped: DentalService[] = res.services.map((s) => ({
          id: s.id,
          name: s.name,
          durationMinutes: s.durationMinutes,
          summary: s.summary,
          icon: (s.icon || 'shield') as ServiceIconName,
        }));
        setServicesList(mapped);
        if (initialServiceParam && mapped.some((s) => s.id === initialServiceParam)) {
          setServiceId(initialServiceParam);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialServiceParam]);
  const [appointmentDate, setAppointmentDate] = useState(getDefaultOpenDateIso);
  const [appointmentTime, setAppointmentTime] = useState('');
  const [notes, setNotes] = useState('');

  // Slot availability state
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Patient appointments state
  const [appointments, setAppointments] = useState<PatientAppointment[]>([]);
  const [loadingAppts, setLoadingAppts] = useState(true);
  const [apptFilter, setApptFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);

  // Feedback
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchMyAppointments = useCallback(async () => {
    if (!user) return;
    setLoadingAppts(true);
    try {
      const [backendRes, firestoreList] = await Promise.all([
        user.id > 0
          ? apiRequest<{ appointments: PatientAppointment[] }>(
              '/api/appointments/my'
            ).catch(() => ({ appointments: [] as PatientAppointment[] }))
          : Promise.resolve({ appointments: [] as PatientAppointment[] }),
        getFirestoreAppointmentsForPatient(user).catch(
          () => [] as PatientAppointment[]
        ),
      ]);

      const merged = new Map<string, PatientAppointment>();
      for (const appt of backendRes.appointments) {
        const key = `${appt.appointment_date}|${appt.appointment_time}|${appt.service_id}`;
        merged.set(key, appt);
      }
      for (const fbAppt of firestoreList) {
        const key = `${fbAppt.appointment_date}|${fbAppt.appointment_time}|${fbAppt.service_id}`;
        const existing = merged.get(key);
        merged.set(key, existing ? { ...existing, firestore_id: fbAppt.firestore_id } : fbAppt);
      }

      const sorted = Array.from(merged.values()).sort((a, b) =>
        b.appointment_date.localeCompare(a.appointment_date)
      );
      setAppointments(sorted);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingAppts(false);
    }
  }, [user]);

  const fetchAvailability = useCallback(async (dateStr: string) => {
    if (!dateStr) return;
    setLoadingSlots(true);
    try {
      const [backendRes, fbBooked] = await Promise.all([
        apiRequest<AvailabilityResponse>(
          `/api/appointments/availability?date=${encodeURIComponent(dateStr)}`
        ).catch(() => ({
          date: dateStr,
          isOpenDay: isClinicOpenDate(dateStr),
          bookedSlots: [] as string[],
          allSlots: clinicConfig.booking.timeSlots,
        })),
        getFirestoreBookedSlots(dateStr),
      ]);

      const mergedBooked = Array.from(
        new Set([...backendRes.bookedSlots, ...fbBooked])
      );
      const combined: AvailabilityResponse = {
        ...backendRes,
        bookedSlots: mergedBooked,
      };
      setAvailability(combined);
      setAppointmentTime((current) =>
        combined.bookedSlots.includes(current) || !combined.isOpenDay ? '' : current
      );
    } catch {
      setAvailability(null);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'patient') {
      void fetchMyAppointments();
    }
  }, [user, fetchMyAppointments]);

  useEffect(() => {
    if (user?.role === 'patient' && appointmentDate) {
      void fetchAvailability(appointmentDate);
    }
  }, [user, appointmentDate, fetchAvailability]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6]">
        <ClinicHeader />
        <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-slate-500">
          Loading your patient portal...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/portal" replace />;
  }

  if (user.role === 'admin') {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#132A2E]">
        <ClinicHeader />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
            <h1 className="font-display text-xl font-bold text-[#0F292E]">
              Signed in as Dentist / Admin
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Patient booking is isolated from Dentist / Admin accounts. Use the Dentist Dashboard to manage clinic appointments.
            </p>
            <Link
              to="/admin"
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#0F292E] px-5 text-sm font-semibold text-white hover:bg-[#193F46]"
            >
              Go to Dentist Dashboard
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const todayIso = getTodayIso();
  const maxIso = getMaxBookingIso();
  const isOpenDay = isClinicOpenDate(appointmentDate);

  async function handleBookSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccessMsg(null);

    if (!isOpenDay) {
      setError('The clinic is closed on the selected day. Please choose another date.');
      return;
    }
    if (!appointmentTime) {
      setError('Please select an available time slot.');
      return;
    }

    setSubmitting(true);
    try {
      const chosenService = servicesList.find(
        (s) => s.id === serviceId
      );
      if (!chosenService) {
        throw new Error('Selected dental service is not recognized.');
      }

      let createdAppt: PatientAppointment;

      if (user.uid) {
        // Store booking in Cloud Firestore for Firebase-authenticated user
        createdAppt = await createFirestoreAppointment({
          user,
          serviceId,
          serviceName: chosenService.name,
          appointmentDate,
          appointmentTime,
          notes,
          bookingSource: 'online',
        });

        // Best-effort sync to Express SQLite backend if session exists
        if (user.id > 0) {
          await apiRequest<{ appointment: PatientAppointment }>('/api/appointments', {
            method: 'POST',
            body: JSON.stringify({
              serviceId,
              appointmentDate,
              appointmentTime,
              notes,
            }),
          }).catch(() => null);
        }
      } else {
        const res = await apiRequest<{ appointment: PatientAppointment }>(
          '/api/appointments',
          {
            method: 'POST',
            body: JSON.stringify({
              serviceId,
              appointmentDate,
              appointmentTime,
              notes,
            }),
          }
        );
        createdAppt = res.appointment;

        // Also store booking in Cloud Firestore best-effort
        const fbSaved = await createFirestoreAppointment({
          user,
          serviceId,
          serviceName: chosenService.name,
          appointmentDate,
          appointmentTime,
          notes,
          bookingSource: 'online',
        }).catch(() => null);
        if (fbSaved?.firestore_id) {
          createdAppt = { ...createdAppt, firestore_id: fbSaved.firestore_id };
        }
      }

      setAppointments((prev) => [createdAppt, ...prev]);
      setNotes('');
      setAppointmentTime('');
      setSuccessMsg(
        `Appointment confirmed for ${formatReadableDate(createdAppt.appointment_date)} at ${createdAppt.appointment_time}.`
      );
      setActiveTab('appointments');
      setApptFilter('upcoming');
      void fetchAvailability(appointmentDate);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : mapFirebaseError(err)
      );
      void fetchAvailability(appointmentDate);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelAppointment(id: number) {
    const target = appointments.find((a) => a.id === id);
    setActionBusyId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      let updated: PatientAppointment | null = null;

      if (target?.firestore_id) {
        updated = await cancelFirestoreAppointment(target.firestore_id);
      }

      if (id > 0 && id < 100000) {
        const res = await apiRequest<{ appointment: PatientAppointment }>(
          `/api/appointments/${id}/cancel`,
          { method: 'PATCH' }
        ).catch(() => null);
        if (res?.appointment) {
          updated = {
            ...res.appointment,
            firestore_id: target?.firestore_id,
          };
        }
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === id
            ? updated || { ...a, status: 'Cancelled' }
            : a
        )
      );
      setConfirmCancelId(null);
      setSuccessMsg('Your appointment has been cancelled.');
      void fetchAvailability(appointmentDate);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : mapFirebaseError(err)
      );
    } finally {
      setActionBusyId(null);
    }
  }

  const upcomingCount = appointments.filter(
    (a) => a.status === 'Confirmed' || a.status === 'Rescheduled'
  ).length;

  const filteredAppointments = appointments.filter((appt) => {
    if (apptFilter === 'upcoming') {
      return (
        appt.status === 'Pending' ||
        appt.status === 'Confirmed' ||
        appt.status === 'Rescheduled'
      );
    }
    if (apptFilter === 'past') {
      return (
        appt.status === 'Completed' ||
        appt.status === 'Cancelled' ||
        appt.status === 'Rejected'
      );
    }
    return true;
  });

  const selectedService = servicesList.find(
    (s) => s.id === serviceId
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF9F6] text-[#132A2E]">
      <ClinicHeader />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Patient Welcome Header */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:p-7">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3F1] px-3 py-1 text-xs font-semibold text-[#095252]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Patient Portal</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F292E] sm:text-3xl">
              Welcome, {user.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {[user.email, user.phone].filter(Boolean).join(' • ')}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Patient portal sections"
            className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'book'}
              onClick={() => setActiveTab('book')}
              className={`hover-pop-btn inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold ${
                activeTab === 'book'
                  ? 'bg-white text-[#0F292E] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F292E]'
              }`}
            >
              <CalendarCheck2 className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
              <span>Book Visit</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'appointments'}
              onClick={() => setActiveTab('appointments')}
              className={`hover-pop-btn inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold ${
                activeTab === 'appointments'
                  ? 'bg-white text-[#0F292E] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F292E]'
              }`}
            >
              <Calendar className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
              <span>My Visits ({upcomingCount})</span>
            </button>
          </div>
        </div>

        {/* Feedback Banners */}
        {successMsg && (
          <div
            role="status"
            className="mt-6 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-950"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {activeTab === 'book' ? (
          <form onSubmit={handleBookSubmit} className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Column: Treatment + Date + Slots */}
            <div className="space-y-6 lg:col-span-8">
              {/* Step 1: Treatment */}
              <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F292E]">
                    1. Choose treatment or reason for visit
                  </h2>
                  <span className="text-xs font-medium text-slate-500">Required</span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {servicesList.map((service) => {
                    const selected = service.id === serviceId;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => setServiceId(service.id)}
                        className={`hover-pop-card hover-pop-card-press flex items-start gap-3.5 rounded-2xl border p-4 text-left ${
                          selected
                            ? 'border-[#0D6E6E] bg-[#E8F3F1]/55 ring-1 ring-[#0D6E6E]'
                            : 'border-stone-200 bg-white hover:bg-stone-50/70'
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            selected
                              ? 'bg-[#0D6E6E] text-white'
                              : 'bg-stone-100 text-[#0D6E6E]'
                          }`}
                        >
                          <ServiceIcon name={service.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F292E]">
                            {service.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Approx. {service.durationMinutes} min
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Date & Time */}
              <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
                <h2 className="font-display text-lg font-bold text-[#0F292E]">
                  2. Select preferred date & time
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Open daily, 9:30 AM – 9:00 PM.
                </p>

                <div className="mt-4 grid gap-6 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="booking-date"
                      className="block text-sm font-medium text-[#0F292E]"
                    >
                      Preferred Date
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      required
                      min={todayIso}
                      max={maxIso}
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      className="mt-1.5 h-12 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-[#0F292E] focus:border-[#0D6E6E]"
                    />
                    {!isOpenDay && (
                      <p className="mt-2 text-xs font-medium text-amber-700">
                        The clinic is closed on the selected date. Please pick an open day.
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-7">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[#0F292E]">
                        Available Time Slots
                      </span>
                      {loadingSlots && (
                        <span className="text-xs text-slate-400">Checking...</span>
                      )}
                    </div>

                    {!isOpenDay ? (
                      <div className="mt-2 rounded-xl border border-dashed border-stone-200 bg-stone-50 p-4 text-xs text-slate-500">
                        Select a Monday–Saturday date to view open slots.
                      </div>
                    ) : (
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {clinicConfig.booking.timeSlots.map((slot) => {
                          const isBooked =
                            availability?.bookedSlots.includes(slot) ?? false;
                          const isSelected = appointmentTime === slot;

                          return (
                            <button
                              key={slot}
                              type="button"
                              disabled={isBooked || loadingSlots}
                              onClick={() => setAppointmentTime(slot)}
                              className={`hover-pop-btn flex h-11 items-center justify-center rounded-xl border text-xs font-semibold ${
                                isBooked
                                  ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-slate-400 line-through'
                                  : isSelected
                                  ? 'border-[#0D6E6E] bg-[#0D6E6E] text-white shadow-xs'
                                  : 'border-stone-200 bg-white text-[#0F292E] hover:border-[#0D6E6E]/50 hover:bg-[#E8F3F1]/40'
                              }`}
                            >
                              {slot}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Step 3: Optional Notes */}
              <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
                <label
                  htmlFor="booking-notes"
                  className="block font-display text-lg font-bold text-[#0F292E]"
                >
                  3. Notes for the Dentist{' '}
                  <span className="text-sm font-normal text-slate-400">(optional)</span>
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  Share any tooth sensitivity, dental anxiety preferences, or questions.
                </p>
                <textarea
                  id="booking-notes"
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Mild cold sensitivity on upper right molar, prefer morning checkups..."
                  className="mt-3 w-full rounded-xl border border-stone-300 bg-white p-3.5 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                />
              </section>
            </div>

            {/* Right Column: Summary & Free Confirmation */}
            <aside className="lg:col-span-4">
              <div className="sticky top-24 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0D6E6E]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Free Booking Summary</span>
                </div>

                <dl className="mt-5 space-y-4 border-b border-stone-100 pb-5 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Treatment</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F292E]">
                      {selectedService?.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Dentist</dt>
                    <dd className="mt-0.5 font-medium text-[#0F292E]">
                      {clinicConfig.dentist.name}, {clinicConfig.dentist.credentials}
                    </dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs text-slate-500">Date</dt>
                      <dd className="mt-0.5 font-semibold text-[#0F292E]">
                        {formatReadableDate(appointmentDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Time</dt>
                      <dd className="mt-0.5 font-semibold text-[#0F292E]">
                        {appointmentTime || 'Select a slot'}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <dt className="text-xs font-medium text-slate-500">Booking Fee</dt>
                    <dd className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      $0.00 (Free)
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FAF9F6] p-3 text-xs text-slate-600">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D6E6E]" aria-hidden="true" />
                  <span>{clinicConfig.booking.freeBookingBanner}</span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isOpenDay || !appointmentTime}
                  className="hover-pop-btn mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#095252] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting ? 'Confirming...' : 'Confirm Free Appointment'}
                  </span>
                </button>
              </div>
            </aside>
          </form>
        ) : (
          /* MY APPOINTMENTS DASHBOARD */
          <section className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {(
                  [
                    { key: 'upcoming', label: 'Upcoming' },
                    { key: 'past', label: 'Past & Cancelled' },
                    { key: 'all', label: 'All Visits' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setApptFilter(item.key)}
                    className={`hover-pop-btn h-9 rounded-full px-4 text-xs font-semibold ${
                      apptFilter === item.key
                        ? 'bg-[#0F292E] text-white'
                        : 'border border-stone-200 bg-white text-slate-600 hover:bg-stone-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('book')}
                className="hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl bg-[#0D6E6E] px-4 text-xs font-semibold text-white hover:bg-[#095252]"
              >
                <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                <span>New Free Appointment</span>
              </button>
            </div>

            {loadingAppts ? (
              <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading your appointments...
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-10 text-center">
                <p className="font-display text-lg font-semibold text-[#0F292E]">
                  No appointments in this view
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Book your next dental checkup or consultation in seconds—always free.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('book')}
                  className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white hover:bg-[#095252]"
                >
                  <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>Book Free Appointment</span>
                </button>
              </div>
            ) : (
              <div className="mt-5 grid gap-4">
                {filteredAppointments.map((appt) => {
                  const canCancel =
                    appt.status === 'Confirmed' || appt.status === 'Rescheduled';

                  return (
                    <article
                      key={appt.id}
                      className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
                    >
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <StatusBadge status={appt.status} />
                            <span className="text-xs font-medium text-slate-400">
                              Visit #{appt.id}
                            </span>
                          </div>

                          <h3 className="mt-2.5 font-display text-lg font-bold text-[#0F292E]">
                            {appt.service_name}
                          </h3>

                          <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F292E]">
                              <Calendar className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                              {formatReadableDate(appt.appointment_date)}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F292E]">
                              <Clock className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                              {appt.appointment_time}
                            </span>
                          </div>
                        </div>

                        {canCancel && (
                          <div className="shrink-0">
                            {confirmCancelId === appt.id ? (
                              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                                <span className="text-xs font-medium text-rose-900">
                                  Cancel visit?
                                </span>
                                <button
                                  type="button"
                                  disabled={actionBusyId === appt.id}
                                  onClick={() => handleCancelAppointment(appt.id)}
                                  className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                >
                                  {actionBusyId === appt.id ? 'Cancelling...' : 'Yes, Cancel'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-stone-200"
                                >
                                  Keep
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(appt.id)}
                                className="hover-pop-btn inline-flex h-10 items-center rounded-xl border border-stone-200 px-3.5 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                              >
                                Cancel Appointment
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {appt.status === 'Rescheduled' && appt.previous_date && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
                          <CalendarClock
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-semibold">
                              Schedule updated by clinic from{' '}
                              {formatReadableDate(appt.previous_date)} at{' '}
                              {appt.previous_time}
                            </p>
                            {appt.admin_note && (
                              <p className="mt-0.5 text-amber-900">{appt.admin_note}</p>
                            )}
                          </div>
                        </div>
                      )}

                      {appt.notes && (
                        <p className="mt-3 text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">Your note:</span>{' '}
                          {appt.notes}
                        </p>
                      )}

                      {appt.status !== 'Rescheduled' && appt.admin_note && (
                        <p className="mt-2 text-xs text-[#095252]">
                          <span className="font-semibold">Clinic note:</span>{' '}
                          {appt.admin_note}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
