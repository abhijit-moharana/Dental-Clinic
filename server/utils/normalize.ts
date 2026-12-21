export function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizePhone(raw?: string | null): {
  normalized: string | null;
  display: string | null;
} {
  if (!raw) return { normalized: null, display: null };
  const trimmed = raw.trim();
  if (!trimmed) return { normalized: null, display: null };

  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return { normalized: null, display: null };

  // Normalize 11-digit North American numbers starting with '1' to 10 digits
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }

  let display = trimmed;
  if (digits.length === 10) {
    display = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  return { normalized: digits, display };
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNextOpenDate(
  startDate: Date,
  offsetOpenDays: number,
  openDaysOfWeek: number[]
): string {
  const cursor = new Date(startDate);
  cursor.setHours(12, 0, 0, 0);

  if (offsetOpenDays === 0) {
    while (!openDaysOfWeek.includes(cursor.getDay())) {
      cursor.setDate(cursor.getDate() + 1);
    }
    return formatIsoDate(cursor);
  }

  const step = offsetOpenDays > 0 ? 1 : -1;
  let remaining = Math.abs(offsetOpenDays);
  while (remaining > 0) {
    cursor.setDate(cursor.getDate() + step);
    if (openDaysOfWeek.includes(cursor.getDay())) {
      remaining -= 1;
    }
  }
  return formatIsoDate(cursor);
}
