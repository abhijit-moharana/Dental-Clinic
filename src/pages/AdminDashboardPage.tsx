import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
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
  getAllFirestoreAppointments,
  getFirestoreBookedSlots,
  updateFirestoreAppointmentByAdmin,
} from '@/lib/firebaseService';
import {
  formatReadableDate,
  getMaxBookingIso,
  getTodayIso,
  isClinicOpenDate,
} from '@/lib/dateUtils';
import type {
  AdminAppointment,
  AdminOverviewData,
  AdminPatientOption,
  AdminSummary,
  AppointmentStatus,
  AvailabilityResponse,
  ClinicEnquiry,
  EnquiryStatus,
  ManagedReviewItem,
  ManagedServiceItem,
} from '@/types/clinic';

type AdminTab = 'overview' | 'appointments' | 'services' | 'reviews' | 'enquiries';

export function AdminDashboardPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>('appointments');

  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [summary, setSummary] = useState<AdminSummary>({
    total: 0,
    today: 0,
    pending: 0,
    confirmed: 0,
    rescheduled: 0,
    completed: 0,
    cancelled: 0,
  });
  const [fetching, setFetching] = useState(true);

  // Overview, Services, Reviews, Enquiries State
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [services, setServices] = useState<ManagedServiceItem[]>([]);
  const [reviews, setReviews] = useState<ManagedReviewItem[]>([]);
  const [enquiries, setEnquiries] = useState<ClinicEnquiry[]>([]);
  const [enquiryFilter, setEnquiryFilter] = useState<'All' | EnquiryStatus>('All');

  // Admin Claim Assignment State
  const [claimEmail, setClaimEmail] = useState('');
  const [claimMakeAdmin, setClaimMakeAdmin] = useState(true);
  const [claimSaving, setClaimSaving] = useState(false);

  // Service Form State
  const [editingService, setEditingService] = useState<ManagedServiceItem | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcDuration, setSvcDuration] = useState(45);
  const [svcSummary, setSvcSummary] = useState('');
  const [svcIcon, setSvcIcon] = useState<ManagedServiceItem['icon']>('shield');
  const [svcSaving, setSvcSaving] = useState(false);

  // Review Form State
  const [editingReview, setEditingReview] = useState<ManagedReviewItem | null>(null);
  const [revPatient, setRevPatient] = useState('');
  const [revTreatment, setRevTreatment] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revQuote, setRevQuote] = useState('');
  const [revVisitLabel, setRevVisitLabel] = useState('Verified visit');
  const [revSaving, setRevSaving] = useState(false);

  // Enquiry Note Editor
  const [enquiryDraftNotes, setEnquiryDraftNotes] = useState<Record<number, string>>({});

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

      const [res, firestoreAll] = await Promise.all([
        apiRequest<{
          appointments: AdminAppointment[];
          summary: AdminSummary;
        }>(`/api/admin/appointments?${params.toString()}`),
        getAllFirestoreAppointments().catch(() => [] as AdminAppointment[]),
      ]);

      // Merge any Firestore appointments not already present in SQLite
      const seenKeys = new Set(
        res.appointments.map(
          (a) => `${a.appointment_date}|${a.appointment_time}|${a.service_id}`
        )
      );

      // Build map of Firestore IDs for synced items
      const fbByKey = new Map<string, AdminAppointment>();
      for (const fb of firestoreAll) {
        fbByKey.set(
          `${fb.appointment_date}|${fb.appointment_time}|${fb.service_id}`,
          fb
        );
      }

      const enrichedBackend = res.appointments.map((a) => {
        const match = fbByKey.get(
          `${a.appointment_date}|${a.appointment_time}|${a.service_id}`
        );
        return match?.firestore_id ? { ...a, firestore_id: match.firestore_id } : a;
      });

      const todayStr = getTodayIso();
      const searchLower = searchQuery.trim().toLowerCase();
      const extraFirestore = firestoreAll.filter((fb) => {
        const key = `${fb.appointment_date}|${fb.appointment_time}|${fb.service_id}`;
        if (seenKeys.has(key)) return false;
        if (statusFilter !== 'All' && fb.status !== statusFilter) return false;
        if (dateFilter === 'today' && fb.appointment_date !== todayStr) return false;
        if (
          dateFilter &&
          dateFilter !== 'today' &&
          fb.appointment_date !== dateFilter
        ) {
          return false;
        }
        if (searchLower) {
          const hay = [
            fb.patient_name,
            fb.patient_email,
            fb.patient_phone,
            fb.service_name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(searchLower)) return false;
        }
        return true;
      });

      const combined = [...enrichedBackend, ...extraFirestore].sort((a, b) =>
        a.appointment_date === b.appointment_date
          ? a.appointment_time.localeCompare(b.appointment_time)
          : a.appointment_date.localeCompare(b.appointment_date)
      );

      // Add Firestore-only counts to summary
      const firestoreOnlyForSummary = firestoreAll.filter(
        (fb) =>
          !seenKeys.has(
            `${fb.appointment_date}|${fb.appointment_time}|${fb.service_id}`
          )
      );
      const mergedSummary = { ...res.summary };
      for (const fb of firestoreOnlyForSummary) {
        mergedSummary.total += 1;
        if (
          fb.appointment_date === todayStr &&
          (fb.status === 'Confirmed' || fb.status === 'Rescheduled')
        ) {
          mergedSummary.today += 1;
        }
        if (fb.status === 'Pending') mergedSummary.pending += 1;
        if (fb.status === 'Confirmed') mergedSummary.confirmed += 1;
        if (fb.status === 'Rescheduled') mergedSummary.rescheduled += 1;
        if (fb.status === 'Completed') mergedSummary.completed += 1;
        if (fb.status === 'Cancelled') mergedSummary.cancelled += 1;
      }

      setAppointments(combined);
      setSummary(mergedSummary);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load appointments.',
      });
    } finally {
      setFetching(false);
    }
  }, [statusFilter, dateFilter, searchQuery]);

  const loadClinicData = useCallback(async () => {
    try {
      const [ovRes, svcRes, revRes, enqRes] = await Promise.all([
        apiRequest<{ overview: AdminOverviewData } | AdminOverviewData>(
          '/api/admin/overview'
        ).catch(() => null),
        apiRequest<{ services: ManagedServiceItem[] }>('/api/admin/services').catch(() => null),
        apiRequest<{ reviews: ManagedReviewItem[] }>('/api/admin/reviews').catch(() => null),
        apiRequest<{ enquiries: ClinicEnquiry[] }>('/api/admin/enquiries').catch(() => null),
      ]);
      if (ovRes) {
        setOverview('overview' in ovRes ? ovRes.overview : ovRes);
      }
      if (svcRes) setServices(svcRes.services);
      if (revRes) setReviews(revRes.reviews);
      if (enqRes) {
        setEnquiries(enqRes.enquiries);
        const notesMap: Record<number, string> = {};
        for (const item of enqRes.enquiries) {
          notesMap[item.id] = item.admin_note || '';
        }
        setEnquiryDraftNotes(notesMap);
      }
    } catch {
      // Handled per request
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAppointments();
      void loadClinicData();
    }
  }, [user, loadAppointments, loadClinicData]);

  // Fetch live slot availability for On-the-Spot Booking Modal
  useEffect(() => {
    if (!bookModalOpen || !bookDate) return;
    let active = true;
    setLoadingBookSlots(true);
    Promise.all([
      apiRequest<AvailabilityResponse>(
        `/api/appointments/availability?date=${encodeURIComponent(bookDate)}`
      ),
      getFirestoreBookedSlots(bookDate),
    ])
      .then(([res, fbSlots]) => {
        if (!active) return;
        const merged: AvailabilityResponse = {
          ...res,
          bookedSlots: Array.from(new Set([...res.bookedSlots, ...fbSlots])),
        };
        setBookAvailability(merged);
        setBookTime((curr) =>
          merged.bookedSlots.includes(curr) || !merged.isOpenDay ? '' : curr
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
      setBookError('Clinic is closed on the selected date. Please pick an open day.');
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
      if (appt.id < 100000) {
        await apiRequest(`/api/admin/appointments/${appt.id}/complete`, {
          method: 'PATCH',
          body: JSON.stringify({}),
        });
      }
      if (appt.firestore_id) {
        await updateFirestoreAppointmentByAdmin(appt.firestore_id, {
          status: 'Completed',
        }).catch(() => {});
      }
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

  async function handleAcceptAppointment(appt: AdminAppointment) {
    setBusyId(appt.id);
    setBanner(null);
    try {
      if (appt.id < 100000) {
        await apiRequest(`/api/admin/appointments/${appt.id}/accept`, {
          method: 'PATCH',
          body: JSON.stringify({}),
        });
      }
      if (appt.firestore_id) {
        await updateFirestoreAppointmentByAdmin(appt.firestore_id, {
          status: 'Confirmed',
        }).catch(() => {});
      }
      setBanner({
        type: 'success',
        text: `Accepted and confirmed ${appt.patient_name}'s appointment.`,
      });
      await Promise.all([loadAppointments(), loadClinicData()]);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not accept appointment.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectAppointment(appt: AdminAppointment) {
    setBusyId(appt.id);
    setBanner(null);
    try {
      if (appt.id < 100000) {
        await apiRequest(`/api/admin/appointments/${appt.id}/reject`, {
          method: 'PATCH',
          body: JSON.stringify({ adminNote: 'Declined by clinic administrator' }),
        });
      }
      if (appt.firestore_id) {
        await updateFirestoreAppointmentByAdmin(appt.firestore_id, {
          status: 'Rejected',
          adminNote: 'Declined by clinic administrator',
        }).catch(() => {});
      }
      setBanner({
        type: 'success',
        text: `Rejected ${appt.patient_name}'s appointment request.`,
      });
      await Promise.all([loadAppointments(), loadClinicData()]);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not reject appointment.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveService(e: FormEvent) {
    e.preventDefault();
    setSvcSaving(true);
    setBanner(null);
    try {
      if (editingService) {
        await apiRequest(`/api/admin/services/${encodeURIComponent(editingService.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: svcName,
            durationMinutes: Number(svcDuration),
            summary: svcSummary,
            icon: svcIcon,
          }),
        });
        setBanner({ type: 'success', text: `Updated service "${svcName}".` });
      } else {
        await apiRequest('/api/admin/services', {
          method: 'POST',
          body: JSON.stringify({
            name: svcName,
            durationMinutes: Number(svcDuration),
            summary: svcSummary,
            icon: svcIcon,
            isActive: true,
          }),
        });
        setBanner({ type: 'success', text: `Added dental service "${svcName}".` });
      }
      setEditingService(null);
      setSvcName('');
      setSvcDuration(45);
      setSvcSummary('');
      setSvcIcon('shield');
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save service.',
      });
    } finally {
      setSvcSaving(false);
    }
  }

  async function handleToggleServiceActive(svc: ManagedServiceItem) {
    try {
      await apiRequest(`/api/admin/services/${encodeURIComponent(svc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !svc.isActive }),
      });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update service status.',
      });
    }
  }

  async function handleDeleteService(svc: ManagedServiceItem) {
    try {
      await apiRequest(`/api/admin/services/${encodeURIComponent(svc.id)}`, {
        method: 'DELETE',
      });
      setBanner({ type: 'success', text: `Removed service "${svc.name}".` });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete service.',
      });
    }
  }

  async function handleSaveReview(e: FormEvent) {
    e.preventDefault();
    setRevSaving(true);
    setBanner(null);
    try {
      if (editingReview) {
        await apiRequest(`/api/admin/reviews/${encodeURIComponent(editingReview.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            patientName: revPatient,
            treatment: revTreatment,
            rating: Number(revRating),
            quote: revQuote,
            visitLabel: revVisitLabel,
          }),
        });
        setBanner({ type: 'success', text: `Updated review from ${revPatient}.` });
      } else {
        await apiRequest('/api/admin/reviews', {
          method: 'POST',
          body: JSON.stringify({
            patientName: revPatient,
            treatment: revTreatment,
            rating: Number(revRating),
            quote: revQuote,
            visitLabel: revVisitLabel,
            published: true,
          }),
        });
        setBanner({ type: 'success', text: `Added review from ${revPatient}.` });
      }
      setEditingReview(null);
      setRevPatient('');
      setRevTreatment('');
      setRevRating(5);
      setRevQuote('');
      setRevVisitLabel('Verified visit');
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save review.',
      });
    } finally {
      setRevSaving(false);
    }
  }

  async function handleToggleReviewPublished(rev: ManagedReviewItem) {
    try {
      await apiRequest(`/api/admin/reviews/${encodeURIComponent(rev.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !rev.published }),
      });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update review visibility.',
      });
    }
  }

  async function handleDeleteReview(rev: ManagedReviewItem) {
    try {
      await apiRequest(`/api/admin/reviews/${encodeURIComponent(rev.id)}`, {
        method: 'DELETE',
      });
      setBanner({ type: 'success', text: `Deleted review from ${rev.patientName}.` });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete review.',
      });
    }
  }

  async function handleUpdateEnquiry(enq: ClinicEnquiry, nextStatus: EnquiryStatus) {
    try {
      await apiRequest(`/api/admin/enquiries/${enq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          adminNote: enquiryDraftNotes[enq.id] ?? enq.admin_note ?? '',
        }),
      });
      setBanner({
        type: 'success',
        text: `Enquiry from ${enq.name} marked as ${nextStatus}.`,
      });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update enquiry.',
      });
    }
  }

  async function handleDeleteEnquiry(enq: ClinicEnquiry) {
    try {
      await apiRequest(`/api/admin/enquiries/${enq.id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: `Deleted enquiry from ${enq.name}.` });
      await loadClinicData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete enquiry.',
      });
    }
  }

  async function handleAssignAdminClaim(e: FormEvent) {
    e.preventDefault();
    setClaimSaving(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ email: string; claims: { admin: boolean } }>(
        '/api/admin/set-role',
        {
          method: 'POST',
          body: JSON.stringify({
            email: claimEmail.trim(),
            makeAdmin: claimMakeAdmin,
          }),
        }
      );
      setBanner({
        type: 'success',
        text: `${res.email} custom claims updated: admin=${String(res.claims.admin)}.`,
      });
      setClaimEmail('');
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not assign custom claim.',
      });
    } finally {
      setClaimSaving(false);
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
      if (rescheduleTarget.id < 100000) {
        await apiRequest(`/api/admin/appointments/${rescheduleTarget.id}/reschedule`, {
          method: 'PATCH',
          body: JSON.stringify({
            newDate,
            newTime,
            adminNote: rescheduleNote,
          }),
        });
      }
      if (rescheduleTarget.firestore_id) {
        await updateFirestoreAppointmentByAdmin(rescheduleTarget.firestore_id, {
          status: 'Rescheduled',
          appointmentDate: newDate,
          appointmentTime: newTime,
          previousDate: rescheduleTarget.appointment_date,
          previousTime: rescheduleTarget.appointment_time,
          adminNote: rescheduleNote,
        }).catch(() => {});
      }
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
      if (cancelTarget.id < 100000) {
        await apiRequest(`/api/admin/appointments/${cancelTarget.id}/cancel`, {
          method: 'PATCH',
          body: JSON.stringify({ adminNote: cancelNote }),
        });
      }
      if (cancelTarget.firestore_id) {
        await updateFirestoreAppointmentByAdmin(cancelTarget.firestore_id, {
          status: 'Cancelled',
          adminNote: cancelNote,
        }).catch(() => {});
      }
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
    'Pending',
    'Confirmed',
    'Rescheduled',
    'Completed',
    'Cancelled',
    'Rejected',
  ];

  const activeServiceOptions =
    services.length > 0
      ? services.filter((s) => s.isActive)
      : clinicConfig.servicesSection.items;

  const filteredEnquiries =
    enquiryFilter === 'All'
      ? enquiries
      : enquiries.filter((e) => e.status === enquiryFilter);

  const unreadEnquiryCount = enquiries.filter((e) => e.status === 'New').length;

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
              RD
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
        {/* Dashboard Section Tabs */}
        <nav
          aria-label="Admin dashboard sections"
          className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-stone-200/90 bg-white p-2 shadow-xs"
        >
          {(
            [
              { id: 'overview', label: 'Overview', icon: Activity },
              {
                id: 'appointments',
                label: `Appointments (${summary.total})`,
                icon: CalendarCheck2,
              },
              {
                id: 'services',
                label: `Services (${services.length || clinicConfig.servicesSection.items.length})`,
                icon: Sparkles,
              },
              {
                id: 'reviews',
                label: `Reviews (${reviews.length})`,
                icon: Star,
              },
              {
                id: 'enquiries',
                label: `Enquiries${unreadEnquiryCount > 0 ? ` (${unreadEnquiryCount} new)` : ''}`,
                icon: MessageSquare,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`hover-pop-btn inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold sm:text-sm ${
                  active
                    ? 'bg-[#0D6E6E] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-stone-100 hover:text-[#0F292E]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Feedback Banner */}
        {banner && (
          <div
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm ${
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

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Registered Patients</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#0F292E]">
                  {overview?.patients ?? 0}
                </p>
              </div>
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Active Dental Services</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#0D6E6E]">
                  {overview?.services?.active ?? services.filter((s) => s.isActive).length}
                </p>
              </div>
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Published Reviews</p>
                <p className="mt-2 font-display text-3xl font-bold text-amber-700">
                  {overview?.reviews?.published ?? reviews.filter((r) => r.published).length}
                </p>
              </div>
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">New Enquiries</p>
                <p className="mt-2 font-display text-3xl font-bold text-rose-700">
                  {overview?.enquiries?.unread ?? unreadEnquiryCount}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F292E]">
                    Recent Appointment Activity
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="text-xs font-semibold text-[#0D6E6E] hover:underline"
                  >
                    Manage all →
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  {(overview?.recentAppointments ?? appointments.slice(0, 5)).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-stone-100 bg-[#FAF9F6] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0F292E]">
                          {item.patient_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.service_name} · {formatReadableDate(item.appointment_date)} at{' '}
                          {item.appointment_time}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                  ))}
                  {(overview?.recentAppointments ?? appointments).length === 0 && (
                    <p className="text-sm text-slate-500">No recent appointment activity.</p>
                  )}
                </div>
              </section>

              <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F292E]">
                    Recent Website Enquiries
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('enquiries')}
                    className="text-xs font-semibold text-[#0D6E6E] hover:underline"
                  >
                    View inbox →
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  {(overview?.recentEnquiries ?? enquiries.slice(0, 5)).map((enq) => (
                    <div
                      key={enq.id}
                      className="rounded-2xl border border-stone-100 bg-[#FAF9F6] px-4 py-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F292E]">{enq.name}</p>
                        <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {enq.status}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{enq.message}</p>
                    </div>
                  ))}
                  {(overview?.recentEnquiries ?? enquiries).length === 0 && (
                    <p className="text-sm text-slate-500">No website enquiries received yet.</p>
                  )}
                </div>
              </section>
            </div>

            <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F1] text-[#0D6E6E]">
                    <Shield className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F292E]">
                      Firebase Admin Custom Claims
                    </h2>
                    <p className="text-xs text-slate-500">
                      Backend Admin SDK status:{' '}
                      <span className="font-semibold text-[#0F292E]">
                        {overview?.firebaseAdminConfigured ? 'Connected' : 'Service account not configured'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleAssignAdminClaim} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label htmlFor="claim-email" className="mb-1 block text-xs font-medium text-[#0F292E]">
                    Firebase User Email
                  </label>
                  <input
                    id="claim-email"
                    type="email"
                    required
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    placeholder="doctor@clinic.com"
                    className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm text-[#0F292E]"
                  />
                </div>
                <div>
                  <label htmlFor="claim-role" className="mb-1 block text-xs font-medium text-[#0F292E]">
                    Role Action
                  </label>
                  <select
                    id="claim-role"
                    value={claimMakeAdmin ? 'admin' : 'patient'}
                    onChange={(e) => setClaimMakeAdmin(e.target.value === 'admin')}
                    className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-[#0F292E]"
                  >
                    <option value="admin">Grant Admin Claim (admin: true)</option>
                    <option value="patient">Revoke Admin Claim</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={claimSaving}
                  className="hover-pop-btn h-10 rounded-xl bg-[#0F292E] px-5 text-xs font-semibold text-white hover:bg-[#193b42] disabled:opacity-50"
                >
                  {claimSaving ? 'Updating...' : 'Update Claim'}
                </button>
              </form>
            </section>
          </div>
        )}

        {activeTab === 'appointments' && (
          <>
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Today&apos;s Active Visits</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#0F292E]">
                  {summary.today}
                </p>
              </div>
              <div className="hover-pop-card rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Pending Review</p>
                <p className="mt-2 font-display text-3xl font-bold text-indigo-700">
                  {summary.pending}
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
                        appt.status === 'Pending' ||
                        appt.status === 'Confirmed' ||
                        appt.status === 'Rescheduled';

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
                              <div className="inline-flex flex-wrap justify-end gap-2">
                                {appt.status === 'Pending' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId === appt.id}
                                      onClick={() => handleAcceptAppointment(appt)}
                                      className="hover-pop-btn inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                    >
                                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Accept</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === appt.id}
                                      onClick={() => handleRejectAppointment(appt)}
                                      className="hover-pop-btn inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                                    >
                                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Reject</span>
                                    </button>
                                  </>
                                )}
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
                        <div className="mt-4 flex flex-wrap gap-2">
                          {appt.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === appt.id}
                                onClick={() => handleAcceptAppointment(appt)}
                                className="hover-pop-btn flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === appt.id}
                                onClick={() => handleRejectAppointment(appt)}
                                className="hover-pop-btn flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => handleMarkComplete(appt)}
                            className="hover-pop-btn flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0D6E6E] px-3 text-xs font-semibold text-white"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => openRescheduleModal(appt)}
                            className="hover-pop-btn flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-[#0F292E]"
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
                            className="hover-pop-btn flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800"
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
          </>
        )}

        {activeTab === 'services' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs lg:col-span-4">
              <h2 className="font-display text-lg font-bold text-[#0F292E]">
                {editingService ? 'Edit Dental Service' : 'Add Dental Service'}
              </h2>
              <form onSubmit={handleSaveService} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F292E]">Service Name</label>
                  <input
                    type="text"
                    required
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder="e.g., Laser Gum Contouring"
                    className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F292E]">Duration (min)</label>
                    <input
                      type="number"
                      min={10}
                      max={240}
                      required
                      value={svcDuration}
                      onChange={(e) => setSvcDuration(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F292E]">Icon</label>
                    <select
                      value={svcIcon}
                      onChange={(e) => setSvcIcon(e.target.value as ManagedServiceItem['icon'])}
                      className="h-10 w-full rounded-xl border border-stone-300 bg-white px-2.5 text-sm"
                    >
                      <option value="shield">Shield</option>
                      <option value="sparkles">Sparkles</option>
                      <option value="scan">Scan</option>
                      <option value="smile">Smile</option>
                      <option value="heart">Heart</option>
                      <option value="align">Align</option>
                      <option value="layers">Layers</option>
                      <option value="stethoscope">Stethoscope</option>
                      <option value="zap">Zap</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F292E]">Summary</label>
                  <textarea
                    rows={3}
                    required
                    value={svcSummary}
                    onChange={(e) => setSvcSummary(e.target.value)}
                    placeholder="Brief treatment description shown on website..."
                    className="w-full rounded-xl border border-stone-300 p-3 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  {editingService && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingService(null);
                        setSvcName('');
                        setSvcDuration(45);
                        setSvcSummary('');
                        setSvcIcon('shield');
                      }}
                      className="h-10 rounded-xl border border-stone-300 px-4 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={svcSaving}
                    className="hover-pop-btn h-10 flex-1 rounded-xl bg-[#0D6E6E] px-4 text-xs font-semibold text-white hover:bg-[#095252]"
                  >
                    {svcSaving ? 'Saving...' : editingService ? 'Save Changes' : 'Add Service'}
                  </button>
                </div>
              </form>
            </section>

            <section className="space-y-3 lg:col-span-8">
              {services.map((svc) => (
                <article
                  key={svc.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-[#0F292E]">
                        {svc.name}
                      </h3>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {svc.durationMinutes} min
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          svc.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-stone-200 text-slate-600'
                        }`}
                      >
                        {svc.isActive ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{svc.summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleServiceActive(svc)}
                      title={svc.isActive ? 'Hide from public site' : 'Show on public site'}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-3 text-xs font-medium text-slate-700 hover:bg-stone-50"
                    >
                      {svc.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{svc.isActive ? 'Hide' : 'Publish'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingService(svc);
                        setSvcName(svc.name);
                        setSvcDuration(svc.durationMinutes);
                        setSvcSummary(svc.summary);
                        setSvcIcon(svc.icon);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-3 text-xs font-medium text-[#0F292E] hover:bg-stone-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(svc)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs lg:col-span-4">
              <h2 className="font-display text-lg font-bold text-[#0F292E]">
                {editingReview ? 'Edit Patient Review' : 'Add Patient Review'}
              </h2>
              <form onSubmit={handleSaveReview} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F292E]">Patient Name</label>
                  <input
                    type="text"
                    required
                    value={revPatient}
                    onChange={(e) => setRevPatient(e.target.value)}
                    placeholder="e.g., S. Mohanty"
                    className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F292E]">Treatment</label>
                  <input
                    type="text"
                    required
                    value={revTreatment}
                    onChange={(e) => setRevTreatment(e.target.value)}
                    placeholder="e.g., Root Canal & Crown"
                    className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F292E]">Rating</label>
                    <select
                      value={revRating}
                      onChange={(e) => setRevRating(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-stone-300 bg-white px-2.5 text-sm"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} Stars
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F292E]">Visit Label</label>
                    <input
                      type="text"
                      required
                      value={revVisitLabel}
                      onChange={(e) => setRevVisitLabel(e.target.value)}
                      className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F292E]">Testimonial</label>
                  <textarea
                    rows={3}
                    required
                    value={revQuote}
                    onChange={(e) => setRevQuote(e.target.value)}
                    placeholder="Patient feedback quote..."
                    className="w-full rounded-xl border border-stone-300 p-3 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  {editingReview && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReview(null);
                        setRevPatient('');
                        setRevTreatment('');
                        setRevRating(5);
                        setRevQuote('');
                        setRevVisitLabel('Verified visit');
                      }}
                      className="h-10 rounded-xl border border-stone-300 px-4 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={revSaving}
                    className="hover-pop-btn h-10 flex-1 rounded-xl bg-[#0D6E6E] px-4 text-xs font-semibold text-white hover:bg-[#095252]"
                  >
                    {revSaving ? 'Saving...' : editingReview ? 'Save Review' : 'Add Review'}
                  </button>
                </div>
              </form>
            </section>

            <section className="space-y-3 lg:col-span-8">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-base font-semibold text-[#0F292E]">
                          {rev.patientName}
                        </p>
                        <span className="text-xs text-slate-500">· {rev.treatment}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            rev.published
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-stone-200 text-slate-600'
                          }`}
                        >
                          {rev.published ? 'Published' : 'Hidden'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">“{rev.quote}”</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleReviewPublished(rev)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-3 text-xs font-medium text-slate-700 hover:bg-stone-50"
                      >
                        {rev.published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{rev.published ? 'Hide' : 'Publish'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReview(rev);
                          setRevPatient(rev.patientName);
                          setRevTreatment(rev.treatment);
                          setRevRating(rev.rating);
                          setRevQuote(rev.quote);
                          setRevVisitLabel(rev.visitLabel);
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-3 text-xs font-medium text-[#0F292E] hover:bg-stone-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(rev)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          </div>
        )}

        {activeTab === 'enquiries' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap gap-1.5">
                {(['All', 'New', 'Contacted', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setEnquiryFilter(st)}
                    className={`h-9 rounded-full px-3.5 text-xs font-semibold ${
                      enquiryFilter === st
                        ? 'bg-[#0D6E6E] text-white'
                        : 'border border-stone-200 bg-white text-slate-600 hover:bg-stone-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                Showing {filteredEnquiries.length} of {enquiries.length} enquiries
              </p>
            </div>

            {filteredEnquiries.length === 0 ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-12 text-center text-sm text-slate-500">
                No enquiries match this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEnquiries.map((enq) => (
                  <article
                    key={enq.id}
                    className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-[#0F292E]">
                            {enq.name}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              enq.status === 'New'
                                ? 'bg-amber-50 text-amber-800'
                                : enq.status === 'Contacted'
                                ? 'bg-sky-50 text-sky-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {enq.status}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-500">
                          {enq.phone && <span>Phone: {enq.phone}</span>}
                          {enq.email && <span>Email: {enq.email}</span>}
                        </div>
                        <p className="mt-2.5 text-sm text-slate-700">{enq.message}</p>
                        <div className="mt-3">
                          <input
                            type="text"
                            value={enquiryDraftNotes[enq.id] ?? ''}
                            onChange={(e) =>
                              setEnquiryDraftNotes((prev) => ({
                                ...prev,
                                [enq.id]: e.target.value,
                              }))
                            }
                            placeholder="Add internal clinic follow-up note..."
                            className="h-9 w-full max-w-md rounded-xl border border-stone-200 px-3 text-xs text-[#0F292E]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateEnquiry(enq, 'Contacted')}
                          className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-[#0F292E] hover:bg-stone-50"
                        >
                          Mark Contacted
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateEnquiry(enq, 'Resolved')}
                          className="h-9 rounded-lg bg-[#0D6E6E] px-3 text-xs font-semibold text-white hover:bg-[#095252]"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEnquiry(enq)}
                          className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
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
                      {activeServiceOptions.map((svc) => (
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
                      Clinic is closed on the selected date. Please choose an open day.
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
                    Clinic is closed on the selected date.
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
