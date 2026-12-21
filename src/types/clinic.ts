export type UserRole = 'patient' | 'admin';

export type AppointmentStatus =
  | 'Confirmed'
  | 'Rescheduled'
  | 'Completed'
  | 'Cancelled';

export interface AuthUser {
  id: number;
  role: UserRole;
  fullName: string;
  email: string | null;
  phone: string | null;
}

export type BookingSource = 'online' | 'clinic';

export interface PatientAppointment {
  id: number;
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
