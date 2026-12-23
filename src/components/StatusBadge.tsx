import {
  Ban,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import type { AppointmentStatus } from '@/types/clinic';

const STATUS_STYLES: Record<
  AppointmentStatus,
  { bg: string; text: string; border: string; icon: typeof CheckCircle2 }
> = {
  Pending: {
    bg: 'bg-sky-50',
    text: 'text-sky-900',
    border: 'border-sky-200',
    icon: Clock,
  },
  Confirmed: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-900',
    border: 'border-emerald-200',
    icon: CheckCircle2,
  },
  Rescheduled: {
    bg: 'bg-amber-50',
    text: 'text-amber-900',
    border: 'border-amber-200',
    icon: CalendarClock,
  },
  Completed: {
    bg: 'bg-teal-50',
    text: 'text-teal-900',
    border: 'border-teal-200',
    icon: CheckCheck,
  },
  Cancelled: {
    bg: 'bg-rose-50',
    text: 'text-rose-900',
    border: 'border-rose-200',
    icon: XCircle,
  },
  Rejected: {
    bg: 'bg-stone-100',
    text: 'text-stone-800',
    border: 'border-stone-300',
    icon: Ban,
  },
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.Confirmed;
  const Icon = style.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tracking-tight ${style.bg} ${style.text} ${style.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
