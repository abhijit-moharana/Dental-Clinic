export type UserRole = 'patient' | 'admin';

export type AppointmentStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Rescheduled'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

export type EnquiryStatus = 'New' | 'Contacted' | 'Resolved';

export interface AuthUser {
  id: number;
  uid?: string;
  role: UserRole;
  fullName: string;
  email: string | null;
  phone: string | null;
}

export type BookingSource = 'online' | 'clinic';

export interface PatientAppointment {
  id: number;
  firestore_id?: string;
  patient_id: number;
  service_id: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  notes: string;
  status: AppointmentStatus;
  booking_source?: BookingSource;
  previous_date: string | null;
  previous_time: string | null;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface AdminPatientOption {
  id: number;
  full_name: string;
  email: string | null;
  phone_display: string | null;
}

export interface AdminAppointment extends PatientAppointment {
  patient_name: string;
  patient_email: string | null;
  patient_phone: string | null;
}

export interface AdminSummary {
  total: number;
  today: number;
  pending: number;
  confirmed: number;
  rescheduled: number;
  completed: number;
  cancelled: number;
}

export interface AvailabilityResponse {
  date: string;
  isOpenDay: boolean;
  bookedSlots: string[];
  allSlots: string[];
}

export interface ManagedServiceItem {
  id: string;
  name: string;
  durationMinutes: number;
  summary: string;
  icon:
    | 'shield'
    | 'sparkles'
    | 'scan'
    | 'smile'
    | 'heart'
    | 'align'
    | 'layers'
    | 'stethoscope'
    | 'zap';
  isActive: boolean;
  sortOrder?: number;
}

export interface ManagedReviewItem {
  id: string;
  patientName: string;
  treatment: string;
  rating: number;
  quote: string;
  visitLabel: string;
  published: boolean;
  createdAt?: string;
}

export interface ClinicEnquiry {
  id: number;
  firestore_id?: string;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  status: EnquiryStatus;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface AdminOverviewData {
  appointments: AdminSummary;
  patients: number;
  services: { total: number; active: number };
  reviews: { total: number; published: number };
  enquiries: { total: number; unread: number };
  firebaseAdminConfigured: boolean;
  recentAppointments: Array<{
    id: number;
    service_name: string;
    appointment_date: string;
    appointment_time: string;
    status: AppointmentStatus;
    updated_at: string;
    patient_name: string;
  }>;
  recentEnquiries: Array<{
    id: number;
    name: string;
    phone: string | null;
    email: string | null;
    message: string;
    status: EnquiryStatus;
    created_at: string;
  }>;
}
