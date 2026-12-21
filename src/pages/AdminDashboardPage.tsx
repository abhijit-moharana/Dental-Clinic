import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  LogOut,
  Mail,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { clinicConfig } from '@shared/clinicConfig';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/api';
import {
  formatReadableDate,
  getMaxBookingIso,
  getTodayIso,
  isClinicOpenDate,
} from '@/lib/dateUtils';
import type {
  AdminAppointment,
  AdminPatientOption,
  AdminSummary,
  AppointmentStatus,
  AvailabilityResponse,
} from '@/types/clinic';

export function AdminDashboardPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [summary, setSummary] = useState<AdminSummary>({
    total: 0,
    today: 0,
    confirmed: 0,
    rescheduled: 0,
    completed: 0,
    cancelled: 0,
  });
  const [fetching, setFetching] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Feedback
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [busyId, setBusyId] = useState<number | null>(null);

  // On-the-Spot Book Appointment Modal State
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [patientMode, setPatientMode] = useState<'new' | 'existing'>('new');
  const [patientSearch, setPatientSearch] = useState('');
  const [patientOptions, setPatientOptions] = useState<AdminPatientOption[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<AdminPatientOption | null>(
    null
  );
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [bookServiceId, setBookServiceId] = useState('general-consultation');
  const [bookDate, setBookDate] = useState(getTodayIso);
  const [bookTime, setBookTime] = useState('');
  const [bookNotes, setBookNotes] = useState('');
  const [bookAvailability, setBookAvailability] = useState<AvailabilityResponse | null>(
    null
  );
  const [loadingBookSlots, setLoadingBookSlots] = useState(false);
  const [bookSubmitting, setBookSubmitting] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);

  // Reschedule Modal State
  const [rescheduleTarget, setRescheduleTarget] = useState<AdminAppointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [rescheduleNote, setRescheduleNote] = useState('');
  const [slotAvailability, setSlotAvailability] = useState<AvailabilityResponse | null>(
    null
  );
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Cancel Modal State
  const [cancelTarget, setCancelTarget] = useState<AdminAppointment | null>(null);
  const [cancelNote, setCancelNote] = useState('');

  const loadAppointments = useCallback(async () => {
    setFetching(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (dateFilter) params.set('date', dateFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await apiRequest<{
        appointments: AdminAppointment[];
        summary: AdminSummary;
      }>(`/api/admin/appointments?${params.toString()}`);

      setAppointments(res.appointments);
      setSummary(res.summary);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load appointments.',
      });
    } finally {
      setFetching(false);
    }
  }, [statusFilter, dateFilter, searchQuery]);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAppointments();
    }
  }, [user, loadAppointments]);

  // Fetch live slot availability for On-the-Spot Booking Modal
  useEffect(() => {
    if (!bookModalOpen || !bookDate) return;
    let active = true;
    setLoadingBookSlots(true);
    apiRequest<AvailabilityResponse>(
      `/api/appointments/availability?date=${encodeURIComponent(bookDate)}`
    )
      .then((res) => {
        if (!active) return;
        setBookAvailability(res);
        setBookTime((curr) =>
          res.bookedSlots.includes(curr) || !res.isOpenDay ? '' : curr
        );
      })
      .catch(() => {
        if (active) setBookAvailability(null);
      })
      .finally(() => {
        if (active) setLoadingBookSlots(false);
      });

    return () => {
      active = false;
    };
  }, [bookModalOpen, bookDate]);

  // Search existing patients in On-the-Spot Booking Modal
  useEffect(() => {
    if (!bookModalOpen || patientMode !== 'existing') return;
    let active = true;
    setSearchingPatients(true);
    const timer = setTimeout(() => {
      apiRequest<{ patients: AdminPatientOption[] }>(
        `/api/admin/patients?q=${encodeURIComponent(patientSearch.trim())}`
      )
        .then((res) => {
          if (active) setPatientOptions(res.patients);
        })
        .catch(() => {
          if (active) setPatientOptions([]);
        })
        .finally(() => {
          if (active) setSearchingPatients(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [bookModalOpen, patientMode, patientSearch]);

  // Fetch live slot availability for Reschedule Modal
  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    let active = true;
    setLoadingSlots(true);
    apiRequest<AvailabilityResponse>(
      `/api/appointments/availability?date=${encodeURIComponent(newDate)}&excludeId=${rescheduleTarget.id}`
    )
      .then((res) => {
        if (!active) return;
        setSlotAvailability(res);
        setNewTime((curr) =>
          res.bookedSlots.includes(curr) || !res.isOpenDay ? '' : curr
        );
      })
      .catch(() => {
        if (active) setSlotAvailability(null);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [rescheduleTarget, newDate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] p-10 text-center text-sm text-slate-500">
        Verifying dentist session...
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  function openBookModal() {
    setBookError(null);
    setPatientMode('new');
    setPatientSearch('');
    setSelectedPatient(null);
    setWalkInName('');
    setWalkInPhone('');
    setWalkInEmail('');
    setBookServiceId('general-consultation');
    setBookDate(getTodayIso());
    setBookTime('');
    setBookNotes('');
    setBookModalOpen(true);
  }

  async function handleAdminBookSubmit(e: FormEvent) {
    e.preventDefault();
    setBookError(null);

    if (patientMode === 'existing' && !selectedPatient) {
      setBookError('Please select an existing patient from the list.');
      return;
    }

    if (!isClinicOpenDate(bookDate)) {
      setBookError('Clinic is closed on Sundays. Please pick Monday–Saturday.');
      return;
    }

    if (!bookTime) {
      setBookError('Please select an available time slot.');
      return;
    }

    setBookSubmitting(true);
    try {
      const payload =
        patientMode === 'existing' && selectedPatient
          ? {
              patientId: selectedPatient.id,
              serviceId: bookServiceId,
              appointmentDate: bookDate,
              appointmentTime: bookTime,
              notes: bookNotes,
            }
          : {
              fullName: walkInName,
              phone: walkInPhone,
              email: walkInEmail,
              serviceId: bookServiceId,
              appointmentDate: bookDate,
              appointmentTime: bookTime,
              notes: bookNotes,
            };

      const res = await apiRequest<{
        appointment: AdminAppointment;
        linkedExisting: boolean;
      }>('/api/admin/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setBookModalOpen(false);
      setBanner({
        type: 'success',
        text: `Booked ${res.appointment.service_name} for ${res.appointment.patient_name} on ${formatReadableDate(res.appointment.appointment_date)} at ${res.appointment.appointment_time}${res.linkedExisting ? ' (linked to existing patient account)' : ''}.`,
      });
      await loadAppointments();
    } catch (err) {
      setBookError(
        err instanceof ApiError ? err.message : 'Unable to create booking.'
      );
      // Refresh slot availability in case slot was just taken
      apiRequest<AvailabilityResponse>(
        `/api/appointments/availability?date=${encodeURIComponent(bookDate)}`
      )
        .then((res) => setBookAvailability(res))
        .catch(() => {});
    } finally {
      setBookSubmitting(false);
    }
  }

  async function handleMarkComplete(appt: AdminAppointment) {
    setBusyId(appt.id);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/appointments/${appt.id}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      });
      setBanner({
        type: 'success',
        text: `Marked ${appt.patient_name}'s appointment as Completed.`,
      });
      await loadAppointments();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not update status.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function openRescheduleModal(appt: AdminAppointment) {
    setRescheduleTarget(appt);
    setNewDate(appt.appointment_date >= getTodayIso() ? appt.appointment_date : getTodayIso());
    setNewTime(appt.appointment_time);
    setRescheduleNote(appt.admin_note || '');
  }

  async function submitReschedule(e: FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setBusyId(rescheduleTarget.id);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/appointments/${rescheduleTarget.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          newDate,
          newTime,
          adminNote: rescheduleNote,
        }),
      });
      setBanner({
        type: 'success',
        text: `Rescheduled ${rescheduleTarget.patient_name} to ${formatReadableDate(newDate)} at ${newTime}.`,
      });
      setRescheduleTarget(null);
      await loadAppointments();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to reschedule.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function submitCancel(e: FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/appointments/${cancelTarget.id}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ adminNote: cancelNote }),
      });
      setBanner({
        type: 'success',
        text: `Cancelled ${cancelTarget.patient_name}'s appointment.`,
      });
      setCancelTarget(null);
      setCancelNote('');
      await loadAppointments();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to cancel.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSignOut() {
    await logout();
    navigate('/admin/login');
  }

  const statuses: Array<'All' | AppointmentStatus> = [
    'All',
    'Confirmed',
    'Rescheduled',
    'Completed',
    'Cancelled',
  ];

  const todayIso = getTodayIso();
  const maxIso = getMaxBookingIso();
  const isRescheduleOpenDay = isClinicOpenDate(newDate);
  const isBookOpenDay = isClinicOpenDate(bookDate);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF9F6] text-[#132A2E]">
      {/* Top Clinical Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-[#0F292E] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="Go to home page"
            className="hover-pop-nav flex min-w-0 items-center gap-3 rounded-lg py-1 pr-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D6E6E] font-display text-sm font-bold text-white">
              LD
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold sm:text-base">
                {clinicConfig.clinicShortName} — Dentist Portal
              </p>
              <p className="hidden truncate text-xs text-teal-200 sm:block">
                Signed in as {user.fullName}
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={openBookModal}
              className="hover-pop-btn inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-[#0F292E] shadow-xs hover:bg-stone-100 sm:px-3.5"
            >
              <Plus className="h-3.5 w-3.5 text-[#0D6E6E]" aria-hidden="true" />
              <span>Book Appointment</span>
            </button>

            <Link
              to="/"
              className="hover-pop-btn hidden h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-teal-100 hover:bg-white/10 sm:inline-flex"
            >
              <span>Public Site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="hover-pop-btn inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Summary Metrics */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Today&apos;s Active Visits</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0F292E]">
              {summary.today}
            </p>
          </div>
          <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Confirmed Upcoming</p>
            <p className="mt-2 font-display text-3xl font-bold text-emerald-700">
              {summary.confirmed}
            </p>
          </div>
          <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Rescheduled</p>
            <p className="mt-2 font-display text-3xl font-bold text-amber-700">
              {summary.rescheduled}
            </p>
          </div>
          <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Completed</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0D6E6E]">
              {summary.completed}
            </p>
          </div>
        </div>

        {/* Feedback Banner */}
        {banner && (
          <div
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`mt-6 flex items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm ${
              banner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {banner.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Filters & Quick Search */}
        <section className="mt-6 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Status Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {statuses.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`hover-pop-btn h-9 rounded-full px-3.5 text-xs font-semibold ${
                    statusFilter === st
                      ? 'bg-[#0D6E6E] text-white'
                      : 'border border-stone-200 bg-white text-slate-600 hover:bg-stone-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Date & Search Controls */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setDateFilter((prev) => (prev === 'today' ? '' : 'today'))
                  }
                  className={`hover-pop-btn h-10 rounded-xl border px-3 text-xs font-semibold ${
                    dateFilter === 'today'
                      ? 'border-[#0D6E6E] bg-[#E8F3F1] text-[#095252]'
                      : 'border-stone-300 bg-white text-slate-600 hover:bg-stone-50'
                  }`}
                >
                  Today Only
                </button>
                <input
                  type="date"
                  aria-label="Filter appointments by date"
                  value={dateFilter === 'today' ? todayIso : dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-xs text-[#0F292E]"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    aria-label="Clear date filter"
                    className="hover-pop-btn inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-slate-500 hover:bg-stone-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient, phone, service..."
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-4 text-xs text-[#0F292E] placeholder:text-slate-400 sm:w-64"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Appointments List */}
        <section className="mt-6">
          {fetching ? (
            <div className="rounded-3xl border border-stone-200 bg-white p-12 text-center text-sm text-slate-500">
              Loading patient schedule...
            </div>
          ) : appointments.length === 0 ? (
            <div className="rounded-3xl border border-stone-200 bg-white p-12 text-center">
              <p className="font-display text-lg font-semibold text-[#0F292E]">
                No matching appointments
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing your status, date, or search filters, or book a walk-in visit.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-xs lg:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-stone-200 bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-4">Patient</th>
                      <th className="px-6 py-4">Treatment</th>
                      <th className="px-6 py-4">Schedule</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {appointments.map((appt) => {
                      const canManage =
                        appt.status === 'Confirmed' || appt.status === 'Rescheduled';

                      return (
                        <tr key={appt.id} className="hover:bg-stone-50/60">
                          <td className="px-6 py-4 align-top">
                            <p className="font-semibold text-[#0F292E]">
                              {appt.patient_name}
                            </p>
                            <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                              {appt.patient_email && (
                                <p className="flex items-center gap-1.5">
                                  <Mail className="h-3 w-3" />
                                  {appt.patient_email}
                                </p>
                              )}
                              {appt.patient_phone && (
                                <p className="flex items-center gap-1.5">
                                  <Phone className="h-3 w-3" />
                                  {appt.patient_phone}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="max-w-xs px-6 py-4 align-top">
                            <p className="font-medium text-[#0F292E]">
                              {appt.service_name}
                            </p>
                            {appt.notes && (
                              <p className="mt-1 text-xs text-slate-500">
                                Note: “{appt.notes}”
                              </p>
                            )}
                            {appt.admin_note && (
                              <p className="mt-1 text-xs text-[#0D6E6E]">
                                Clinic note: {appt.admin_note}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-4 align-top">
                            <p className="font-semibold text-[#0F292E]">
                              {formatReadableDate(appt.appointment_date)}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {appt.appointment_time}
                            </p>
                            {appt.previous_date && (
                              <p className="mt-1 text-[11px] text-amber-800">
                                Was: {formatReadableDate(appt.previous_date)} •{' '}
                                {appt.previous_time}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-4 align-top">
                            <div className="flex flex-col items-start gap-1.5">
                              <StatusBadge status={appt.status} />
                              {appt.booking_source === 'clinic' && (
                                <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  Walk-in / Clinic
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-6 py-4 text-right align-top">
                            {canManage ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => handleMarkComplete(appt)}
                                  className="hover-pop-btn inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D6E6E] px-3 text-xs font-semibold text-white hover:bg-[#095252] disabled:opacity-50"
                                >
                                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Done</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => openRescheduleModal(appt)}
                                  className="hover-pop-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-[#0F292E] hover:bg-stone-50"
                                >
                                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Reschedule</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => {
                                    setCancelTarget(appt);
                                    setCancelNote('');
                                  }}
                                  className="hover-pop-btn inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                                >
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Closed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Cards */}
              <div className="grid gap-4 lg:hidden">
                {appointments.map((appt) => {
                  const canManage =
                    appt.status === 'Confirmed' || appt.status === 'Rescheduled';
                  return (
                    <article
                      key={appt.id}
                      className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-base font-bold text-[#0F292E]">
                            {appt.patient_name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {[appt.patient_email, appt.patient_phone]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge status={appt.status} />
                          {appt.booking_source === 'clinic' && (
                            <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Walk-in / Clinic
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl bg-[#FAF9F6] p-3.5">
                        <p className="text-sm font-semibold text-[#0F292E]">
                          {appt.service_name}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#0D6E6E]" />
                            {formatReadableDate(appt.appointment_date)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#0D6E6E]" />
                            {appt.appointment_time}
                          </span>
                        </div>
                        {appt.previous_date && (
                          <p className="mt-1.5 text-xs text-amber-800">
                            Rescheduled from: {formatReadableDate(appt.previous_date)} •{' '}
                            {appt.previous_time}
                          </p>
                        )}
                        {appt.notes && (
                          <p className="mt-2 text-xs text-slate-600">
                            Note: {appt.notes}
                          </p>
                        )}
                        {appt.admin_note && (
                          <p className="mt-1 text-xs text-[#0D6E6E]">
                            Clinic note: {appt.admin_note}
                          </p>
                        )}
                      </div>

                      {canManage && (
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => handleMarkComplete(appt)}
                            className="hover-pop-btn flex h-10 items-center justify-center gap-1 rounded-xl bg-[#0D6E6E] text-xs font-semibold text-white"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => openRescheduleModal(appt)}
                            className="hover-pop-btn flex h-10 items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-[#0F292E]"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            <span>Reschedule</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => {
                              setCancelTarget(appt);
                              setCancelNote('');
                            }}
                            className="hover-pop-btn flex h-10 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>

      {/* ON-THE-SPOT WALK-IN / CLINIC BOOKING MODAL (Desktop) / SLIDE-UP SHEET (Mobile) */}
      {bookModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-book-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-3xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="admin-book-title"
                    className="font-display text-lg font-bold text-[#0F292E] sm:text-xl"
                  >
                    Book Appointment
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    $0.00 Free
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Quickly schedule a walk-in or phone-in patient — confirmed immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                aria-label="Close booking dialog"
                className="hover-pop-btn rounded-xl p-2 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <form
              id="admin-book-form"
              onSubmit={handleAdminBookSubmit}
              className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
            >
              {bookError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{bookError}</span>
                </div>
              )}

              {/* Patient Mode Toggle */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    1. Patient Details
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label="Patient type"
                  className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={patientMode === 'new'}
                    onClick={() => {
                      setPatientMode('new');
                      setBookError(null);
                    }}
                    className={`hover-pop-btn inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                      patientMode === 'new'
                        ? 'bg-white text-[#0F292E] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F292E]'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#0D6E6E]" />
                    <span>New Walk-In</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={patientMode === 'existing'}
                    onClick={() => {
                      setPatientMode('existing');
                      setBookError(null);
                    }}
                    className={`hover-pop-btn inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                      patientMode === 'existing'
                        ? 'bg-white text-[#0F292E] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F292E]'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5 text-[#0D6E6E]" />
                    <span>Existing Patient</span>
                  </button>
                </div>

                {patientMode === 'new' ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="walkin-name"
                        className="block text-xs font-medium text-[#0F292E]"
                      >
                        Full Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="walkin-name"
                        type="text"
                        required
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder="e.g., Priya Nair"
                        className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="walkin-phone"
                        className="block text-xs font-medium text-[#0F292E]"
                      >
                        Phone Number <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="walkin-phone"
                        type="tel"
                        required
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value)}
                        placeholder="(555) 234-5678"
                        className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="walkin-email"
                        className="block text-xs font-medium text-[#0F292E]"
                      >
                        Email <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        id="walkin-email"
                        type="email"
                        value={walkInEmail}
                        onChange={(e) => setWalkInEmail(e.target.value)}
                        placeholder="patient@example.com"
                        className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 sm:col-span-2">
                      No password required. If the phone or email matches an existing patient account, the booking links automatically.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {selectedPatient ? (
                      <div className="flex items-center justify-between rounded-2xl border border-[#0D6E6E]/35 bg-[#E8F3F1]/60 px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-[#0F292E]">
                            {selectedPatient.full_name}
                          </p>
                          <p className="text-xs text-slate-600">
                            {[
                              selectedPatient.phone_display,
                              selectedPatient.email,
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPatient(null)}
                          className="hover-pop-btn rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F292E]"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            aria-label="Search existing patients"
                            value={patientSearch}
                            onChange={(e) => setPatientSearch(e.target.value)}
                            placeholder="Search by patient name, phone, or email..."
                            className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                          />
                        </div>

                        <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200 bg-[#FAF9F6] p-2">
                          {searchingPatients ? (
                            <p className="px-3 py-2 text-xs text-slate-500">
                              Searching patients...
                            </p>
                          ) : patientOptions.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-slate-500">
                              No matching patients found. Switch to &ldquo;New Walk-In&rdquo; to add them.
                            </p>
                          ) : (
                            patientOptions.map((pt) => (
                              <button
                                key={pt.id}
                                type="button"
                                onClick={() => setSelectedPatient(pt)}
                                className="hover-pop-btn flex w-full items-center justify-between rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 text-left hover:border-[#0D6E6E]/40"
                              >
                                <span className="text-sm font-semibold text-[#0F292E]">
                                  {pt.full_name}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {[pt.phone_display, pt.email]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Treatment & Date */}
              <div className="border-t border-stone-100 pt-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  2. Treatment & Schedule
                </span>

                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-book-service"
                      className="block text-xs font-medium text-[#0F292E]"
                    >
                      Treatment / Service
                    </label>
                    <select
                      id="admin-book-service"
                      value={bookServiceId}
                      onChange={(e) => setBookServiceId(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D6E6E]"
                    >
                      <option value="general-consultation">
                        General Consultation (30 min)
                      </option>
                      {clinicConfig.servicesSection.items.map((svc) => (
                        <option key={svc.id} value={svc.id}>
                          {svc.name} ({svc.durationMinutes} min)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-book-date"
                      className="block text-xs font-medium text-[#0F292E]"
                    >
                      Date
                    </label>
                    <input
                      id="admin-book-date"
                      type="date"
                      required
                      min={todayIso}
                      max={maxIso}
                      value={bookDate}
                      onChange={(e) => setBookDate(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-[#0F292E] focus:border-[#0D6E6E]"
                    />
                  </div>
                </div>

                {/* Available Time Slots */}
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#0F292E]">
                      Select Available Time Slot
                    </span>
                    {loadingBookSlots && (
                      <span className="text-xs text-slate-400">Checking slots...</span>
                    )}
                  </div>

                  {!isBookOpenDay ? (
                    <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                      Clinic is closed on Sundays. Please choose Monday–Saturday.
                    </p>
                  ) : (
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {clinicConfig.booking.timeSlots.map((slot) => {
                        const taken =
                          bookAvailability?.bookedSlots.includes(slot) ?? false;
                        const selected = bookTime === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={taken || loadingBookSlots}
                            onClick={() => setBookTime(slot)}
                            className={`hover-pop-btn h-10 rounded-xl border text-xs font-semibold ${
                              taken
                                ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-slate-400 line-through'
                                : selected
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

                {/* Quick Front-Desk Notes */}
                <div className="mt-4">
                  <label
                    htmlFor="admin-book-notes"
                    className="block text-xs font-medium text-[#0F292E]"
                  >
                    Clinic / Front-Desk Notes{' '}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="admin-book-notes"
                    type="text"
                    maxLength={500}
                    value={bookNotes}
                    onChange={(e) => setBookNotes(e.target.value)}
                    placeholder="e.g., Walk-in toothache, phone booking, referred by Dr. Patel"
                    className="mt-1 h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-[#0F292E] placeholder:text-slate-400 focus:border-[#0D6E6E]"
                  />
                </div>
              </div>
            </form>

            {/* Sticky Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 bg-[#FAF9F6] px-6 py-4">
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="hover-pop-btn h-11 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-book-form"
                disabled={bookSubmitting || !isBookOpenDay || !bookTime}
                className="hover-pop-btn inline-flex h-11 items-center gap-2 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#095252] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                <span>{bookSubmitting ? 'Booking...' : 'Confirm Appointment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESCHEDULE MODAL */}
      {rescheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="reschedule-title"
                  className="font-display text-xl font-bold text-[#0F292E]"
                >
                  Reschedule Appointment
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {rescheduleTarget.patient_name} — {rescheduleTarget.service_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                aria-label="Close reschedule dialog"
                className="hover-pop-btn rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitReschedule} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="reschedule-date"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  New Date
                </label>
                <input
                  id="reschedule-date"
                  type="date"
                  required
                  min={todayIso}
                  max={maxIso}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm text-[#0F292E]"
                />
                {!isRescheduleOpenDay && (
                  <p className="mt-1 text-xs text-amber-700">
                    Clinic is closed on Sundays.
                  </p>
                )}
              </div>

              <div>
                <span className="block text-sm font-medium text-[#0F292E]">
                  Select New Time Slot
                </span>
                {!isRescheduleOpenDay ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Pick Monday–Saturday to select a slot.
                  </p>
                ) : (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {clinicConfig.booking.timeSlots.map((slot) => {
                      const taken =
                        slotAvailability?.bookedSlots.includes(slot) ?? false;
                      const selected = newTime === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={taken || loadingSlots}
                          onClick={() => setNewTime(slot)}
                          className={`hover-pop-btn h-10 rounded-xl border text-xs font-semibold ${
                            taken
                              ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-slate-400 line-through'
                              : selected
                              ? 'border-[#0D6E6E] bg-[#0D6E6E] text-white'
                              : 'border-stone-200 bg-white text-[#0F292E] hover:border-[#0D6E6E]/50'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="reschedule-note"
                  className="block text-sm font-medium text-[#0F292E]"
                >
                  Note for Patient <span className="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="reschedule-note"
                  type="text"
                  maxLength={400}
                  value={rescheduleNote}
                  onChange={(e) => setRescheduleNote(e.target.value)}
                  placeholder="e.g., Moved to accommodate extended scan review."
                  className="mt-1.5 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm text-[#0F292E]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="hover-pop-btn h-11 rounded-xl border border-stone-200 px-4 text-sm font-medium text-slate-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    busyId === rescheduleTarget.id || !isRescheduleOpenDay || !newTime
                  }
                  className="hover-pop-btn h-11 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white hover:bg-[#095252] disabled:opacity-50"
                >
                  {busyId === rescheduleTarget.id ? 'Saving...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CANCEL CONFIRM MODAL */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 id="cancel-title" className="font-display text-lg font-bold text-[#0F292E]">
              Cancel Appointment?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Cancel <strong>{cancelTarget.patient_name}</strong>&apos;s visit on{' '}
              {formatReadableDate(cancelTarget.appointment_date)} at{' '}
              {cancelTarget.appointment_time}.
            </p>

            <form onSubmit={submitCancel} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="cancel-note"
                  className="block text-xs font-medium text-[#0F292E]"
                >
                  Reason / Note for patient (optional)
                </label>
                <input
                  id="cancel-note"
                  type="text"
                  maxLength={400}
                  value={cancelNote}
                  onChange={(e) => setCancelNote(e.target.value)}
                  placeholder="e.g., Clinic schedule adjustment"
                  className="mt-1.5 h-11 w-full rounded-xl border border-stone-300 px-3.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="hover-pop-btn h-10 rounded-xl border border-stone-200 px-4 text-xs font-semibold text-slate-700"
                >
                  Keep Appointment
                </button>
                <button
                  type="submit"
                  disabled={busyId === cancelTarget.id}
                  className="hover-pop-btn h-10 rounded-xl bg-rose-700 px-4 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  {busyId === cancelTarget.id ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
