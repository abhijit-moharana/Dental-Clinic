import { clinicConfig } from '@shared/clinicConfig';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMaxBookingIso(): string {
  const max = new Date();
  max.setDate(max.getDate() + clinicConfig.booking.maxAdvanceDays);
  const y = max.getFullYear();
  const m = String(max.getMonth() + 1).padStart(2, '0');
  const d = String(max.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultOpenDateIso(): string {
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  // Default to tomorrow if open, otherwise next open day
  cursor.setDate(cursor.getDate() + 1);
  while (!clinicConfig.booking.openDaysOfWeek.includes(cursor.getDay())) {
    cursor.setDate(cursor.getDate() + 1);
  }
  const y = cursor.getFullYear();
  const m = String(cursor.getMonth() + 1).padStart(2, '0');
  const d = String(cursor.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isClinicOpenDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  return clinicConfig.booking.openDaysOfWeek.includes(date.getDay());
}
